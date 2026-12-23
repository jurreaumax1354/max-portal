import { draftBrief } from '/realization.mjs';

const form = document.getElementById('requirement');
const assemble = document.getElementById('assemble');
const status = document.getElementById('access-status');
const draft = document.getElementById('draft');
const download = document.getElementById('draft-download');
let objectUrl;

async function start() {
  const response = await fetch('/access-resources.json');
  if (!response.ok) throw new Error('Unavailable catalogue references.');
  const resources = await response.json();
  status.textContent = 'Ready for local drafting.';
  const clear = () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = undefined;
    draft.hidden = true;
    download.removeAttribute('href');
    document.getElementById('draft-text').textContent = '';
    document.getElementById('draft-digest').textContent = '';
  };
  let revision = 0;
  form.addEventListener('input', () => {
    revision += 1;
    clear();
    status.textContent = 'Ready for local drafting.';
  });
  window.addEventListener('pagehide', () => { revision += 1; clear(); form.reset(); });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const attempt = ++revision;
    clear();
    const values = new FormData(form);
    try {
      const brief = draftBrief({
        scope: values.get('scope'),
        objective: values.get('objective'),
        acceptance: values.get('acceptance'),
        synthetic: values.has('synthetic'),
        consent: values.has('consent'),
      }, resources);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(brief.text));
      if (attempt !== revision) return;
      document.getElementById('draft-text').textContent = brief.text;
      document.getElementById('draft-digest').textContent = 'Draft SHA-256: ' + new Uint8Array(digest).toHex();
      objectUrl = URL.createObjectURL(new Blob([brief.text], { type: 'text/plain;charset=utf-8' }));
      download.href = objectUrl;
      draft.hidden = false;
      status.textContent = 'A local draft is ready for review.';
      document.getElementById('draft-heading').focus();
    } catch (error) {
      if (attempt === revision) status.textContent = error.message;
    }
  });
  assemble.disabled = false;
}

start().catch(() => { status.textContent = 'Catalogue references unavailable. Reload this page to retry.'; });
