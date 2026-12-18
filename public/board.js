/* Front end wired to the API. Serve it from Express (app.use(express.static('public'))) so the
   page and the API share one origin and no CORS setup is needed. */
'use strict';

const API = '/api/internships';
const els = {
  status: document.getElementById('status'),
  list: document.getElementById('list'),
  more: document.getElementById('more'),
  dialog: document.getElementById('apply'),
  form: document.getElementById('apply-form'),
  formStatus: document.getElementById('form-status'),
};
let page = 1;

async function loadPage(n) {
  els.list.setAttribute('aria-busy', 'true');
  els.status.textContent = 'Loading internships...';
  try {
    const { status, body } = await Net.fetchJson(`${API}?page=${n}&pageSize=10`);
    if (status !== 200) throw new Error(body?.error?.message || `HTTP ${status}`);
    // TODO: render body.data as cards (textContent only); each card gets an Apply button (disabled when closed)
    // TODO: show "Showing X of Y"; show the Load more button only when page < totalPages
    // TODO: when total is 0 show an empty state
    els.status.textContent = '';
    page = n;
  } catch (error) {
    // TODO: show the error with a Retry button that calls loadPage(n) again
    els.status.textContent = 'We could not load internships.';
  } finally {
    els.list.setAttribute('aria-busy', 'false');
  }
}

function showFieldErrors(errors) {
  for (const field of ['name', 'email', 'portfolio_url', 'message']) {
    const p = document.getElementById(`${field}-error`);
    const input = document.getElementById(field);
    p.hidden = !errors[field];
    p.textContent = errors[field] || '';
    input.setAttribute('aria-invalid', errors[field] ? 'true' : 'false');
  }
}

els.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(els.form));
  const check = ApplyRules.validateApplication(data);
  showFieldErrors(check.errors);
  if (!check.ok) {
    // TODO: move focus to the first field with an error
    return;
  }
  // TODO: disable the Send button while sending (no double submits)
  // TODO: POST JSON to `${API}/${data.internship_id}/applications` with Net.fetchJson (init: method, headers, body)
  // TODO: 201 -> success message and close; 400 -> show body.error.details next to the fields;
  //       409 / 429 -> show body.error.message in #form-status; network failure -> "Please try again"
});

document.getElementById('cancel').addEventListener('click', () => els.dialog.close());
els.more.addEventListener('click', () => loadPage(page + 1));
loadPage(1);
