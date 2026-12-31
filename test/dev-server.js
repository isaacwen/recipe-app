// Serves the app on this computer with a stand-in for the Google Sheet, filled with made-up recipes.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fakeSheet } from './fake-sheet.js';
import { fixture } from './fixture.js';

const root = path.resolve(import.meta.dirname, '..');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
export async function serve(port = 0, fill = true) {
  const sheet = fakeSheet(), state = { sheet, down: false };
  if (fill) sheet.fill(fixture());
  const server = http.createServer(async (req, res) => {
    if (state.down) return req.socket.destroy();
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (name === '/exec') {
      let body = ''; for await (const c of req) body += c;
      return res.setHeader('Content-Type', 'application/json').end(JSON.stringify(sheet.raw(body)));
    }
    const file = path.join(root, name === '/' ? 'index.html' : name);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
    res.setHeader('Content-Type', types[path.extname(file).slice(1)] ?? 'text/plain').end(fs.readFileSync(file));
  });
  await new Promise((ok) => server.listen(port, 'localhost', ok));
  return Object.assign(state, { server, url: `http://localhost:${server.address().port}/` });
}
if (process.argv[1] === import.meta.filename) {
  const s = await serve(8080);
  console.log(`Open ${s.url}\nSheet address: ${s.url}exec\nPrivate key: ${s.sheet.key}`);
}
