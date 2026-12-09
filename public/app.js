// NoSubStore – Frontend-Logik
import * as db from './db.js';
import { MODELS, MODEL_LABELS, isSubscriptionTitle, unlockPrice } from './classifier.js';
import { staticLookup } from './itunes.js';

const $ = (sel, root = document) => root.querySelector(sel);
const PAGE_SIZE = 60;
const DEFAULT_MODELS = [MODELS.FREE_NO_IAP, MODELS.PAID_ONCE_NO_IAP, MODELS.ONE_TIME_IAP];
const MODEL_ORDER = [MODELS.FREE_NO_IAP, MODELS.PAID_ONCE_NO_IAP, MODELS.ONE_TIME_IAP, MODELS.SUBSCRIPTION, MODELS.UNKNOWN];
const fmtNum = new Intl.NumberFormat('de-DE');
const fmtRating = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const state = {
  apps: [],            // Katalog
  user: new Map(),     // trackId → userdata
  filtered: [],
  shown: PAGE_SIZE,
  filters: defaultFilters(),
};

function defaultFilters() {
  return { q: '', models: new Set(DEFAULT_MODELS), genre: '', platform: '', rating: 0, maxPrice: '', sort: 'rating', onlyFav: false, minConf: false };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const effectiveModel = (a) => state.user.get(a.trackId)?.override || a.pricingModel;
const isFav = (a) => !!state.user.get(a.trackId)?.favorite;

function indexApp(a) {
  // Preis der einmaligen In-App-Freischaltung; Gesamtpreis = Kaufpreis + Freischaltung
  const u = effectiveModel(a) === MODELS.ONE_TIME_IAP ? unlockPrice(a.iapList) : null;
  a._unlock = u;
  a._total = (a.price || 0) + (u?.price || 0);
  a._search = `${a.trackName} ${a.artistName} ${a.description || ''}`.toLocaleLowerCase('de');
  return a;
}

// ---------------------------------------------------------------------------
// Daten laden
// ---------------------------------------------------------------------------

async function fetchCatalog() {
  const res = await fetch('data/apps.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function loadData({ forceCatalog = false } = {}) {
  let info = '';
  try {
    const known = await db.getMeta('catalogGeneratedAt');
    const count = (await db.getAll('apps')).length;
    let catalog = null;
    try { catalog = await fetchCatalog(); } catch (e) { info = 'Offline – lokale Daten'; }
    if (catalog && (forceCatalog || !count || catalog.generatedAt !== known)) {
      await db.replaceCatalog(catalog.apps, catalog.generatedAt);
      info = `Katalog geladen (${fmtNum.format(catalog.apps.length)} Apps)`;
    }
    const gen = catalog?.generatedAt || known;
    if (gen) info = `${info ? `${info} · ` : ''}Stand ${new Date(gen).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}`;
  } catch (e) {
    info = `Fehler: ${e.message}`;
  }
  const [apps, user] = await Promise.all([db.getAll('apps'), db.getAll('userdata')]);
  state.user = new Map(user.map((u) => [u.trackId, u]));
  state.apps = apps.map(indexApp);
  $('#catalog-info').textContent = info;
  buildGenreOptions();
  buildModelFilters();
  applyFilters();
}

// ---------------------------------------------------------------------------
// Filter-UI
// ---------------------------------------------------------------------------

function buildModelFilters() {
  const counts = {};
  for (const a of state.apps) { const m = effectiveModel(a); counts[m] = (counts[m] || 0) + 1; }
  $('#model-filters').innerHTML = MODEL_ORDER.map((m) => `
    <label class="check">
      <input type="checkbox" value="${m}" ${state.filters.models.has(m) ? 'checked' : ''}>
      <span class="dot m-${m}"></span>${MODEL_LABELS[m]}<span class="n">${fmtNum.format(counts[m] || 0)}</span>
    </label>`).join('');
}

function buildGenreOptions() {
  const genres = [...new Set(state.apps.map((a) => a.primaryGenreName).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  const sel = $('#genre');
  const cur = state.filters.genre;
  sel.innerHTML = '<option value="">Alle Kategorien</option>' + genres.map((g) => `<option ${g === cur ? 'selected' : ''}>${esc(g)}</option>`).join('');
}

function syncFilterControls() {
  const f = state.filters;
  $('#q').value = f.q;
  $('#genre').value = f.genre;
  document.querySelector(`input[name="platform"][value="${f.platform}"]`).checked = true;
  $('#rating').value = f.rating;
  $('#rating-out').textContent = f.rating ? `ab ${fmtRating.format(f.rating)} ★` : 'beliebig';
  $('#maxprice').value = f.maxPrice;
  $('#sort').value = f.sort;
  $('#only-fav').checked = f.onlyFav;
  $('#min-conf').checked = f.minConf;
  buildModelFilters();
}

function applyFilters() {
  const f = state.filters;
  const terms = f.q.toLocaleLowerCase('de').split(/\s+/).filter(Boolean);
  const maxPrice = f.maxPrice === '' ? Infinity : Number(f.maxPrice);
  const list = state.apps.filter((a) => {
    if (!f.models.has(effectiveModel(a))) return false;
    if (f.genre && a.primaryGenreName !== f.genre) return false;
    if (f.platform && !(a.supportedDevices || []).includes(f.platform)) return false;
    if (f.rating && (a.averageUserRating || 0) < f.rating) return false;
    if (a._total > maxPrice) return false;
    if (f.onlyFav && !isFav(a)) return false;
    if (f.minConf && !state.user.get(a.trackId)?.override && (a.confidence || 0) < 0.8) return false;
    return terms.every((t) => a._search.includes(t));
  });
  const cmp = {
    rating: (a, b) => (b.averageUserRating - a.averageUserRating) || (b.userRatingCount - a.userRatingCount),
    count: (a, b) => b.userRatingCount - a.userRatingCount,
    price: (a, b) => (a._total - b._total) || (b.userRatingCount - a.userRatingCount),
    name: (a, b) => a.trackName.localeCompare(b.trackName, 'de'),
  }[f.sort];
  // Bei „Beste Bewertung“ Apps mit sehr wenigen Bewertungen nach hinten
  if (f.sort === 'rating') {
    list.sort((a, b) => ((b.userRatingCount >= 5) - (a.userRatingCount >= 5)) || cmp(a, b));
  } else list.sort(cmp);
  state.filtered = list;
  state.shown = PAGE_SIZE;
  render();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function badge(a) {
  const m = effectiveModel(a);
  const over = !!state.user.get(a.trackId)?.override;
  return `<span class="badge m-${m}${over ? ' override' : ''}" title="${over ? 'Manuell eingestuft' : `Konfidenz ${Math.round((a.confidence || 0) * 100)} %`}">${MODEL_LABELS[m]}</span>`;
}

function render() {
  const grid = $('#grid');
  const total = state.filtered.length;
  $('#count').textContent = `${fmtNum.format(total)} von ${fmtNum.format(state.apps.length)} Apps`;
  if (!total) {
    grid.innerHTML = `<div class="empty">${state.apps.length ? 'Keine Apps für diese Filter.' : 'Noch keine Daten – Katalog mit <code>npm run collect</code> erzeugen.'}</div>`;
    $('#btn-more').hidden = true;
    return;
  }
  const tpl = $('#card-tpl');
  const frag = document.createDocumentFragment();
  for (const a of state.filtered.slice(0, state.shown)) {
    const el = tpl.content.firstElementChild.cloneNode(true);
    el.dataset.id = a.trackId;
    el.querySelector('.icon').src = a.artworkUrl100;
    el.querySelector('.name').textContent = a.trackName;
    el.querySelector('.artist').textContent = a.artistName;
    el.querySelector('.genre').textContent = `${a.primaryGenreName || ''} · ${(a.supportedDevices || []).join(' / ') || '–'}`;
    el.querySelector('.stats').innerHTML = a.userRatingCount
      ? `<span class="rating">★ ${fmtRating.format(a.averageUserRating)}</span> (${fmtNum.format(a.userRatingCount)})`
      : 'Noch keine Bewertungen';
    el.querySelector('.badge').outerHTML = badge(a);
    el.querySelector('.price').textContent = a.formattedPrice;
    if (a._unlock) {
      const iap = document.createElement('span');
      iap.className = 'iap-price';
      iap.title = `In-App-Freischaltung: ${a._unlock.title}`;
      iap.textContent = `+ ${a._unlock.formatted} In-App`;
      el.querySelector('.price').after(iap);
    }
    const fav = el.querySelector('.fav');
    fav.textContent = isFav(a) ? '★' : '☆';
    fav.classList.toggle('on', isFav(a));
    const store = el.querySelector('.store');
    store.href = a.trackViewUrl;
    frag.append(el);
  }
  grid.replaceChildren(frag);
  $('#btn-more').hidden = state.shown >= total;
  $('#btn-more').textContent = `Mehr anzeigen (${fmtNum.format(Math.max(0, total - state.shown))} weitere)`;
}

function openModal(a) {
  const u = state.user.get(a.trackId) || {};
  const m = effectiveModel(a);
  const iaps = a.iapList || [];
  const body = $('#modal-body');
  body.innerHTML = `
    <div class="m-head">
      <img src="${esc((a.artworkUrl100 || '').replace('100x100', '200x200'))}" alt="">
      <div>
        <h2>${esc(a.trackName)}</h2>
        <p>${esc(a.artistName)} · ${esc(a.primaryGenreName)}</p>
        <p>${a.userRatingCount ? `<span class="rating">★ ${fmtRating.format(a.averageUserRating)}</span> · ${fmtNum.format(a.userRatingCount)} Bewertungen` : 'Noch keine Bewertungen'} · ${esc(a.formattedPrice)}${a._unlock ? ` <span class="iap-price">+ ${esc(a._unlock.formatted)} In-App (${esc(a._unlock.title)})</span>` : ''} · ${esc((a.supportedDevices || []).join(' / '))}</p>
        <p>${badge(a)} ${u.override ? `<span class="muted">(automatisch: ${MODEL_LABELS[a.pricingModel]})</span>` : `<span class="muted">Konfidenz ${Math.round((a.confidence || 0) * 100)} %</span>`}</p>
      </div>
    </div>

    <div class="m-section">
      <h3>In-App-Käufe (${iaps.length})</h3>
      ${iaps.length ? `<table class="iap-table">${iaps.map((i) => `
        <tr class="${isSubscriptionTitle(i.title) ? 'sub' : ''}"><td>${esc(i.title)}${isSubscriptionTitle(i.title) ? ' · Abo-Signal' : ''}</td><td>${esc(i.price)}</td></tr>`).join('')}</table>`
        : `<p class="muted">${a.hasInAppPurchases === true ? 'In-App-Käufe vorhanden, aber nicht gelistet.' : a.hasInAppPurchases === false ? 'Keine In-App-Käufe.' : 'Keine Angaben (Seite nicht auswertbar).'}</p>`}
      ${a.classificationReasons?.length ? `<ul class="reasons">${a.classificationReasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
      <p class="muted" style="font-size:12px">Zuletzt geprüft: ${a.lastChecked ? new Date(a.lastChecked).toLocaleString('de-DE') : '–'}. Apple zeigt nur die beliebtesten In-App-Käufe (max. ~10).</p>
    </div>

    <div class="m-section">
      <h3>Einstufung manuell überschreiben</h3>
      <div class="override-row">
        <select id="ovr">
          <option value="">Automatisch (${MODEL_LABELS[a.pricingModel]})</option>
          ${MODEL_ORDER.map((k) => `<option value="${k}" ${u.override === k ? 'selected' : ''}>${MODEL_LABELS[k]}</option>`).join('')}
        </select>
      </div>
    </div>

    ${a.description ? `<div class="m-section"><h3>Beschreibung</h3><div class="desc">${esc(a.description)}</div></div>` : ''}

    <div class="m-actions">
      <button class="btn ${u.favorite ? '' : 'primary'}" id="m-fav">${u.favorite ? '★ Von Merkliste entfernen' : '☆ Auf die Merkliste'}</button>
      <a class="btn" href="${esc(a.trackViewUrl)}" target="_blank" rel="noopener">Im App Store öffnen ↗</a>
      <button class="btn" id="m-recheck">Live neu prüfen</button>
      ${u.addedManually ? '<button class="btn danger" id="m-remove">Aus lokaler DB entfernen</button>' : ''}
    </div>`;

  $('#ovr', body).addEventListener('change', async (e) => {
    await setUser(a.trackId, { override: e.target.value || null });
    openModal(a);
  });
  $('#m-fav', body).addEventListener('click', async () => {
    await setUser(a.trackId, { favorite: !isFav(a) });
    openModal(a);
  });
  $('#m-recheck', body).addEventListener('click', async (e) => {
    e.target.disabled = true; e.target.textContent = 'Prüfe …';
    try {
      const [fresh] = await liveLookup(String(a.trackId));
      if (fresh) { Object.assign(a, indexApp(fresh)); await db.put('apps', stripIndex(a)); refreshAfterChange(); openModal(a); }
    } catch (err) { e.target.textContent = `Fehler: ${err.message}`; }
  });
  $('#m-remove', body)?.addEventListener('click', async () => {
    await db.del('apps', a.trackId);
    await db.del('userdata', a.trackId);
    state.apps = state.apps.filter((x) => x.trackId !== a.trackId);
    state.user.delete(a.trackId);
    $('#modal').close();
    refreshAfterChange();
  });
  if (!$('#modal').open) $('#modal').showModal();
}

const stripIndex = ({ _search, ...rest }) => rest;

async function setUser(trackId, patch) {
  const next = await db.updateUserData(trackId, patch);
  if (next) state.user.set(trackId, next); else state.user.delete(trackId);
  const app = state.apps.find((a) => a.trackId === trackId);
  if (app) indexApp(app); // Freischaltpreis hängt von der (ggf. überschriebenen) Einstufung ab
  refreshAfterChange();
}

function refreshAfterChange() {
  const shown = state.shown;
  buildModelFilters();
  applyFilters();
  state.shown = Math.max(shown, PAGE_SIZE);
  render();
}

// ---------------------------------------------------------------------------
// Live-Check
// ---------------------------------------------------------------------------

let apiAvailable = null; // null = unbekannt, false = statisches Hosting (z. B. GitHub Pages)

async function liveLookup(query) {
  if (apiAvailable !== false) {
    try {
      const res = await fetch(`api/lookup?query=${encodeURIComponent(query)}&limit=5`);
      const isJson = (res.headers.get('content-type') || '').includes('json');
      if (isJson) {
        const data = await res.json().catch(() => ({}));
        if (res.status !== 404 || data.error?.includes('App')) {
          apiAvailable = true;
          if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
          return data.apps || [];
        }
      }
      apiAvailable = false;
    } catch (e) {
      if (apiAvailable) throw e;
      apiAvailable = false;
    }
  }
  // Statische Version: Katalog bevorzugen, sonst Metadaten direkt von der iTunes API
  const m = String(query).match(/id(\d{6,12})\b/) || String(query).trim().match(/^(\d{6,12})$/);
  const id = m ? Number(m[1]) : null;
  if (id) {
    const known = state.apps.find((a) => a.trackId === id && a.pricingModel !== MODELS.UNKNOWN);
    if (known) return [stripIndex(known)];
  }
  const found = await staticLookup(query, id);
  return found.map((r) => {
    const known = state.apps.find((a) => a.trackId === r.trackId && a.pricingModel !== MODELS.UNKNOWN);
    return known ? stripIndex(known) : r;
  });
}

async function onLiveSubmit(e) {
  e.preventDefault();
  const q = $('#live-q').value.trim();
  if (!q) return;
  const status = $('#live-status');
  status.className = 'status';
  status.textContent = `Prüfe „${q}“ live im App Store …`;
  try {
    const apps = await liveLookup(q);
    if (!apps.length) throw new Error('Keine Treffer');
    for (const a of apps) {
      await db.put('apps', a);
      const known = state.apps.find((x) => x.trackId === a.trackId);
      if (known) Object.assign(known, indexApp(a)); else state.apps.push(indexApp(a));
      if (!state.user.get(a.trackId)) {
        const u = await db.updateUserData(a.trackId, { addedManually: true });
        state.user.set(a.trackId, u);
      }
    }
    buildGenreOptions();
    status.className = 'status ok';
    const note = apiAvailable === false && apps.some((a) => a.pricingModel === MODELS.UNKNOWN)
      ? ' – In der Web-Version werden In-App-Käufe neuer Apps erst beim nächsten Katalog-Lauf geprüft; bis dahin kannst du sie im Detail-Dialog selbst einstufen.'
      : '';
    status.innerHTML = `${apps.length} App(s) geprüft und lokal gespeichert: ` +
      apps.map((a) => `<a href="#" data-open="${a.trackId}">${esc(a.trackName)}</a> <span class="badge m-${a.pricingModel}">${MODEL_LABELS[a.pricingModel]}</span>`).join(' · ') + esc(note);
    refreshAfterChange();
    if (apps.length === 1) openModal(state.apps.find((x) => x.trackId === apps[0].trackId));
  } catch (err) {
    status.className = 'status err';
    status.textContent = `Live-Check fehlgeschlagen: ${err.message}`;
  }
}

// ---------------------------------------------------------------------------
// Export / Import / Reset / Theme
// ---------------------------------------------------------------------------

async function onExport() {
  const data = await db.exportData();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `nosubstore-export-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function onImport(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const status = $('#live-status');
  try {
    const r = await db.importData(JSON.parse(await file.text()));
    status.className = 'status ok';
    status.textContent = `Import erfolgreich: ${r.userdata} Einträge (Merkliste/Korrekturen), ${r.apps} Apps.`;
    await loadData();
  } catch (err) {
    status.className = 'status err';
    status.textContent = `Import fehlgeschlagen: ${err.message}`;
  }
}

async function onReset() {
  if (!confirm('Katalog aus data/apps.json neu laden? Merkliste, Korrekturen und manuell hinzugefügte Apps bleiben erhalten.')) return;
  $('#catalog-info').textContent = 'Lade …';
  await loadData({ forceCatalog: true });
}

function initTheme() {
  const saved = localStorage.getItem('theme');
  if (saved) document.documentElement.dataset.theme = saved;
  $('#btn-theme').addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme
      ? document.documentElement.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
  });
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

function bindEvents() {
  const f = state.filters;
  let t;
  $('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { f.q = e.target.value; applyFilters(); }, 80); });
  $('#model-filters').addEventListener('change', (e) => {
    if (e.target.checked) f.models.add(e.target.value); else f.models.delete(e.target.value);
    applyFilters();
  });
  $('#genre').addEventListener('change', (e) => { f.genre = e.target.value; applyFilters(); });
  document.querySelectorAll('input[name="platform"]').forEach((r) => r.addEventListener('change', (e) => { f.platform = e.target.value; applyFilters(); }));
  $('#rating').addEventListener('input', (e) => {
    f.rating = Number(e.target.value);
    $('#rating-out').textContent = f.rating ? `ab ${fmtRating.format(f.rating)} ★` : 'beliebig';
    applyFilters();
  });
  $('#maxprice').addEventListener('change', (e) => { f.maxPrice = e.target.value; applyFilters(); });
  $('#sort').addEventListener('change', (e) => { f.sort = e.target.value; applyFilters(); });
  $('#only-fav').addEventListener('change', (e) => { f.onlyFav = e.target.checked; applyFilters(); });
  $('#min-conf').addEventListener('change', (e) => { f.minConf = e.target.checked; applyFilters(); });
  $('#btn-clear').addEventListener('click', () => { Object.assign(state.filters, defaultFilters()); syncFilterControls(); applyFilters(); });
  $('#btn-more').addEventListener('click', () => { state.shown += PAGE_SIZE; render(); });

  const grid = $('#grid');
  grid.addEventListener('click', async (e) => {
    const card = e.target.closest('.card');
    if (!card) return;
    const app = state.apps.find((a) => a.trackId === Number(card.dataset.id));
    if (e.target.closest('.store')) return; // Link normal öffnen
    if (e.target.closest('.fav')) { e.stopPropagation(); await setUser(app.trackId, { favorite: !isFav(app) }); return; }
    openModal(app);
  });
  grid.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.classList.contains('card')) return;
    openModal(state.apps.find((a) => a.trackId === Number(e.target.dataset.id)));
  });
  $('#live-status').addEventListener('click', (e) => {
    const id = e.target.dataset?.open;
    if (!id) return;
    e.preventDefault();
    openModal(state.apps.find((a) => a.trackId === Number(id)));
  });
  $('#modal').addEventListener('click', (e) => { if (e.target === $('#modal')) $('#modal').close(); });
  $('#live-form').addEventListener('submit', onLiveSubmit);
  $('#btn-export').addEventListener('click', onExport);
  $('#file-import').addEventListener('change', onImport);
  $('#btn-reset').addEventListener('click', onReset);
}

initTheme();
bindEvents();
loadData();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
