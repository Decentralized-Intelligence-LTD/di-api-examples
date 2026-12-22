import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

// Optional .env loader (no external dependencies)
function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}
loadDotEnv(path.join(__dirname, '.env'));
loadDotEnv(path.join(__dirname, '..', '..', '.env'));

const PORT = Number(process.env.PORT || 3080);
const API_BASE = (process.env.DI_API_BASE_URL || 'https://api.di.xyz').replace(/\/+$/, '');
const API_KEY = (process.env.DI_API_KEY || 'di_test_public').trim();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

function readBody(req, maxBytes = 16384) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleAskProxy(req, res) {
  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: { code: 'INVALID_JSON', message: err.message } }));
    return;
  }

  const question = typeof payload.question === 'string' ? payload.question.trim() : '';
  if (!question || question.length > 2000) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: { code: 'INVALID_QUESTION', message: 'question is required (<= 2000 chars)' } }));
    return;
  }

  const idemKey =
    req.headers['idempotency-key'] ||
    (typeof payload.idempotency_key === 'string' && payload.idempotency_key.trim()) ||
    crypto.randomUUID();

  // Abort the upstream DI request immediately if the browser closes the stream
  const ac = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) ac.abort();
  });

  try {
    const upstream = await fetch(`${API_BASE}/v1/ask/runs`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'Idempotency-Key': String(idemKey).slice(0, 128),
      },
      body: JSON.stringify({
        question,
        kol_handles: Array.isArray(payload.kol_handles) ? payload.kol_handles.slice(0, 3) : undefined,
        lang: payload.lang === 'zh' || payload.lang === 'en' ? payload.lang : undefined,
        stream: true,
      }),
      signal: ac.signal,
    });

    if (!upstream.ok || !upstream.body) {
      const errText = await upstream.text();
      res.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') || 'application/json' });
      res.end(errText);
      return;
    }

    // Critical SSE proxy headers: disable proxy/CDN buffering so frames arrive live
    const headers = {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    };
    if (upstream.headers.get('x-di-sandbox')) {
      headers['X-DI-Sandbox'] = upstream.headers.get('x-di-sandbox');
    }
    res.writeHead(200, headers);

    const stream = Readable.fromWeb(upstream.body);
    stream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    stream.pipe(res);
  } catch (err) {
    if (err.name === 'AbortError' || res.writableEnded) return;
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: { code: 'UPSTREAM_ERROR', message: err.message } }));
  }
}

async function handleKolsProxy(reqUrl, res) {
  const track = reqUrl.searchParams.get('track');
  const qs = track ? `?track=${encodeURIComponent(track)}` : '';
  try {
    const upstream = await fetch(`${API_BASE}/v1/ask/kols${qs}`);
    const body = await upstream.text();
    res.writeHead(upstream.status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    });
    res.end(body);
  } catch (err) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: { code: 'UPSTREAM_ERROR', message: err.message } }));
  }
}

function serveStatic(pathname, res) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const abs = path.resolve(PUBLIC_DIR, rel);
  if (!abs.startsWith(PUBLIC_DIR) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(abs);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(abs).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'POST' && url.pathname === '/api/ask-di') {
    return handleAskProxy(req, res);
  }
  if (req.method === 'GET' && url.pathname === '/api/kols') {
    return handleKolsProxy(url, res);
  }
  if (req.method === 'GET' && url.pathname === '/api/mode') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ sandbox: API_KEY === 'di_test_public', api_base: API_BASE }));
    return;
  }
  if (req.method === 'GET') {
    return serveStatic(url.pathname, res);
  }
  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method Not Allowed');
});

server.listen(PORT, () => {
  const mode = API_KEY === 'di_test_public' ? 'SANDBOX (di_test_public)' : 'LIVE (custom API key)';
  console.log(`Ask DI reference server listening on http://localhost:${PORT} [${mode} -> ${API_BASE}]`);
});
