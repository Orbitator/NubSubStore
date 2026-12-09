// Zugriff auf iTunes Search/Lookup API und Parser für App-Store-Produktseiten (apps.apple.com).
import * as cheerio from 'cheerio';
import { classify } from '../public/classifier.js';

export const COUNTRY = 'de';
export const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch mit Timeout und Retry (exponentielles Backoff, respektiert 429/5xx). */
export async function fetchWithRetry(url, { retries = 3, timeout = 15000, headers = {} } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        redirect: 'follow',
        headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.6', ...headers },
      });
      if (res.status === 404) return res; // nicht wiederholen
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (e) {
      lastErr = e;
      if (attempt < retries) await sleep(800 * 2 ** attempt + Math.random() * 400);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

/** iTunes Search API (Software, Store DE). */
export async function searchApps(term, { limit = 50, entity = 'software' } = {}) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${COUNTRY}&entity=${entity}&limit=${limit}&lang=de_de`;
  const res = await fetchWithRetry(url);
  if (!res.ok) throw new Error(`Search ${term}: HTTP ${res.status}`);
  const json = await res.json();
  return (json.results || []).filter((r) => r.wrapperType === 'software' || r.kind === 'software');
}

/** iTunes Lookup API für eine trackId. */
export async function lookupApp(trackId) {
  const res = await fetchWithRetry(`https://itunes.apple.com/lookup?id=${trackId}&country=${COUNTRY}&lang=de_de`);
  if (!res.ok) return null;
  const json = await res.json();
  return (json.results || [])[0] || null;
}

/** Erkennt iPhone/iPad aus `supportedDevices` der Search API. */
export function detectDevices(supportedDevices = [], meta = {}) {
  // Apple listet iPhone-Apps auch als iPad-kompatibel (Kompatibilitätsmodus). Aussagekräftig ist,
  // ob die App eigene Screenshots für das Gerät hat, also dafür optimiert ist.
  const set = new Set();
  const hasShots = meta.screenshotUrls?.length || meta.ipadScreenshotUrls?.length;
  if (hasShots) {
    if (meta.screenshotUrls?.length) set.add('iPhone');
    if (meta.ipadScreenshotUrls?.length) set.add('iPad');
  } else {
    for (const d of supportedDevices) {
      if (/^iPhone/i.test(d)) set.add('iPhone');
      if (/^iPad/i.test(d)) set.add('iPad');
    }
  }
  // faltbares iPhone: eigene Geräteklasse in supportedDevices
  if (set.has('iPhone') && supportedDevices.some((d) => /^iPhoneDuo/i.test(d))) set.add('iPhone Duo');
  if (meta.kind === 'mac-software') set.add('Mac');
  return [...set];
}

/** Extrahiert eine App-Store-trackId aus Link oder Text, z. B. „…/app/foo/id123456789“. */
export function extractTrackId(input = '') {
  const m = String(input).match(/id(\d{6,12})\b/) || String(input).trim().match(/^(\d{6,12})$/);
  return m ? Number(m[1]) : null;
}

// ---------------------------------------------------------------------------
// Parser der Produktseite
// ---------------------------------------------------------------------------

const IAP_TITLE_RE = /^(In-App-Käufe|In-App Purchases)$/i;

function findAll(node, pred, out = [], depth = 0) {
  if (!node || typeof node !== 'object' || depth > 60) return out;
  if (pred(node)) out.push(node);
  for (const v of Array.isArray(node) ? node : Object.values(node)) findAll(v, pred, out, depth + 1);
  return out;
}

function cleanPrice(s) {
  return String(s ?? '').replace(/ /g, ' ').trim();
}

