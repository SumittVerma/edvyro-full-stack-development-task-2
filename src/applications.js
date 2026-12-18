
'use strict';

const express = require('express');
const { validateApplication } = require('../shared/validate-application');
const { fail, ok } = require('./app-helpers');
const { rateLimit } = require('./security');

function applicationsRouter(
  db,
  { limit = { windowMs: 10 * 60 * 1000, max: 5 } } = {}
) {
  const router = express.Router();

  router.post('/api/internships/:id/applications', rateLimit(limit), (req, res) => {
    const internshipId = req.params.id;

    // 1. Check internship exists
    const internship = db.prepare(
      'SELECT id, applications_open FROM internships WHERE id = ?'
    ).get(internshipId);

    if (!internship) {
      return fail(res, 404, 'NOT_FOUND', 'Internship not found');
    }

    // 2. Check applications are open
    if (internship.applications_open === 0) {
      return fail(res, 409, 'APPLICATIONS_CLOSED', 'Applications are closed');
    }

    // 3. Validate application
    const result = validateApplication(req.body || {});

    if (!result.ok) {
      const details = Object.entries(result.errors).map(([field, message]) => ({
        field,
        message
      }));

      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid application data', details);
    }

    const clean = result.clean;

    try {
      // 4. Save application using parameterized SQL
      const insert = db.prepare(`
        INSERT INTO applications
        (internship_id, applicant_name, applicant_email, portfolio_url, message)
        VALUES (?, ?, ?, ?, ?)
      `);

      const saved = insert.run(
        internshipId,
        clean.name,
        clean.email,
        clean.portfolio_url || null,
        clean.message || ''
      );

      // 5. Fetch saved application
      const application = db.prepare(
        'SELECT id, internship_id, created_at FROM applications WHERE id = ?'
      ).get(saved.lastInsertRowid);

      // 6. Safe logging: no personal information
      console.log(
        `application saved internship=${internshipId} id=${application.id}`
      );

      return ok(res, application, {}, 201);

    } catch (error) {
      if (error.message.includes('UNIQUE')) {
        return fail(
          res,
          409,
          'DUPLICATE_APPLICATION',
          'You have already applied for this internship'
        );
      }

      throw error;
    }
  });

  return router;
}

module.exports = { applicationsRouter };
