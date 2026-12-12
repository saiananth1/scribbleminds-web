import type { WorkbenchOutput } from '../types';

function hexToRgb(hex: string): [number, number, number] {
  const s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) return s.split('').map((c) => parseInt(c + c, 16)) as [number, number, number];
  if (/^[0-9a-f]{6}$/i.test(s)) return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  throw new Error('Enter a hex color like #2251ff.');
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100), 1];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const lin = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(fg: [number, number, number], bg: [number, number, number]): number {
  const l1 = relativeLuminance(...fg);
  const l2 = relativeLuminance(...bg);
  const [light, dark] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (light + 0.05) / (dark + 0.05);
}

const FONT_PAIRINGS: Record<string, [string, string, string][]> = {
  modern: [
    ['Inter', 'Inter', 'Clean geometric sans for product UI and marketing.'],
    ['Space Grotesk', 'Inter', 'Display headlines with neutral body text.'],
    ['Sora', 'Inter', 'Tech-forward headings, highly legible body.'],
  ],
  classic: [
    ['Playfair Display', 'Source Serif', 'Editorial serif headlines with readable serif body.'],
    ['Libre Baskerville', 'Libre Franklin', 'Bookish headlines with sturdy grotesque body.'],
    ['Fraunces', 'Work Sans', 'Warm display serif + friendly sans.'],
  ],
  editorial: [
    ['Instrument Serif', 'Instrument Sans', 'High-fashion editorial contrast.'],
    ['Editorial New-style serif', 'Neue Haas Grotesk mix', 'Magazine pairings from print tradition.'],
    ['Cormorant Garamond', 'Jost', 'Elegant light headlines with geometric body.'],
  ],
  playful: [
    ['Baloo 2', 'Nunito', 'Rounded display + rounded body for friendly products.'],
    ['Fredoka', 'Nunito Sans', 'Chunky headlines, soft body copy.'],
    ['Quicksand', 'Karla', 'Rounded geometric pairing.'],
  ],
};