function dedupeIaps(list) {
  const seen = new Set();
  return list.filter((i) => {
    const k = `${i.title}|${i.price}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Parst das HTML einer Produktseite.
 * @returns {{parsed:boolean, hasInAppPurchases:boolean|null, iapList:Array<{title,price}>|null, description:string|null, source:string}}
 */
export function parseProductPage(html) {
  const $ = cheerio.load(html);
  const result = { parsed: false, hasInAppPurchases: null, iapList: null, description: null, source: 'none' };

  // 1) JSON-LD: Beschreibung & Basisdaten
  const ld = $('script[type="application/ld+json"]#software-application').first().text() ||
    $('script[type="application/ld+json"]').filter((_, el) => /SoftwareApplication/.test($(el).text())).first().text();
  if (ld) {
    try { result.description = JSON.parse(ld).description || null; } catch { /* ignorieren */ }
  }

  // 2) Eingebettete Serverdaten (aktuelles Markup, Stand 2025/2026)
  const raw = $('script#serialized-server-data').first().text();
  if (raw) {
    try {
      const data = JSON.parse(raw);
      const page = data?.data?.[0]?.data ?? data;
      // Nur die Hauptapp betrachten – Lockups ähnlicher Apps enthalten ebenfalls hasInAppPurchases!
      const flag = page?.titleOfferDisplayProperties?.hasInAppPurchases ?? page?.lockup?.offerDisplayProperties?.hasInAppPurchases;
      if (typeof flag === 'boolean') result.hasInAppPurchases = flag;

      const scope = page?.shelfMapping?.information ?? page?.shelfMapping ?? page;
      const annotations = findAll(scope, (n) => n.$kind === 'Annotation' && IAP_TITLE_RE.test(String(n.title || '').trim()));
      const items = [];
      for (const a of annotations) {
        for (const it of a.items || []) {
          if (it?.$kind === 'textPair' && it.leadingText) items.push({ title: String(it.leadingText).trim(), price: cleanPrice(it.trailingText) });
          else if (it?.$kind === 'text' && it.text) items.push({ title: String(it.text).trim(), price: '' });
        }
        if (/^(Ja|Yes)$/i.test(a.summary || '')) result.hasInAppPurchases ??= true;
        if (/^(Nein|No)$/i.test(a.summary || '')) result.hasInAppPurchases ??= false;
      }
      result.iapList = dedupeIaps(items);
      if (result.hasInAppPurchases === null) result.hasInAppPurchases = items.length > 0 ? true : annotations.length ? null : false;
      result.parsed = true;
      result.source = 'serialized-server-data';
      if (!result.description) {
        const desc = findAll(page?.shelfMapping?.description ?? {}, (n) => typeof n.text === 'string' && n.text.length > 40)[0];
        if (desc) result.description = desc.text;
      }
      return result;
    } catch { /* weiter mit DOM-Fallback */ }
  }

  // 3) DOM-Fallback (älteres Markup): Sektion „In-App-Käufe“
  const items = [];
  $('dt, h2, h3, .information-list__item__term').each((_, el) => {
    if (!/In-App-Käufe|In-App Purchases/i.test($(el).text())) return;
    const box = $(el).closest('div, section, dl');
    box.find('li').each((__, li) => {
      const title = $(li).find('.truncate-single-line, span').first().text().trim() || $(li).text().trim();
      const price = $(li).find('.list-with-numbers__item__price, .price').first().text().trim();
      if (title) items.push({ title: title.replace(price, '').trim(), price: cleanPrice(price) });
    });
  });
  if (items.length || $('body').text().length > 2000) {
    result.parsed = true;
    result.iapList = dedupeIaps(items);
    result.hasInAppPurchases = items.length > 0 ? true : /In-App-Käufe|In-App Purchases/i.test($('body').text()) ? null : false;
    result.source = 'dom';
  }
  return result;
}

/** Lädt die Produktseite einer App und parst sie. */
export async function fetchProductPage(trackId) {
  const url = `https://apps.apple.com/${COUNTRY}/app/id${trackId}`;
  const res = await fetchWithRetry(url, { headers: { Accept: 'text/html,application/xhtml+xml' } });
  if (!res.ok) return { parsed: false, hasInAppPurchases: null, iapList: null, description: null, source: `http-${res.status}` };
  return parseProductPage(await res.text());
}

/** Baut den gespeicherten Datensatz aus Search-API-Treffer + Seiteninfo. */
export function buildRecord(meta, page) {
  const cls = classify({
    price: meta.price,
    iapList: page?.iapList ?? null,
    hasInAppPurchases: page?.hasInAppPurchases ?? null,
    parsed: !!page?.parsed,
  });
  const desc = meta.description || page?.description || '';
  return {
    trackId: meta.trackId,
    trackName: meta.trackName,
    artistName: meta.artistName,
    primaryGenreName: meta.primaryGenreName,
    genres: meta.genres || [],
    primaryGenreId: meta.primaryGenreId ? Number(meta.primaryGenreId) : null,
    genreIds: (meta.genreIds || []).map(Number),
    price: meta.price ?? 0,
    formattedPrice: meta.formattedPrice || (meta.price ? `${meta.price} €` : 'Gratis'),
    currency: meta.currency || 'EUR',
    averageUserRating: Math.round((meta.averageUserRating || 0) * 100) / 100,
    userRatingCount: meta.userRatingCount || 0,
    artworkUrl100: meta.artworkUrl100 || meta.artworkUrl60 || '',
    trackViewUrl: (meta.trackViewUrl || `https://apps.apple.com/de/app/id${meta.trackId}`).replace(/\?uo=\d+$/, ''),
    supportedDevices: detectDevices(meta.supportedDevices, meta),
    releaseDate: meta.releaseDate || null,
    currentVersionReleaseDate: meta.currentVersionReleaseDate || null,
    version: meta.version || null,
    description: desc.length > 1500 ? `${desc.slice(0, 1500)}…` : desc,
    hasInAppPurchases: page?.hasInAppPurchases ?? null,
    iapList: page?.iapList ?? [],
    pricingModel: cls.pricingModel,
    confidence: cls.confidence,
    classificationReasons: cls.reasons,
    lastChecked: new Date().toISOString(),
  };
}

/** Kompletter Live-Check einer App (Lookup + Produktseite + Klassifizierung). */
export async function checkApp(trackId, meta = null) {
  const m = meta || (await lookupApp(trackId));
  if (!m) return null;
  let page;
  try { page = await fetchProductPage(m.trackId); } catch { page = null; }
  return buildRecord(m, page);
}
