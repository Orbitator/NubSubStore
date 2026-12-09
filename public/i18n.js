// Mehrsprachigkeit: erkennt die Browsersprache und übersetzt Oberfläche, Kategorien und Begriffe.
// Weitere Sprachen: einfach ein Wörterbuch in DICT ergänzen.

const DICT = {
  de: {
    'meta.title': 'NoSubApps – iOS-Apps ohne Abo',
    tagline: 'iPhone- & iPad-Apps ohne Abomodell · Preise aus dem deutschen App Store',
    'btn.export': 'Export', 'btn.export.title': 'Eigene Datenbank als JSON exportieren',
    'btn.import': 'Import', 'btn.import.title': 'JSON-Export importieren',
    'btn.donate.hint': 'Dir gefällt diese Applikation?',
    menu: 'Menü', 'live.btn.short': 'Prüfen', 'f.title': 'Filter', 'f.show': '{n} Apps anzeigen',
    'btn.donate': 'Spenden', 'btn.donate.title': 'Unterstütze mich und meine Projekte – vielen Dank!',
    'btn.reset': 'Katalog aktualisieren', 'btn.reset.title': 'Katalog neu laden',
    'btn.theme.title': 'Hell/Dunkel umschalten',
    'f.search': 'Suche', 'f.search.ph': 'App, Entwickler, Beschreibung …',
    'f.model': 'Preismodell', 'f.genre': 'Kategorie', 'f.genre.all': 'Alle Kategorien',
    'f.subgenre': 'Unterkategorie', 'f.subgenre.all': 'Alle Unterkategorien', 'f.subgenre.sub': 'Unterkategorien', 'f.subgenre.also': 'Auch gelistet unter',
    'f.platform': 'Plattform', 'f.platform.all': 'Alle',
    'f.rating': 'Mindestbewertung', 'f.rating.any': 'Beliebig', 'f.rating.from': 'ab {v} ★',
    'f.mincount': 'Mindestanzahl Bewertungen', 'f.mincount.any': 'Beliebig', 'f.mincount.from': 'mind. {n} Bewertungen',
    'f.platform.hint': 'Optimiert = App hat eigene Screenshots für das Gerät.', 'pf.ipad': 'iPad-optimiert', 'pf.both': 'iPhone & iPad', 'pf.iphoneOnly': 'Nur iPhone', 'pf.ipadOnly': 'Nur iPad', 'pf.duo': 'iPhone Duo', 'm.translate': 'Beschreibung übersetzen ↗',
    'f.maxprice': 'Maximalpreis (inkl. Freischaltung)', 'f.maxprice.any': 'Beliebig', 'f.maxprice.free': 'Nur kostenlos', 'f.maxprice.upto': 'bis {v}',
    'f.sort': 'Sortierung', 'sort.rating': 'Beste Bewertung', 'sort.count': 'Meiste Bewertungen', 'sort.price': 'Preis aufsteigend',
    'sort.name': 'Name A–Z', 'sort.release': 'Neueste zuerst (Erscheinungsdatum)', 'sort.updated': 'Zuletzt aktualisiert',
    'f.onlyfav': 'Nur Merkliste', 'f.minconf': 'Nur sichere Einstufung (≥ 80 %)', 'f.clear': 'Filter zurücksetzen',
    'live.ph': 'Live-Check: App-Store-Link, App-ID oder Suchbegriff', 'live.btn': 'Prüfen & hinzufügen', 'live.aria': 'Live-Check',
    'live.checking': 'Prüfe „{q}“ live im App Store …', 'live.none': 'Keine Treffer',
    'live.ok': '{n} App(s) geprüft und lokal gespeichert:', 'live.fail': 'Live-Check fehlgeschlagen: {e}',
    'live.static': ' – In der Web-Version werden In-App-Käufe neuer Apps erst beim nächsten Katalog-Lauf geprüft; bis dahin kannst du sie im Detail-Dialog selbst einstufen.',
    loading: 'Lade Katalog …', 'count': '{n} von {total} Apps',
    'info.loaded': 'Katalog geladen ({n} Apps)', 'info.offline': 'Offline – lokale Daten', 'info.asof': 'Stand {d}', error: 'Fehler: {e}',
    'empty.filter': 'Keine Apps für diese Filter.', 'empty.nodata': 'Noch keine Daten – Katalog mit <code>npm run collect</code> erzeugen.',
    more: 'Mehr anzeigen ({n} weitere)',
    'price.free': 'Gratis', 'card.noratings': 'Noch keine Bewertungen', 'card.fav': 'Merken', 'card.store': 'App Store ↗',
    'iap.unlock.title': 'In-App-Freischaltung: {t}', 'iap.suffix': 'In-App',
    'badge.manual': 'Manuell eingestuft', 'badge.conf': 'Konfidenz {p} %',
    'm.ratings': '{n} Bewertungen', 'm.auto': '(automatisch: {m})', 'm.iaps': 'In-App-Käufe ({n})', 'm.subsignal': 'Abo-Signal',
    'm.iap.unlisted': 'In-App-Käufe vorhanden, aber nicht gelistet.', 'm.iap.none': 'Keine In-App-Käufe.', 'm.iap.unknown': 'Keine Angaben (Seite nicht auswertbar).',
    'm.checked': 'Zuletzt geprüft: {d}. Apple zeigt nur die beliebtesten In-App-Käufe (max. ~10).',
    'm.released': 'Erschienen: {d}', 'm.updated': 'Letztes Update: {d}', 'm.info': 'Informationen', 'm.release': 'Erscheinungsdatum', 'm.lastupdate': 'Letztes Update', 'm.shots': 'Screenshots', 'm.shots.loading': 'Loading screenshots …', 'm.shots.none': 'No screenshots available.', 'm.shots.open': 'Enlarge screenshot {n}', 'lb.prev': 'Previous screenshot', 'lb.next': 'Next screenshot', 'm.version': 'Version',
    'm.shots': 'Screenshots', 'm.shots.loading': 'Screenshots werden geladen …', 'm.shots.none': 'Keine Screenshots verfügbar.', 'm.shots.open': 'Screenshot {n} vergrößern', 'lb.prev': 'Vorheriger Screenshot', 'lb.next': 'Nächster Screenshot',
    'm.override': 'Einstufung manuell überschreiben', 'm.override.auto': 'Automatisch ({m})', 'm.desc': 'Beschreibung',
    'm.fav.add': '☆ Auf die Merkliste', 'm.fav.remove': '★ Von Merkliste entfernen', 'm.store': 'Im App Store öffnen ↗',
    'm.recheck': 'Live neu prüfen', 'm.checking': 'Prüfe …', 'm.remove': 'Aus lokaler DB entfernen', close: 'Schließen',
    'import.ok': 'Import erfolgreich: {u} Einträge (Merkliste/Korrekturen), {a} Apps.', 'import.fail': 'Import fehlgeschlagen: {e}',
    'reset.confirm': 'Katalog neu laden? Merkliste, Korrekturen und manuell hinzugefügte Apps bleiben erhalten.', 'reset.loading': 'Lade …',
    'model.FREE_NO_IAP': 'Kostenlos', 'model.PAID_ONCE_NO_IAP': 'Einmalkauf', 'model.ONE_TIME_IAP': 'Einmalige In-App-Freischaltung',
    'model.SUBSCRIPTION': 'Abomodell', 'model.UNKNOWN': 'Unbekannt',
    'model.short.ONE_TIME_IAP': 'Einmal-Freischaltung',
  },
  en: {
    'meta.title': 'NoSubApps – iOS apps without subscriptions',
    tagline: 'iPhone & iPad apps without subscriptions · prices from the German App Store',
    'btn.export': 'Export', 'btn.export.title': 'Export your own database as JSON',
    'btn.import': 'Import', 'btn.import.title': 'Import a JSON export',
    'btn.donate.hint': 'Enjoying this app?',
    menu: 'Menu', 'live.btn.short': 'Check', 'f.title': 'Filters', 'f.show': 'Show {n} apps',
    'btn.donate': 'Donate', 'btn.donate.title': 'Support me and my projects – thank you so much!',
    'btn.reset': 'Refresh catalog', 'btn.reset.title': 'Reload the catalog',
    'btn.theme.title': 'Toggle light/dark',
    'f.search': 'Search', 'f.search.ph': 'App, developer, description …',
    'f.model': 'Pricing model', 'f.genre': 'Category', 'f.genre.all': 'All categories',
    'f.subgenre': 'Subcategory', 'f.subgenre.all': 'All subcategories', 'f.subgenre.sub': 'Subcategories', 'f.subgenre.also': 'Also listed under',
    'f.platform': 'Platform', 'f.platform.all': 'All',
    'f.rating': 'Minimum rating', 'f.rating.any': 'Any', 'f.rating.from': '{v} ★ and up',
    'f.mincount': 'Minimum number of ratings', 'f.mincount.any': 'Any', 'f.mincount.from': 'at least {n} ratings',
    'f.platform.hint': 'Optimized = the app has its own screenshots for the device.', 'pf.ipad': 'Optimized for iPad', 'pf.both': 'iPhone & iPad', 'pf.iphoneOnly': 'iPhone only', 'pf.ipadOnly': 'iPad only', 'pf.duo': 'iPhone Duo', 'm.translate': 'Translate description ↗',
    'f.maxprice': 'Max. price (incl. unlock)', 'f.maxprice.any': 'Any', 'f.maxprice.free': 'Free only', 'f.maxprice.upto': 'up to {v}',
    'f.sort': 'Sort by', 'sort.rating': 'Best rated', 'sort.count': 'Most ratings', 'sort.price': 'Price (low to high)',
    'sort.name': 'Name A–Z', 'sort.release': 'Newest (release date)', 'sort.updated': 'Recently updated',
    'f.onlyfav': 'Watchlist only', 'f.minconf': 'Confident classification only (≥ 80 %)', 'f.clear': 'Reset filters',
    'live.ph': 'Live check: App Store link, app ID or search term', 'live.btn': 'Check & add', 'live.aria': 'Live check',
    'live.checking': 'Checking “{q}” live in the App Store …', 'live.none': 'No results',
    'live.ok': '{n} app(s) checked and saved locally:', 'live.fail': 'Live check failed: {e}',
    'live.static': ' – In the web version, in-app purchases of newly added apps are checked on the next catalog run; until then you can classify them yourself in the detail view.',
    loading: 'Loading catalog …', 'count': '{n} of {total} apps',
    'info.loaded': 'Catalog loaded ({n} apps)', 'info.offline': 'Offline – local data', 'info.asof': 'As of {d}', error: 'Error: {e}',
    'empty.filter': 'No apps match these filters.', 'empty.nodata': 'No data yet – create the catalog with <code>npm run collect</code>.',
    more: 'Show more ({n} more)',
    'price.free': 'Free', 'card.noratings': 'No ratings yet', 'card.fav': 'Save', 'card.store': 'App Store ↗',
    'iap.unlock.title': 'In-app unlock: {t}', 'iap.suffix': 'in-app',
    'badge.manual': 'Classified manually', 'badge.conf': 'Confidence {p} %',
    'm.ratings': '{n} ratings', 'm.auto': '(automatic: {m})', 'm.iaps': 'In-app purchases ({n})', 'm.subsignal': 'subscription signal',
    'm.iap.unlisted': 'Has in-app purchases, but none are listed.', 'm.iap.none': 'No in-app purchases.', 'm.iap.unknown': 'No information (page could not be read).',
    'm.checked': 'Last checked: {d}. Apple only lists the most popular in-app purchases (max. ~10).',
    'm.released': 'Released: {d}', 'm.updated': 'Last update: {d}', 'm.info': 'Information', 'm.release': 'Release date', 'm.lastupdate': 'Last update', 'm.version': 'Version',
    'm.shots': 'Screenshots', 'm.shots.loading': 'Screenshots werden geladen …', 'm.shots.none': 'Keine Screenshots verfügbar.', 'm.shots.open': 'Screenshot {n} vergrößern', 'lb.prev': 'Vorheriger Screenshot', 'lb.next': 'Nächster Screenshot',
    'm.override': 'Override classification', 'm.override.auto': 'Automatic ({m})', 'm.desc': 'Description',
    'm.fav.add': '☆ Add to watchlist', 'm.fav.remove': '★ Remove from watchlist', 'm.store': 'Open in App Store ↗',
    'm.recheck': 'Re-check live', 'm.checking': 'Checking …', 'm.remove': 'Remove from local DB', close: 'Close',
    'import.ok': 'Import successful: {u} entries (watchlist/corrections), {a} apps.', 'import.fail': 'Import failed: {e}',
    'reset.confirm': 'Reload the catalog? Your watchlist, corrections and manually added apps are kept.', 'reset.loading': 'Loading …',
    'model.FREE_NO_IAP': 'Free', 'model.PAID_ONCE_NO_IAP': 'One-time purchase', 'model.ONE_TIME_IAP': 'One-time in-app unlock',
    'model.SUBSCRIPTION': 'Subscription', 'model.UNKNOWN': 'Unknown',
    'model.short.ONE_TIME_IAP': 'One-time unlock',
  },
};

