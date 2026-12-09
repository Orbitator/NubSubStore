// Klassifizierungs-Engine für Preismodelle.
// Läuft identisch im Browser (ES-Modul) und in Node (Collector, Server).

export const MODELS = Object.freeze({
  FREE_NO_IAP: 'FREE_NO_IAP',
  PAID_ONCE_NO_IAP: 'PAID_ONCE_NO_IAP',
  ONE_TIME_IAP: 'ONE_TIME_IAP',
  SUBSCRIPTION: 'SUBSCRIPTION',
  UNKNOWN: 'UNKNOWN',
});

export const MODEL_LABELS = Object.freeze({
  FREE_NO_IAP: 'Kostenlos',
  PAID_ONCE_NO_IAP: 'Einmalkauf',
  ONE_TIME_IAP: 'Einmalige In-App-Freischaltung',
  SUBSCRIPTION: 'Abomodell',
  UNKNOWN: 'Unbekannt',
});

// Abo-Signale (deutsch + englisch). Bewusst ohne \b vor Umlauten, da JS-\b nur ASCII kennt.
const SUBSCRIPTION_PATTERNS = [
  /abo(?:s|nnement\w*)?\b/i, // Abo, Jahresabo, Premium-Abo, Abonnement
  /abonn/i,
  /monat|monatlich|\bmonthly\b|\bmonths?\b|\bmo\b|\/\s*mo\b/i,
  /jahr|jährlich|\byearly\b|\bannual(?:ly)?\b|\byears?\b|\/\s*yr\b/i,
  /woche|wöchentlich|\bweekly\b|\bweeks?\b/i,
  /quartal|\bquarterly\b|halbjahr|\bsemi-?annual\b/i,
  /subscri/i, // subscription, subscribe
  /testphase|probeabo|\bfree trial\b|\btrial\b/i,
  /\b\d+\s*(?:mon|monate?|months?|wk|wks)\b/i, // „12 Monate“, „3 Months“
  /\bmembership\b|mitgliedschaft|\bmember\s*plus\b/i,
  /testversion|\btrial\b/i,
  /\bfamily\b|familien|\bmicrosoft 365\b|\bm365\b/i, // Familien-Pläne, Microsoft 365
  /\b\d+\s*(?:gb|tb)\b/i, // Cloud-Speicher-Pläne („100 GB“, „2 TB“)
  /\bpremium\s*(?:plus\s*)?(?:pass)\b/i,
];

// Signale, die einen IAP eindeutig als Einmalkauf ausweisen (überstimmen z. B. „1 Jahr Updates“ nicht automatisch,
// aber „Lifetime“, „Lebenslang“ etc. gelten als Einmalkauf).
const ONE_TIME_PATTERNS = [
  /lifetime|life-time|lebenslang|lebenslange?|dauerhaft|für immer|forever|einmal(?:ig|kauf)|one[- ]?time|permanent/i,
];

const ONE_TIME_HINTS = [
  /vollversion|full version|pro|premium|unlock|freischalt|alle (features|funktionen)|all features|upgrade|paket|pack|bundle|remove ads|werbung entfernen|werbefrei|tip|trinkgeld|spende|donat/i,
];

// Verbrauchsgüter/Trinkgeld: mehrere Preisstufen sind hier normal und kein Abo-Hinweis.
const CONSUMABLE_RE = /tip|trinkgeld|support|spende|donat|coins?|münzen|credits?|hints?|tipps?|gems?|stars?|sterne|diamant|token|punkte|points|energie|leben\b|lives/i;
const TIER_NAME_RE = /premium|plus|\bpro\b|member|vip|unlimited|unbegrenzt|platin/i;

const normTitle = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Preisstufen-Heuristik: Derselbe Produkttitel mit mehreren verschiedenen Preisen
 * (z. B. „Calm Premium“ 20,99 € / 38,99 € / 64,99 €) oder viele Premium-Varianten deutet stark auf Abo-Laufzeiten
 * bzw. Einführungsangebote hin, auch wenn der Titel kein Abo-Wort enthält.
 * @returns {string[]} Titel, die das Muster zeigen
 */
