// NoSubApps – Frontend-Logik
import * as db from './db.js';
import { MODELS, isSubscriptionTitle, unlockPrice } from './classifier.js';
import { staticLookup, lookupRaw } from './itunes.js';
import { primaryId, secondaryIds, isSubgenreOf, genreName, genrePath } from './genres.js';
import { t, lang, locale, LANGS, setLang, translateDom, modelLabel, modelShort, genreLabel, reasonLabel } from './i18n.js';

const $ = (sel, root = document) => root.querySelector(sel);
const PAGE_SIZE = 60;
const DEFAULT_MODELS = [MODELS.FREE_NO_IAP, MODELS.PAID_ONCE_NO_IAP, MODELS.ONE_TIME_IAP];
const MODEL_ORDER = [MODELS.FREE_NO_IAP, MODELS.PAID_ONCE_NO_IAP, MODELS.ONE_TIME_IAP, MODELS.SUBSCRIPTION, MODELS.UNKNOWN];
const fmtNum = new Intl.NumberFormat(locale);
const fmtCur = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(locale, { dateStyle: 'medium' }) : '–');
const fmtRating = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const state = {
  apps: [],            // Katalog
  user: new Map(),     // trackId → userdata
  filtered: [],
  shown: PAGE_SIZE,
  filters: defaultFilters(),
};

