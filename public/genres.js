// App-Store-Kategorien und Unterkategorien (Apple-Genre-IDs).
// Echte Unterkategorien hat Apple nur für Spiele, Zeitungen & Zeitschriften und Sticker;
// alle anderen Apps haben höchstens eine Zweitkategorie.

export const GENRES = {
  6000: { de: 'Business', en: 'Business', alias: ['Wirtschaft'] },
  6001: { de: 'Wetter', en: 'Weather' },
  6002: { de: 'Dienstprogramme', en: 'Utilities' },
  6003: { de: 'Reisen', en: 'Travel' },
  6004: { de: 'Sport', en: 'Sports' },
  6005: { de: 'Soziale Netze', en: 'Social Networking' },
  6006: { de: 'Nachschlagewerke', en: 'Reference' },
  6007: { de: 'Produktivität', en: 'Productivity' },
  6008: { de: 'Foto & Video', en: 'Photo & Video' },
  6009: { de: 'Nachrichten', en: 'News' },
  6010: { de: 'Navigation', en: 'Navigation' },
  6011: { de: 'Musik', en: 'Music' },
  6012: { de: 'Lifestyle', en: 'Lifestyle' },
  6013: { de: 'Gesundheit & Fitness', en: 'Health & Fitness' },
  6014: { de: 'Spiele', en: 'Games' },
  6015: { de: 'Finanzen', en: 'Finance' },
  6016: { de: 'Unterhaltung', en: 'Entertainment' },
  6017: { de: 'Bildung', en: 'Education' },
  6018: { de: 'Bücher', en: 'Books' },
  6020: { de: 'Medizin', en: 'Medical' },
  6021: { de: 'Zeitungen & Zeitschriften', en: 'Magazines & Newspapers' },
  6022: { de: 'Kataloge', en: 'Catalogs' },
  6023: { de: 'Essen & Trinken', en: 'Food & Drink' },
  6024: { de: 'Shopping', en: 'Shopping' },
  6025: { de: 'Sticker', en: 'Stickers' },
  6026: { de: 'Entwickler-Tools', en: 'Developer Tools' },
  6027: { de: 'Grafik & Design', en: 'Graphics & Design' },
  // Spiele
  7001: { de: 'Action', en: 'Action', parent: 6014 },
  7002: { de: 'Abenteuer', en: 'Adventure', parent: 6014 },
  7003: { de: 'Arcade', en: 'Arcade', parent: 6014 },
  7004: { de: 'Brettspiele', en: 'Board', parent: 6014 },
  7005: { de: 'Kartenspiele', en: 'Card', parent: 6014, alias: ['Karten'] },
  7006: { de: 'Casino', en: 'Casino', parent: 6014 },
  7007: { de: 'Würfelspiele', en: 'Dice', parent: 6014, alias: ['Würfel'] },
  7008: { de: 'Lernspiele', en: 'Educational', parent: 6014, alias: ['Bildung'] },
  7009: { de: 'Familie', en: 'Family', parent: 6014 },
  7011: { de: 'Musik', en: 'Music', parent: 6014 },
  7012: { de: 'Puzzle', en: 'Puzzle', parent: 6014, alias: ['Rätsel'] },
  7013: { de: 'Rennspiele', en: 'Racing', parent: 6014, alias: ['Rennsport'] },
  7014: { de: 'Rollenspiele', en: 'Role Playing', parent: 6014 },
  7015: { de: 'Simulation', en: 'Simulation', parent: 6014 },
  7016: { de: 'Sport', en: 'Sports', parent: 6014 },
  7017: { de: 'Strategie', en: 'Strategy', parent: 6014 },
  7018: { de: 'Quiz', en: 'Trivia', parent: 6014 },
  7019: { de: 'Wortspiele', en: 'Word', parent: 6014, alias: ['Wort'] },
  // Zeitungen & Zeitschriften
  13001: { de: 'Nachrichten & Politik', en: 'News & Politics', parent: 6021 },
  13002: { de: 'Mode & Stil', en: 'Fashion & Style', parent: 6021 },
  13003: { de: 'Haus & Garten', en: 'Home & Garden', parent: 6021 },
  13004: { de: 'Outdoor & Natur', en: 'Outdoors & Nature', parent: 6021 },
  13005: { de: 'Sport & Freizeit', en: 'Sports & Leisure', parent: 6021 },
  13006: { de: 'Automobil', en: 'Automotive', parent: 6021 },
  13007: { de: 'Kunst & Fotografie', en: 'Arts & Photography', parent: 6021 },
  13008: { de: 'Hochzeit', en: 'Brides & Weddings', parent: 6021 },
  13009: { de: 'Wirtschaft & Investment', en: 'Business & Investing', parent: 6021 },
  13010: { de: 'Kinder', en: "Children's Magazines", parent: 6021 },
  13011: { de: 'Computer & Internet', en: 'Computers & Internet', parent: 6021 },
  13012: { de: 'Kochen, Essen & Trinken', en: 'Cooking, Food & Drink', parent: 6021 },
  13013: { de: 'Handwerk & Hobby', en: 'Crafts & Hobbies', parent: 6021 },
  13014: { de: 'Elektronik & Audio', en: 'Electronics & Audio', parent: 6021 },
  13015: { de: 'Unterhaltung', en: 'Entertainment', parent: 6021 },
  13017: { de: 'Gesundheit, Geist & Körper', en: 'Health, Mind & Body', parent: 6021 },
  13018: { de: 'Geschichte', en: 'History', parent: 6021 },
  13019: { de: 'Literatur', en: 'Literary Magazines & Journals', parent: 6021 },
  13020: { de: 'Männerinteressen', en: "Men's Interest", parent: 6021 },
  13021: { de: 'Film & Musik', en: 'Movies & Music', parent: 6021 },
  13023: { de: 'Eltern & Familie', en: 'Parenting & Family', parent: 6021 },
  13024: { de: 'Haustiere', en: 'Pets', parent: 6021 },
  13025: { de: 'Beruf & Fachzeitschriften', en: 'Professional & Trade', parent: 6021 },
  13026: { de: 'Regionale Nachrichten', en: 'Regional News', parent: 6021 },
  13027: { de: 'Wissenschaft', en: 'Science', parent: 6021 },
  13028: { de: 'Teenager', en: 'Teens', parent: 6021 },
  13029: { de: 'Reisen & Regional', en: 'Travel & Regional', parent: 6021 },
  13030: { de: 'Fraueninteressen', en: "Women's Interest", parent: 6021 },
};

