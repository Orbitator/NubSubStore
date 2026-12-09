// Fallback für statisches Hosting (GitHub Pages): Ohne Server können die App-Store-Produktseiten
// (In-App-Käufe) nicht gelesen werden (CORS). Metadaten kommen per JSONP direkt von der iTunes API;
// die Einstufung bleibt „Unbekannt“, bis die App beim nächsten Katalog-Lauf geprüft wird.
import { MODELS } from './classifier.js';

function jsonp(url, timeout = 12000) {
  return new Promise((resolve, reject) => {
    const cb = `__itunes_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const s = document.createElement('script');
    const timer = setTimeout(() => done(new Error('Zeitüberschreitung')), timeout);
    function done(err, data) {
      clearTimeout(timer);
      delete window[cb];
      s.remove();
      err ? reject(err) : resolve(data);
    }
    window[cb] = (data) => done(null, data);
    s.onerror = () => done(new Error('iTunes API nicht erreichbar'));
    s.src = `${url}&callback=${cb}`;
    document.head.append(s);
  });
}

function devices(m) {
  // wie lib/appstore.js: optimiert = eigene Screenshots für das Gerät
  const sd = m.supportedDevices || [];
  const set = new Set();
  if (m.screenshotUrls?.length || m.ipadScreenshotUrls?.length) {
    if (m.screenshotUrls?.length) set.add('iPhone');
    if (m.ipadScreenshotUrls?.length) set.add('iPad');
  } else {
    for (const d of sd) {
      if (/^iPhone/i.test(d)) set.add('iPhone');
      if (/^iPad/i.test(d)) set.add('iPad');
    }
  }
  if (set.has('iPhone') && sd.some((d) => /^iPhoneDuo/i.test(d))) set.add('iPhone Duo');
  if (m.kind === 'mac-software') set.add('Mac');
  return [...set];
}

function toRecord(m) {
  return {
    trackId: m.trackId,
    trackName: m.trackName,
    artistName: m.artistName,
    primaryGenreName: m.primaryGenreName,
    genres: m.genres || [],
    primaryGenreId: m.primaryGenreId ? Number(m.primaryGenreId) : null,
    genreIds: (m.genreIds || []).map(Number),
    price: m.price ?? 0,
    formattedPrice: m.formattedPrice || 'Gratis',
    currency: m.currency || 'EUR',
    averageUserRating: Math.round((m.averageUserRating || 0) * 100) / 100,
    userRatingCount: m.userRatingCount || 0,
    artworkUrl100: m.artworkUrl100 || '',
    trackViewUrl: (m.trackViewUrl || `https://apps.apple.com/de/app/id${m.trackId}`).replace(/\?uo=\d+$/, ''),
    supportedDevices: devices(m),
    releaseDate: m.releaseDate || null,
    currentVersionReleaseDate: m.currentVersionReleaseDate || null,
    version: m.version || null,
    description: (m.description || '').slice(0, 1500),
    hasInAppPurchases: null,
    iapList: [],
    pricingModel: MODELS.UNKNOWN,
    confidence: 0,
    classificationReasons: ['Web-Version: In-App-Käufe können nur beim Katalog-Lauf geprüft werden'],
    lastChecked: new Date().toISOString(),
  };
}

/** Rohdaten einer App von der iTunes Lookup API (für fehlende Felder wie Datum/Version). */
export async function lookupRaw(trackId) {
  const data = await jsonp(`https://itunes.apple.com/lookup?id=${trackId}&country=de&lang=de_de`);
  return (data.results || [])[0] || null;
}

export async function staticLookup(query, trackId, limit = 5) {
  const url = trackId
    ? `https://itunes.apple.com/lookup?id=${trackId}&country=de&lang=de_de`
    : `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=de&entity=software&lang=de_de&limit=${limit}`;
  const data = await jsonp(url);
  return (data.results || []).filter((r) => r.trackId).map(toRecord);
}