// App-Store-Kategorien (die iTunes API liefert sie englisch)
const GENRES_DE = {
  Books: 'Bücher', Business: 'Business', 'Developer Tools': 'Entwickler-Tools', Education: 'Bildung',
  Entertainment: 'Unterhaltung', Finance: 'Finanzen', 'Food & Drink': 'Essen & Trinken', Games: 'Spiele',
  'Graphics & Design': 'Grafik & Design', 'Health & Fitness': 'Gesundheit & Fitness', Lifestyle: 'Lifestyle',
  Kids: 'Kinder', 'Magazines & Newspapers': 'Zeitungen & Zeitschriften', Medical: 'Medizin', Music: 'Musik',
  Navigation: 'Navigation', News: 'Nachrichten', 'Photo & Video': 'Foto & Video', Productivity: 'Produktivität',
  Reference: 'Nachschlagewerke', Shopping: 'Shopping', 'Social Networking': 'Soziale Netze', Sports: 'Sport',
  Travel: 'Reisen', Utilities: 'Dienstprogramme', Weather: 'Wetter', Stickers: 'Sticker',
};

// Begründungen der Klassifizierung (im Katalog deutsch gespeichert) → Englisch
const REASONS_EN = [
  [/^Abo-Signal in (\d+) IAP\(s\): /, 'Subscription signal in $1 IAP(s): '],
  [/^Gleiches Produkt in mehreren Preisstufen \(typisch für Abo-Laufzeiten\): /, 'Same product at several price tiers (typical for subscription periods): '],
  [/^(\d+) IAP\(s\) ohne Abo-Signal \(Lifetime\/Einmalkauf explizit\)$/, '$1 IAP(s) without subscription signal (explicit lifetime/one-time)'],
  [/^(\d+) IAP\(s\) ohne Abo-Signal$/, '$1 IAP(s) without subscription signal'],
  [/^Kaufpreis > 0, keine In-App-Käufe$/, 'Paid upfront, no in-app purchases'],
  [/^Kostenlos, keine In-App-Käufe$/, 'Free, no in-app purchases'],
  [/^In-App-Käufe vorhanden, aber nicht gelistet$/, 'Has in-app purchases, but none are listed'],
  [/^Produktseite nicht auswertbar$/, 'Product page could not be read'],
  [/^Web-Version: In-App-Käufe können nur beim Katalog-Lauf geprüft werden$/, 'Web version: in-app purchases can only be checked during the catalog run'],
];

