/**
 * Mad Earth — Plugin Vite de Publicação Local para o Laboratório WebGL Pixel
 *
 * - Ativo apenas em `vite dev` (`apply: 'serve'`), restrito a localhost com header `x-pixel-lab: project`.
 * - Serve `game/public/portraits-pixel/*` direto do disco (`no-store`) para refletir edições na hora.
 * - Recebe alterações de `catalog.json` + novos packs RGB (PNG ou WebP base64):
 *   - Converte automaticamente PNG lossless -> WebP lossless (via Python Pillow quando disponível;
 *     caso contrário salva o PNG lossless diretamente, preservando 100% bit-a-bit!).
 *   - Gravação atômica (tmp + rename) com validação rigorosa de caminhos e IDs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const VALID_GROUPS = new Set(['faces', 'ears', 'necks', 'suits', 'eyes', 'brows', 'noses', 'mouths', 'hair']);
const VALID_ID = /^[a-z0-9_]{1,64}$/;
const SAFE_ASSET_PATH = /^assets\/[a-z0-9_/-]+\.(webp|png)$/;

function fail(msg) {
  throw new Error(msg);
}

function atomicWrite(file, buf) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tmp, buf, { flag: 'wx' });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * Converte buffer PNG lossless -> WebP lossless RGB (Alpha=255) via Python Pillow, se disponível.
 * Se Python/Pillow não estiver disponível, retorna null (caller usa o PNG lossless diretamente).
 */
let pillowChecked = null;
function tryPngToLosslessWebp(pngBuf) {
  if (pillowChecked === false) return null;
  const py = spawnSync(
    'python',
    [
      '-c',
      'import sys,io; from PIL import Image; im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGBA"); out=io.BytesIO(); im.save(out,"WEBP",lossless=True,method=4); sys.stdout.buffer.write(out.getvalue())',
    ],
    { input: pngBuf, maxBuffer: 24 * 1024 * 1024 }
  );
  if (py.status === 0 && py.stdout && py.stdout.length > 16 && py.stdout.subarray(0, 4).toString('ascii') === 'RIFF') {
    pillowChecked = true;
    return py.stdout;
  }
  pillowChecked = false;
  return null;
}

