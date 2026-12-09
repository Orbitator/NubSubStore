// Tests für den Produktseiten-Parser mit synthetischem Markup (Struktur wie apps.apple.com, Stand 2026).
import assert from 'node:assert/strict';
import { parseProductPage, extractTrackId } from '../lib/appstore.js';

const page = (shelf, flag) => `<!doctype html><html><head>
<script id=software-application type="application/ld+json">{"@type":"SoftwareApplication","name":"X","description":"Beschreibung der App"}</script>
<script type="application/json" id="serialized-server-data">${JSON.stringify({ data: [{ data: {
  titleOfferDisplayProperties: { hasInAppPurchases: flag },
  shelfMapping: {
    information: { items: shelf },
    similarItems: { items: [{ offerDisplayProperties: { hasInAppPurchases: !flag } },
      { $kind: 'Annotation', title: 'In-App-Käufe', items: [{ $kind: 'textPair', leadingText: 'FREMD Monatsabo', trailingText: '1 €' }] }] },
  } } }] })}</script></head><body></body></html>`;

const ann = (...pairs) => [{ $kind: 'Annotation', title: 'Anbieter', summary: 'X' },
  { $kind: 'Annotation', title: 'In-App-Käufe', summary: 'Ja', items: pairs.map(([a, b]) => ({ $kind: 'textPair', leadingText: a, trailingText: b })) }];

let r = parseProductPage(page(ann(['Jahresabonnement', '39,99 €'], ['Lifetime', '99,99 €']), true));
assert.equal(r.parsed, true);
assert.equal(r.hasInAppPurchases, true);
assert.deepEqual(r.iapList, [{ title: 'Jahresabonnement', price: '39,99 €' }, { title: 'Lifetime', price: '99,99 €' }]);
assert.equal(r.description, 'Beschreibung der App');

r = parseProductPage(page([{ $kind: 'Annotation', title: 'Anbieter', summary: 'X' }], false));
assert.equal(r.hasInAppPurchases, false, 'Lockups ähnlicher Apps dürfen nicht zählen');
assert.deepEqual(r.iapList, []);

assert.equal(extractTrackId('https://apps.apple.com/de/app/reeder/id1529448980?l=en'), 1529448980);
assert.equal(extractTrackId('1529448980'), 1529448980);
assert.equal(extractTrackId('Reeder'), null);
console.log('Parser-Tests bestanden');
