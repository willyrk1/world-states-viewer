// Tiny local preview server: rebuilds index.html on every page load, then serves it.
//   node serve.mjs   ->  http://localhost:8137
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 8137;
createServer((req, res) => {
  const geo = req.url.startsWith('/geo.html');
  if (req.url !== '/' && !req.url.startsWith('/index.html') && !req.url.startsWith('/?') && !geo) { res.writeHead(404).end(); return; }
  try {
    execFileSync(process.execPath, [path.join(here, 'build.mjs')], { cwd: here, stdio: 'pipe' });
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Build failed:\n\n' + (e.stderr?.toString() || e.message));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(readFileSync(path.join(here, geo ? 'geo.html' : 'index.html')));
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
