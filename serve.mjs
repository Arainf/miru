// Shows this folder at http://localhost:4600, to look at the page before it is online.  node serve.mjs [port]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = import.meta.dirname;
const PORT = Number(process.argv[2] ?? 4600);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.otf': 'font/otf', '.woff2': 'font/woff2' };
http
  .createServer((req, res) => {
    let name;
    try {
      name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      return res.writeHead(400).end();
    }
    const file = path.join(ROOT, name.endsWith('/') ? `${name}index.html` : name);
    if (!file.startsWith(ROOT + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile())
      return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Content-Length': fs.statSync(file).size, 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, '127.0.0.1', () => console.log(`Miru's page: http://localhost:${PORT}`));