const norm = (s) => String(s || '').replace(/­/g, '').replace(/\s+und\s+/gi, ' & ').trim().toLowerCase();

// Name (deutsch/englisch/Alias) → IDs; Unterkategorien und Hauptkategorien getrennt, da Namen doppelt vorkommen (z. B. „Sport“)
const BY_NAME = { top: new Map(), sub: new Map() };
for (const [id, g] of Object.entries(GENRES)) {
  const map = g.parent ? BY_NAME.sub : BY_NAME.top;
  for (const n of [g.de, g.en, ...(g.alias || [])]) {
    const k = norm(n);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(Number(id));
  }
}

/** ID der Hauptkategorie einer App. */
export function primaryId(app) {
  if (app.primaryGenreId) return Number(app.primaryGenreId);
  return BY_NAME.top.get(norm(app.primaryGenreName))?.[0] ?? null;
}

/**
 * Unter- bzw. Zweitkategorien einer App (ohne die Hauptkategorie selbst).
 * Nutzt Apples genreIds; ältere Katalogeinträge ohne IDs werden über die Namen zugeordnet.
 */
export function secondaryIds(app) {
  const top = primaryId(app);
  let ids;
  if (Array.isArray(app.genreIds) && app.genreIds.length) {
    ids = app.genreIds.map(Number);
  } else {
    ids = [];
    for (const name of app.genres || []) {
      const k = norm(name);
      const sub = (BY_NAME.sub.get(k) || []).find((id) => GENRES[id].parent === top);
      const id = sub ?? BY_NAME.top.get(k)?.[0];
      if (id) ids.push(id);
    }
  }
  return [...new Set(ids)].filter((id) => id !== top && GENRES[id]);
}

export const isSubgenreOf = (id, top) => GENRES[id]?.parent === top;
export const genreName = (id, lang) => GENRES[id]?.[lang] ?? GENRES[id]?.en ?? String(id);
/** Name mit Elternkategorie, z. B. „Spiele › Musik“ (für Unterkategorien fremder Hauptkategorien). */
export const genrePath = (id, lang) => (GENRES[id]?.parent ? `${genreName(GENRES[id].parent, lang)} › ${genreName(id, lang)}` : genreName(id, lang));
