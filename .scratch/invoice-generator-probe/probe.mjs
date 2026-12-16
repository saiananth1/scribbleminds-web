// Verbatim replication of the invoice-generator processor:
//   - money()            src/tools/suite/calc-suite.ts lines 6-7
//   - parseLineItems()   src/tools/suite/calc-suite.ts lines 58-70
//   - num() reader       src/tools/suite/calc-suite.ts lines 75-78
//   - invoice branch     src/tools/suite/calc-suite.ts lines 495-525
//     (slug === 'invoice-generator' takes docType 'INVOICE' at line 496)
// Registry (src/tools/suite/registry.ts lines 1506-1528): business tool,
// action "Generate Invoice"; fields business (text), customer (text),
// currency (text, initial 'USD'), taxRate (number, initial 10, min 0),
// items (textarea, rows 5, monospace); labels "From (Business)",
// "Bill to (Client)", "Currency", "Tax (%)",
// "Line items (`Name | Qty | Unit Price`)".
// Equivalence: same parsing, same IEEE-754 arithmetic, same Intl en-US
// two-decimal money formatting, same template lines -- so meta/document
// strings are byte-identical to the processor output. ONE documented
// deviation: the processor stamps the document with
// new Date().toISOString().slice(0, 10) (line 506) and names the download
// invoice-<date>.txt (line 523); here `today` is injected and fixed at
// 2026-05-20. The Playwright spec installs that same frozen clock
// (2026-05-20T12:00:00Z) before replaying, so live output matches.
//
// Rendering facts verified in src/tools/workbench-client.ts: the returned
// `document` is shown verbatim in a <pre class="wb-pre wb-doc-preview">
// (lines 206-210), the downloads[] entry becomes a "Download
// invoice-<date>.txt" link for a plain-text Blob (lines 172-181, 523),
// and a "Print / Save as PDF" button calls window.print() (lines
// 212-217). There is no HTML or PDF rendering of the invoice itself.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const FIXED_TODAY = '2026-05-20';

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

function processInvoice(values, today = FIXED_TODAY) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const docType = 'INVOICE';
  const business = String(values.business || '');
  const customer = String(values.customer || '');
  const currency = String(values.currency || 'USD').toUpperCase();
  const taxRate = Math.max(0, num('taxRate', 0));
  const items = parseLineItems(String(values.items || ''));
  if (!items.length) throw new Error('Add at least one line item (`Name | Qty | Unit Price`).');
  const subtotal = items.reduce((s, x) => s + x.total, 0);
  const tax = subtotal * (taxRate / 100);
  const grand = subtotal + tax;
  const doc = [
    `====================================================`,
    `${docType} · ${today}`,
    `From: ${business}`,
    `To:   ${customer}`,
    `====================================================`,
    ...items.map((it) => `${it.name.padEnd(28)} x${String(it.qty).padEnd(5)} ${money(it.price, currency).padStart(12)} = ${money(it.total, currency)}`),
    `----------------------------------------------------`,
    `Subtotal: ${money(subtotal, currency)}`,
    ...(taxRate > 0 ? [`Tax (${taxRate}%): ${money(tax, currency)}`] : []),
    `TOTAL:    ${money(grand, currency)}`,
    `====================================================`,
  ].join('\n');
  return {
    meta: `${docType} total: ${money(grand, currency)}`,
    document: doc,
    filename: `${docType.toLowerCase()}-${today}.txt`,
  };
}

// Typed UI strings -> raw values as the workbench delivers them: an empty
// number field arrives as null (Number(null) === 0, finite, so num()
// uses 0, not its fallback); text fields arrive as typed.
const raw = (s) => (s === '' ? null : Number(s));