export async function processDesignExtras(
  slug: string,
  values: Record<string, unknown>,
): Promise<WorkbenchOutput | null> {
  const num = (k: string, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };

  if (slug === 'color') {
    const hex = String(values.color || values.input || '#2251ff').trim();
    const [r, g, b] = hexToRgb(hex.startsWith('#') || /^[0-9a-f]{3,6}$/i.test(hex) ? hex : '#2251ff');
    const [h, s, l] = rgbToHsl(r, g, b);
    const cssHex = rgbToHex(r, g, b);
    return {
      meta: cssHex,
      swatchStyle: { background: cssHex, height: '72px' },
      rows: [
        ['Format', 'Value'],
        ['HEX', cssHex],
        ['RGB', `rgb(${r}, ${g}, ${b})`],
        ['RGBA (opaque)', `rgba(${r}, ${g}, ${b}, 1)`],
        ['HSL', `hsl(${h}, ${s}%, ${l}%)`],
        ['CMYK (approx.)', (() => { const k = 1 - Math.max(r, g, b) / 255; const f = (c: number) => (k === 1 ? 0 : Math.round(((1 - c / 255 - k) / (1 - k)) * 100)); return `${f(r)}%, ${f(g)}%, ${f(b)}%, ${Math.round(k * 100)}%`; })()],
        ['On white contrast', `${contrastRatio([r, g, b], [255, 255, 255]).toFixed(2)}:1`],
        ['On black contrast', `${contrastRatio([r, g, b], [0, 0, 0]).toFixed(2)}:1`],
      ],
      text: `--color: ${cssHex};\ncolor: ${cssHex};\nbackground: ${cssHex};`,
      format: 'code',
    };
  }

  if (slug === 'shadow') {
    const x = Math.round(num('x', 0));
    const y = Math.round(num('y', 10));
    const blur = Math.max(0, Math.round(num('blur', 24)));
    const spread = Math.round(num('spread', 0));
    const color = String(values.color || '#051c2c');
    const opacity = Math.max(0, Math.min(1, num('opacity', 0.25)));
    let r = 5;
    let g = 28;
    let b = 44;
    try { [r, g, b] = hexToRgb(color); } catch { /* keep defaults */ }
    const shadow = `${x}px ${y}px ${blur}px ${spread}px rgba(${r}, ${g}, ${b}, ${opacity})`;
    return {
      meta: `box-shadow: ${shadow};`,
      swatchStyle: { background: '#ffffff', boxShadow: shadow, width: '70%', margin: '20px auto', height: '72px' },
      text: `box-shadow: ${shadow};`,
      format: 'code',
    };
  }

  if (slug === 'contrast-checker') {
    const fgHex = String(values.foreground || '#111827');
    const bgHex = String(values.background || '#ffffff');
    const ratio = contrastRatio(hexToRgb(fgHex), hexToRgb(bgHex));
    const verdict = (min: number) => (ratio >= min ? 'Pass' : 'Fail');
    return {
      meta: `Contrast ${ratio.toFixed(2)}:1 — AA normal text: ${verdict(4.5)}, AA large text: ${verdict(3)}`,
      swatchStyle: { background: bgHex, color: fgHex, height: '64px' },
      rows: [
        ['Check', 'Required', 'Result', 'Yours'],
        ['AA — normal text', '4.5:1', verdict(4.5), `${ratio.toFixed(2)}:1`],
        ['AA — large text (24px+)', '3:1', verdict(3), `${ratio.toFixed(2)}:1`],
        ['AAA — normal text', '7:1', verdict(7), `${ratio.toFixed(2)}:1`],
        ['AAA — large text', '4.5:1', verdict(4.5), `${ratio.toFixed(2)}:1`],
        ['Non-text UI components', '3:1', verdict(3), `${ratio.toFixed(2)}:1`],
      ],
    };
  }

  if (slug === 'svg-tools') {
    const svg = String(values.input || '').trim();
    if (!svg) throw new Error('Paste SVG markup first.');
    const mode = String(values.mode || 'optimize');
    if (mode === 'data-uri') {
      const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      const bytes = new TextEncoder().encode(svg);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const b64 = `data:image/svg+xml;base64,${btoa(bin)}`;
      return { meta: `Data URI (${uri.length} chars URL-encoded, ${b64.length} base64).`, text: `.icon {\n  background-image: url("${uri}");\n}\n\n/* base64 */\n.icon-b64 {\n  background-image: url("${b64}");\n}`, format: 'code' };
    }
    if (mode === 'inspect') {
      const count = (re: RegExp) => (svg.match(re) ?? []).length;
      return {
        meta: `${count(/<path/gi)} path(s), ${count(/<circle/gi)} circle(s), ${count(/<rect/gi)} rect(s).`,
        rows: [
          ['Element', 'Count'],
          ['<path>', String(count(/<path/gi))],
          ['<circle>', String(count(/<circle/gi))],
          ['<rect>', String(count(/<rect/gi))],
          ['<g>', String(count(/<g[\s>]/gi))],
          ['<text>', String(count(/<text/gi))],
          ['Total bytes', String(new TextEncoder().encode(svg).length)],
          ['viewBox', /viewBox=["']([^"']+)["']/.exec(svg)?.[1] ?? '(none)'],
          ['width/height attrs', `${/width=["']([^"']+)["']/.exec(svg)?.[1] ?? '—'} × ${/height=["']([^"']+)["']/.exec(svg)?.[1] ?? '—'}`],
        ],
      };
    }
    const optimized = svg
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/>\s+</g, '><')
      .replace(/<svg([^>]*)>/i, (_m, attrs: string) => `<svg${String(attrs).replace(/\s+/g, ' ').trim() ? ` ${String(attrs).replace(/\s+/g, ' ').trim()}` : ''}>`)
      .trim();
    return { meta: `Optimized ${svg.length} → ${optimized.length} chars.`, text: optimized, format: 'code', downloads: [{ filename: 'optimized.svg', blob: new Blob([optimized], { type: 'image/svg+xml' }) }] };
  }

  if (slug === 'svg-inspector') {
    const svg = String(values.input || '').trim();
    if (!svg) throw new Error('Paste SVG markup to inspect.');
    const attr = (name: string) => new RegExp(`${name}=["']([^"']*)["']`).exec(svg)?.[1] ?? '—';
    const ids = [...svg.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]);
    const fills = [...new Set([...svg.matchAll(/\bfill=["']([^"']+)["']/g)].map((m) => m[1]))];
    return {
      meta: `viewBox ${attr('viewBox')} · ${new TextEncoder().encode(svg).length} bytes`,
      rows: [
        ['Property', 'Value'],
        ['viewBox', attr('viewBox')],
        ['width', attr('width')],
        ['height', attr('height')],
        ['xmlns', attr('xmlns')],
        ['IDs', ids.length ? ids.join(', ') : '(none)'],
        ['Fill values', fills.length ? fills.join(', ') : '(inherit/currentColor)'],
        ['Has <title>', /<title>/i.test(svg) ? 'yes' : 'no'],
        ['Has external refs', /(?:href|xlink:href)=["']https?:/i.test(svg) ? 'yes — review for safety' : 'no'],
      ],
    };
  }

  if (slug === 'font-pairing') {
    const style = String(values.style || 'modern');
    const pairs = FONT_PAIRINGS[style] ?? FONT_PAIRINGS.modern;
    return {
      meta: `${style[0].toUpperCase() + style.slice(1)} font pairings.`,
      rows: [['Heading font', 'Body font', 'Why it works'], ...pairs.map(([h, b, w]) => [h, b, w])],
      text: pairs.map(([h, b, w]) => `${h} + ${b} — ${w}`).join('\n'),
    };
  }

  if (slug === 'font-inspector') {
    const stack = String(values.input || values.fontFamily || '').trim();
    if (!stack) throw new Error('Enter a CSS font-family stack.');
    const families = stack.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    const generic = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'emoji', 'math', 'fangsong']);
    const rows: string[][] = [['Family', 'Kind', 'Loaded in this tab?']];
    for (const fam of families) {
      const isGeneric = generic.has(fam.toLowerCase());
      let loaded = '—';
      try {
        if (!isGeneric && 'fonts' in document) loaded = document.fonts.check(`16px "${fam}"`) ? 'yes (document.fonts)' : 'not detected';
      } catch { loaded = 'unknown'; }
      rows.push([fam, isGeneric ? 'generic fallback' : 'named family', loaded]);
    }
    return {
      meta: `${families.length} entr${families.length === 1 ? 'y' : 'ies'} in the stack.`,
      rows,
      text: `font-family: ${families.map((f) => (/[\s]/.test(f) && !generic.has(f.toLowerCase()) ? `"${f}"` : f)).join(', ')};`,
      format: 'code',
    };
  }

  if (slug === 'css-button-generator') {
    const bg = String(values.background || '#2251ff');
    const fg = String(values.foreground || '#ffffff');
    const radius = Math.max(0, Math.round(num('radius', 10)));
    const padY = Math.max(4, Math.round(num('paddingY', 12)));
    const padX = Math.max(8, Math.round(num('paddingX', 24)));
    const shadowY = Math.max(0, Math.round(num('shadow', 8)));
    const css = [
      `.btn {`,
      `  display: inline-flex;`,
      `  align-items: center;`,
      `  justify-content: center;`,
      `  padding: ${padY}px ${padX}px;`,
      `  border-radius: ${radius}px;`,
      `  background: ${bg};`,
      `  color: ${fg};`,
      `  font: 600 16px/1 Inter, sans-serif;`,
      shadowY ? `  box-shadow: 0 ${shadowY}px ${shadowY * 2}px rgba(5, 28, 44, 0.18);` : `  box-shadow: none;`,
      `  transition: transform .15s ease, filter .15s ease;`,
      `}`,
      `.btn:hover { filter: brightness(1.06); transform: translateY(-1px); }`,
      `.btn:active { transform: translateY(0); }`,
    ].join('\n');
    return {
      meta: 'Button CSS generated.',
      swatchStyle: { background: bg, color: fg, borderRadius: `${radius}px`, height: '56px', width: '180px', margin: '14px auto' },
      text: css,
      format: 'code',
    };
  }

  if (slug === 'css-blob-generator') {
    const seedVal = Math.round(num('seed', 7));
    const rand = (() => { let s = seedVal * 2654435761 % 4294967296; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    const pct = () => Math.round(30 + rand() * 40);
    const blob = `${pct()}% ${pct()}% ${pct()}% ${pct()}% / ${pct()}% ${pct()}% ${pct()}% ${pct()}%`;
    const size = Math.max(50, Math.round(num('size', 220)));
    return {
      meta: `Organic blob (seed ${seedVal}), ${size}px.`,
      swatchStyle: { background: String(values.color || '#2251ff'), borderRadius: blob, width: `${size}px`, height: `${size}px`, margin: '10px auto' },
      text: `.blob {\n  width: ${size}px;\n  height: ${size}px;\n  border-radius: ${blob};\n}`,
      format: 'code',
    };
  }

  if (slug === 'css-noise-generator') {
    const opacity = Math.max(0.02, Math.min(1, num('opacity', 0.35)));
    const baseFrequency = Math.max(0.1, Math.min(5, num('frequency', 0.8)));
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${baseFrequency}' numOctaves='3' stitchTiles='stitch'/></filter><rect width='300' height='300' filter='url(%23n)' opacity='${opacity}'/></svg>`;
    const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    return {
      meta: `SVG noise tile (opacity ${opacity}, frequency ${baseFrequency}).`,
      swatchStyle: { backgroundImage: `url("${uri}")`, height: '90px' },
      text: `.noise {\n  background-image: url("${uri}");\n}\n.noise::after {\n  content: "";\n  position: absolute;\n  inset: 0;\n  background-image: url("${uri}");\n  opacity: ${opacity};\n  pointer-events: none;\n}`,
      format: 'code',
    };
  }

  if (slug === 'responsive-font-calculator') {
    const minPx = Math.max(8, num('minSize', 16));
    const maxPx = Math.max(minPx, num('maxSize', 32));
    const minVp = Math.max(200, num('minViewport', 360));
    const maxVp = Math.max(minVp + 10, num('maxViewport', 1200));
    const slope = ((maxPx - minPx) / (maxVp - minVp)) * 100;
    const interceptPx = minPx - ((maxPx - minPx) / (maxVp - minVp)) * minVp;
    const clamp = `clamp(${minPx}px, ${interceptPx.toFixed(2)}px + ${slope.toFixed(3)}vw, ${maxPx}px)`;
    return {
      meta: `font-size: ${clamp};`,
      rows: [
        ['Viewport', 'Font size'],
        [`≤ ${minVp}px`, `${minPx}px`],
        [`${Math.round((minVp + maxVp) / 2)}px`, `${(((minPx + maxPx) / 2)).toFixed(1)}px`],
        [`≥ ${maxVp}px`, `${maxPx}px`],
      ],
      text: `font-size: ${clamp};`,
      format: 'code',
    };
  }

  return null;
}