function defaultFilters() {
  return { q: '', models: new Set(DEFAULT_MODELS), genre: '', subgenre: '', platform: '', rating: 0, minCount: 0, maxPrice: '', sort: 'rating', onlyFav: false, minConf: false };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const effectiveModel = (a) => state.user.get(a.trackId)?.override || a.pricingModel;
// Länderneutraler Link: Apple leitet in den Store des Besuchers weiter (bzw. öffnet die App-Store-App)
const storeUrl = (a) => `https://apps.apple.com/app/id${a.trackId}`;
const priceLabel = (a) => (a.price ? a.formattedPrice : t('price.free'));
const isFav = (a) => !!state.user.get(a.trackId)?.favorite;

function indexApp(a) {
  // Preis der einmaligen In-App-Freischaltung; Gesamtpreis = Kaufpreis + Freischaltung
  const u = effectiveModel(a) === MODELS.ONE_TIME_IAP ? unlockPrice(a.iapList) : null;
  a._unlock = u;
  a._total = (a.price || 0) + (u?.price || 0);
  a._search = `${a.trackName} ${a.artistName} ${a.description || ''}`.toLocaleLowerCase('de');
  a._top = primaryId(a);
  a._sub = secondaryIds(a);
  a._release = Date.parse(a.releaseDate) || 0;
  a._updated = Date.parse(a.currentVersionReleaseDate) || 0;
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
    try { catalog = await fetchCatalog(); } catch (e) { info = t('info.offline'); }
    if (catalog && (forceCatalog || !count || catalog.generatedAt !== known)) {
      await db.replaceCatalog(catalog.apps, catalog.generatedAt);
      info = t('info.loaded', { n: fmtNum.format(catalog.apps.length) });
    }
    const gen = catalog?.generatedAt || known;
    if (gen) info = `${info ? `${info} · ` : ''}${t('info.asof', { d: new Date(gen).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) })}`;
  } catch (e) {
    info = t('error', { e: e.message });
  }
  const [apps, user] = await Promise.all([db.getAll('apps'), db.getAll('userdata')]);
  state.user = new Map(user.map((u) => [u.trackId, u]));
  state.apps = apps.map(indexApp);
  $('#catalog-info').textContent = info;
  buildGenreOptions();
  buildSubgenreOptions();
  buildPlatformFilters();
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
      <span class="dot m-${m}"></span>${modelLabel(m)}<span class="n">${fmtNum.format(counts[m] || 0)}</span>
    </label>`).join('');
}

// Plattform-Filter: „optimiert“ = eigene Screenshots (siehe lib/appstore.js detectDevices)
const has = (a, d) => (a.supportedDevices || []).includes(d);
const PLATFORMS = {
  ipad: (a) => has(a, 'iPad'),
  both: (a) => has(a, 'iPhone') && has(a, 'iPad'),
  iphoneOnly: (a) => has(a, 'iPhone') && !has(a, 'iPad'),
  ipadOnly: (a) => has(a, 'iPad') && !has(a, 'iPhone'),
  duo: (a) => has(a, 'iPhone Duo'),
};

function buildPlatformFilters() {
  const f = state.filters;
  const counts = Object.fromEntries(Object.entries(PLATFORMS).map(([k, fn]) => [k, state.apps.filter(fn).length]));
  const row = (v, label, n) => `<label class="check"><input type="radio" name="platform" value="${v}" ${f.platform === v ? 'checked' : ''}> ${esc(label)}${n == null ? '' : `<span class="n">${fmtNum.format(n)}</span>`}</label>`;
  $('#platform-filters').innerHTML = row('', t('f.platform.all'), state.apps.length) +
    Object.keys(PLATFORMS).map((k) => row(k, t(`pf.${k}`), counts[k])).join('');
}

function buildGenreOptions() {
  const genres = [...new Set(state.apps.map((a) => a.primaryGenreName).filter(Boolean))].sort((a, b) => genreLabel(a).localeCompare(genreLabel(b), locale));
  const sel = $('#genre');
  const cur = state.filters.genre;
  sel.innerHTML = `<option value="">${esc(t('f.genre.all'))}</option>` + genres.map((g) => `<option value="${esc(g)}" ${g === cur ? 'selected' : ''}>${esc(genreLabel(g))}</option>`).join('');
}

/** Unterkategorien (echte Apple-Unterkategorien) und Zweitkategorien der gewählten Kategorie. */
function buildSubgenreOptions() {
  const f = state.filters;
  const field = $('#subgenre-field');
  if (!f.genre) { field.hidden = true; f.subgenre = ''; return; }
  const apps = state.apps.filter((a) => a.primaryGenreName === f.genre);
  const top = apps[0]?._top;
  const counts = new Map();
  for (const a of apps) for (const id of a._sub) counts.set(id, (counts.get(id) || 0) + 1);
  const label = (id) => (isSubgenreOf(id, top) ? genreName(id, lang) : genrePath(id, lang));
  const opt = ([id, n]) => `<option value="${id}" ${String(id) === f.subgenre ? 'selected' : ''}>${esc(label(id))} (${fmtNum.format(n)})</option>`;
  const byName = (x, y) => label(x[0]).localeCompare(label(y[0]), locale);
  const subs = [...counts].filter(([id]) => isSubgenreOf(id, top)).sort(byName);
  const also = [...counts].filter(([id]) => !isSubgenreOf(id, top)).sort(byName);
  if (!subs.length && !also.length) { field.hidden = true; f.subgenre = ''; return; }
  $('#subgenre').innerHTML = `<option value="">${esc(t('f.subgenre.all'))}</option>` +
    (subs.length ? `<optgroup label="${esc(t('f.subgenre.sub'))}">${subs.map(opt).join('')}</optgroup>` : '') +
    (also.length ? `<optgroup label="${esc(t('f.subgenre.also'))}">${also.map(opt).join('')}</optgroup>` : '');
  field.hidden = false;
}

function syncFilterControls() {
  const f = state.filters;
  $('#q').value = f.q;
  $('#genre').value = f.genre;
  buildSubgenreOptions();
  buildPlatformFilters();
  $('#rating').value = String(f.rating);
  $('#mincount').value = String(f.minCount);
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
    if (f.subgenre && !a._sub.includes(Number(f.subgenre))) return false;
    if (f.platform && !PLATFORMS[f.platform](a)) return false;
    if (f.rating && (a.averageUserRating || 0) < f.rating) return false;
    if (f.minCount && (a.userRatingCount || 0) < f.minCount) return false;
    if (a._total > maxPrice) return false;
    if (f.onlyFav && !isFav(a)) return false;
    if (f.minConf && !state.user.get(a.trackId)?.override && (a.confidence || 0) < 0.8) return false;
    return terms.every((t) => a._search.includes(t));
  });
  const cmp = {
    rating: (a, b) => (b.averageUserRating - a.averageUserRating) || (b.userRatingCount - a.userRatingCount),
    count: (a, b) => b.userRatingCount - a.userRatingCount,
    price: (a, b) => (a._total - b._total) || (b.userRatingCount - a.userRatingCount),
    name: (a, b) => a.trackName.localeCompare(b.trackName, locale),
    release: (a, b) => b._release - a._release,
    updated: (a, b) => b._updated - a._updated,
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

function badge(a, short = false) {
  const m = effectiveModel(a);
  const over = !!state.user.get(a.trackId)?.override;
  return `<span class="badge m-${m}${over ? ' override' : ''}" title="${esc(modelLabel(m))} – ${over ? t('badge.manual') : t('badge.conf', { p: Math.round((a.confidence || 0) * 100) })}">${esc(short ? modelShort(m) : modelLabel(m))}</span>`;
}

function render() {
  const grid = $('#grid');
  const total = state.filtered.length;
  $('#count').textContent = t('count', { n: fmtNum.format(total), total: fmtNum.format(state.apps.length) });
  updateFilterBadge(total);
  if (!total) {
    grid.innerHTML = `<div class="empty">${state.apps.length ? t('empty.filter') : t('empty.nodata')}</div>`;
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
    el.querySelector('.genre').textContent = `${genreLabel(a.primaryGenreName || '')} · ${(a.supportedDevices || []).join(' / ') || '–'}`;
    el.querySelector('.stats').innerHTML = a.userRatingCount
      ? `<span class="rating">★ ${fmtRating.format(a.averageUserRating)}</span> (${fmtNum.format(a.userRatingCount)})`
      : t('card.noratings');
    el.querySelector('.badge').outerHTML = badge(a, true);
    el.querySelector('.price').textContent = priceLabel(a);
    if (a._unlock) {
      const iap = document.createElement('span');
      iap.className = 'iap-price';
      iap.title = t('iap.unlock.title', { t: a._unlock.title });
      iap.textContent = `+ ${a._unlock.formatted} ${t('iap.suffix')}`;
      el.querySelector('.price').after(iap);
    }
    const fav = el.querySelector('.fav');
    fav.textContent = isFav(a) ? '★' : '☆';
    fav.classList.toggle('on', isFav(a));
    const store = el.querySelector('.store');
    store.href = storeUrl(a);
    frag.append(el);
  }
  grid.replaceChildren(frag);
  $('#btn-more').hidden = state.shown >= total;
  $('#btn-more').textContent = t('more', { n: fmtNum.format(Math.max(0, total - state.shown)) });
}

function openModal(a) {
  const u = state.user.get(a.trackId) || {};
  const m = effectiveModel(a);
  const iaps = a.iapList || [];
  const body = $('#modal-body');
  $('#modal').dataset.id = a.trackId;
  body.innerHTML = `
    <div class="m-head">
      <img src="${esc((a.artworkUrl100 || '').replace('100x100', '200x200'))}" alt="">
      <div>
        <h2>${esc(a.trackName)}</h2>
        <p>${esc(a.artistName)} · ${esc(genreLabel(a.primaryGenreName))}</p>
        <p>${a.userRatingCount ? `<span class="rating">★ ${fmtRating.format(a.averageUserRating)}</span> · ${t('m.ratings', { n: fmtNum.format(a.userRatingCount) })}` : t('card.noratings')} · ${esc(priceLabel(a))}${a._unlock ? ` <span class="iap-price">+ ${esc(a._unlock.formatted)} ${t('iap.suffix')} (${esc(a._unlock.title)})</span>` : ''} · ${esc((a.supportedDevices || []).join(' / '))}</p>
        <p>${badge(a)} ${u.override ? `<span class="muted">${t('m.auto', { m: modelLabel(a.pricingModel) })}</span>` : `<span class="muted">${t('badge.conf', { p: Math.round((a.confidence || 0) * 100) })}</span>`}</p></p>
      </div>
    </div>

    <div class="m-section">
      <h3>${t('m.info')}</h3>
      <dl class="info-grid" id="m-info">${infoRows(a)}</dl>
    </div>

    <div class="m-section" id="m-shots">${shotsHtml(a)}</div>

    <div class="m-section">
      <h3>${t('m.iaps', { n: iaps.length })}</h3>
      ${iaps.length ? `<table class="iap-table">${iaps.map((i) => `
        <tr class="${isSubscriptionTitle(i.title) ? 'sub' : ''}"><td>${esc(i.title)}${isSubscriptionTitle(i.title) ? ` · ${t('m.subsignal')}` : ''}</td><td>${esc(i.price)}</td></tr>`).join('')}</table>`
        : `<p class="muted">${a.hasInAppPurchases === true ? t('m.iap.unlisted') : a.hasInAppPurchases === false ? t('m.iap.none') : t('m.iap.unknown')}</p>`}
      ${a.classificationReasons?.length ? `<ul class="reasons">${a.classificationReasons.map((r) => `<li>${esc(reasonLabel(r))}</li>`).join('')}</ul>` : ''}
      <p class="muted" style="font-size:12px">${t('m.checked', { d: a.lastChecked ? new Date(a.lastChecked).toLocaleString(locale) : '–' })}</p>
    </div>

    <div class="m-section">
      <h3>${t('m.override')}</h3>
      <div class="override-row">
        <select id="ovr">
          <option value="">${esc(t('m.override.auto', { m: modelLabel(a.pricingModel) }))}</option>
          ${MODEL_ORDER.map((k) => `<option value="${k}" ${u.override === k ? 'selected' : ''}>${esc(modelLabel(k))}</option>`).join('')}
        </select>
      </div>
    </div>

    ${a.description ? `<div class="m-section"><div class="shots-head"><h3>${t('m.desc')}</h3>${needsTranslation(a.description) ? `<a class="btn small ghost" target="_blank" rel="noopener" href="${esc(translateUrl(a.description))}">${t('m.translate')}</a>` : ''}</div><div class="desc">${esc(a.description)}</div></div>` : ''}

    <div class="m-actions">
      <button class="btn ${u.favorite ? '' : 'primary'}" id="m-fav">${u.favorite ? t('m.fav.remove') : t('m.fav.add')}</button>
      <a class="btn" href="${esc(storeUrl(a))}" target="_blank" rel="noopener">${t('m.store')}</a>
      <button class="btn" id="m-recheck">${t('m.recheck')}</button>
      ${u.addedManually ? `<button class="btn danger" id="m-remove">${t('m.remove')}</button>` : ''}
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
    e.target.disabled = true; e.target.textContent = t('m.checking');
    try {
      const [fresh] = await liveLookup(String(a.trackId));
      if (fresh) { Object.assign(a, indexApp(fresh)); await db.put('apps', stripIndex(a)); refreshAfterChange(); openModal(a); }
    } catch (err) { e.target.textContent = t('error', { e: err.message }); }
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
  if (!a.releaseDate || !a.currentVersionReleaseDate || a.screenshotUrls === undefined) fillMissingMeta(a);
}

