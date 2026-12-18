
/* Application form rules, shared by the browser and server. */
(function (root) {
  'use strict';

  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function isSafeUrl(text) {
    if (typeof text !== 'string' || !text.trim()) return false;

    try {
      const url = new URL(text.trim());
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function validateApplication(input) {
    const errors = {};
    const data = input && typeof input === 'object' ? input : {};

    const name = typeof data.name === 'string' ? data.name.trim() : '';
    const email = typeof data.email === 'string' ? data.email.trim() : '';
    const portfolio_url = typeof data.portfolio_url === 'string'
      ? data.portfolio_url.trim()
      : '';
    const message = typeof data.message === 'string' ? data.message.trim() : '';

    if (name.length < 2 || name.length > 80) {
      errors.name = 'Name must be between 2 and 80 characters';
    }

    if (email.length > 254 || !EMAIL.test(email)) {
      errors.email = 'Enter a valid email address';
    }

    if (portfolio_url && !isSafeUrl(portfolio_url)) {
      errors.portfolio_url = 'Only valid HTTP or HTTPS URLs are allowed';
    }

    if (message.length > 1000) {
      errors.message = 'Message must not exceed 1000 characters';
    }

    return {
      ok: Object.keys(errors).length === 0,
      errors,
      clean: { name, email, portfolio_url, message }
    };
  }

  const api = { isSafeUrl, validateApplication, EMAIL };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.ApplyRules = api;
  }
})(this);
