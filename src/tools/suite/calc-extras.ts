import { encodeQr, qrToSvg } from './qr-code';
import type { WorkbenchOutput } from '../types';

const fmt = (n: number, decimals = 2) => new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);
const money = (n: number) => `$${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y) { [x, y] = [y, x % y]; }
  return x || 1;
}

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function intToWords(numIn: number): string {
  const num = Math.trunc(numIn);
  if (num === 0) return 'zero';
  if (num < 0) return `minus ${intToWords(-num)}`;
  const scales = ['', 'thousand', 'million', 'billion', 'trillion'];
  const chunk = (nIn: number): string => {
    let n = nIn;
    const parts: string[] = [];
    if (n >= 100) { parts.push(`${ONES[Math.floor(n / 100)]} hundred`); n %= 100; }
    if (n >= 20) parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ''));
    else if (n > 0) parts.push(ONES[n]);
    return parts.join(' ');
  };
  const words: string[] = [];
  let rem = num;
  let scale = 0;
  while (rem > 0) {
    const part = rem % 1000;
    if (part) words.unshift(`${chunk(part)}${scales[scale] ? ` ${scales[scale]}` : ''}`.trim());
    rem = Math.floor(rem / 1000);
    scale += 1;
  }
  return words.join(' ');
}

/** Evaluate an arithmetic expression with a small recursive-descent parser (no eval). */
function evaluateExpression(rawExpr: string): number {
  const src = rawExpr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/,/g, '');
  let pos = 0;
  const peek = () => src[pos];
  const skipWs = () => { while (pos < src.length && /\s/.test(src[pos])) pos += 1; };
  const parseExpr = (): number => {
    let value = parseTerm();
    for (;;) {
      skipWs();
      if (peek() === '+') { pos += 1; value += parseTerm(); }
      else if (peek() === '-') { pos += 1; value -= parseTerm(); }
      else return value;
    }
  };
  const parseTerm = (): number => {
    let value = parseFactor();
    for (;;) {
      skipWs();
      if (peek() === '*') { pos += 1; value *= parseFactor(); }
      else if (peek() === '/') { pos += 1; value /= parseFactor(); }
      else if (peek() === '%') { pos += 1; value %= parseFactor(); }
      else return value;
    }
  };
  const parseFactor = (): number => {
    let value = parseUnary();
    skipWs();
    if (peek() === '^') { pos += 1; value = value ** parseFactor(); }
    return value;
  };
  const parseUnary = (): number => {
    skipWs();
    if (peek() === '-') { pos += 1; return -parseUnary(); }
    if (peek() === '+') { pos += 1; return parseUnary(); }
    return parseAtom();
  };
  const parseAtom = (): number => {
    skipWs();
    if (peek() === '(') {
      pos += 1;
      const value = parseExpr();
      skipWs();
      if (peek() !== ')') throw new Error('Missing closing parenthesis.');
      pos += 1;
      return value;
    }
    const numMatch = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?/i.exec(src.slice(pos));
    if (numMatch) { pos += numMatch[0].length; return Number(numMatch[0]); }
    const nameMatch = /^[a-zA-Z]+/.exec(src.slice(pos));
    if (nameMatch) {
      const name = nameMatch[0].toLowerCase();
      pos += nameMatch[0].length;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      skipWs();
      if (peek() !== '(') throw new Error(`Unknown name: ${name}`);
      pos += 1;
      const arg = parseExpr();
      skipWs();
      if (peek() !== ')') throw new Error(`Missing ) after ${name}(`);
      pos += 1;
      const fns: Record<string, (x: number) => number> = {
        sin: (x) => Math.sin(x), cos: (x) => Math.cos(x), tan: (x) => Math.tan(x),
        asin: (x) => Math.asin(x), acos: (x) => Math.acos(x), atan: (x) => Math.atan(x),
        sqrt: (x) => Math.sqrt(x), abs: (x) => Math.abs(x), ln: (x) => Math.log(x),
        log: (x) => Math.log10(x), exp: (x) => Math.exp(x),
      };
      const fn = fns[name];
      if (!fn) throw new Error(`Unsupported function: ${name}`);
      return fn(arg);
    }
    throw new Error(`Unexpected character at position ${pos + 1}.`);
  };
  const value = parseExpr();
  skipWs();
  if (pos < src.length) throw new Error(`Unexpected trailing input at position ${pos + 1}.`);
  return value;
}

function zonedWallTimeToInstant(wall: string, timeZone: string): Date {
  // wall: YYYY-MM-DDTHH:mm[:ss]
  const naive = Date.parse(`${wall}Z`);
  if (!Number.isFinite(naive)) throw new Error('Enter a date/time like 2026-06-15T14:30.');
  let utc = naive;
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
  for (let i = 0; i < 3; i += 1) {
    const parts = Object.fromEntries(fmt.formatToParts(new Date(utc)).map((p) => [p.type, p.value]));
    const asIfUtc = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}:${parts.second}Z`);
    const diff = naive - asIfUtc;
    if (diff === 0) break;
    utc += diff;
  }
  return new Date(utc);
}

