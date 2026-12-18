
'use strict';

const express = require('express');
const path = require('node:path');
const { validateInternship } = require('./validate');
const { toRow, COLUMNS } = require('./db');
const { securityHeaders } = require('./security');
const { applicationsRouter } = require('./applications');

const PAGE_SIZE_DEFAULT = 10;
const PAGE_SIZE_MAX = 50;

function ok(data, pagination) {
  const response = {
    status: 'ok',
    data
  };

  if (pagination) {
    response.pagination = pagination;
  }

  return response;
}

function fail(code, message, details) {
  const error = { code, message };

  if (details) {
    error.details = details;
  }

  return {
    status: 'error',
    error
  };
}

function toApi(row) {
  if (!row) return null;

  return {
    ...row,
    skills: JSON.parse(row.skills),
    applications_open: Boolean(row.applications_open)
  };
}

function createApp(db, options = {}) {
  const app = express();

  // Security settings
  app.disable('x-powered-by');
  app.use(securityHeaders());

  // Request body size limit
  app.use(express.json({ limit: '20kb' }));

  // Serve frontend files
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Application submission route
  app.use(applicationsRouter(db, {
    limit: options.applyLimit
  }));

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // GET all internships with pagination and filters
  app.get('/api/internships', (req, res) => {
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const pageSize = req.query.pageSize === undefined
      ? PAGE_SIZE_DEFAULT
      : Number(req.query.pageSize);

    if (
      !Number.isInteger(page) || page < 1 ||
      !Number.isInteger(pageSize) || pageSize < 1 ||
      pageSize > PAGE_SIZE_MAX
    ) {
      return res.status(400).json(
        fail('VALIDATION_ERROR', 'Invalid page or pageSize')
      );
    }

    const conditions = [];
    const params = [];

    if (req.query.q) {
      conditions.push(
        '(LOWER(title) LIKE ? OR LOWER(domain) LIKE ? OR LOWER(id) LIKE ? OR LOWER(skills) LIKE ?)'
      );

      const q = `%${String(req.query.q).toLowerCase()}%`;
      params.push(q, q, q, q);
    }

    if (req.query.domain) {
      conditions.push('domain = ?');
      params.push(req.query.domain);
    }

    if (req.query.mode) {
      conditions.push('mode = ?');
      params.push(req.query.mode);
    }

    const where = conditions.length
      ? `WHERE ${conditions.join(' AND ')}`
      : '';

    const count = db.prepare(
      `SELECT COUNT(*) AS total FROM internships ${where}`
    ).get(...params).total;

    const rows = db.prepare(
      `SELECT * FROM internships ${where} ORDER BY id ASC LIMIT ? OFFSET ?`
    ).all(...params, pageSize, (page - 1) * pageSize);

    res.json(ok(rows.map(toApi), {
      page,
      pageSize,
      total: count,
      totalPages: Math.ceil(count / pageSize)
    }));
  });

  // GET one internship
  app.get('/api/internships/:id', (req, res) => {
    const row = db.prepare(
      'SELECT * FROM internships WHERE id = ?'
    ).get(req.params.id);

    if (!row) {
      return res.status(404).json(
        fail('NOT_FOUND', 'Internship not found')
      );
    }

    res.json(ok(toApi(row)));
  });

  // CREATE internship
  app.post('/api/internships', (req, res) => {
    const errors = validateInternship(req.body);

    if (errors.length) {
      return res.status(400).json(
        fail('VALIDATION_ERROR', 'Invalid internship data', errors)
      );
    }

    const existing = db.prepare(
      'SELECT id FROM internships WHERE id = ?'
    ).get(req.body.id);

    if (existing) {
      return res.status(409).json(
        fail('CONFLICT', 'Internship ID already exists')
      );
    }

    const placeholders = COLUMNS.map(() => '?').join(', ');

    db.prepare(
      `INSERT INTO internships (${COLUMNS.join(', ')}) VALUES (${placeholders})`
    ).run(...toRow(req.body));

    res.location(`/api/internships/${req.body.id}`);

    const row = db.prepare(
      'SELECT * FROM internships WHERE id = ?'
    ).get(req.body.id);

    return res.status(201).json(ok(toApi(row)));
  });

  // UPDATE internship
  app.patch('/api/internships/:id', (req, res) => {
    const oldRow = db.prepare(
      'SELECT * FROM internships WHERE id = ?'
    ).get(req.params.id);

    if (!oldRow) {
      return res.status(404).json(
        fail('NOT_FOUND', 'Internship not found')
      );
    }

    const errors = validateInternship(req.body, { partial: true });

    if (errors.length) {
      return res.status(400).json(
        fail('VALIDATION_ERROR', 'Invalid internship data', errors)
      );
    }

    const updated = {
      ...toApi(oldRow),
      ...req.body
    };

    const updateColumns = COLUMNS.filter(c => c !== 'id');

    const values = updateColumns.map(c => {
      const value = updated[c];

      if (c === 'skills') return JSON.stringify(value);
      if (c === 'applications_open') return value === false ? 0 : 1;

      return value ?? (
        c === 'summary' || c === 'team' ? '' :
        c === 'organisation' ? 'Tarang Learning Collective' : null
      );
    });

    db.prepare(
      `UPDATE internships SET ${updateColumns.map(c => `${c} = ?`).join(', ')} WHERE id = ?`
    ).run(...values, req.params.id);

    const newRow = db.prepare(
      'SELECT * FROM internships WHERE id = ?'
    ).get(req.params.id);

    res.json(ok(toApi(newRow)));
  });

  // DELETE internship
  app.delete('/api/internships/:id', (req, res) => {
    const result = db.prepare(
      'DELETE FROM internships WHERE id = ?'
    ).run(req.params.id);

    if (result.changes === 0) {
      return res.status(404).json(
        fail('NOT_FOUND', 'Internship not found')
      );
    }

    return res.status(204).end();
  });

  // Unknown routes
  app.use((req, res) => {
    res.status(404).json(
      fail('NOT_FOUND', 'Route not found')
    );
  });

  // Error handling
  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json(
        fail('BAD_JSON', 'Invalid JSON body')
      );
    }

    if (err.status === 413) {
      return res.status(413).json(
        fail('PAYLOAD_TOO_LARGE', 'Request body is too large')
      );
    }

    console.error(err);

    res.status(500).json(
      fail('INTERNAL_ERROR', 'Internal server error')
    );
  });

  return app;
}

module.exports = {
  createApp,
  ok,
  fail,
  toApi,
  PAGE_SIZE_DEFAULT,
  PAGE_SIZE_MAX,
  COLUMNS,
  toRow
};
