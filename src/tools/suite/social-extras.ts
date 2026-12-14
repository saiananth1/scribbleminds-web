import type { WorkbenchOutput } from '../types';

const PLATFORM_SIZES: Record<string, [number, number, string]> = {
  'instagram-post-image': [1080, 1080, 'Instagram post'],
  'instagram-story-image': [1080, 1920, 'Instagram story'],
  'x-post-image': [1600, 900, 'X post'],
  'x-header-image': [1500, 500, 'X header'],
  'linkedin-post-image': [1200, 627, 'LinkedIn post'],
  'linkedin-banner-image': [1584, 396, 'LinkedIn banner'],
  'youtube-thumbnail-image': [1280, 720, 'YouTube thumbnail'],
  'youtube-banner-image': [2560, 1440, 'YouTube banner'],
};

const RESIZER_PRESETS: Record<string, [number, number]> = {
  'instagram-post': [1080, 1080],
  'instagram-story': [1080, 1920],
  'x-post': [1600, 900],
  'x-header': [1500, 500],
  'linkedin-post': [1200, 627],
  'linkedin-banner': [1584, 396],
  'youtube-thumbnail': [1280, 720],
  'youtube-banner': [2560, 1440],
  'og-image': [1200, 630],
  'facebook-post': [1200, 630],
  'pinterest-pin': [1000, 1500],
};

function drawCover(ctx: CanvasRenderingContext2D, bitmap: ImageBitmap, targetW: number, targetH: number) {
  const scale = Math.max(targetW / bitmap.width, targetH / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (targetW - w) / 2, (targetH - h) / 2, w, h);
}

function drawFit(ctx: CanvasRenderingContext2D, bitmap: ImageBitmap, targetW: number, targetH: number, background: string) {
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, targetW, targetH);
  const scale = Math.min(targetW / bitmap.width, targetH / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (targetW - w) / 2, (targetH - h) / 2, w, h);
}

export async function processSocialExtras(
  slug: string,
  values: Record<string, unknown>,
  files: readonly File[],
): Promise<WorkbenchOutput | null> {
  if (slug === 'social-image-maker') {
    const title = String(values.title || '').trim();
    if (!title) throw new Error('Enter a title for your image.');
    const subtitle = String(values.subtitle || '');
    const bg = String(values.background || '#051c2c');
    const fg = String(values.foreground || '#ffffff');
    const accent = String(values.accent || '#2251ff');
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 1200, 14);
    ctx.fillStyle = fg;
    const wrap = (text: string, maxChars: number) => {
      const words = text.split(/\s+/);
      const lines: string[] = [];
      let cur = '';
      for (const w of words) {
        if ((cur + ' ' + w).trim().length > maxChars && cur) { lines.push(cur); cur = w; }
        else cur = (cur + ' ' + w).trim();
      }
      if (cur) lines.push(cur);
      return lines.slice(0, 4);
    };
    ctx.font = '700 64px Inter, sans-serif';
    ctx.textBaseline = 'top';
    wrap(title, 26).forEach((line, i) => ctx.fillText(line, 80, 190 + i * 78));
    ctx.font = '400 30px Inter, sans-serif';
    ctx.globalAlpha = 0.85;
    wrap(subtitle, 52).forEach((line, i) => ctx.fillText(line, 80, 520 + i * 40));
    ctx.globalAlpha = 1;
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed.'))), 'image/png'));
    return {
      meta: 'Created a 1200 × 630 social share image.',
      downloads: [{ filename: 'social-image.png', blob, previewKind: 'img' }],
    };
  }

  const presetName = slug === 'social-image-resizer' ? String(values.preset || 'instagram-post') : null;
  const fixed = PLATFORM_SIZES[slug];
  if (!fixed && !presetName) return null;
  if (!files.length) throw new Error('Choose an image file first.');
  const [targetW, targetH] = presetName ? (RESIZER_PRESETS[presetName] ?? RESIZER_PRESETS['instagram-post']) : [fixed[0], fixed[1]];
  const label = fixed ? fixed[2] : `Social preset “${presetName}”`;
  const mode = String(values.mode || 'cover');
  const background = String(values.background || '#ffffff');
  const bitmap = await createImageBitmap(files[0]);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    if (mode === 'fit') drawFit(ctx, bitmap, targetW, targetH, background);
    else drawCover(ctx, bitmap, targetW, targetH);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed.'))), 'image/png'));
    const stem = files[0].name.replace(/\.[^.]+$/, '') || 'image';
    return {
      meta: `${label}: resized ${bitmap.width}×${bitmap.height} → ${targetW}×${targetH} (${mode}).`,
      downloads: [{ filename: `${stem}-${targetW}x${targetH}.png`, blob, previewKind: 'img' }],
    };
  } finally {
    bitmap.close();
  }
}
