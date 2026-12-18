
/* fetchJson with retry, for the browser (window.Net) and Node tests. */
(function (root) {
  'use strict';

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function fetchJson(url, options = {}) {
    const {
      retries = 2,
      delayMs = 400,
      fetchImpl = fetch,
      init = {}
    } = options;

    let lastError;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await fetchImpl(url, init);

        let body = null;

        try {
          body = await response.json();
        } catch {
          body = null;
        }

        if (response.status >= 500) {
          lastError = new Error(`Server error: ${response.status}`);

          if (attempt < retries) {
            await sleep(delayMs * (2 ** attempt));
            continue;
          }

          throw lastError;
        }

        return {
          status: response.status,
          body
        };

      } catch (error) {
        lastError = error;

        if (attempt >= retries) {
          throw lastError;
        }

        await sleep(delayMs * (2 ** attempt));
      }
    }

    throw lastError;
  }

  const api = { fetchJson, sleep };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.Net = api;
  }
})(this);