const stripIndex = ({ _search, ...rest }) => rest;

// Screenshot-URLs von Apple enthalten die Größe („…/392x696bb.jpg“) – beliebige Begrenzungsbox möglich
const shotUrl = (u, box) => String(u).replace(/\/[^/]+\.(jpg|jpeg|png|webp)$/i, `/${box}x${box}bb.jpg`);
let shotState = { list: [], i: 0 };

function shotsHtml(a) {
  if (a.screenshotUrls === undefined) return `<h3>${t('m.shots')}</h3><p class="muted">${t('m.shots.loading')}</p>`;
  const sets = [['iPhone', a.screenshotUrls || []], ['iPad', a.ipadScreenshotUrls || []]].filter(([, l]) => l.length);
  if (!sets.length) return `<h3>${t('m.shots')}</h3><p class="muted">${t('m.shots.none')}</p>`;
  const tabs = sets.length > 1
    ? `<div class="shot-tabs" role="tablist">${sets.map(([k], i) => `<button type="button" role="tab" class="shot-tab${i ? '' : ' on'}" data-set="${k}">${k}</button>`).join('')}</div>`
    : `<span class="shot-device">${sets[0][0]}</span>`;
  const strips = sets.map(([k, l], si) => `<div class="shots" data-set="${k}" ${si ? 'hidden' : ''}>${l.map((u, i) =>
    `<button type="button" class="shot" data-set="${k}" data-i="${i}" aria-label="${esc(t('m.shots.open', { n: i + 1 }))}"><img src="${esc(shotUrl(u, 600))}" loading="lazy" alt=""></button>`).join('')}</div>`).join('');
  return `<div class="shots-head"><h3>${t('m.shots')}</h3>${tabs}</div>${strips}`;
}

