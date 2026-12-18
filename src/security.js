
'use strict';

function rateLimit({ windowMs, max, now = Date.now }) {
  const hits = new Map();
  let requests = 0;

  return function limiter(req, res, next) {
    const currentTime = now();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';

    let record = hits.get(ip);

    if (!record || currentTime >= record.resetAt) {
      record = {
        count: 0,
        resetAt: currentTime + windowMs
      };
      hits.set(ip, record);
    }

    record.count += 1;
    requests += 1;

    // Remove expired entries periodically.
    if (requests % 100 === 0) {
      for (const [key, value] of hits) {
        if (currentTime >= value.resetAt) {
          hits.delete(key);
        }
      }
    }

    if (record.count > max) {
      const retryAfter = Math.max(
        1,
        Math.ceil((record.resetAt - currentTime) / 1000)
      );

      res.set('Retry-After', String(retryAfter));

      return res.status(429).json({
        status: 'error',
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many applications. Please try again later.'
        }
      });
    }

    next();
  };
}

function securityHeaders() {
  return function headers(req, res, next) {
    res.set(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    );

    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('X-Frame-Options', 'DENY');
    res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    next();
  };
}

module.exports = { rateLimit, securityHeaders };
