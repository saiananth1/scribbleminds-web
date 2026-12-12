import { processCalcExtras } from './calc-extras';
import type { WorkbenchSuiteProcessor } from '../types';

const fmt = (n: number, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);
const money = (n: number, currency = 'USD') =>
  `${currency ? `${currency} ` : ''}${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

const LENGTH_M: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 };
const WEIGHT_KG: Record<string, number> = { mg: 1e-6, g: 0.001, kg: 1, t: 1000, oz: 0.0283495231, lb: 0.45359237 };
const AREA_M2: Record<string, number> = { mm2: 1e-6, cm2: 1e-4, m2: 1, ha: 10000, km2: 1e6, ft2: 0.09290304, acre: 4046.8564224 };
const VOL_L: Record<string, number> = { ml: 0.001, l: 1, m3: 1000, tsp: 0.00492892, tbsp: 0.0147868, cup: 0.236588, gal: 3.78541 };
const BYTES_B: Record<string, number> = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4, PB: 1024 ** 5 };

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

function intToWords(n: number): string {
  if (!Number.isFinite(n)) return 'Invalid number';
  const num = Math.trunc(n);
  if (num === 0) return 'zero';
  if (num < 0) return `minus ${intToWords(-num)}`;
  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const scales = ['', 'thousand', 'million', 'billion', 'trillion'];
  const chunk = (x: number): string => {
    const parts: string[] = [];
    if (x >= 100) {
      parts.push(`${ones[Math.floor(x / 100)]} hundred`);
      x %= 100;
    }
    if (x >= 20) {
      parts.push(tens[Math.floor(x / 10)] + (x % 10 ? `-${ones[x % 10]}` : ''));
    } else if (x > 0) {
      parts.push(ones[x]);
    }
    return parts.join(' ');
  };
  const words: string[] = [];
  let rem = num;
  let scale = 0;
  while (rem > 0) {
    const part = rem % 1000;
    if (part > 0) words.unshift(scales[scale] ? `${chunk(part)} ${scales[scale]}` : chunk(part));
    rem = Math.floor(rem / 1000);
    scale += 1;
  }
  return words.join(' ');
}

function parseLineItems(raw: string) {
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

export const processCalcSuite: WorkbenchSuiteProcessor = async (slug, values) => {
  const extra = await processCalcExtras(slug, values);
  if (extra) return extra;
  const num = (k: string, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };

  if (slug === 'unit-converter' || slug === 'length-converter' || slug === 'weight-converter' || slug === 'bytes-converter' || slug === 'area-converter' || slug === 'volume-converter') {
    const value = num('value', 1);
    const from = String(values.from || '');
    const to = String(values.to || '');
    const table = slug === 'weight-converter' ? WEIGHT_KG
      : slug === 'bytes-converter' ? BYTES_B
        : slug === 'area-converter' ? AREA_M2
          : slug === 'volume-converter' ? VOL_L
            : LENGTH_M;
    if (!(from in table) || !(to in table)) throw new Error('Select matching source and target units.');
    const base = value * table[from];
    const result = base / table[to];
    return {
      meta: `${fmt(value, 6)} ${from} = ${fmt(result, 6)} ${to}`,
      rows: [['Unit', 'Value'], ...Object.entries(table).map(([u, factor]) => [u, fmt(base / factor, 6)])],
    };
  }

  if (slug === 'temperature-converter') {
    const value = num('value', 25);
    const from = String(values.from || 'C');
    const c = from === 'F' ? (value - 32) * (5 / 9) : from === 'K' ? value - 273.15 : value;
    const f = c * (9 / 5) + 32;
    const k = c + 273.15;
    return {
      meta: `${fmt(c, 2)} °C · ${fmt(f, 2)} °F · ${fmt(k, 2)} K`,
      rows: [['Scale', 'Temperature'], ['Celsius (°C)', fmt(c, 4)], ['Fahrenheit (°F)', fmt(f, 4)], ['Kelvin (K)', fmt(k, 4)]],
    };
  }

  if (slug === 'aspect-ratio') {
    const w = Math.max(1, Math.round(num('width', 1920)));
    const h = Math.max(1, Math.round(num('height', 1080)));
    const d = gcd(w, h);
    const rw = w / d;
    const rh = h / d;
    return {
      meta: `${w} × ${h} → Ratio ${rw}:${rh}`,
      rows: [
        ['Property', 'Value'],
        ['Simplified Ratio', `${rw}:${rh}`],
        ['Decimal Ratio', (w / h).toFixed(4)],
        ['Total Pixels', `${(w * h).toLocaleString()} px (${((w * h) / 1e6).toFixed(2)} MP)`],
        ['720p equivalent width', `${Math.round(720 * (w / h))} × 720`],
        ['1080p equivalent width', `${Math.round(1080 * (w / h))} × 1080`],
      ],
    };
  }

  if (slug === 'percentage-calculator') {
    const a = num('a', 25);
    const b = num('b', 200);
    return {
      rows: [
        ['Calculation', 'Result'],
        [`${a}% of ${b}`, fmt((a / 100) * b, 4)],
        [`${a} is what % of ${b}`, b === 0 ? '∞' : `${fmt((a / b) * 100, 4)}%`],
        [`% change from ${a} to ${b}`, a === 0 ? '∞' : `${fmt(((b - a) / a) * 100, 4)}%`],
      ],
    };
  }

  if (slug === 'percentage-change') {
    const fromVal = num('from', 100);
    const toVal = num('to', 125);
    if (fromVal === 0) throw new Error('Initial value cannot be zero.');
    const diff = toVal - fromVal;
    const pct = (diff / fromVal) * 100;
    return {
      meta: `${pct >= 0 ? '+' : ''}${fmt(pct, 2)}% (${diff >= 0 ? '+' : ''}${fmt(diff, 4)})`,
      rows: [['Metric', 'Value'], ['Initial', fmt(fromVal, 4)], ['Final', fmt(toVal, 4)], ['Difference', fmt(diff, 4)], ['Change (%)', `${fmt(pct, 4)}%`]],
    };
  }

  if (slug === 'prime-checker') {
    const n = Math.trunc(num('value', 97));
    if (n < 2 || n > 1e12) throw new Error('Enter an integer between 2 and 1,000,000,000,000.');
    let divisor = 0;
    if (n % 2 === 0 && n !== 2) divisor = 2;
    else {
      for (let i = 3; i * i <= n; i += 2) {
        if (n % i === 0) { divisor = i; break; }
      }
    }
    return {
      meta: divisor === 0 ? `${n} is prime.` : `${n} is composite (divisible by ${divisor}).`,
      text: divisor === 0 ? `${n} is a PRIME number.` : `${n} is NOT prime.\nSmallest factor: ${divisor} × ${n / divisor}`,
    };
  }

  if (slug === 'gcd-lcm') {
    const a = Math.abs(Math.trunc(num('a', 48)));
    const b = Math.abs(Math.trunc(num('b', 18)));
    if (!a || !b) throw new Error('Enter two non-zero integers.');
    const g = gcd(a, b);
    const l = (a / g) * b;
    return {
      meta: `GCD = ${g} · LCM = ${l}`,
      rows: [['Metric', 'Value'], ['GCD (Greatest Common Divisor)', String(g)], ['LCM (Least Common Multiple)', String(l)], ['Simplified Fraction', `${a / g} / ${b / g}`]],
    };
  }

  if (slug === 'factorial-calculator') {
    const n = Math.trunc(num('value', 10));
    if (n < 0 || n > 170) throw new Error('Enter an integer from 0 to 170.');
    let res = 1;
    for (let i = 2; i <= n; i += 1) res *= i;
    return { meta: `${n}!`, text: `${n}! = ${res}` };
  }

  if (slug === 'quadratic-solver') {
    const a = num('a', 1);
    const b = num('b', -3);
    const c = num('c', 2);
    if (a === 0) throw new Error('Coefficient a must be non-zero.');
    const disc = b * b - 4 * a * c;
    if (disc > 0) {
      const x1 = (-b + Math.sqrt(disc)) / (2 * a);
      const x2 = (-b - Math.sqrt(disc)) / (2 * a);
      return { meta: `Two real roots (Δ = ${fmt(disc, 4)})`, text: `x₁ = ${fmt(x1, 6)}\nx₂ = ${fmt(x2, 6)}` };
    }
    if (disc === 0) {
      return { meta: 'One repeated real root (Δ = 0)', text: `x = ${fmt(-b / (2 * a), 6)}` };
    }
    const real = -b / (2 * a);
    const imag = Math.sqrt(-disc) / (2 * a);
    return { meta: `Two complex roots (Δ = ${fmt(disc, 4)})`, text: `x₁ = ${fmt(real, 4)} + ${fmt(imag, 4)}i\nx₂ = ${fmt(real, 4)} - ${fmt(imag, 4)}i` };
  }

  if (slug === 'roman-numerals') {
    const raw = String(values.input || '2026').trim().toUpperCase();
    if (/^\d+$/.test(raw)) {
      let n = Number(raw);
      if (n < 1 || n > 3999) throw new Error('Enter an integer between 1 and 3999.');
      const map: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
      let out = '';
      for (const [val, sym] of map) {
        while (n >= val) { out += sym; n -= val; }
      }
      return { meta: `${raw} → ${out}`, text: out };
    }
    const vals: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    if (!/^[IVXLCDM]+$/.test(raw)) throw new Error('Enter a decimal integer (1–3999) or valid Roman numeral.');
    let total = 0;
    for (let i = 0; i < raw.length; i += 1) {
      const curr = vals[raw[i]];
      const next = vals[raw[i + 1]] ?? 0;
      total += curr < next ? -curr : curr;
    }
    return { meta: `${raw} → ${total}`, text: String(total) };
  }

  if (slug === 'number-to-words') {
    const n = num('value', 2026);
    const words = intToWords(n);
    return { meta: String(Math.trunc(n)), text: words.charAt(0).toUpperCase() + words.slice(1) };
  }

  if (slug === 'date-difference' || slug === 'working-days') {
    const d1 = new Date(`${String(values.start || '2026-01-01')}T00:00:00Z`);
    const d2 = new Date(`${String(values.end || '2026-12-31')}T00:00:00Z`);
    if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) throw new Error('Select valid start and end dates.');
    const [start, end] = d1 <= d2 ? [d1, d2] : [d2, d1];
    const totalDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
    let weekdays = 0;
    const cursor = new Date(start);
    while (cursor <= end) {
      const day = cursor.getUTCDay();
      if (day !== 0 && day !== 6) weekdays += 1;
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return {
      meta: `${totalDays} calendar day(s) · ${weekdays} weekday(s)`,
      rows: [
        ['Metric', 'Value'],
        ['Calendar days', String(totalDays)],
        ['Weeks', `${(totalDays / 7).toFixed(2)} weeks`],
        ['Working days (Mon–Fri, inclusive)', String(weekdays)],
        ['Weekend days', String(totalDays + 1 - weekdays)],
      ],
    };
  }

  if (slug === 'add-days') {
    const base = new Date(`${String(values.start || '2026-01-01')}T00:00:00Z`);
    if (Number.isNaN(base.getTime())) throw new Error('Select a valid start date.');
    const days = Math.trunc(num('days', 30));
    base.setUTCDate(base.getUTCDate() + days);
    const iso = base.toISOString().slice(0, 10);
    return { meta: iso, text: `${iso} (${base.toUTCString().slice(0, 16)})` };
  }

  if (slug === 'age-calculator') {
    const dob = new Date(`${String(values.birthDate || '1995-06-15')}T00:00:00Z`);
    if (Number.isNaN(dob.getTime())) throw new Error('Select a valid birth date.');
    const now = new Date();
    let years = now.getUTCFullYear() - dob.getUTCFullYear();
    let months = now.getUTCMonth() - dob.getUTCMonth();
    let days = now.getUTCDate() - dob.getUTCDate();
    if (days < 0) {
      months -= 1;
      days += new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).getUTCDate();
    }
    if (months < 0) { years -= 1; months += 12; }
    const totalDays = Math.floor((now.getTime() - dob.getTime()) / 86_400_000);
    return {
      meta: `${years} years, ${months} months, ${days} days`,
      rows: [['Metric', 'Value'], ['Exact Age', `${years}y ${months}m ${days}d`], ['Total Days', totalDays.toLocaleString()], ['Total Weeks', Math.floor(totalDays / 7).toLocaleString()]],
    };
  }

  if (slug === 'compound-interest') {
    const p = Math.max(0, num('principal', 10000));
    const r = Math.max(0, num('rate', 7)) / 100;
    const years = Math.max(1, Math.min(100, num('years', 10)));
    const monthly = Math.max(0, num('monthly', 500));
    const n = Math.max(1, num('frequency', 12));
    const totalMonths = years * 12;
    let balance = p;
    for (let m = 1; m <= totalMonths; m += 1) {
      balance += monthly;
      if (m % (12 / Math.min(12, n)) === 0) {
        balance *= 1 + r / Math.min(12, n);
      }
    }
    const contributed = p + monthly * totalMonths;
    const interest = balance - contributed;
    return {
      meta: `Future value: ${money(balance, '')}`,
      rows: [
        ['Summary', 'Amount'],
        ['Future Balance', money(balance, '')],
        ['Total Contributions', money(contributed, '')],
        ['Total Interest Earned', money(interest, '')],
      ],
    };
  }

  if (slug === 'loan-calculator' || slug === 'mortgage-calculator') {
    const p = Math.max(1, num('principal', slug === 'mortgage-calculator' ? 300000 : 50000));
    const annualRate = Math.max(0, num('rate', 5)) / 100;
    const years = Math.max(1, num('years', slug === 'mortgage-calculator' ? 30 : 10));
    const mRate = annualRate / 12;
    const n = years * 12;
    const monthlyPay = mRate === 0 ? p / n : (p * mRate * (1 + mRate) ** n) / ((1 + mRate) ** n - 1);
    const totalPaid = monthlyPay * n;
    return {
      meta: `Monthly payment: ${money(monthlyPay, '')}`,
      rows: [
        ['Metric', 'Value'],
        ['Monthly Payment', money(monthlyPay, '')],
        ['Total Repayment', money(totalPaid, '')],
        ['Total Interest', money(totalPaid - p, '')],
      ],
    };
  }

  if (slug === 'salary-calculator') {
    const annual = Math.max(0, num('annual', 80000));
    const hours = Math.max(1, num('hours', 40));
    return {
      meta: `${money(annual / (hours * 52), '')}/hr`,
      rows: [
        ['Period', 'Gross Pay'],
        ['Hourly', money(annual / (hours * 52), '')],
        ['Weekly', money(annual / 52, '')],
        ['Bi-weekly', money(annual / 26, '')],
        ['Monthly', money(annual / 12, '')],
        ['Annual', money(annual, '')],
      ],
    };
  }

  if (slug === 'roi-calculator') {
    const invested = num('invested', 1000);
    const returned = num('returned', 1450);
    if (invested <= 0) throw new Error('Invested amount must be greater than zero.');
    const profit = returned - invested;
    const roi = (profit / invested) * 100;
    return {
      meta: `ROI: ${fmt(roi, 2)}%`,
      rows: [['Metric', 'Value'], ['Net Profit', money(profit, '')], ['ROI (%)', `${fmt(roi, 2)}%`], ['Return Multiple', `${(returned / invested).toFixed(2)}×`]],
    };
  }

  if (slug === 'tip-calculator' || slug === 'split-bill') {
    const amount = Math.max(0, num('amount', 120));
    const tipPct = Math.max(0, num('rate', 15));
    const people = Math.max(1, Math.round(num('people', 4)));
    const tip = amount * (tipPct / 100);
    const total = amount + tip;
    return {
      meta: `${money(total / people, '')} per person`,
      rows: [
        ['Item', 'Amount'],
        ['Subtotal', money(amount, '')],
        [`Tip (${tipPct}%)`, money(tip, '')],
        ['Total Bill', money(total, '')],
        [`Per Person (${people})`, money(total / people, '')],
      ],
    };
  }

  if (slug === 'bmi-calculator') {
    const kg = Math.max(1, num('weight', 70));
    const cm = Math.max(50, num('height', 175));
    const m = cm / 100;
    const bmi = kg / (m * m);
    const cat = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal range' : bmi < 30 ? 'Overweight' : 'Obese';
    return { meta: `BMI ${bmi.toFixed(1)} (${cat})`, rows: [['Metric', 'Result'], ['BMI', bmi.toFixed(2)], ['Category', cat]] };
  }

  if (slug === 'random-picker') {
    const items = String(values.input || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!items.length) throw new Error('Enter at least one option (one per line).');
    const idx = crypto.getRandomValues(new Uint32Array(1))[0] % items.length;
    return { meta: `Selected from ${items.length} choice(s)`, text: items[idx] };
  }

  if (slug === 'dice-roller') {
    const count = Math.max(1, Math.min(20, Math.round(num('count', 2))));
    const sides = Math.max(2, Math.min(100, Math.round(num('sides', 6))));
    const rolls = Array.from({ length: count }, () => (crypto.getRandomValues(new Uint32Array(1))[0] % sides) + 1);
    const sum = rolls.reduce((a, b) => a + b, 0);
    return { meta: `Rolled ${count}d${sides} · Sum = ${sum}`, text: `Rolls: ${rolls.join(', ')}\nTotal: ${sum}` };
  }

  if (slug === 'discount-calculator') {
    const price = Math.max(0, num('price', 100));
    const rate = Math.max(0, Math.min(100, num('rate', 20)));
    const savings = price * (rate / 100);
    return {
      meta: `Final price: ${money(price - savings, '')}`,
      rows: [['Field', 'Amount'], ['Original Price', money(price, '')], [`Discount (${rate}%)`, `-${money(savings, '')}`], ['Final Price', money(price - savings, '')]],
    };
  }

  if (slug === 'profit-margin' || slug === 'markup-calculator') {
    const price = Math.max(0.01, num('price', 100));
    const cost = Math.max(0, num('cost', 60));
    const profit = price - cost;
    const margin = (profit / price) * 100;
    const markup = cost > 0 ? (profit / cost) * 100 : 0;
    return {
      meta: `Margin ${fmt(margin, 2)}% · Markup ${fmt(markup, 2)}%`,
      rows: [['Metric', 'Value'], ['Sale Price', money(price, '')], ['Cost', money(cost, '')], ['Gross Profit', money(profit, '')], ['Gross Margin', `${fmt(margin, 2)}%`], ['Markup', `${fmt(markup, 2)}%`]],
    };
  }

  if (slug === 'break-even-calculator') {
    const fixed = Math.max(0, num('fixedCosts', 10000));
    const price = num('price', 50);
    const variable = Math.max(0, num('variableCost', 20));
    const contrib = price - variable;
    if (contrib <= 0) throw new Error('Unit selling price must exceed variable unit cost.');
    const units = Math.ceil(fixed / contrib);
    return {
      meta: `Break-even: ${units.toLocaleString()} units`,
      rows: [
        ['Metric', 'Value'],
        ['Contribution Margin / Unit', money(contrib, '')],
        ['Break-even Units', units.toLocaleString()],
        ['Break-even Revenue', money(units * price, '')],
      ],
    };
  }

  if (slug === 'vat-calculator') {
    const amount = Math.max(0, num('amount', 100));
    const rate = Math.max(0, num('rate', 20)) / 100;
    const addedTax = amount * rate;
    const netFromGross = amount / (1 + rate);
    return {
      rows: [
        ['Mode', 'Net', 'Tax', 'Gross'],
        ['Add VAT to net amount', money(amount, ''), money(addedTax, ''), money(amount + addedTax, '')],
        ['Extract VAT from gross amount', money(netFromGross, ''), money(amount - netFromGross, ''), money(amount, '')],
      ],
    };
  }

  if (slug === 'roas-calculator') {
    const revenue = Math.max(0, num('revenue', 12000));
    const spend = Math.max(0.01, num('spend', 3000));
    const roas = revenue / spend;
    return {
      meta: `ROAS: ${roas.toFixed(2)}× (${(roas * 100).toFixed(0)}%)`,
      rows: [['Metric', 'Value'], ['Ad Revenue', money(revenue, '')], ['Ad Spend', money(spend, '')], ['ROAS', `${roas.toFixed(2)}×`], ['Net Over Ad Spend', money(revenue - spend, '')]],
    };
  }

  if (slug === 'ctr-calculator' || slug === 'cpm-calculator' || slug === 'cpc-calculator') {
    const impressions = Math.max(1, num('impressions', 100000));
    const clicks = Math.max(0, num('clicks', 2400));
    const spend = Math.max(0, num('spend', 500));
    const ctr = (clicks / impressions) * 100;
    const cpm = (spend / impressions) * 1000;
    const cpc = clicks > 0 ? spend / clicks : 0;
    return {
      meta: `CTR ${ctr.toFixed(2)}% · CPM ${money(cpm, '')} · CPC ${money(cpc, '')}`,
      rows: [['Metric', 'Value'], ['CTR (Click-Through Rate)', `${ctr.toFixed(3)}%`], ['CPM (Cost per 1,000 Impr.)', money(cpm, '')], ['CPC (Cost per Click)', money(cpc, '')]],
    };
  }

  if (slug === 'freelance-rate-calculator') {
    const annual = Math.max(0, num('annual', 90000));
    const expenses = Math.max(0, num('expenses', 6000));
    const billableHours = Math.max(1, num('billableHours', 1200));
    const rate = (annual + expenses) / billableHours;
    return {
      meta: `Suggested rate: ${money(rate, '')}/hr`,
      rows: [['Metric', 'Amount'], ['Target Income + Expenses', money(annual + expenses, '')], ['Minimum Hourly Rate', money(rate, '')], ['Day Rate (8h)', money(rate * 8, '')]],
    };
  }

  if (slug === 'quote-generator' || slug === 'invoice-generator' || slug === 'receipt-generator') {
    const docType = slug === 'quote-generator' ? 'QUOTE' : slug === 'receipt-generator' ? 'RECEIPT' : 'INVOICE';
    const business = String(values.business || 'Scribbleminds Studio');
    const customer = String(values.customer || 'Client Name');
    const currency = String(values.currency || 'USD').toUpperCase();
    const taxRate = Math.max(0, num('taxRate', 0));
    const items = parseLineItems(String(values.items || ''));
    if (!items.length) throw new Error('Add at least one line item (`Name | Qty | Unit Price`).');
    const subtotal = items.reduce((s, x) => s + x.total, 0);
    const tax = subtotal * (taxRate / 100);
    const grand = subtotal + tax;
    const today = new Date().toISOString().slice(0, 10);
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
      downloads: [{ filename: `${docType.toLowerCase()}-${today}.txt`, blob: new Blob([doc], { type: 'text/plain' }) }],
    };
  }

  if (slug === 'barcode-generator' || slug === 'ean-barcode' || slug === 'upc-barcode') {
    const raw = String(values.input || (slug === 'ean-barcode' ? '400638133393' : slug === 'upc-barcode' ? '03600029145' : 'SCRIBBLEMINDS-2026')).trim();
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let bars = '';
    let label = raw;
    if (slug === 'ean-barcode' || slug === 'upc-barcode') {
      const needLen = slug === 'ean-barcode' ? 12 : 11;
      const digits = raw.replace(/\D/g, '');
      if (digits.length < needLen) throw new Error(`Enter at least ${needLen} digits.`);
      const base = digits.slice(0, needLen);
      let sum = 0;
      for (let i = 0; i < needLen; i++) {
        const d = Number(base[i]);
        const mult = slug === 'ean-barcode' ? (i % 2 === 0 ? 1 : 3) : (i % 2 === 0 ? 3 : 1);
        sum += d * mult;
      }
      const check = (10 - (sum % 10)) % 10;
      const full = `${base}${check}`;
      label = full;
      const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
      const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
      const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
      const EAN_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
      if (slug === 'ean-barcode') {
        const pat = EAN_PARITY[Number(full[0])];
        bars = '101'
          + full.slice(1, 7).split('').map((c, idx) => (pat[idx] === 'G' ? G : L)[Number(c)]).join('')
          + '01010'
          + full.slice(7).split('').map((c) => R[Number(c)]).join('')
          + '101';
      } else {
        bars = '101'
          + full.slice(0, 6).split('').map((c) => L[Number(c)]).join('')
          + '01010'
          + full.slice(6).split('').map((c) => R[Number(c)]).join('')
          + '101';
      }
    } else {
      if (!raw) throw new Error('Enter text or digits to encode.');
      const CODE128: string[] = [
        '11011001100', '11001101100', '11001100110', '10010011000', '10010001100', '10001001100', '10011001000', '10011000100',
        '10001100100', '11001001000', '11001000100', '11000100100', '10110011100', '10011011100', '10011001110', '10111001100',
        '10011101100', '10011100110', '11001110010', '11001011100', '11001001110', '11011100100', '11001110100', '11101101110',
        '11101001100', '11100101100', '11100100110', '11101100100', '11100110100', '11100110010', '11011011000', '11011000110',
        '11000110110', '10100011000', '10001011000', '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
        '11000101000', '11000100010', '10110111000', '10110001110', '10001101110', '10111011000', '10111000110', '10001110110',
        '11101110110', '11010001110', '11000101110', '11011101000', '11011100010', '11011101110', '11101011000', '11101000110',
        '11100010110', '11101101000', '11101100010', '11100011010', '11101111010', '11001000010', '11110001010', '10100110000',
        '10100001100', '10010110000', '10010000110', '10000101100', '10000100110', '10110010000', '10110000100', '10011010000',
        '10011000010', '10000110100', '10000110010', '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
        '10100111100', '10010111100', '10010011110', '10111100100', '10011110100', '10011110010', '11110100100', '11110010100',
        '11110010010', '11011011110', '11011110110', '11110110110', '10101111000', '10100011110', '10001011110', '10111101000',
        '10111100010', '11110101000', '11110100010', '10111011110', '10111101110', '11101011110', '11110101110', '11010000100',
        '11010010000', '11010011100', '1100011101011',
      ];
      const codes = [104];
      for (const ch of raw) {
        const code = ch.charCodeAt(0) - 32;
        if (code < 0 || code > 95) throw new Error('Code 128B supports printable ASCII characters (32-127).');
        codes.push(code);
      }
      const checksum = codes.reduce((acc, v, idx) => acc + (idx === 0 ? v : v * idx), 0) % 103;
      codes.push(checksum, 106);
      bars = codes.map((c) => CODE128[c]).join('');
    }
    const barW = 2;
    const quiet = 16;
    const width = bars.length * barW + quiet * 2;
    const rects = bars
      .split('')
      .map((b, i) => (b === '1' ? `<rect x="${quiet + i * barW}" y="14" width="${barW}" height="74" fill="#051C2C" />` : ''))
      .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="114" viewBox="0 0 ${width} 114"><rect width="100%" height="100%" fill="#FFFFFF"/>${rects}<text x="${width / 2}" y="104" text-anchor="middle" font-family="monospace" font-size="13" fill="#051C2C">${esc(label)}</text></svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    return {
      meta: `${slug === 'barcode-generator' ? 'Code 128B' : slug.toUpperCase()} (${label})`,
      text: svg,
      format: 'code',
      downloads: [{ filename: `${slug}-${label.replace(/[^a-z0-9_-]+/gi, '_')}.svg`, blob, previewKind: 'img' }],
    };
  }

  if (slug === 'speed-converter') {
    const SPEED_MS: Record<string, number> = { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, knot: 0.514444, 'ft/s': 0.3048 };
    const val = num('value', 100);
    const from = String(values.from || 'km/h');
    const to = String(values.to || 'mph');
    const base = val * (SPEED_MS[from] ?? 1);
    return {
      meta: `${fmt(val, 4)} ${from} = ${fmt(base / (SPEED_MS[to] ?? 1), 4)} ${to}`,
      rows: [['Unit', 'Value'], ...Object.entries(SPEED_MS).map(([u, f]) => [u, fmt(base / f, 4)])],
    };
  }

  if (slug === 'cagr-calculator') {
    const start = Math.max(0.01, num('start', 10000));
    const end = Math.max(0.01, num('end', 18500));
    const years = Math.max(0.1, num('years', 5));
    const cagr = (Math.pow(end / start, 1 / years) - 1) * 100;
    return {
      meta: `CAGR: ${fmt(cagr, 2)}% per year`,
      rows: [['Metric', 'Value'], ['Start Value', money(start)], ['End Value', money(end)], ['Years', fmt(years, 2)], ['CAGR', `${fmt(cagr, 3)}%`]],
    };
  }

  if (slug === 'simple-interest') {
    const p = Math.max(0, num('principal', 5000));
    const r = Math.max(0, num('rate', 6));
    const t = Math.max(0, num('years', 3));
    const interest = p * (r / 100) * t;
    return {
      meta: `Interest: ${money(interest)} · Total: ${money(p + interest)}`,
      rows: [['Metric', 'Amount'], ['Principal', money(p)], ['Simple Interest', money(interest)], ['Total Amount', money(p + interest)]],
    };
  }

  if (slug === 'sip-calculator') {
    const monthly = Math.max(0, num('monthly', 500));
    const rate = Math.max(0, num('rate', 12));
    const years = Math.max(1, num('years', 10));
    const r = rate / 100 / 12;
    const n = years * 12;
    const fv = r === 0 ? monthly * n : monthly * ((Math.pow(1 + r, n) - 1) / r) * (1 + r);
    const invested = monthly * n;
    return {
      meta: `Future Value: ${money(fv)}`,
      rows: [['Metric', 'Amount'], ['Invested', money(invested)], ['Estimated Returns', money(fv - invested)], ['Total Value', money(fv)]],
    };
  }

  if (slug === 'inflation-calculator') {
    const amount = Math.max(0, num('amount', 1000));
    const rate = num('rate', 3.5);
    const years = Math.max(0, num('years', 10));
    const futureEquivalent = amount * Math.pow(1 + rate / 100, years);
    const purchasingPower = amount / Math.pow(1 + rate / 100, years);
    return {
      meta: `${money(amount)} → ${money(purchasingPower)} today's power in ${years}y`,
      rows: [
        ['Metric', 'Value'],
        ['Cost after inflation', money(futureEquivalent)],
        ['Real purchasing power of fixed amount', money(purchasingPower)],
      ],
    };
  }

  if (slug === 'savings-goal') {
    const goal = Math.max(0, num('goal', 25000));
    const saved = Math.max(0, num('saved', 5000));
    const monthly = Math.max(1, num('monthly', 500));
    const rate = Math.max(0, num('rate', 4));
    let bal = saved;
    let months = 0;
    const mr = rate / 100 / 12;
    while (bal < goal && months < 1200) {
      bal = bal * (1 + mr) + monthly;
      months++;
    }
    return {
      meta: `${months} month(s) (${(months / 12).toFixed(1)} years) to reach ${money(goal)}`,
      rows: [['Metric', 'Value'], ['Remaining Target', money(Math.max(0, goal - saved))], ['Months Needed', String(months)], ['Years Needed', (months / 12).toFixed(2)]],
    };
  }

  if (slug === 'rule-of-72') {
    const rate = Math.max(0.1, num('rate', 8));
    return {
      meta: `Doubling time ≈ ${(72 / rate).toFixed(2)} years at ${rate}%`,
      rows: [['Formula', 'Years to Double'], ['Rule of 72 (72 / r)', (72 / rate).toFixed(2)], ['Exact log(2)/log(1+r)', (Math.log(2) / Math.log(1 + rate / 100)).toFixed(2)]],
    };
  }

  if (slug === 'unit-price') {
    const price = Math.max(0, num('price', 12.99));
    const qty = Math.max(0.0001, num('quantity', 500));
    const perUnit = price / qty;
    return {
      meta: `Unit Price: ${fmt(perUnit, 5)} per unit`,
      rows: [['Metric', 'Value'], ['Price per 1 unit', fmt(perUnit, 5)], ['Price per 100 units', money(perUnit * 100)]],
    };
  }

  if (slug === 'average-calculator') {
    const nums = String(values.input || '').split(/[\s,;]+/).map(Number).filter((x) => Number.isFinite(x));
    if (!nums.length) throw new Error('Enter numbers separated by commas or spaces.');
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      meta: `Mean: ${fmt(sum / nums.length, 4)} (Sum ${fmt(sum, 4)})`,
      rows: [['Count', String(nums.length)], ['Sum', fmt(sum, 4)], ['Mean', fmt(sum / nums.length, 4)], ['Min', fmt(Math.min(...nums), 4)], ['Max', fmt(Math.max(...nums), 4)]],
    };
  }

  if (slug === 'weighted-average') {
    const lines = String(values.input || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let wSum = 0;
    let totalW = 0;
    for (const l of lines) {
      const [v, w] = l.split(/[,\s:;]+/).map(Number);
      if (Number.isFinite(v) && Number.isFinite(w)) {
        wSum += v * w;
        totalW += w;
      }
    }
    if (!totalW) throw new Error('Enter value,weight pairs (one per line).');
    return { meta: `Weighted Average: ${fmt(wSum / totalW, 4)}`, rows: [['Total Weight', fmt(totalW, 4)], ['Weighted Sum', fmt(wSum, 4)], ['Weighted Mean', fmt(wSum / totalW, 4)]] };
  }

  if (slug === 'exponent-calculator') {
    const base = num('base', 2);
    const exp = num('exponent', 10);
    const res = Math.pow(base, exp);
    return { meta: `${base}^${exp} = ${fmt(res, 6)}`, text: String(res) };
  }

  if (slug === 'logarithm-calculator') {
    const x = num('value', 1000);
    const base = num('base', 10);
    if (x <= 0 || base <= 0 || base === 1) throw new Error('Enter x > 0 and base > 0 (base != 1).');
    return {
      meta: `log_${base}(${x}) = ${fmt(Math.log(x) / Math.log(base), 6)}`,
      rows: [['Function', 'Result'], [`log_${base}(${x})`, fmt(Math.log(x) / Math.log(base), 6)], ['ln(x)', fmt(Math.log(x), 6)], ['log10(x)', fmt(Math.log10(x), 6)], ['log2(x)', fmt(Math.log2(x), 6)]],
    };
  }

  if (slug === 'modulo-calculator') {
    const a = num('a', 173);
    const b = num('b', 12);
    if (b === 0) throw new Error('Divisor cannot be zero.');
    return { meta: `${a} mod ${b} = ${a % b}`, rows: [['Quotient (floor)', String(Math.trunc(a / b))], ['Remainder (mod)', String(a % b)]] };
  }

  if (slug === 'fraction-calculator') {
    const n = Math.trunc(num('numerator', 36));
    const d = Math.trunc(num('denominator', 48));
    if (d === 0) throw new Error('Denominator cannot be zero.');
    const g = gcd(n, d);
    return {
      meta: `${n}/${d} = ${n / g}/${d / g} (${(n / d).toFixed(4)})`,
      rows: [['Simplified Fraction', `${n / g}/${d / g}`], ['Decimal', (n / d).toFixed(6)], ['Percentage', `${((n / d) * 100).toFixed(4)}%`]],
    };
  }

  if (slug === 'proportion-calculator') {
    const a = num('a', 16);
    const b = num('b', 9);
    const c = num('c', 1920);
    if (a === 0) throw new Error('Value A cannot be zero.');
    const x = (b * c) / a;
    return { meta: `${a} : ${b} = ${c} : ${fmt(x, 4)}`, text: String(x) };
  }

  if (slug === 'week-number') {
    const raw = String(values.date || new Date().toISOString().slice(0, 10));
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) throw new Error('Enter a valid date.');
    const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dayNum = target.getUTCDay() || 7;
    target.setUTCDate(target.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    const startOfYear = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const dayOfYear = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - startOfYear.getTime()) / 86400000) + 1;
    return { meta: `ISO Week ${week} · Day ${dayOfYear} of ${d.getUTCFullYear()}`, rows: [['ISO Week', String(week)], ['Day of Year', String(dayOfYear)], ['Weekday', d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })]] };
  }

  if (slug === 'iso-8601-formatter' || slug === 'relative-time') {
    const raw = String(values.input || new Date().toISOString()).trim();
    const d = /^\d{10}$/.test(raw) ? new Date(Number(raw) * 1000) : /^\d{13}$/.test(raw) ? new Date(Number(raw)) : new Date(raw);
    if (Number.isNaN(d.getTime())) throw new Error('Enter a valid date string or Unix timestamp.');
    const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
    const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    const rel = Math.abs(diffSec) < 60 ? rtf.format(diffSec, 'second')
      : Math.abs(diffSec) < 3600 ? rtf.format(Math.round(diffSec / 60), 'minute')
        : Math.abs(diffSec) < 86400 ? rtf.format(Math.round(diffSec / 3600), 'hour')
          : rtf.format(Math.round(diffSec / 86400), 'day');
    if (slug === 'relative-time') return { meta: rel, text: rel };
    return { meta: d.toISOString(), rows: [['ISO 8601 UTC', d.toISOString()], ['Date only', d.toISOString().slice(0, 10)], ['RFC 2822', d.toUTCString()], ['Relative', rel]] };
  }

  if (slug === 'random-number') {
    const min = Math.trunc(num('min', 1));
    const max = Math.trunc(num('max', 100));
    const count = Math.max(1, Math.min(200, Math.trunc(num('count', 5))));
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    const arr = Array.from({ length: count }, () => lo + Math.floor(Math.random() * (hi - lo + 1)));
    return { meta: `Generated ${count} integer(s) in [${lo}, ${hi}]`, text: arr.join(', ') };
  }

  if (slug === 'random-color') {
    const count = Math.max(1, Math.min(24, Math.trunc(num('count', 6))));
    const hexes = Array.from({ length: count }, () => `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`);
    return { meta: `${count} random hex colors`, text: hexes.join('\n') };
  }

  if (slug === 'fuel-cost-calculator') {
    const dist = Math.max(0, num('distance', 300));
    const eff = Math.max(0.1, num('efficiency', 8));
    const price = Math.max(0, num('price', 1.65));
    const fuel = (dist / 100) * eff;
    return { meta: `Fuel needed: ${fmt(fuel, 2)} L · Cost: ${money(fuel * price)}`, rows: [['Fuel Needed (L)', fmt(fuel, 2)], ['Total Trip Cost', money(fuel * price)]] };
  }

  if (slug === 'electricity-cost-calculator') {
    const watts = Math.max(0, num('watts', 1200));
    const hours = Math.max(0, num('hours', 5));
    const rate = Math.max(0, num('rate', 0.18));
    const kwhDay = (watts / 1000) * hours;
    return {
      meta: `Daily: ${fmt(kwhDay, 2)} kWh (${money(kwhDay * rate)}) · Monthly: ${money(kwhDay * 30 * rate)}`,
      rows: [['Period', 'kWh', 'Cost'], ['Daily', fmt(kwhDay, 2), money(kwhDay * rate)], ['Monthly (30d)', fmt(kwhDay * 30, 1), money(kwhDay * 30 * rate)], ['Yearly', fmt(kwhDay * 365, 1), money(kwhDay * 365 * rate)]],
    };
  }

  if (slug === 'pace-calculator') {
    const distKm = Math.max(0.01, num('distance', 10));
    const mins = Math.max(0.1, num('minutes', 50));
    const paceKm = mins / distKm;
    const m = Math.floor(paceKm);
    const s = Math.round((paceKm - m) * 60);
    return {
      meta: `${m}:${String(s).padStart(2, '0')} /km · ${(distKm / (mins / 60)).toFixed(2)} km/h`,
      rows: [['Pace per km', `${m}:${String(s).padStart(2, '0')}`], ['Speed (km/h)', (distKm / (mins / 60)).toFixed(2)], ['5K Estimate', `${(paceKm * 5).toFixed(1)} min`], ['Half Marathon', `${(paceKm * 21.0975).toFixed(1)} min`]],
    };
  }

  if (slug === 'expense-report' || slug === 'packing-slip' || slug === 'purchase-order' || slug === 'proforma-invoice' || slug === 'credit-note') {
    const labelMap: Record<string, string> = {
      'expense-report': 'EXPENSE REPORT',
      'packing-slip': 'PACKING SLIP',
      'purchase-order': 'PURCHASE ORDER',
      'proforma-invoice': 'PROFORMA INVOICE',
      'credit-note': 'CREDIT NOTE',
    };
    const title = labelMap[slug];
    const from = String(values.business || 'Acme Studio LLC');
    const to = String(values.customer || 'Northwind Traders');
    const currency = String(values.currency || 'USD').toUpperCase();
    const items = parseLineItems(String(values.items || ''));
    const total = items.reduce((a, b) => a + b.total, 0);
    const today = new Date().toISOString().slice(0, 10);
    const doc = [
      `====================================================`,
      `${title} · ${today}`,
      `Issuer:    ${from}`,
      `Recipient: ${to}`,
      `====================================================`,
      ...items.map((it) => `${it.name.padEnd(28)} x${String(it.qty).padEnd(5)} ${slug === 'packing-slip' ? '' : money(it.total, currency)}`),
      ...(slug === 'packing-slip' ? [`Total Units: ${items.reduce((a, b) => a + b.qty, 0)}`] : [`TOTAL: ${money(total, currency)}`]),
      `====================================================`,
    ].join('\n');
    return {
      meta: `${title} (${items.length} item(s))`,
      document: doc,
      downloads: [{ filename: `${slug}-${today}.txt`, blob: new Blob([doc], { type: 'text/plain' }) }],
    };
  }

  if (slug === 'commission-calculator') {
    const sales = Math.max(0, num('sales', 25000));
    const rate = Math.max(0, num('rate', 8));
    const comm = sales * (rate / 100);
    return { meta: `Commission: ${money(comm)}`, rows: [['Sales Amount', money(sales)], ['Rate', `${rate}%`], ['Commission Earned', money(comm)]] };
  }

  if (slug === 'conversion-rate') {
    const visitors = Math.max(1, num('visitors', 5000));
    const conversions = Math.max(0, num('conversions', 165));
    const cvr = (conversions / visitors) * 100;
    return { meta: `Conversion Rate: ${cvr.toFixed(2)}%`, rows: [['Visitors', fmt(visitors, 0)], ['Conversions', fmt(conversions, 0)], ['Conversion Rate', `${cvr.toFixed(2)}%`]] };
  }

  if (slug === 'revenue-calculator') {
    const price = Math.max(0, num('price', 49));
    const units = Math.max(0, num('units', 250));
    const rev = price * units;
    return { meta: `Gross Revenue: ${money(rev)}`, rows: [['Unit Price', money(price)], ['Units Sold', fmt(units, 0)], ['Total Revenue', money(rev)]] };
  }

  throw new Error(`Unknown utilities/business tool: ${slug}`);
};