export function pixelLabPublisher() {
  return {
    name: 'mad-earth-pixel-lab-publish',
    apply: 'serve',
    configureServer(server) {
      const pixelRoot = path.join(server.config.root, 'public', 'portraits-pixel');
      const catalogFile = path.join(pixelRoot, 'catalog.json');

      function readCatalog() {
        return JSON.parse(fs.readFileSync(catalogFile, 'utf8'));
      }

      // 1. Serve /portraits-pixel/* direto do disco com no-store (evita cache obsoleto do Vite)
      server.middlewares.use('/portraits-pixel', (req, res, next) => {
        if (!['GET', 'HEAD'].includes(req.method)) return next();
        let rel;
        try {
          rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
        } catch {
          return next();
        }
        if (!rel || rel.includes('..') || rel.includes('\\')) return next();
        const full = path.resolve(pixelRoot, rel);
        if (!full.startsWith(path.resolve(pixelRoot))) return next();
        if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return next();

        const ext = path.extname(full).toLowerCase();
        const mime = {
          '.json': 'application/json; charset=utf-8',
          '.webp': 'image/webp',
          '.png': 'image/png',
          '.js': 'text/javascript; charset=utf-8',
        }[ext];
        if (!mime) return next();

        const data = fs.readFileSync(full);
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Length', data.length);
        res.setHeader('Cache-Control', 'no-store');
        res.end(req.method === 'HEAD' ? undefined : data);
      });

      // 2. API local do Lab Pixel: /__pixel/status e /__pixel/save
      server.middlewares.use('/__pixel', async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');

        const remote = req.socket.remoteAddress || '';
        const host = req.headers.host || '';
        const isLocal =
          ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote) &&
          /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

        if (!isLocal) {
          res.statusCode = 403;
          res.end(JSON.stringify({ error: 'Publicação restrita ao Vite local.' }));
          return;
        }

        const route = (req.url || '').split('?')[0];

        if (req.method === 'GET' && route === '/status') {
          res.end(JSON.stringify({ online: true, root: 'game/public/portraits-pixel' }));
          return;
        }

        if (req.method !== 'POST' || route !== '/save' || req.headers['x-pixel-lab'] !== 'project') {
          res.statusCode = 403;
          res.end(JSON.stringify({ error: 'Requisição não autorizada.' }));
          return;
        }

        try {
          let raw = '';
          req.setEncoding('utf8');
          for await (const chunk of req) {
            raw += chunk;
            if (raw.length > 48 * 1024 * 1024) fail('Pacote excede 48 MB.');
          }
          const payload = JSON.parse(raw);
          const catalog = readCatalog();

          if (payload.action === 'upsert_item') {
            const { group, item, files = {} } = payload;
            if (!VALID_GROUPS.has(group)) fail('Grupo inválido: ' + group);
            if (!item || !VALID_ID.test(item.id)) fail('ID inválido (use a-z, 0-9 e _).');
            if (group === 'hair' && item.id === 'bald') fail('ID bald é reservado.');

            // Grava novos packs no disco (convertendo PNG lossless -> WebP lossless se possível)
            const pathRemap = new Map();
            for (const [relPath, b64] of Object.entries(files)) {
              if (!SAFE_ASSET_PATH.test(relPath) || typeof b64 !== 'string') {
                fail('Caminho ou arquivo de asset inválido: ' + relPath);
              }
              let buf = Buffer.from(b64, 'base64');
              let finalRel = relPath;

              // Se recebeu PNG (magic 89 50 4E 47) e destino quer .webp, converte para WebP lossless!
              const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
              if (isPng && finalRel.endsWith('.webp')) {
                const webpBuf = tryPngToLosslessWebp(buf);
                if (webpBuf) {
                  buf = webpBuf;
                } else {
                  finalRel = finalRel.replace(/\.webp$/, '.png');
                  pathRemap.set(relPath, finalRel);
                }
              }

              const outFull = path.resolve(pixelRoot, finalRel);
              if (!outFull.startsWith(path.resolve(pixelRoot))) fail('Caminho fora de portraits-pixel.');
              atomicWrite(outFull, buf);
              pathRemap.set(relPath, { f: finalRel, bytes: buf.length });
            }

            // Atualiza caminhos/tamanhos reais nos packs do item
            const patchPacks = (packs) => {
              if (!Array.isArray(packs)) return;
              for (const pk of packs) {
                const info = pathRemap.get(pk.f);
                if (info) {
                  pk.f = info.f;
                  pk.bytes = info.bytes;
                }
              }
            };
            patchPacks(item.packs);
            patchPacks(item.left?.packs);
            patchPacks(item.right?.packs);
            for (const piece of item.pieces || []) patchPacks(piece.packs);
            for (const pose of Object.values(item.poses || {})) {
              patchPacks(pose.packs);
              patchPacks(pose.left?.packs);
              patchPacks(pose.right?.packs);
            }

            const list = catalog[group] || [];
            const idx = list.findIndex((x) => x.id === item.id);
            if (idx >= 0) list[idx] = item;
            else list.push(item);
            catalog[group] = list;

            atomicWrite(catalogFile, Buffer.from(JSON.stringify(catalog, null, 2) + '\n', 'utf8'));
            res.end(JSON.stringify({ ok: true, item, catalog }));
            return;
          }

          if (payload.action === 'delete_item') {
            const { group, id } = payload;
            if (!VALID_GROUPS.has(group) || !VALID_ID.test(id)) fail('Grupo ou ID inválido.');
            if (group === 'hair' && id === 'bald') fail('Não é possível excluir a opção Sem cabelo.');
            const list = catalog[group] || [];
            const target = list.find((x) => x.id === id);
            if (!target) fail('Peça não encontrada no catálogo.');

            const nextList = list.filter((x) => x.id !== id);
            if (group !== 'hair') {
              for (const g of ['M', 'F']) {
                if (target.gender === g && !nextList.some((x) => x.gender === g)) {
                  fail(`Mantenha pelo menos uma peça ${g} publicada nesta categoria.`);
                }
              }
            }
            catalog[group] = nextList;
            atomicWrite(catalogFile, Buffer.from(JSON.stringify(catalog, null, 2) + '\n', 'utf8'));
            res.end(JSON.stringify({ ok: true, catalog }));
            return;
          }

          fail('Ação desconhecida.');
        } catch (err) {
          res.statusCode = 409;
          res.end(JSON.stringify({ error: err.message || 'Falha ao salvar no projeto.' }));
        }
      });
    },
  };
}
