import { processDesignExtras } from './design-extras';
import type { WorkbenchOutput, WorkbenchSuiteProcessor } from '../types';

export const processDesignSuite: WorkbenchSuiteProcessor = async (slug, values, files): Promise<WorkbenchOutput> => {
  const extra = await processDesignExtras(slug, values);
  if (extra) return extra;
  void files;
  const num = (k: string, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };

  if (slug === 'gradient-generator') {
    const start = String(values.start || '#2251ff');
    const end = String(values.end || '#00a9f4');
    const angle = Math.round(num('angle', 135));
    const kind = String(values.kind || 'linear');
    const bg = kind === 'radial'
      ? `radial-gradient(circle, ${start}, ${end})`
      : `linear-gradient(${angle}deg, ${start}, ${end})`;
    const css = `background: ${bg};`;
    return { meta: css, swatchStyle: { background: bg, height: '96px' }, text: css, format: 'code' };
  }

  if (slug === 'css-shadow-generator') {
    const x = Math.round(num('x', 0));
    const y = Math.round(num('y', 12));
    const blur = Math.max(0, Math.round(num('blur', 28)));
    const spread = Math.round(num('spread', -4));
    const color = String(values.color || '#051c2c');
    const alpha = Math.max(0, Math.min(1, num('opacity', 0.22)));
    const hex = color.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) || 5;
    const g = parseInt(hex.slice(2, 4), 16) || 28;
    const b = parseInt(hex.slice(4, 6), 16) || 44;
    const shadow = `${x}px ${y}px ${blur}px ${spread}px rgba(${r}, ${g}, ${b}, ${alpha})`;
    const css = `box-shadow: ${shadow};`;
    return {
      meta: css,
      swatchStyle: { background: '#ffffff', boxShadow: shadow, width: '75%', margin: '18px auto', height: '72px' },
      text: css,
      format: 'code',
    };
  }

  if (slug === 'border-radius-generator') {
    const tl = Math.max(0, Math.round(num('tl', 16)));
    const tr = Math.max(0, Math.round(num('tr', 16)));
    const br = Math.max(0, Math.round(num('br', 16)));
    const bl = Math.max(0, Math.round(num('bl', 16)));
    const css = `border-radius: ${tl}px ${tr}px ${br}px ${bl}px;`;
    return {
      meta: css,
      swatchStyle: { background: '#2251ff', borderRadius: `${tl}px ${tr}px ${br}px ${bl}px`, height: '84px', width: '160px', margin: '8px auto' },
      text: css,
      format: 'code',
    };
  }

  if (slug === 'glassmorphism-generator') {
    const blur = Math.max(0, Math.round(num('blur', 14)));
    const alpha = Math.max(0.05, Math.min(0.95, num('opacity', 0.24)));
    const css = [
      `background: rgba(255, 255, 255, ${alpha});`,
      `backdrop-filter: blur(${blur}px);`,
      `-webkit-backdrop-filter: blur(${blur}px);`,
      `border: 1px solid rgba(255, 255, 255, 0.35);`,
      `border-radius: 12px;`,
    ].join('\n');
    return {
      meta: `Glassmorphism (${blur}px blur, ${Math.round(alpha * 100)}% tint)`,
      swatchStyle: { background: 'linear-gradient(135deg, #2251ff 0%, #00a9f4 100%)', height: '88px' },
      text: css,
      format: 'code',
    };
  }

  if (slug === 'neo-brutalism-generator') {
    const bg = String(values.background || '#fadd7c');
    const border = String(values.borderColor || '#111111');
    const offset = Math.max(2, Math.round(num('offset', 6)));
    const css = [
      `background: ${bg};`,
      `border: 2px solid ${border};`,
      `box-shadow: ${offset}px ${offset}px 0 ${border};`,
      `border-radius: 4px;`,
    ].join('\n');
    return {
      meta: `${offset}px offset neo-brutal card`,
      swatchStyle: { background: bg, border: `2px solid ${border}`, boxShadow: `${offset}px ${offset}px 0 ${border}`, width: '75%', margin: '12px auto', height: '72px' },
      text: css,
      format: 'code',
    };
  }

  if (slug === 'clamp-generator') {
    const minPx = num('minSize', 18);
    const maxPx = num('maxSize', 48);
    const minVw = num('minViewport', 360);
    const maxVw = num('maxViewport', 1280);
    if (maxVw <= minVw) throw new Error('Max viewport width must be greater than min viewport width.');
    const slope = (maxPx - minPx) / (maxVw - minVw);
    const intercept = minPx - slope * minVw;
    const clampVal = `clamp(${(minPx / 16).toFixed(3)}rem, ${(intercept / 16).toFixed(4)}rem + ${(slope * 100).toFixed(4)}vw, ${(maxPx / 16).toFixed(3)}rem)`;
    const css = `font-size: ${clampVal};`;
    return { meta: `${minPx}px → ${maxPx}px across ${minVw}px–${maxVw}px`, text: css, format: 'code' };
  }

  if (slug === 'type-scale') {
    const base = Math.max(10, num('base', 16));
    const ratio = Math.max(1.05, num('ratio', 1.25));
    const steps = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl'];
    const rows = [['Step', 'px', 'rem']];
    steps.forEach((step, idx) => {
      const px = base * ratio ** (idx - 2);
      rows.push([step, `${px.toFixed(2)}px`, `${(px / 16).toFixed(3)}rem`]);
    });
    return { meta: `Base ${base}px · Ratio ${ratio}`, rows };
  }

  if (slug === 'px-to-rem') {
    const px = num('px', 24);
    const root = Math.max(8, num('root', 16));
    const rem = px / root;
    return {
      meta: `${px}px = ${rem.toFixed(4).replace(/\.?0+$/, '')}rem (root ${root}px)`,
      rows: [
        ['Unit', 'Value'],
        ['rem', `${rem.toFixed(4).replace(/\.?0+$/, '')}rem`],
        ['em', `${rem.toFixed(4).replace(/\.?0+$/, '')}em`],
        ['pt', `${(px * 0.75).toFixed(2)}pt`],
      ],
    };
  }

  if (slug === 'dpi-calculator') {
    const widthPx = Math.max(1, num('width', 3000));
    const heightPx = Math.max(1, num('height', 2000));
    const dpi = Math.max(1, num('dpi', 300));
    const wIn = widthPx / dpi;
    const hIn = heightPx / dpi;
    return {
      meta: `${wIn.toFixed(2)}" × ${hIn.toFixed(2)}" @ ${dpi} DPI`,
      rows: [
        ['Metric', 'Value'],
        ['Print Size (Inches)', `${wIn.toFixed(2)} in × ${hIn.toFixed(2)} in`],
        ['Print Size (cm)', `${(wIn * 2.54).toFixed(2)} cm × ${(hIn * 2.54).toFixed(2)} cm`],
        ['Print Size (mm)', `${(wIn * 25.4).toFixed(1)} mm × ${(hIn * 25.4).toFixed(1)} mm`],
      ],
    };
  }

  if (slug === 'svg-optimizer') {
    const file = files[0];
    const raw = file ? await file.text() : String(values.input || '');
    if (!raw.trim().includes('<svg')) throw new Error('Paste valid SVG markup or upload an .svg file.');
    const cleaned = raw
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<\?xml[\s\S]*?\?>/gi, '')
      .replace(/<metadata[\s\S]*?<\/metadata>/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/>\s+</g, '><')
      .trim();
    const saved = raw.length ? (((raw.length - cleaned.length) / raw.length) * 100).toFixed(1) : '0';
    const blob = new Blob([cleaned], { type: 'image/svg+xml' });
    return {
      meta: `Optimized SVG: ${raw.length} B → ${cleaned.length} B (${saved}% smaller).`,
      text: cleaned,
      format: 'code',
      downloads: [{ filename: 'optimized.svg', blob, previewKind: 'img' }],
    };
  }

  if (slug === 'favicon-generator') {
    const letter = String(values.text || 'S').trim().slice(0, 2) || 'S';
    const bg = String(values.background || '#2251ff');
    const fg = String(values.foreground || '#ffffff');
    const renderSize = (size: number) => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = fg;
      ctx.font = `700 ${Math.round(size * 0.56)}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, size / 2, size / 2 + size * 0.03);
      return new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas failed'))), 'image/png'));
    };
    const [png32, png192, png512] = await Promise.all([renderSize(32), renderSize(192), renderSize(512)]);
    return {
      meta: `Generated PNG favicon set (32×32, 192×192, 512×512).`,
      downloads: [
        { filename: 'favicon-32x32.png', blob: png32 },
        { filename: 'icon-192.png', blob: png192 },
        { filename: 'icon-512.png', blob: png512, previewKind: 'img' },
      ],
    };
  }

  if (slug === 'text-shadow-generator') {
    const x = Math.round(num('x', 2));
    const y = Math.round(num('y', 3));
    const blur = Math.max(0, Math.round(num('blur', 6)));
    const color = String(values.color || '#051c2c');
    const css = `text-shadow: ${x}px ${y}px ${blur}px ${color};`;
    return { meta: css, text: css, format: 'code' };
  }

  if (slug === 'neumorphism-generator') {
    const bg = String(values.background || '#e0e5ec');
    const dist = Math.max(4, Math.round(num('distance', 10)));
    const blur = dist * 2;
    const css = [
      `background: ${bg};`,
      `border-radius: 16px;`,
      `box-shadow: ${dist}px ${dist}px ${blur}px rgba(0, 0, 0, 0.14), -${dist}px -${dist}px ${blur}px rgba(255, 255, 255, 0.8);`,
    ].join('\n');
    return {
      meta: `Soft neumorphism (${dist}px elevation)`,
      swatchStyle: { background: bg, borderRadius: '16px', boxShadow: `${dist}px ${dist}px ${blur}px rgba(0,0,0,0.14), -${dist}px -${dist}px ${blur}px rgba(255,255,255,0.8)`, width: '75%', margin: '16px auto', height: '72px' },
      text: css,
      format: 'code',
    };
  }

  if (slug === 'spacing-calculator') {
    const unit = Math.max(2, num('unit', 8));
    const steps = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 12];
    return {
      meta: `${unit}px base spacing grid`,
      rows: [['Token', 'px', 'rem'], ...steps.map((m) => [`space-${m}`, `${m * unit}px`, `${((m * unit) / 16).toFixed(3)}rem`])],
    };
  }

  if (slug === 'palette-generator') {
    const hex = String(values.base || '#2251ff').replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) || 34;
    const g = parseInt(hex.slice(2, 4), 16) || 81;
    const b = parseInt(hex.slice(4, 6), 16) || 255;
    const mix = (t: number, target: number) => [Math.round(r + (target - r) * t), Math.round(g + (target - g) * t), Math.round(b + (target - b) * t)];
    const toHex = ([cr, cg, cb]: number[]) => `#${[cr, cg, cb].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
    const stops = [
      ['100 (Lightest)', toHex(mix(0.82, 255))],
      ['300 (Tint)', toHex(mix(0.5, 255))],
      ['500 (Base)', toHex([r, g, b])],
      ['700 (Shade)', toHex(mix(0.35, 0))],
      ['900 (Darkest)', toHex(mix(0.68, 0))],
    ];
    return {
      meta: `5-step tonal ramp from ${toHex([r, g, b])}`,
      swatchStyle: {
        background: `linear-gradient(90deg, ${stops.map(([, c], i) => `${c} ${i * 20}%, ${c} ${(i + 1) * 20}%`).join(', ')})`,
        height: '56px',
      },
      rows: [['Stop', 'HEX'], ...stops],
      text: stops.map(([k, v]) => `--color-${k.split(' ')[0]}: ${v};`).join('\n'),
      format: 'code',
    };
  }

  throw new Error(`Unknown design-suite tool: ${slug}`);
};