const NAME_POOLS: Record<string, string[]> = {
  first: ['Ava', 'Liam', 'Maya', 'Noah', 'Zoe', 'Felix', 'Ines', 'Omar', 'Lena', 'Ravi', 'Sofia', 'Kenji', 'Amara', 'Jonas', 'Priya', 'Marco'],
  last: ['Garcia', 'Kim', 'Novak', 'Haddad', 'Muller', 'Patel', 'Dubois', 'Nagy', 'Singh', 'Larsen', 'Ivanov', 'Costa', 'Moreau', 'Petrov', 'Okafor', 'Lindqvist'],
  company: ['Northwind', 'Bluepeak', 'Fernway', 'Cobalt Labs', 'Meridian', 'Foxglove', 'Harborline', 'Pixelforge', 'Alder & Co', 'Summitbyte'],
  product: ['Aurora', 'Beacon', 'Compass', 'Drift', 'Ember', 'Fable', 'Granite', 'Halo', 'Iris', 'Junction', 'Kite', 'Lantern'],
  username: ['quietfox42', 'tidalbyte', 'modular_moth', 'pale_rocket', 'fernandpixel', 'oatmilklatte', 'binarybadger', 'slowbrowser'],
  city: ['Lisbon', 'Kyoto', 'Toronto', 'Nairobi', 'Oslo', 'Austin', 'Hanoi', 'Gdansk', 'Valencia', 'Adelaide'],
};

function qrOutput(payload: string, filename: string, label: string): WorkbenchOutput {
  const qr = encodeQr(payload);
  const svg = qrToSvg(qr.modules, qr.size);
  return {
    meta: `${label} QR (${qr.size}×${qr.size}, version ${qr.version}). Payload: ${payload.slice(0, 120)}${payload.length > 120 ? '…' : ''}`,
    text: svg,
    format: 'code',
    downloads: [
      { filename: `${filename}.svg`, blob: new Blob([svg], { type: 'image/svg+xml' }) },
      { filename: `${filename}.txt`, blob: new Blob([payload], { type: 'text/plain' }) },
    ],
  };
}

