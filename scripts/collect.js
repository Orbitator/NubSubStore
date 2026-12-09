#!/usr/bin/env node
// Data-Collector: Discovery (iTunes Search API) → Enrichment (Produktseite, IAPs) → Klassifizierung → data/apps.json
//
// Optionen:
//   --max=N        höchstens N Apps anreichern (Standard: alle gefundenen)
//   --refresh      auch Apps neu prüfen, die in den letzten 7 Tagen geprüft wurden
//   --delay=MS     Pause zwischen Seitenabrufen (Standard 400 ms, ± Jitter)
//   --terms=a,b    Seed-Begriffe überschreiben
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { searchApps, fetchProductPage, buildRecord, sleep } from '../lib/appstore.js';
import { MODEL_LABELS } from '../public/classifier.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'apps.json');
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));
const MAX = args.max ? Number(args.max) : Infinity;
const DELAY = args.delay ? Number(args.delay) : 400;
const FRESH_MS = 7 * 24 * 3600 * 1000;

const seeds = JSON.parse(await fs.readFile(path.join(ROOT, 'scripts', 'seeds.json'), 'utf8'));
const terms = args.terms ? String(args.terms).split(',') : seeds.terms;

let existing = new Map();
try {
  const old = JSON.parse(await fs.readFile(OUT, 'utf8'));
  existing = new Map((old.apps || []).map((a) => [a.trackId, a]));
} catch { /* noch kein Katalog */ }

// 1) Discovery (Ergebnisse je Begriff, danach im Reißverschlussverfahren gemischt,
//    damit auch ein begrenzter Lauf (--max) alle Kategorien abdeckt)
const perTerm = [];
for (const term of terms) {
  try {
    const results = await searchApps(term, { limit: seeds.limitPerTerm || 50 });
    perTerm.push(results);
    console.log(`🔎 ${term.padEnd(26)} ${String(results.length).padStart(3)} Treffer`);
  } catch (e) {
    console.warn(`⚠️  Suche „${term}“ fehlgeschlagen: ${e.message}`);
  }
  await sleep(250);
}
const found = new Map();
for (let k = 0; perTerm.some((r) => k < r.length); k++) {
  for (const r of perTerm) if (r[k] && !found.has(r[k].trackId)) found.set(r[k].trackId, r[k]);
}
console.log(`\n${found.size} eindeutige Apps gefunden.\n`);

async function save(final = false) {
  const apps = [...out.values()].sort((a, b) => b.userRatingCount - a.userRatingCount);
  const stats = apps.reduce((s, a) => ((s[a.pricingModel] = (s[a.pricingModel] || 0) + 1), s), {});
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  const tmp = `${OUT}.tmp`;
  await fs.writeFile(tmp, JSON.stringify({ generatedAt: new Date().toISOString(), country: 'de', count: apps.length, stats, apps }, null, 1));
  await fs.rename(tmp, OUT);
  return { apps, stats };
}

// 2) Enrichment + 3) Klassifizierung
const out = new Map(existing);
let i = 0, fetched = 0, failed = 0;
const total = Math.min(found.size, MAX);
for (const meta of found.values()) {
  if (i >= MAX) break;
  i++;
  const prev = existing.get(meta.trackId);
  if (!args.refresh && prev && prev.pricingModel !== 'UNKNOWN' && Date.now() - Date.parse(prev.lastChecked) < FRESH_MS) {
    // Metadaten aktualisieren, Seiteninfos übernehmen
    out.set(meta.trackId, { ...buildRecord(meta, { parsed: true, iapList: prev.iapList, hasInAppPurchases: prev.hasInAppPurchases }), lastChecked: prev.lastChecked });
    continue;
  }
  let page = null;
  try { page = await fetchProductPage(meta.trackId); fetched++; } catch (e) { failed++; }
  const rec = buildRecord(meta, page);
  out.set(meta.trackId, rec);
  process.stdout.write(`[${String(i).padStart(4)}/${total}] ${rec.pricingModel.padEnd(16)} ${rec.trackName.slice(0, 50)}\n`);
  if (fetched % 25 === 0) await save(); // Zwischenstand sichern (Abbruch-sicher)
  await sleep(DELAY + Math.random() * 150);
}

// 4) Speichern
const { apps, stats } = await save(true);

console.log(`\n✅ ${apps.length} Apps gespeichert in ${path.relative(process.cwd(), OUT)} (${fetched} Seiten geladen, ${failed} Fehler)`);
for (const [k, v] of Object.entries(stats)) console.log(`   ${MODEL_LABELS[k].padEnd(32)} ${v}`);