function openLightbox(list, i) {
  shotState = { list, i };
  showShot();
  $('#lightbox').showModal();
}
function showShot() {
  const { list, i } = shotState;
  $('#lb-img').src = shotUrl(list[i], 1600);
  $('#lb-count').textContent = `${i + 1} / ${list.length}`;
  $('.lb-prev').disabled = i === 0;
  $('.lb-next').disabled = i === list.length - 1;
}
function stepShot(d) {
  const n = shotState.i + d;
  if (n >= 0 && n < shotState.list.length) { shotState.i = n; showShot(); }
}

// Grobe Spracherkennung der Beschreibung (Apple liefert Englisch, wenn der Entwickler keinen deutschen Text hat)
const DE_WORDS = /\b(und|der|die|das|mit|für|nicht|ist|deine?|ihre?|eine?n?|auf|zu|von|werden|kannst|können)\b/gi;
const EN_WORDS = /\b(the|and|with|for|your|you|is|are|to|of|this|that|can|from|will)\b/gi;
function needsTranslation(text) {
  const de = (text.match(DE_WORDS) || []).length;
  const en = (text.match(EN_WORDS) || []).length;
  const textLang = de > en ? 'de' : 'en';
  return textLang !== lang;
}
const translateUrl = (text) => `https://translate.google.com/?sl=auto&tl=${lang}&op=translate&text=${encodeURIComponent(text.slice(0, 4500))}`;

