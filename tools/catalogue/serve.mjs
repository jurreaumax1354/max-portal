import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { loadCatalogue } from './catalogue.mjs';
import { accessResources } from './access-data.mjs';

const port = Number(process.env.MAX_CATALOGUE_PORT ?? 4178);
const catalogue = loadCatalogue(process.argv[2]);
const files = new Map([
  ['/access', ['text/html; charset=utf-8', readFileSync(new URL('./access.html', import.meta.url))]],
  ['/access.mjs', ['text/javascript; charset=utf-8', readFileSync(new URL('./access.mjs', import.meta.url))]],
  ['/realization.mjs', ['text/javascript; charset=utf-8', readFileSync(new URL('../../portal-os/global-access/realization.mjs', import.meta.url))]],
  ['/access-resources.json', ['application/json; charset=utf-8', JSON.stringify(accessResources(catalogue))]],
  ['/', ['text/html; charset=utf-8', readFileSync(new URL('./index.html', import.meta.url))]],
  ['/explorer.mjs', ['text/javascript; charset=utf-8', readFileSync(new URL('./explorer.mjs', import.meta.url))]],
  ['/explorer.css', ['text/css; charset=utf-8', readFileSync(new URL('./explorer.css', import.meta.url))]],
  ['/catalogue.json', ['application/json; charset=utf-8', JSON.stringify(catalogue)]],
]);

const server = createServer((req, res) => {
  const path = req.url?.split('?')[0];
  const file = files.get(path);
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
  };
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { ...headers, Allow: 'GET, HEAD' }).end();
  } else if (!file) {
    res.writeHead(404, headers).end();
  } else {
    res.writeHead(200, { ...headers, 'Content-Type': file[0] }).end(req.method === 'HEAD' ? undefined : file[1]);
  }
});
server.listen(port, '127.0.0.1', () => console.log(`MAX local catalogue at http://localhost:${server.address().port}/`));
