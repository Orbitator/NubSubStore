// IndexedDB-Schicht (Local-First).
// Stores:
//   apps     – Katalog (aus data/apps.json + Live-Checks), keyPath trackId
//   userdata – eigene Daten je App: { trackId, override, favorite, addedManually, updatedAt }
//   meta     – Schlüssel/Wert (z. B. catalogGeneratedAt)

const DB_NAME = 'nosubstore'; // interner Name bleibt, damit gespeicherte Merklisten erhalten bleiben
const DB_VERSION = 1;
let dbPromise;

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('apps')) db.createObjectStore('apps', { keyPath: 'trackId' });
      if (!db.objectStoreNames.contains('userdata')) db.createObjectStore('userdata', { keyPath: 'trackId' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbPromise;
}

async function tx(store, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((v) => { out = v; });
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const getAll = (store) => tx(store, 'readonly', (s) => req(s.getAll()));
export const get = (store, key) => tx(store, 'readonly', (s) => req(s.get(key)));
export const put = (store, value, key) => tx(store, 'readwrite', (s) => { s.put(value, key); });
export const del = (store, key) => tx(store, 'readwrite', (s) => { s.delete(key); });
export const clear = (store) => tx(store, 'readwrite', (s) => { s.clear(); });

export function putMany(store, values) {
  return tx(store, 'readwrite', (s) => { for (const v of values) s.put(v); });
}

export const getMeta = (key) => get('meta', key);
export const setMeta = (key, value) => put('meta', value, key);

/** Speichert/aktualisiert Nutzerdaten einer App (Merge). */
export async function updateUserData(trackId, patch) {
  const cur = (await get('userdata', trackId)) || { trackId };
  const next = { ...cur, ...patch, trackId, updatedAt: new Date().toISOString() };
  // Leere Einträge entfernen
  if (!next.override && !next.favorite && !next.addedManually) { await del('userdata', trackId); return null; }
  await put('userdata', next);
  return next;
}

/**
 * Ersetzt den Katalog durch einen neuen Stand, behält aber manuell hinzugefügte Apps,
 * sofern sie nicht ohnehin im neuen Katalog stehen.
 */
export async function replaceCatalog(apps, generatedAt) {
  const user = await getAll('userdata');
  const manualIds = new Set(user.filter((u) => u.addedManually).map((u) => u.trackId));
  const old = await getAll('apps');
  const keep = old.filter((a) => manualIds.has(a.trackId) && !apps.some((n) => n.trackId === a.trackId));
  await clear('apps');
  await putMany('apps', [...apps, ...keep]);
  await setMeta('catalogGeneratedAt', generatedAt);
}

/** Export: eigene Daten + manuell hinzugefügte Apps (bzw. optional alles). */
export async function exportData({ full = false } = {}) {
  const [apps, userdata] = await Promise.all([getAll('apps'), getAll('userdata')]);
  const ids = new Set(userdata.map((u) => u.trackId));
  return {
    format: 'nosubstore-export', // Format-Kennung bleibt kompatibel zu älteren Exporten
    version: 1,
    exportedAt: new Date().toISOString(),
    userdata,
    apps: full ? apps : apps.filter((a) => ids.has(a.trackId)),
  };
}

/** Import (Merge): Apps und Nutzerdaten werden übernommen bzw. überschrieben. */
export async function importData(data) {
  if (!data || data.format !== 'nosubstore-export') throw new Error('Keine gültige NoSubApps-Exportdatei');
  if (Array.isArray(data.apps) && data.apps.length) await putMany('apps', data.apps.filter((a) => a && a.trackId));
  if (Array.isArray(data.userdata)) await putMany('userdata', data.userdata.filter((u) => u && u.trackId));
  return { apps: data.apps?.length || 0, userdata: data.userdata?.length || 0 };
}
