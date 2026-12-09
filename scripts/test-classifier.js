// Unit-Tests für die Klassifizierungs-Engine (ohne Test-Framework).
import assert from 'node:assert/strict';
import { classify, isSubscriptionTitle, MODELS, unlockPrice, parsePrice } from '../public/classifier.js';

const iap = (...titles) => titles.map((title) => ({ title, price: '9,99 €' }));
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✗ ${name}\n    ${e.message}`); process.exitCode = 1; }
}

console.log('Klassifizierer');
test('kostenlos, keine IAPs → FREE_NO_IAP', () => {
  assert.equal(classify({ price: 0, iapList: [], hasInAppPurchases: false }).pricingModel, MODELS.FREE_NO_IAP);
});
test('bezahlt, keine IAPs → PAID_ONCE_NO_IAP', () => {
  assert.equal(classify({ price: 4.99, iapList: [], hasInAppPurchases: false }).pricingModel, MODELS.PAID_ONCE_NO_IAP);
});
test('reines Abo (deutsch) → SUBSCRIPTION', () => {
  const r = classify({ price: 0, iapList: iap('Premium Jahresabo', 'Premium Monatsabo', 'Monatsabonnement') });
  assert.equal(r.pricingModel, MODELS.SUBSCRIPTION);
  assert.ok(r.confidence >= 0.9);
});
test('reines Abo (englisch) → SUBSCRIPTION', () => {
  assert.equal(classify({ price: 0, iapList: iap('Pro Monthly', 'Pro Yearly', 'Weekly Subscription') }).pricingModel, MODELS.SUBSCRIPTION);
});
test('Mischmodell Lifetime + Abo → SUBSCRIPTION', () => {
  const r = classify({ price: 0, iapList: iap('Lifetime', 'Pro – 1 Jahr', 'Pro Monatlich') });
  assert.equal(r.pricingModel, MODELS.SUBSCRIPTION);
  assert.equal(r.subscriptionItems.length, 2);
});
test('reiner Einmalkauf (Vollversion/Lifetime) → ONE_TIME_IAP', () => {
  const r = classify({ price: 0, iapList: iap('Vollversion', 'Pro-Freischaltung', 'Lifetime Unlock', 'Alle Features') });
  assert.equal(r.pricingModel, MODELS.ONE_TIME_IAP);
  assert.ok(r.confidence >= 0.8);
});
test('bezahlte App + Sound-Packs → ONE_TIME_IAP', () => {
  assert.equal(classify({ price: 9.99, iapList: iap('Synth Pack', 'Drum Kit Bundle') }).pricingModel, MODELS.ONE_TIME_IAP);
});
test('Testphase / Free Trial gilt als Abo', () => {
  assert.equal(classify({ price: 0, iapList: iap('Premium (7 Tage Testphase)') }).pricingModel, MODELS.SUBSCRIPTION);
  assert.equal(classify({ price: 0, iapList: iap('Free Trial then Pro') }).pricingModel, MODELS.SUBSCRIPTION);
});
test('„pro Woche“ / „wöchentlich“ / „annual“ erkannt', () => {
  for (const t of ['Pro Woche', 'Premium wöchentlich', 'Annual Plan', '12 Monate', 'Quartalsabo']) assert.ok(isSubscriptionTitle(t), t);
});
test('keine Fehlalarme bei Einmal-Titeln', () => {
  for (const t of ['Labor-Werkzeuge', 'Remove Ads', 'Trinkgeld', '100 Münzen', 'Lebenslange Lizenz', 'Pro Version']) assert.ok(!isSubscriptionTitle(t), t);
});
test('Seite nicht geparst → UNKNOWN', () => {
  assert.equal(classify({ price: 0, iapList: null, parsed: false }).pricingModel, MODELS.UNKNOWN);
});
test('IAP-Flag ja, aber Liste leer → UNKNOWN', () => {
  assert.equal(classify({ price: 0, iapList: [], hasInAppPurchases: true }).pricingModel, MODELS.UNKNOWN);
});
test('volle IAP-Liste (10) ohne Abo → geringere Konfidenz', () => {
  const r = classify({ price: 0, iapList: iap(...Array.from({ length: 10 }, (_, i) => `Paket ${i + 1}`)) });
  assert.equal(r.pricingModel, MODELS.ONE_TIME_IAP);
  assert.ok(r.confidence < 0.75);
});
const priced = (...pairs) => pairs.map(([title, price]) => ({ title, price }));
test('Preisstufen „Premium“ ohne Abo-Wort → SUBSCRIPTION (geringere Konfidenz)', () => {
  const r = classify({ price: 0, iapList: priced(['Calm Premium', '38,99 €'], ['Calm Premium', '64,99 €'], ['Calm-Premium', '20,99 €']) });
  assert.equal(r.pricingModel, MODELS.SUBSCRIPTION);
  assert.ok(r.confidence < 0.9);
});
test('Trinkgeld-/Münz-Stufen sind kein Abo', () => {
  assert.equal(classify({ price: 0, iapList: priced(['Support', '0,99 €'], ['Support', '1,99 €'], ['Support', '5,99 €'], ['100 Münzen', '0,99 €']) }).pricingModel, MODELS.ONE_TIME_IAP);
});
test('Cloud-Speicher und Testversion als Abo erkannt', () => {
  assert.ok(isSubscriptionTitle('100 GB'));
  assert.ok(isSubscriptionTitle('PDF Expert: Testversion'));
});
test('Super Duolingo (2 Preise) + Family Plan → SUBSCRIPTION', () => {
  assert.equal(classify({ price: 0, iapList: priced(['Super Duolingo', '89,99 €'], ['Super Duolingo', '110,99 €'], ['Juwelen (1200)', '5,99 €']) }).pricingModel, MODELS.SUBSCRIPTION);
  assert.ok(isSubscriptionTitle('Super Duolingo - Family Plan'));
});
test('viele Premium-Varianten zum gleichen Preis → SUBSCRIPTION', () => {
  assert.equal(classify({ price: 0, iapList: priced(['Deezer Premium', '14,99 €'], ['Deezer Premium+', '14,99 €'], ['Deezer Premium for Germany', '14,99 €']) }).pricingModel, MODELS.SUBSCRIPTION);
});
test('verschiedene Einmal-Pakete bleiben ONE_TIME_IAP', () => {
  assert.equal(classify({ price: 0, iapList: priced(['Wörterbuch Pro Offline', '14,99 €'], ['Wörterbuch Pro', '9,99 €'], ['Wörterbuch Offline', '9,99 €']) }).pricingModel, MODELS.ONE_TIME_IAP);
});
test('Freischaltpreis: Lifetime bevorzugt, Münzen/Trinkgeld ignoriert', () => {
  assert.equal(parsePrice('1.099,00\u00a0€'), 1099);
  assert.equal(parsePrice('4,99 €'), 4.99);
  assert.equal(unlockPrice(priced(['Lifetime', '29,99 €'], ['Sound Pack', '2,99 €'], ['Trinkgeld', '0,99 €'])).price, 29.99);
  assert.equal(unlockPrice(priced(['Pro-Freischaltung', '9,99 €'], ['Synth Pack', '2,99 €'])).price, 9.99);
  assert.equal(unlockPrice(priced(['100 Münzen', '0,99 €'])), null);
  assert.equal(unlockPrice(priced(['Vollversion', '2,99 €'], ['Premium-Themen-Paket', '0,99 €'], ['Theme-Editor', '0,99 €'])).price, 2.99);
});
console.log(`${passed} Tests bestanden`);