// Hand-derived expectations. `hand` lists the [name, qty, price] triples
// each items string must parse to (the fallback/floor rules are worked
// out by hand in the comments); meta and totals are summed by hand from
// those triples and formatted as money() formats them.
const specs = [
  {
    name: 'worked example three items with tax 10',
    input: {
      business: 'Acme Studio', customer: 'Northwind Ltd', currency: 'USD', taxRate: '10',
      items: 'Logo design | 1 | 450\nHosting setup | 2 | 75\nExtra pages | 4 | 60',
    },
    // 450 + 2*75 + 4*60 = 840; tax 84.00; grand 924.00.
    hand: [['Logo design', 1, 450], ['Hosting setup', 2, 75], ['Extra pages', 4, 60]],
    meta: 'INVOICE total: USD 924.00',
    live: true,
  },
  {
    name: 'missing price field counts as zero',
    input: {
      business: 'Acme Studio', customer: 'Northwind Ltd', currency: 'USD', taxRate: '10',
      items: 'Consultation | 2\nMaterials | 1 | 50',
    },
    // No third segment: Number(undefined ?? 0) = 0, so the line totals 0
    // and only Materials (50) reaches the subtotal; tax 5.00, grand 55.00.
    hand: [['Consultation', 2, 0], ['Materials', 1, 50]],
    meta: 'INVOICE total: USD 55.00',
    live: true,
  },
  {
    name: 'extra pipe segments are ignored and zero tax omits the tax line',
    input: {
      business: 'Acme Studio', customer: 'Northwind Ltd', currency: 'USD', taxRate: '0',
      items: 'Widget | 2 | 25 | ignored | also ignored',
    },
    // Only parts[0..2] are read; taxRate 0 suppresses the Tax line, so
    // TOTAL repeats the 50.00 subtotal.
    hand: [['Widget', 2, 25]],
    meta: 'INVOICE total: USD 50.00',
    live: true,
  },
  {
    name: 'blank lines between items are dropped',
    input: {
      business: 'Acme Studio', customer: 'Northwind Ltd', currency: 'USD', taxRate: '10',
      items: '\nDesign | 1 | 300\n\n\nHosting | 1 | 100\n',
    },
    // Lines are trimmed and empties filtered before parsing: 300 + 100
    // = 400; tax 40.00; grand 440.00.
    hand: [['Design', 1, 300], ['Hosting', 1, 100]],
    meta: 'INVOICE total: USD 440.00',
    live: true,
  },
  {
    name: 'qty zero falls back to one and negative qty and price floor to zero',
    input: {
      business: 'Acme Studio', customer: 'Northwind Ltd', currency: 'USD', taxRate: '0',
      items: 'Free sample | 0 | 99\nReturned | -2 | 50\nRebate | 1 | -25',
    },
    // Number('0') || 1 = 1, so qty 0 bills as 1 (99.00). Number('-2') is
    // truthy, then Math.max(0, -2) = 0, so Returned totals 0.00 despite
    // its 50 price. Number('-25') floors to price 0 the same way.
    hand: [['Free sample', 1, 99], ['Returned', 0, 50], ['Rebate', 1, 0]],
    meta: 'INVOICE total: USD 99.00',
    live: true,
  },
  {
    name: 'fractional cents three times ten cents with tax',
    input: {
      business: 'Acme Studio', customer: 'Northwind Ltd', currency: 'USD', taxRate: '10',
      items: 'Candy | 3 | 0.10',
    },
    // 3 * 0.10 = 0.30000000000000004 (displays USD 0.30); tax on the
    // unrounded subtotal is 0.030000000000000002 (USD 0.03); grand
    // 0.33000000000000007 displays USD 0.33.
    hand: [['Candy', 3, 0.1]],
    meta: 'INVOICE total: USD 0.33',
    live: true,
  },
  {
    name: 'unit price display rounds independently of the line total',
    input: {
      business: 'Acme Studio', customer: 'Northwind Ltd', currency: 'USD', taxRate: '0',
      items: 'Pen | 2 | 0.115',
    },
    // money(0.115) displays USD 0.12 (Intl rounds the stored value up),
    // while the unrounded total 2 * 0.115 = 0.23 displays USD 0.23 --
    // two displayed units (0.24) would not match the displayed total.
    hand: [['Pen', 2, 0.115]],
    meta: 'INVOICE total: USD 0.23',
    live: true,
  },
  {
    name: 'custom currency string is uppercased as a prefix',
    input: {
      business: 'Atelier Nord', customer: 'Berlin GmbH', currency: 'eur', taxRate: '10',
      items: 'Design | 1 | 100',
    },
    // currency is uppercased (line 499) and printed before every amount:
    // subtotal EUR 100.00, tax EUR 10.00, grand EUR 110.00.
    hand: [['Design', 1, 100]],
    meta: 'INVOICE total: EUR 110.00',
    live: true,
  },
  {
    name: 'empty business and customer print blank From and To lines',
    input: {
      business: '', customer: '', currency: 'USD', taxRate: '10',
      items: 'Design | 1 | 100',
    },
    // Both names default to '' (lines 497-498): the document keeps
    // "From: " and "To:   " with nothing after them; grand 110.00.
    hand: [['Design', 1, 100]],
    meta: 'INVOICE total: USD 110.00',
    live: true,
  },
  {
    name: 'malformed line without pipes is one item at qty one price zero',
    input: {
      business: 'Acme Studio', customer: 'Northwind Ltd', currency: 'USD', taxRate: '10',
      items: 'Consulting',
    },
    // No '|': parts[1] and parts[2] are undefined, so qty defaults to 1
    // and price to 0 -- a zero invoice that still prints a Tax (10%)
    // line of USD 0.00 because taxRate > 0.
    hand: [['Consulting', 1, 0]],
    meta: 'INVOICE total: USD 0.00',
    live: true,
  },
  {
    name: 'empty items is refused',
    input: {
      business: 'Acme Studio', customer: 'Northwind Ltd', currency: 'USD', taxRate: '10',
      items: '',
    },
    hand: null,
    meta: null,
    error: 'Add at least one line item (`Name | Qty | Unit Price`).',
    live: true,
  },
  {
    name: 'blank lines only items is refused',
    input: {
      business: 'Acme Studio', customer: 'Northwind Ltd', currency: 'USD', taxRate: '10',
      items: '\n\n  \n',
    },
    hand: null,
    meta: null,
    error: 'Add at least one line item (`Name | Qty | Unit Price`).',
    live: true,
  },
];