export function detectTierPattern(list = []) {
  const groups = new Map();
  for (const i of list) {
    if (!i?.title || CONSUMABLE_RE.test(i.title) || ONE_TIME_PATTERNS.some((re) => re.test(i.title))) continue;
    const k = normTitle(i.title);
    if (!groups.has(k)) groups.set(k, { title: i.title, prices: new Set() });
    groups.get(k).prices.add(String(i.price || '').trim());
  }
  const hits = [];
  for (const g of groups.values()) {
    // Gleicher Titel, ≥ 2 verschiedene Preise → Laufzeiten/Einführungsangebote
    if (g.prices.size >= 2) hits.push(g.title);
  }
  // Viele verschiedene „Premium/Plus“-Produkte (z. B. Deezer Premium, Premium+, Premium for Germany …)
  const premiumish = list.filter((i) => /premium|plus/i.test(i?.title || '') && !CONSUMABLE_RE.test(i.title));
  if (!hits.length && premiumish.length >= 3) hits.push(...new Set(premiumish.map((i) => i.title)));
  return hits;
}

/** Liefert true, wenn ein einzelner IAP-Titel nach Abo aussieht. */
export function isSubscriptionTitle(title = '') {
  const t = String(title).trim();
  if (!t) return false;
  if (ONE_TIME_PATTERNS.some((re) => re.test(t))) return false;
  return SUBSCRIPTION_PATTERNS.some((re) => re.test(t));
}

/**
 * Klassifiziert eine App.
 * @param {object} input
 * @param {number} input.price           Basispreis (0 = kostenlos)
 * @param {Array<{title:string,price?:string}>|null} input.iapList  null = unbekannt (Seite nicht geparst)
 * @param {boolean|null} [input.hasInAppPurchases]  Flag von der Produktseite, falls bekannt
 * @param {boolean} [input.parsed=true]  false, wenn die Produktseite nicht gelesen werden konnte
 * @returns {{pricingModel:string, confidence:number, reasons:string[], subscriptionItems:string[]}}
 */
export function classify({ price = 0, iapList = null, hasInAppPurchases = null, parsed = true } = {}) {
  const reasons = [];
  const p = Number(price) || 0;

  if (!parsed || (iapList == null && hasInAppPurchases == null)) {
    return { pricingModel: MODELS.UNKNOWN, confidence: 0, reasons: ['Produktseite nicht auswertbar'], subscriptionItems: [] };
  }

  const list = Array.isArray(iapList) ? iapList.filter((i) => i && String(i.title || '').trim()) : [];
  const subscriptionItems = list.filter((i) => isSubscriptionTitle(i.title)).map((i) => i.title);

  if (subscriptionItems.length > 0) {
    reasons.push(`Abo-Signal in ${subscriptionItems.length} IAP(s): ${subscriptionItems.slice(0, 3).join(', ')}`);
    // Mehrere Abo-Treffer = sehr sicher; ein einzelner schwacher Treffer etwas weniger.
    const confidence = subscriptionItems.length >= 2 ? 0.97 : 0.9;
    return { pricingModel: MODELS.SUBSCRIPTION, confidence, reasons, subscriptionItems };
  }

  if (list.length === 0) {
    if (hasInAppPurchases === true) {
      // Seite sagt „In-App-Käufe: Ja“, listet aber nichts → unklar.
      return { pricingModel: MODELS.UNKNOWN, confidence: 0.2, reasons: ['In-App-Käufe vorhanden, aber nicht gelistet'], subscriptionItems };
    }
    if (p > 0) {
      reasons.push('Kaufpreis > 0, keine In-App-Käufe');
      return { pricingModel: MODELS.PAID_ONCE_NO_IAP, confidence: hasInAppPurchases === false ? 0.95 : 0.85, reasons, subscriptionItems };
    }
    reasons.push('Kostenlos, keine In-App-Käufe');
    return { pricingModel: MODELS.FREE_NO_IAP, confidence: hasInAppPurchases === false ? 0.95 : 0.85, reasons, subscriptionItems };
  }

  const tiers = detectTierPattern(list);
  if (tiers.length > 0) {
    reasons.push(`Gleiches Produkt in mehreren Preisstufen (typisch für Abo-Laufzeiten): ${tiers.slice(0, 3).join(', ')}`);
    const confidence = tiers.some((t) => TIER_NAME_RE.test(t)) ? 0.75 : 0.65;
    return { pricingModel: MODELS.SUBSCRIPTION, confidence, reasons, subscriptionItems: tiers };
  }

  // IAPs vorhanden, kein Abo-Signal.
  const explicitOneTime = list.filter((i) => ONE_TIME_PATTERNS.some((re) => re.test(i.title))).length;
  const hinted = list.filter((i) => ONE_TIME_HINTS.some((re) => re.test(i.title))).length;
  let confidence = 0.65 + 0.2 * (explicitOneTime > 0 ? 1 : 0) + 0.1 * (hinted / list.length);
  // Apple zeigt nur die Top-IAPs (max. ~10): bei voller Liste können Abos unsichtbar sein.
  if (list.length >= 10) confidence -= 0.15;
  confidence = Math.max(0.3, Math.min(0.95, confidence));
  reasons.push(`${list.length} IAP(s) ohne Abo-Signal${explicitOneTime ? ' (Lifetime/Einmalkauf explizit)' : ''}`);
  return { pricingModel: MODELS.ONE_TIME_IAP, confidence: Math.round(confidence * 100) / 100, reasons, subscriptionItems };
}