export async function processCalcExtras(
  slug: string,
  values: Record<string, unknown>,
): Promise<WorkbenchOutput | null> {
  const num = (k: string, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };

  if (slug === 'qr' || slug === 'qr-generator') {
    const payload = String(values.input || '').trim();
    if (!payload) throw new Error('Enter text or a URL for the QR code.');
    return qrOutput(payload, 'qr-code', slug === 'qr' ? 'Quick' : 'Generated');
  }

  if (slug === 'wifi-qr') {
    const ssid = String(values.ssid || '').trim();
    if (!ssid) throw new Error('Enter the Wi-Fi network name (SSID).');
    const password = String(values.password || '');
    const security = String(values.security || 'WPA');
    const hidden = values.hidden ? 'true' : 'false';
    const esc = (s: string) => s.replace(/([\\;,:"`])/g, '\\$1');
    const payload = `WIFI:T:${security};S:${esc(ssid)};${security !== 'nopass' ? `P:${esc(password)};` : ''}H:${hidden};;`;
    return qrOutput(payload, 'wifi-qr', 'Wi-Fi');
  }

  if (slug === 'vcard-qr') {
    const name = String(values.name || '').trim() || 'Contact';
    const phone = String(values.phone || '').trim();
    const email = String(values.email || '').trim();
    const org = String(values.org || '').trim();
    const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`];
    if (org) lines.push(`ORG:${org}`);
    if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
    if (email) lines.push(`EMAIL:${email}`);
    lines.push('END:VCARD');
    return qrOutput(lines.join('\n'), 'contact-qr', `vCard for ${name}`);
  }

  if (slug === 'ratio-calculator') {
    const a = Math.max(0, num('a', 16));
    const b = Math.max(0, num('b', 9));
    const scaledA = Math.round(a * 10000);
    const scaledB = Math.round(b * 10000);
    const g = gcd(scaledA, scaledB) || 1;
    const simplified = `${scaledA / g}:${scaledB / g}`;
    const target = num('scaleTo', 0);
    let scaled = '';
    if (target > 0 && a + b > 0) {
      scaled = `Scaled to total ${target}: ${(target * a) / (a + b)} : ${(target * b) / (a + b)}`;
    }
    return {
      meta: `${a} : ${b} simplifies to ${simplified}${target > 0 ? ` · ${scaled}` : ''}`,
      rows: [['Metric', 'Value'], ['a', String(a)], ['b', String(b)], ['Simplified', simplified], ['a as % of total', a + b ? `${((a / (a + b)) * 100).toFixed(1)}%` : '—'], ...(target > 0 ? [['Scaled a', fmt((target * a) / (a + b), 4)], ['Scaled b', fmt((target * b) / (a + b), 4)]] as string[][] : [])],
    };
  }

  if (slug === 'emi-calculator') {
    const principal = Math.max(0, num('principal', 250000));
    const annualRate = Math.max(0, num('annualRate', 7.5)) / 100;
    const years = Math.max(0.01, num('years', 20));
    const months = Math.round(years * 12);
    const r = annualRate / 12;
    const emi = r > 0 ? (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1) : principal / months;
    const total = emi * months;
    return {
      meta: `Monthly EMI ${money(emi)} over ${months} months.`,
      rows: [['Metric', 'Value'], ['Principal', money(principal)], ['Annual rate', `${(annualRate * 100).toFixed(2)}%`], ['Tenure', `${years} year(s) (${months} months)`], ['Monthly EMI', money(emi)], ['Total interest', money(total - principal)], ['Total payable', money(total)]],
    };
  }

  if (slug === 'duration-calculator') {
    const startRaw = String(values.start || '').trim();
    const endRaw = String(values.end || '').trim();
    const start = Date.parse(startRaw);
    const end = Date.parse(endRaw);
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error('Enter both start and end date/times.');
    const diffMs = Math.abs(end - start);
    const totalSeconds = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return {
      meta: `${days}d ${hours}h ${minutes}m ${seconds}s (${fmt(totalSeconds / 3600, 2)} hours).`,
      rows: [['Metric', 'Value'], ['Start', new Date(start).toLocaleString()], ['End', new Date(end).toLocaleString()], ['Days', String(days)], ['Hours (total)', fmt(totalSeconds / 3600, 2)], ['Minutes (total)', String(Math.floor(totalSeconds / 60))], ['Seconds (total)', String(totalSeconds)]],
    };
  }

  if (slug === 'time-calculator') {
    const mode = String(values.mode || 'add');
    if (mode === 'difference') {
      const parseTime = (s: string) => {
        const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(s || '').trim());
        if (!m) throw new Error(`Invalid time “${s}” — use HH:MM.`);
        return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] || 0);
      };
      const diff = Math.abs(parseTime(String(values.end || '')) - parseTime(String(values.start || '')));
      const h = Math.floor(diff / 3600);
      const mi = Math.floor((diff % 3600) / 60);
      const se = diff % 60;
      return { meta: `Difference: ${h}h ${mi}m ${se}s.`, rows: [['Metric', 'Value'], ['Hours', String(h)], ['Minutes', String(mi)], ['Seconds', String(se)], ['Total minutes', String(Math.floor(diff / 60))]] };
    }
    const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(values.start || '').trim());
    if (!m) throw new Error('Enter a start time like 09:30.');
    let total = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] || 0);
    const delta = Math.round(num('hours', 0) * 3600 + num('minutes', 0) * 60 + num('seconds', 0));
    total = ((total + (mode === 'subtract' ? -delta : delta)) % 86400 + 86400) % 86400;
    const hh = String(Math.floor(total / 3600)).padStart(2, '0');
    const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return { meta: `Result time: ${hh}:${mm}:${ss}.`, text: `${hh}:${mm}:${ss}` };
  }

  if (slug === 'timezone-converter') {
    const from = String(values.fromZone || 'UTC');
    const to = String(values.toZone || 'UTC');
    const wall = String(values.input || '').trim();
    const instant = zonedWallTimeToInstant(wall, from);
    const fmtZone = (zone: string) => new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, weekday: 'short',
    }).format(instant);
    return {
      meta: `${wall} in ${from} = ${fmtZone(to)} in ${to}`,
      rows: [['Zone', 'Date/time'], [from, fmtZone(from)], [to, fmtZone(to)], ['UTC', instant.toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC')]],
    };
  }

  if (slug === 'world-clock') {
    const zones = ['UTC', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Africa/Cairo', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland'];
    const now = new Date();
    const rows: string[][] = [['City / zone', 'Local time', 'Offset note']];
    for (const zone of zones) {
      const text = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', day: '2-digit', month: 'short' }).format(now);
      rows.push([zone.replace(/_/g, ' '), text, zone === 'UTC' ? 'reference' : '']);
    }
    return { meta: `Current time in ${zones.length} zones (${now.toISOString()}).`, rows };
  }

  if (slug === 'resolution-calculator') {
    const w = Math.max(1, Math.round(num('width', 1920)));
    const h = Math.max(1, Math.round(num('height', 1080)));
    const diagonal = Math.max(0.1, num('diagonal', 24));
    const g = gcd(w, h);
    const ppi = Math.sqrt(w * w + h * h) / diagonal;
    return {
      meta: `${w} × ${h} · ${((w * h) / 1_000_000).toFixed(2)} MP · ${ppi.toFixed(1)} PPI at ${diagonal}".`,
      rows: [
        ['Metric', 'Value'],
        ['Width', `${w} px`], ['Height', `${h} px`],
        ['Megapixels', `${((w * h) / 1_000_000).toFixed(2)} MP`],
        ['Aspect ratio', `${w / g}:${h / g}`],
        ['Diagonal', `${diagonal} in`],
        ['PPI', ppi.toFixed(1)],
        ['Class', w * h >= 3840 * 2160 ? '4K UHD or above' : w * h >= 2560 * 1440 ? 'QHD / 1440p' : w * h >= 1920 * 1080 ? 'Full HD (1080p)' : w * h >= 1280 * 720 ? 'HD (720p)' : 'SD / smaller'],
      ],
    };
  }

  if (slug === 'scientific-calculator') {
    const expr = String(values.input || '').trim();
    if (!expr) throw new Error('Enter an expression like 2*(3+4)^2 or sqrt(144)+sin(pi/2).');
    const result = evaluateExpression(expr);
    if (!Number.isFinite(result)) throw new Error('Result is not a finite number (division by zero?).');
    return {
      meta: `${expr} = ${result}`,
      rows: [['Expression', expr], ['Result', String(result)], ['Rounded (4dp)', result.toFixed(4)], ['Formatted', fmt(result, 8)]],
      text: String(result),
    };
  }

  if (slug === 'random-name') {
    const pool = NAME_POOLS[String(values.kind || 'first')] ?? NAME_POOLS.first;
    const count = Math.max(1, Math.min(50, Math.round(num('count', 5))));
    const kind = String(values.kind || 'first');
    const names: string[] = [];
    for (let i = 0; i < count; i += 1) {
      if (kind === 'person') {
        names.push(`${pool[Math.floor(Math.random() * pool.length)]} ${NAME_POOLS.last[Math.floor(Math.random() * NAME_POOLS.last.length)]}`);
      } else {
        names.push(pool[Math.floor(Math.random() * pool.length)]);
      }
    }
    return { meta: `${count} random ${kind} name(s).`, text: names.join('\n') };
  }

  if (slug === 'amount-in-words') {
    const amount = num('amount', 0);
    const currency = String(values.currency || 'dollars');
    const cents = Math.round((Math.abs(amount) - Math.floor(Math.abs(amount))) * 100);
    const dollars = intToWords(Math.floor(Math.abs(amount)));
    const text = `${amount < 0 ? 'Minus ' : ''}${dollars} ${currency}${cents ? ` and ${intToWords(cents)} cents` : ''} only`;
    return { meta: text, text: text[0].toUpperCase() + text.slice(1) };
  }

  if (slug === 'calorie-calculator') {
    const age = Math.max(1, num('age', 30));
    const weightKg = Math.max(1, num('weight', 70));
    const heightCm = Math.max(1, num('height', 175));
    const sex = String(values.sex || 'male');
    const activity = Math.max(1, Math.min(1.9, num('activity', 1.375)));
    const bmr = sex === 'female'
      ? 10 * weightKg + 6.25 * heightCm - 5 * age - 161
      : 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
    const tdee = bmr * activity;
    return {
      meta: `BMR ${fmt(bmr, 0)} kcal · maintenance ≈ ${fmt(tdee, 0)} kcal/day.`,
      rows: [
        ['Metric', 'kcal / day'],
        ['BMR (Mifflin-St Jeor)', fmt(bmr, 0)],
        ['TDEE (maintenance)', fmt(tdee, 0)],
        ['Cutting (−500)', fmt(tdee - 500, 0)],
        ['Bulking (+300)', fmt(tdee + 300, 0)],
        ['Protein viewed as 30% of TDEE', `${fmt((tdee * 0.3) / 4, 0)} g`],
      ],
    };
  }

  if (slug === 'bill-generator' || slug === 'invoice-hours') {
    const lines = String(values.items || values.input || '')
      .split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (slug === 'invoice-hours') {
      const rate = Math.max(0, num('rate', 75));
      const client = String(values.client || 'Client').trim() || 'Client';
      let total = 0;
      const body = lines.map((line) => {
        const parts = line.split('|').map((s) => s.trim());
        const hours = Math.max(0, Number(parts[1] ?? parts[0]) || 0);
        const label = parts.length > 1 ? parts[0] : 'Work';
        total += hours * rate;
        return `${label.padEnd(28)} ${String(hours).padStart(6)} h × ${money(rate)} = ${money(hours * rate)}`;
      });
      const text = [`INVOICE — ${client}`, ...body, '', `TOTAL DUE: ${money(total)}`, `Generated ${new Date().toISOString().slice(0, 10)} · Local billing, zero uploads.`].join('\n');
      return { meta: `Invoice for ${client}: ${money(total)}.`, text, downloads: [{ filename: 'invoice-hours.txt', blob: new Blob([text], { type: 'text/plain' }) }] };
    }
    const taxRate = Math.max(0, num('taxRate', 8)) / 100;
    let subtotal = 0;
    const body = lines.map((line) => {
      const parts = line.split('|').map((s) => s.trim());
      const name = parts[0] || 'Item';
      const qty = Math.max(0, Number(parts[1] ?? 1) || 1);
      const price = Math.max(0, Number(parts[2] ?? 0) || 0);
      subtotal += qty * price;
      return `${name.padEnd(28)} x${String(qty).padEnd(5)} ${money(qty * price)}`;
    });
    const tax = subtotal * taxRate;
    const text = [`BILL`, ...body, '', `Subtotal: ${money(subtotal)}`, `Tax (${(taxRate * 100).toFixed(1)}%): ${money(tax)}`, `TOTAL: ${money(subtotal + tax)}`].join('\n');
    return { meta: `Bill total ${money(subtotal + tax)} (incl. tax).`, text, downloads: [{ filename: 'bill.txt', blob: new Blob([text], { type: 'text/plain' }) }] };
  }

  return null;
}
