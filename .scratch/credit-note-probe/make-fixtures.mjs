// Generates tests/fixtures/examples/credit-note/*.txt from the same verbatim
// replication used in probe.mjs. __DATE__ stands for the UTC date the live
// tool stamps (YYYY-MM-DD); tests replace it before comparing.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const money = (n, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function parseLineItems(raw) {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|').map((s) => s.trim());
      const name = parts[0] || 'Item';
      const qty = Math.max(0, Number(parts[1] ?? 1) || 1);
      const price = Math.max(0, Number(parts[2] ?? 0) || 0);
      return { name, qty, price, total: qty * price };
    });
}

function build(values, today) {
  const title = 'CREDIT NOTE';
  const from = String(values.business || '');
  const to = String(values.customer || '');
  const currency = String(values.currency || 'USD').toUpperCase();
  const items = parseLineItems(String(values.items || ''));
  const total = items.reduce((a, b) => a + b.total, 0);
  return [
    `====================================================`,
    `${title} · ${today}`,
    `Issuer:    ${from}`,
    `Recipient: ${to}`,
    `====================================================`,
    ...items.map((it) => `${it.name.padEnd(28)} x${String(it.qty).padEnd(5)} ${money(it.total, currency)}`),
    `TOTAL: ${money(total, currency)}`,
    `====================================================`,
  ].join('\n');
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), '../../tests/fixtures/examples/credit-note');

const fixtures = {
  'worked-example.txt': {
    business: 'Merrick Print Co',
    customer: 'Alder Café Ltd',
    currency: 'USD',
    items: 'Duplicate Charge Refund | 1 | 120\nReturned damaged stock | 2 | 45.25\nPostage credit | 1 | 9.50',
  },
  'empty.txt': { business: '', customer: '', currency: 'USD', items: '' },
  'edges.txt': {
    business: 'Edge Issuer',
    customer: 'Edge Client',
    currency: 'usd',
    items: 'ZeroQty | 0 | 10\nNegativeQty | -2 | 10\nNegativePrice | 3 | -5\nOnlyName\n| 4 | 25\nFractional | 2.5 | 10\n\nExtraParts | 2 | 10 | ignored',
  },
  'empty-currency.txt': { business: 'I', customer: 'C', currency: '', items: 'Item A | 1 | 10' },
};

for (const [name, values] of Object.entries(fixtures)) {
  const doc = build(values, '__DATE__');
  writeFileSync(join(outDir, name), doc, 'utf8');
  const dated = build(values, '2026-12-15');
  console.log(name, 'dated-bytes=', Buffer.byteLength(dated, 'utf8'), 'lines=', dated.split('\n').length);
  console.log(dated);
  console.log('---');
}
