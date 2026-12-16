// Probe: replicate verbatim the credit-note branch in
// src/tools/suite/calc-suite.ts (lines 4-7 money, 58-70 parseLineItems,
// 853-883 credit-note branch). Only difference: `today` is injected as a
// fixed string (2026-12-15) instead of new Date().toISOString().slice(0,10)
// so outputs are deterministic; length is unchanged (10-char date).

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

function buildCreditNote(values, today) {
  const title = 'CREDIT NOTE';
  const from = String(values.business || '');
  const to = String(values.customer || '');
  const currency = String(values.currency || 'USD').toUpperCase();
  const items = parseLineItems(String(values.items || ''));
  const total = items.reduce((a, b) => a + b.total, 0);
  const doc = [
    `====================================================`,
    `${title} · ${today}`,
    `Issuer:    ${from}`,
    `Recipient: ${to}`,
    `====================================================`,
    ...items.map((it) => `${it.name.padEnd(28)} x${String(it.qty).padEnd(5)} ${money(it.total, currency)}`),
    `TOTAL: ${money(total, currency)}`,
    `====================================================`,
  ].join('\n');
  return {
    meta: `${title} (${items.length} item(s))`,
    document: doc,
    filename: `credit-note-${today}.txt`,
    items,
    total,
  };
}

const TODAY = '2026-12-15';

const cases = {
  defaultsEmpty: { business: '', customer: '', currency: 'USD', items: '' },
  worked: {
    business: 'Merrick Print Co',
    customer: 'Alder Café Ltd',
    currency: 'USD',
    items: 'Duplicate Charge Refund | 1 | 120\nReturned damaged stock | 2 | 45.25\nPostage credit | 1 | 9.50',
  },
  eurSeenInScratch: {
    business: 'Brightpath Consulting Ltd',
    customer: 'Harbor & Pine Retail Co',
    currency: 'EUR',
    items: 'Damaged Laptop Refund | 2 | 450\nExpedited Shipping Credit | 1 | 75.50',
  },
  singleFixtureLike: { business: 'Test Issuer', customer: 'Test Client', currency: 'USD', items: 'Duplicate Charge Refund | 1 | 120' },
  edgesQtyPrice: {
    business: 'Edge Issuer',
    customer: 'Edge Client',
    currency: 'usd',
    // qty 0 ->1 ; qty -2 ->0 ; qty abc ->1 ; price -5 ->0 ; price abc ->0 ; missing parts
    items: [
      'ZeroQty | 0 | 10',
      'NegativeQty | -2 | 10',
      'TextQty | abc | 10',
      'NegativePrice | 3 | -5',
      'TextPrice | 2 | abc',
      'OnlyName',
      'NameQty | 2',
      '| 4 | 25',
      'ExtraParts | 2 | 10 | ignored',
      '',
      '   ',
      'Fractional | 2.5 | 10',
    ].join('\n'),
  },
  longNameAndThousands: {
    business: 'Long Name Issuer',
    customer: 'Long Name Client',
    currency: 'EUR',
    items: 'A very long credit reason that exceeds twenty eight characters | 12 | 1234.5\nSmall | 1 | 0.005',
  },
  emptyCurrency: { business: 'I', customer: 'C', currency: '', items: 'Item A | 1 | 10' },
  blankItemsOnlySpaces: { business: 'I', customer: 'C', currency: 'USD', items: '  \n\n  ' },
};

for (const [name, values] of Object.entries(cases)) {
  const r = buildCreditNote(values, TODAY);
  console.log(`\n===== ${name} =====`);
  console.log(`meta: ${r.meta}`);
  console.log(`filename: ${r.filename}`);
  console.log(`bytes(utf8): ${Buffer.byteLength(r.document, 'utf8')}`);
  console.log(`parsed: ${JSON.stringify(r.items)}`);
  console.log('---document---');
  console.log(r.document);
  console.log('---document JSON---');
  console.log(JSON.stringify(r.document));
  console.log('---end---');
}

// Equivalence check against .scratch/results/credit-note.json shape:
// EUR case above must match its output lines apart from the date.
const eur = buildCreditNote(cases.eurSeenInScratch, '2026-12-12');
console.log('\n===== equivalence EUR 2026-12-12 =====');
console.log(eur.document);
console.log(`bytes: ${Buffer.byteLength(eur.document, 'utf8')} (scratch download was 367 bytes)`);