const cases = specs.map((spec) => {
  const { input } = spec;
  const values = {
    business: input.business,
    customer: input.customer,
    currency: input.currency,
    taxRate: raw(input.taxRate),
    items: input.items,
  };

  if (spec.error) {
    assert.equal(parseLineItems(input.items).length, 0, `${spec.name}: expected no parsed items`);
    let thrown = null;
    try {
      processInvoice(values);
    } catch (err) {
      thrown = err;
    }
    assert.ok(thrown, `${spec.name}: expected a refusal`);
    assert.equal(thrown.message, spec.error, `${spec.name}: error mismatch vs hand-derived literal`);
    console.log(`${spec.name}: error=${JSON.stringify(thrown.message)}`);
    return { name: spec.name, input, expected: null, error: thrown.message, live: spec.live };
  }

  const parsed = parseLineItems(input.items);
  assert.deepEqual(
    parsed.map((it) => [it.name, it.qty, it.price]),
    spec.hand,
    `${spec.name}: parsed items mismatch vs hand-derived triples`,
  );

  // Independent summation from the hand triples (not from the ported
  // parse): subtotal = sum(qty*price), tax = subtotal * rate/100,
  // grand = subtotal + tax, with the currency uppercased as coded.
  const currency = (input.currency || 'USD').toUpperCase();
  const rate = Math.max(0, raw(input.taxRate) ?? 0);
  const subtotal = spec.hand.reduce((s, [, q, p]) => s + q * p, 0);
  const grand = subtotal + subtotal * (rate / 100);

  const out = processInvoice(values);
  assert.equal(out.meta, spec.meta, `${spec.name}: meta mismatch vs hand-derived literal`);
  assert.equal(out.meta, `INVOICE total: ${money(grand, currency)}`, `${spec.name}: meta mismatch vs independent sum`);
  assert.equal(out.filename, `invoice-${FIXED_TODAY}.txt`, `${spec.name}: filename mismatch`);
  assert.ok(out.document.startsWith('====================================================\nINVOICE · 2026-05-20\n'), `${spec.name}: header mismatch`);
  assert.ok(out.document.includes(`\nSubtotal: ${money(subtotal, currency)}\n`), `${spec.name}: subtotal line mismatch`);
  assert.ok(out.document.includes(`\nTOTAL:    ${money(grand, currency)}\n====================================================`), `${spec.name}: total block mismatch`);
  if (rate > 0) {
    assert.ok(out.document.includes(`\nTax (${rate}%): ${money(subtotal * (rate / 100), currency)}\n`), `${spec.name}: tax line mismatch`);
  } else {
    assert.ok(!out.document.includes('\nTax ('), `${spec.name}: zero tax must omit the Tax line`);
  }
  console.log(`${spec.name}: meta=${JSON.stringify(out.meta)} filename=${JSON.stringify(out.filename)}`);
  return {
    name: spec.name,
    input,
    expected: { meta: out.meta, document: out.document, filename: out.filename },
    error: null,
    live: spec.live,
  };
});

// Case-specific display checks that the generic assertions cannot see.
const byName = new Map(cases.map((c) => [c.name, c]));
const roundingDoc = byName.get('unit price display rounds independently of the line total').expected.document;
assert.ok(roundingDoc.includes('USD 0.12'), 'rounding case: unit price must display USD 0.12');
assert.ok(roundingDoc.includes('= USD 0.23'), 'rounding case: line total must display USD 0.23');
const emptyNamesDoc = byName.get('empty business and customer print blank From and To lines').expected.document;
assert.ok(emptyNamesDoc.includes('\nFrom: \nTo:   \n'), 'empty-names case: blank From/To lines mismatch');
const extraDoc = byName.get('extra pipe segments are ignored and zero tax omits the tax line').expected.document;
assert.ok(!extraDoc.includes('ignored'), 'extra-segments case: trailing segments must not appear');
console.log('case-specific display checks passed');

console.log('--- worked example document (verbatim) ---');
console.log(byName.get('worked example three items with tax 10').expected.document);
console.log('--- end worked example ---');

const out = fileURLToPath(new URL('../../tests/fixtures/examples/invoice-generator/cases.json', import.meta.url));
mkdirSync(new URL('../../tests/fixtures/examples/invoice-generator/', import.meta.url), { recursive: true });
writeFileSync(out, `${JSON.stringify({ cases }, null, 2)}\n`);
console.log(`wrote ${out} (${cases.length} cases)`);
