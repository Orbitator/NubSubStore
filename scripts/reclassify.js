#!/usr/bin/env node
// Wendet den (ggf. angepassten) Klassifizierer erneut auf data/apps.json an – ohne Netzwerkzugriff.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify, MODEL_LABELS } from '../public/classifier.js';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'apps.json');
const data = JSON.parse(await fs.readFile(OUT, 'utf8'));
let changed = 0;
for (const a of data.apps) {
  const parsed = a.hasInAppPurchases !== null || (a.iapList?.length ?? 0) > 0 || a.pricingModel !== 'UNKNOWN';
  const c = classify({ price: a.price, iapList: a.iapList, hasInAppPurchases: a.hasInAppPurchases, parsed });
  if (c.pricingModel !== a.pricingModel) changed++;
  Object.assign(a, { pricingModel: c.pricingModel, confidence: c.confidence, classificationReasons: c.reasons });
}
data.stats = data.apps.reduce((s, a) => ((s[a.pricingModel] = (s[a.pricingModel] || 0) + 1), s), {});
data.generatedAt = new Date().toISOString();
await fs.writeFile(OUT, JSON.stringify(data, null, 1));
console.log(`${data.apps.length} Apps neu klassifiziert, ${changed} geändert.`);
for (const [k, v] of Object.entries(data.stats)) console.log(`   ${MODEL_LABELS[k].padEnd(32)} ${v}`);