function detect() {
  const saved = localStorage.getItem('lang');
  if (saved && DICT[saved]) return saved;
  for (const l of navigator.languages || [navigator.language || 'de']) {
    const base = String(l).toLowerCase().split('-')[0];
    if (DICT[base]) return base;
  }
  return 'en';
}

export const lang = detect();
export const locale = lang === 'de' ? 'de-DE' : (navigator.languages || []).find((l) => l.startsWith('en')) || 'en-GB';
export const LANGS = Object.keys(DICT);

export function setLang(l) {
  localStorage.setItem('lang', l);
  location.reload();
}

/** Übersetzt einen Schlüssel; {platzhalter} werden ersetzt. */
export function t(key, vars = {}) {
  const s = DICT[lang][key] ?? DICT.de[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

export const modelLabel = (m) => t(`model.${m}`);
export const modelShort = (m) => (DICT[lang][`model.short.${m}`] ? t(`model.short.${m}`) : modelLabel(m));
export const genreLabel = (g) => (lang === 'de' ? GENRES_DE[g] || g : g);
export function reasonLabel(r) {
  if (lang === 'de') return r;
  for (const [re, rep] of REASONS_EN) if (re.test(r)) return r.replace(re, rep);
  return r;
}

/** Übersetzt statisches Markup: data-i18n (Text), data-i18n-html, -ph (placeholder), -title, -aria. */
export function translateDom(root = document) {
  document.documentElement.lang = lang;
  document.title = t('meta.title');
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}
