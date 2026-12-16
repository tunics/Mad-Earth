import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 5178);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  const cleanUrl = (req.url || '/').split('?')[0];
  const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
  const distPath = path.join(DIST_DIR, rel);
  const publicPath = path.join(PUBLIC_DIR, rel);

  let filePath = null;
  if (publicPath.startsWith(PUBLIC_DIR) && fs.existsSync(publicPath) && !fs.statSync(publicPath).isDirectory()) {
    filePath = publicPath;
  } else if (distPath.startsWith(DIST_DIR) && fs.existsSync(distPath) && !fs.statSync(distPath).isDirectory()) {
    filePath = distPath;
  }

  if (!filePath) {
    if (
      cleanUrl.startsWith('/audio/') ||
      cleanUrl.startsWith('/music/') ||
      cleanUrl.startsWith('/models/') ||
      cleanUrl.startsWith('/textures/') ||
      cleanUrl.startsWith('/sponsors/') ||
      cleanUrl.startsWith('/assets/')
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`MAD EARTH GRAND PRIX rodando em http://127.0.0.1:${PORT}`);
});