function infoRows(a) {
  const rows = [[t('m.release'), fmtDate(a.releaseDate)], [t('m.lastupdate'), fmtDate(a.currentVersionReleaseDate)]];
  if (a.version) rows.push([t('m.version'), esc(a.version)]);
  return rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('');
}

/** Ergänzt fehlende Datums-/Versionsangaben direkt von der iTunes API und speichert sie lokal. */
async function fillMissingMeta(a) {
  try {
    const m = await lookupRaw(a.trackId);
    if (!m) return;
    Object.assign(a, {
      releaseDate: a.releaseDate || m.releaseDate || null,
      currentVersionReleaseDate: m.currentVersionReleaseDate || a.currentVersionReleaseDate || null,
      version: m.version || a.version || null,
      primaryGenreId: a.primaryGenreId || (m.primaryGenreId ? Number(m.primaryGenreId) : null),
      genreIds: a.genreIds?.length ? a.genreIds : (m.genreIds || []).map(Number),
      screenshotUrls: m.screenshotUrls || [],
      ipadScreenshotUrls: m.ipadScreenshotUrls || [],
    });
    indexApp(a);
    await db.put('apps', stripIndex(a));
    const el = document.getElementById('m-info');
    if (el && $('#modal').open) el.innerHTML = infoRows(a);
    const shots = document.getElementById('m-shots');
    if (shots && $('#modal').open && $('#modal').dataset.id === String(a.trackId)) shots.innerHTML = shotsHtml(a);
  } catch {
    const shots = document.getElementById('m-shots');
    if (shots && a.screenshotUrls === undefined) shots.innerHTML = `<h3>${t('m.shots')}</h3><p class="muted">${t('m.shots.none')}</p>`;
  }
}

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
  status.textContent = t('live.checking', { q });
  try {
    const apps = await liveLookup(q);
    if (!apps.length) throw new Error(t('live.none'));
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
      ? t('live.static')
      : '';
    status.innerHTML = `${esc(t('live.ok', { n: apps.length }))} ` +
      apps.map((a) => `<a href="#" data-open="${a.trackId}">${esc(a.trackName)}</a> <span class="badge m-${a.pricingModel}">${esc(modelLabel(a.pricingModel))}</span>`).join(' · ') + esc(note);
    refreshAfterChange();
    if (apps.length === 1) openModal(state.apps.find((x) => x.trackId === apps[0].trackId));
  } catch (err) {
    status.className = 'status err';
    status.textContent = t('live.fail', { e: err.message });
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
  a.download = `nosubapps-export-${new Date().toISOString().slice(0, 10)}.json`;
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
    status.textContent = t('import.ok', { u: r.userdata, a: r.apps });
    await loadData();
  } catch (err) {
    status.className = 'status err';
    status.textContent = t('import.fail', { e: err.message });
  }
}

