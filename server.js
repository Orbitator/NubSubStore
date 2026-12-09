#!/usr/bin/env node
// Schlanker HTTP-Server: liefert /public und /data aus und bietet /api/lookup für Live-Checks.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkApp, extractTrackId, searchApps, buildRecord, fetchProductPage, sleep } from './lib/appstore.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

// Kleiner In-Memory-Cache für Live-Checks (1 h)
const cache = new Map();
const CACHE_MS = 3600 * 1000;

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function handleLookup(url, res) {
  const query = (url.searchParams.get('query') || '').trim();
  if (!query) return send(res, 400, { error: 'Parameter „query“ fehlt' });
  const limit = Math.min(Number(url.searchParams.get('limit')) || 5, 10);
  const key = `${query}|${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < CACHE_MS) return send(res, 200, hit.data);

  const id = extractTrackId(query);
  let apps = [];
  if (id) {
    const rec = await checkApp(id);
    if (!rec) return send(res, 404, { error: `Keine App mit ID ${id} im deutschen Store gefunden` });
    apps = [rec];
  } else {
    const results = (await searchApps(query, { limit })).slice(0, limit);
    for (const meta of results) {
      let page = null;
      try { page = await fetchProductPage(meta.trackId); } catch { /* UNKNOWN */ }
      apps.push(buildRecord(meta, page));
      await sleep(250);
    }
  }
  const data = { query, apps };
  cache.set(key, { t: Date.now(), data });
  send(res, 200, data);
}

async function serveStatic(pathname, res) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  const base = rel.startsWith('/data/') ? ROOT : path.join(ROOT, 'public');
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base + path.sep)) return send(res, 403, { error: 'Verboten' });
  try {
    const body = await fs.readFile(file);
    send(res, 200, body, MIME[path.extname(file)] || 'application/octet-stream');
  } catch {
    send(res, 404, { error: 'Nicht gefunden' });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Nur GET' });
    if (url.pathname === '/api/lookup') return await handleLookup(url, res);
    if (url.pathname === '/api/health') return send(res, 200, { ok: true });
    return await serveStatic(url.pathname, res);
  } catch (e) {
    console.error(e);
    send(res, 502, { error: `Abruf fehlgeschlagen: ${e.message}` });
  }
});

server.listen(PORT, () => console.log(`NoSubApps läuft auf http://localhost:${PORT}`));