/** „4,99 €“ / „1.099,00 €“ / „$4.99“ → Zahl (oder null). */
export function parsePrice(s) {
  const m = String(s ?? '').replace(/\s/g, '').match(/(\d{1,3}(?:[. ]\d{3})*(?:,\d{1,2})|\d+(?:[.,]\d{1,2})?)/);
  if (!m) return null;
  let t = m[1];
  t = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

// Rangfolge der Freischalt-Kandidaten (niedriger Index = wichtiger)
const UNLOCK_TIERS = [
  /lifetime|lebenslang|dauerhaft|einmal(?:ig|kauf)|one[- ]?time|forever|für immer|permanent/i,
  /vollversion|full (version|app)|freischalt|unlock|alle (features|funktionen|inhalte)|all (features|access)|komplett/i,
  /premium|\bpro\b|plus|upgrade|professional|advanced|erweitert/i,
  /werbefrei|werbung (entfernen|deaktivieren)|remove ads|ad-?free|keine werbung|anzeigen (entfernen|ausschalten)|no ?ads?/i,
];

/**
 * Ermittelt den Preis der einmaligen Freischaltung (für ONE_TIME_IAP).
 * Bevorzugt Lifetime/Vollversion/Pro-Freischaltungen, sonst den günstigsten Nicht-Verbrauchs-IAP.
 * @returns {{price:number, formatted:string, title:string}|null}
 */
export function unlockPrice(iapList = []) {
  const items = (iapList || [])
    .filter((i) => i?.title && !CONSUMABLE_RE.test(i.title))
    .map((i) => ({ ...i, value: parsePrice(i.price) }))
    .filter((i) => i.value != null && i.value > 0);
  if (!items.length) return null;
  const pick = (arr) => arr.reduce((a, b) => (b.value < a.value ? b : a));
  let best = null;
  for (const re of UNLOCK_TIERS) {
    // Paket-/Theme-Käufe zählen nicht als Freischaltung der ganzen App
    const hits = items.filter((i) => re.test(i.title) && !/paket|pack\b|theme|themen|skin/i.test(i.title));
    if (hits.length) { best = pick(hits); break; }
  }
  best ??= pick(items);
  return { price: best.value, formatted: String(best.price).replace(/ /g, ' '), title: best.title };
}