async function onReset() {
  if (!confirm(t('reset.confirm'))) return;
  $('#catalog-info').textContent = t('reset.loading');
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
// Mobile: Filter-Panel (Bottom-Sheet), Suchfeld-Platzierung, Menü
// ---------------------------------------------------------------------------

const MOBILE = matchMedia('(max-width: 860px)');

/** Anzahl der vom Standard abweichenden Filter (Suche zählt nicht, sie ist auf dem Handy direkt sichtbar). */
function activeFilterCount() {
  const f = state.filters, d = defaultFilters();
  const sameModels = f.models.size === d.models.size && [...d.models].every((m) => f.models.has(m));
  return [!sameModels, f.genre, f.subgenre, f.platform, f.rating, f.minCount, f.maxPrice !== '', f.sort !== d.sort, f.onlyFav, f.minConf]
    .filter(Boolean).length;
}

function updateFilterBadge(total) {
  const n = activeFilterCount();
  const badgeEl = $('#filter-n');
  badgeEl.hidden = !n;
  badgeEl.textContent = n;
  $('#btn-filters-done').textContent = t('f.show', { n: fmtNum.format(total) });
}

/** Auf dem Handy steht das Suchfeld über der Liste, sonst oben im Filter-Panel. */
function placeSearch() {
  const field = $('#q-field');
  if (MOBILE.matches) $('#q-slot').append(field);
  else $('#filters .sheet-head').after(field);
  if (!MOBILE.matches) closeSheet();
}

function openSheet() {
  $('#filters').classList.add('open');
  $('#sheet-backdrop').hidden = false;
  document.body.classList.add('sheet-open');
  $('#btn-filters').setAttribute('aria-expanded', 'true');
}

function closeSheet() {
  if (!$('#filters').classList.contains('open')) return;
  $('#filters').classList.remove('open');
  $('#sheet-backdrop').hidden = true;
  document.body.classList.remove('sheet-open');
  $('#btn-filters').setAttribute('aria-expanded', 'false');
}

function setMenu(open) {
  $('.topbar').classList.toggle('menu-open', open);
  $('#btn-menu').setAttribute('aria-expanded', String(open));
}

function bindMobile() {
  placeSearch();
  MOBILE.addEventListener('change', () => { placeSearch(); setMenu(false); });
  $('#btn-filters').addEventListener('click', openSheet);
  $('#btn-filters-close').addEventListener('click', closeSheet);
  $('#btn-filters-done').addEventListener('click', () => { closeSheet(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  $('#sheet-backdrop').addEventListener('click', closeSheet);
  $('#btn-menu').addEventListener('click', (e) => { e.stopPropagation(); setMenu(!$('.topbar').classList.contains('menu-open')); });
  // Menü schließt nach einer Aktion bzw. bei Klick daneben
  $('#tools').addEventListener('click', (e) => { if (e.target.closest('button')) setMenu(false); });
  $('#file-import').addEventListener('change', () => setMenu(false));
  document.addEventListener('click', (e) => { if (!e.target.closest('.top-actions')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSheet(); setMenu(false); } });
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

function bindEvents() {
  const f = state.filters;
  let qTimer; // nicht „t“ nennen – t() ist die Übersetzungsfunktion
  $('#q').addEventListener('input', (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { f.q = e.target.value; applyFilters(); }, 80); });
  $('#model-filters').addEventListener('change', (e) => {
    if (e.target.checked) f.models.add(e.target.value); else f.models.delete(e.target.value);
    applyFilters();
  });
  $('#genre').addEventListener('change', (e) => { f.genre = e.target.value; f.subgenre = ''; buildSubgenreOptions(); applyFilters(); });
  $('#subgenre').addEventListener('change', (e) => { f.subgenre = e.target.value; applyFilters(); });
  $('#platform-filters').addEventListener('change', (e) => { f.platform = e.target.value; applyFilters(); });
  $('#rating').addEventListener('change', (e) => { f.rating = Number(e.target.value); applyFilters(); });
  $('#mincount').addEventListener('change', (e) => { f.minCount = Number(e.target.value); applyFilters(); });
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
  $('#modal-body').addEventListener('click', (e) => {
    const tab = e.target.closest('.shot-tab');
    if (tab) {
      $('#modal-body').querySelectorAll('.shot-tab').forEach((b) => b.classList.toggle('on', b === tab));
      $('#modal-body').querySelectorAll('.shots').forEach((s) => { s.hidden = s.dataset.set !== tab.dataset.set; });
      return;
    }
    const shot = e.target.closest('.shot');
    if (!shot) return;
    const app = state.apps.find((a) => a.trackId === Number($('#modal').dataset.id));
    const list = shot.dataset.set === 'iPad' ? app.ipadScreenshotUrls : app.screenshotUrls;
    openLightbox(list, Number(shot.dataset.i));
  });
  const lb = $('#lightbox');
  lb.querySelector('.lb-prev').addEventListener('click', () => stepShot(-1));
  lb.querySelector('.lb-next').addEventListener('click', () => stepShot(1));
  lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });
  lb.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') stepShot(-1);
    if (e.key === 'ArrowRight') stepShot(1);
  });
  let x0 = null;
  lb.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) stepShot(dx < 0 ? 1 : -1);
    x0 = null;
  });
  $('#live-form').addEventListener('submit', onLiveSubmit);
  $('#btn-export').addEventListener('click', onExport);
  $('#file-import').addEventListener('change', onImport);
  $('#btn-reset').addEventListener('click', onReset);
}

function initI18n() {
  translateDom();
  translateDom($('#card-tpl').content);
  $('#rating').innerHTML = [[0, t('f.rating.any')], ...[3, 3.5, 4, 4.5].map((v) => [v, t('f.rating.from', { v: fmtRating.format(v) })])]
    .map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
  $('#mincount').innerHTML = [[0, t('f.mincount.any')], ...[5, 20, 100, 1000, 10000].map((n) => [n, t('f.mincount.from', { n: fmtNum.format(n) })])]
    .map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
  $('#maxprice').innerHTML = [['', t('f.maxprice.any')], ['0', t('f.maxprice.free')],
    ...[2, 5, 10, 20, 50].map((v) => [String(v), t('f.maxprice.upto', { v: fmtCur.format(v) })])]
    .map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
  const sel = $('#lang-select');
  sel.innerHTML = LANGS.map((l) => `<option value="${l}" ${l === lang ? 'selected' : ''}>${l.toUpperCase()}</option>`).join('');
  sel.addEventListener('change', (e) => setLang(e.target.value));
}

initI18n();
initTheme();
bindEvents();
bindMobile();
loadData();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
