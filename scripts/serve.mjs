// A tiny static server for the app, so local runs and the browser scripts need nothing but Node.
//   node scripts/serve.mjs [port]           serve the repo at http://localhost:<port>/ (same as python3 -m http.server)
//   import { serve } from './serve.mjs'     the tests and screenshot scripts start one on a free port
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.md': 'text/markdown; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4',
};

// rewrite(path, body) can change a file on its way out (the update test serves a newer sw.js this way).
export async function serve({ root = ROOT, port = 0, host = '127.0.0.1', rewrite } = {}) {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    const file = path.endsWith('/') ? `${path}index.html` : path;
    try {
      let body = await readFile(join(root, file));
      if (rewrite) body = rewrite(file, body) ?? body;
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(port, host, r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((r) => server.close(r)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8770;
  await serve({ port, host: '0.0.0.0' }); // every interface, so a phone on the same Wi-Fi can open it too
  console.log(`Serving on http://localhost:${port}/  (Ctrl+C to stop)`);
}
