import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { createZipArchive } from '../src/tools/zip';

export interface ProceduralSample {
  values?: Record<string, string>;
  files?: File[];
}

async function createSamplePng(filename = 'scribbleminds-sample.png') {
  const png = await sharp({ create: { width: 480, height: 300, channels: 3, background: '#2251ff' } }).png().toBuffer();
  return new File([new Uint8Array(png)], filename, { type: 'image/png' });
}

function createSampleWav(filename = 'scribbleminds-sample.wav'): File {
  const sr = 22050;
  const len = Math.round(sr * 1.2);
  const buffer = new ArrayBuffer(44 + len * 2);
  const view = new DataView(buffer);
  const write = (off: number, s: string) => { for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i)); };
  write(0, 'RIFF'); view.setUint32(4, 36 + len * 2, true);
  write(8, 'WAVE'); write(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sr, true); view.setUint32(28, sr * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  write(36, 'data'); view.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i += 1) {
    const t = i / sr;
    const env = Math.min(1, i / 800, (len - i) / 800);
    const val = Math.sin(2 * Math.PI * (t < 0.6 ? 440 : 660) * t) * 0.45 * env;
    view.setInt16(44 + i * 2, Math.round(val * 32767), true);
  }
  return new File([buffer], filename, { type: 'audio/wav' });
}

async function createSamplePdf(filename = 'scribbleminds-sample.pdf'): Promise<File> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle('Scribbleminds Offline Suite Sample');
  doc.setAuthor('Scribbleminds Local Engine');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 4; i++) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Scribbleminds Sample Document — Page ${i}`, {
      x: 54,
      y: 760,
      size: 20,
      font,
      color: rgb(0.02, 0.11, 0.17),
    });
    page.drawText('Processed 100% locally in your browser with zero uploads.', {
      x: 54,
      y: 726,
      size: 12,
      font,
      color: rgb(0.13, 0.32, 1.0),
    });
  }
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], filename, { type: 'application/pdf' });
}


async function recordVideo() {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Canvas unavailable for sample generation'));
  const mime = ['video/webm;codecs=vp9', 'video/webm'].find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c));
  if (!mime || typeof MediaRecorder === 'undefined') return Promise.reject(new Error('Video sample recording is not supported in this browser'));
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1_200_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<File>((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mime });
      blob.size ? resolve(new File([blob], 'scribbleminds-sample.webm', { type: mime })) : reject(new Error('Sample video was empty'));
    };
  });
  const started = performance.now();
  const draw = () => {
    const t = (performance.now() - started) / 1000;
    const grad = ctx.createLinearGradient(0, 0, 480, 270);
    grad.addColorStop(0, '#2251ff');
    grad.addColorStop(1, '#00a9f4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 480, 270);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px sans-serif';
    ctx.fillText('Scribbleminds sample video', 36, 90);
    ctx.font = '400 20px monospace';
    ctx.fillText(`t = ${t.toFixed(1)}s`, 36, 130);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(60 + t * 120, 210, 18, 0, Math.PI * 2);
    ctx.fill();
    if (t < 1.2) requestAnimationFrame(draw);
    else recorder.stop();
  };
  recorder.start(100);
  draw();
  const video = await stopped;
  return Array.from(new Uint8Array(await video.arrayBuffer()));
}

const IMAGE_SINGLE_SAMPLE_SLUGS = new Set([
  'profile-picture-maker',
  'exif-inspector',
  'remove-image-metadata',
  'image-to-base64',
  'image-pixelate',
  'grayscale-image',
  'sepia-filter',
  'invert-image',
  'blur-image',
  'duotone-generator',
  'posterize-image',
  'threshold-image',
  'vignette-effect',
  'rounded-corners',
  'circle-crop',
  'image-border',
  'image-split',
  'color-extractor',
  'image-to-ascii',
  'browser-mockup',
  'phone-mockup',
  'meme-generator',
  'image-optimizer',
  'image-palette',
  'image-filters',
  'image-effects',
  'emboss-image',
  'edge-detection',
  'photo-to-sketch',
  'halftone-generator',
  'pixel-art-maker',
  'colorize-image',
  'film-grain',
  'sharpen-image',
  'gamma-correction',
  'hue-shift',
  'solarize-image',
  'image-color-blindness',
  'macos-window-frame',
  'windows-window-frame',
  'laptop-mockup',
  'remove-white-background',
  'signature-extractor',
  'green-screen-remover',
  'add-caption',
  'add-text-to-image',
  'color-blindness-simulator',
  'gif-frames',
]);

const PDF_SAMPLE_SLUGS = new Set([
  'pdf-to-text',
  'pdf-word-counter',
  'pdf-inspector',
  'pdf-remove-metadata',
  'pdf-reverse',
  'pdf-duplicate',
  'pdf-extract-odd-even',
  'pdf-n-up',
  'pdf-booklet',
  'pdf-bates',
  'pdf-header-footer',
  'pdf-add-date',
  'pdf-studio',
  'pdf-size-analyzer',
  'pdf-screenshot',
  'pdf-delete-blank',
  'pdf-compare',
  'pdf-structure',
  'pdf-page-counter',
  'pdf-page-dimensions',
  'pdf-version',
  'pdf-fonts',
  'pdf-attachments',
  'pdf-color-space',
  'pdf-to-html',
  'pdf-to-webp',
  'pdf-change-password',
  'pdf-restrict',
  'pdf-resize',
  'pdf-margins',
  'pdf-interleave',
]);

async function generateSampleForSlug(page: Page, slug: string): Promise<ProceduralSample> {

  if (['video-frames', 'video-trim', 'video-inspector', 'video-thumbnails', 'video-to-gif', 'video-crop', 'video-compress', 'video-resize', 'mute-video', 'video-rotate', 'video-speed', 'video-converter'].includes(slug)) {
    const bytes = await page.evaluate(recordVideo);
    return { files: [new File([new Uint8Array(bytes)], 'clip.webm', { type: 'video/webm' })] };
  }
  if (['audio-inspector', 'audio-waveform', 'audio-spectrogram', 'extract-audio', 'audio-volume', 'audio-fade', 'gif-maker-media', 'audio-speed', 'audio-tempo', 'audio-pitch', 'remove-silence', 'audio-joiner'].includes(slug)) {
    return { files: [createSampleWav()] };
  }
  if (['contact-sheet', 'image-compare', 'sprite-sheet-generator', 'screenshot-stitch-vertical', 'screenshot-stitch-horizontal', 'batch-convert', 'batch-compress', 'batch-images', 'batch-rotate', 'batch-crop', 'image-transform'].includes(slug)) {
    return { files: [await createSamplePng('sample-1.png'), await createSamplePng('sample-2.png'), await createSamplePng('sample-3.png')] };
  }
  if (slug === 'gif-frames') {
    const { encodeGif89a: enc } = await import('../src/tools/suite/images-workbench-suite');
    const frame = new Uint8ClampedArray(64 * 48 * 4);
    for (let i = 0; i < frame.length; i += 4) { frame[i] = 34; frame[i + 1] = 81; frame[i + 2] = 255; frame[i + 3] = 255; }
    const gif = enc([frame, frame], 64, 48, 40);
    return { files: [new File([gif as BlobPart], 'sample.gif', { type: 'image/gif' })] };
  }
  if (slug === 'media-info' || slug === 'audio-trim' || slug === 'audio-converter' || slug === 'reverse-audio' || slug === 'normalize-audio' || slug === 'stereo-to-mono') {
    return { files: [createSampleWav()] };
  }
  if (slug === 'gif-maker' || slug === 'image-combine') {
    return { files: [await createSamplePng('frame-1.png'), await createSamplePng('frame-2.png')] };
  }
  if (IMAGE_SINGLE_SAMPLE_SLUGS.has(slug)) {
    return { files: [await createSamplePng('scribbleminds-sample.png')] };
  }
  if (slug === 'pdf-compare' || slug === 'pdf-interleave') {
    return { files: [await createSamplePdf('scribbleminds-sample-a.pdf'), await createSamplePdf('scribbleminds-sample-b.pdf')] };
  }
  if (PDF_SAMPLE_SLUGS.has(slug)) {
    return { files: [await createSamplePdf()] };
  }
  if (['instagram-post-image', 'instagram-story-image', 'x-post-image', 'x-header-image', 'linkedin-post-image', 'linkedin-banner-image', 'youtube-thumbnail-image', 'youtube-banner-image', 'social-image-resizer'].includes(slug)) {
    return { files: [await createSamplePng()] };
  }
  if (slug === 'zip-create' || slug === 'zip-tool' || slug === 'file-info') {
    const enc = new TextEncoder();
    return {
      files: [
        new File([enc.encode('Scribbleminds local sample README.\nZero uploads.\n')], 'README.txt', { type: 'text/plain' }),
        new File([enc.encode('{"app":"Scribbleminds","offline":true}\n')], 'manifest.json', { type: 'application/json' }),
      ],
    };
  }
  if (slug === 'file-compare') {
    const enc = new TextEncoder();
    return {
      files: [
        new File([enc.encode('version=1.0\nmode=offline\n')], 'config-a.txt', { type: 'text/plain' }),
        new File([enc.encode('version=1.1\nmode=offline\n')], 'config-b.txt', { type: 'text/plain' }),
      ],
    };
  }
  if (slug === 'zip-extract') {
    const enc = new TextEncoder();
    const zip = createZipArchive([
      { filename: 'notes.txt', data: enc.encode('Extracted locally in your browser.\n') },
      { filename: 'sample.json', data: enc.encode('{"local":true,"count":2}\n') },
    ]);
    return { files: [new File([zip], 'scribbleminds-sample.zip', { type: 'application/zip' })] };
  }
  if (slug === 'exif-inspector' || slug === 'remove-image-metadata') {
    return { files: [await createSamplePng()] };
  }

  const textSamples: Record<string, Record<string, string>> = {
    'sha256-hash': { input: 'Scribbleminds runs locally in your browser.' },
    'encrypt-text': { input: 'Confidential draft notes for local AES-GCM encryption.', passphrase: 'correct-horse-battery' },
    'decrypt-text': { input: '', passphrase: 'correct-horse-battery' },
    'word-count': { input: 'Scribbleminds runs directly in your browser.\n\nAll text, CSV, JSON, and file tools keep every byte on your device.' },
    'case-converter': { input: 'scribbleminds offline browser tools' },
    'sort-lines': { input: 'Zebra\nApple\nMango\nBanana' },
    'unique-lines': { input: 'alpha\nbeta\nalpha\ngamma\nbeta' },
    'text-cleaner': { input: '  First   line  \n\n\n  Second   line   \n  First   line  ' },
    'find-replace': { input: 'Hello world! Hello Scribbleminds!', find: 'Hello', replace: 'Hi' },
    'diff-checker': { left: 'line one\nline two\nline three', right: 'line one\nline TWO updated\nline three\nline four' },
    'markdown-to-html': { input: '# Scribbleminds\n\n- **Local-first**: runs in your browser\n- **Offline-ready**: cached locally\n\n`console.log("ready")`' },
    'html-to-markdown': { input: '<h1>Scribbleminds</h1><p>Runs <strong>locally</strong> in your browser.</p><ul><li>Zero uploads</li><li>Fast</li></ul>' },
    'extract-from-text': { input: 'Contact support@scribbleminds.example or visit https://scribbleminds.example/tools #privacy #local' },
    'text-redactor': { input: 'Email alice@example.com or call 555-234-5678 from 192.168.1.10.' },
    'csv-to-json': { input: 'name,city,score,active\n"Alice, A.",New York,98,true\nBob,Tokyo,85,false' },
    'json-to-csv': { input: '[{"name":"Alice","role":"Editor","score":98},{"name":"Bob","role":"Reviewer","score":91}]' },
    'csv-preview': { input: 'tool,category,offline\nMerge PDF,PDF,Yes\nJSON Formatter,Developer,Yes\nZIP Extract,Files,Yes' },
    'csv-cleaner': { input: ' name , city \n Alice , London \n Alice , London \n Bob , Paris ' },
    'json-formatter': { input: '{"site":"Scribbleminds","offline":true,"categories":["pdf","image","developer"]}' },
    'json-to-typescript': { input: '{"id":101,"name":"Scribbleminds","features":{"offline":true,"local":true},"tags":["pdf","json"]}' },
    'json-to-sql': { input: '[{"id":1,"name":"Alice","plan":"pro"},{"id":2,"name":"Bob","plan":"free"}]', tableName: 'users' },
    'csv-to-sql': { input: 'id,name,plan\n1,Alice,pro\n2,Bob,free', tableName: 'users' },
    'yaml-json': { input: 'site: Scribbleminds\noffline: true\ncategories:\n  - pdf\n  - developer' },
    'statistics-calculator': { input: '12, 18, 25, 31, 42, 48, 55, 63' },
    'base64-codec': { input: 'Scribbleminds runs locally in your browser.' },
    'url-codec': { input: 'https://scribbleminds.example/search?q=pdf to jpg&offline=true' },
    'url-parser': { input: 'https://scribbleminds.example/pdf-tools/merge-pdf/?utm_source=newsletter&utm_medium=email&ref=home#workspace' },
    'html-entities': { input: '<div class="card">Scribbleminds & "Local Tools"</div>' },
    'jwt-decoder': { input: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IlNjcmliYmxlbWluZHMiLCJpYXQiOjE3MDAwMDAwMDB9.signature' },
    'regex-tester': { pattern: '[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}', flags: 'gi', input: 'Reach alice@example.com or bob@scribbleminds.org for details.' },
    'timestamp-converter': { input: '1700000000' },
    'cron-helper': { input: '*/15 9-18 * * 1-5' },
    'number-base-converter': { input: '255' },
    'sql-formatter': { input: 'select id, name, category from tools where offline = true order by name asc limit 20;' },
    'color-converter': { input: '#2251ff' },
    'random-picker': { input: 'Design Review\nAPI Audit\nPerformance Check\nE2E Suite' },
    'quote-generator': { items: 'UX Architecture | 1 | 2400\nOffline Engine Setup | 2 | 1250' },
    'invoice-generator': { business: 'Test Studio', customer: 'Test Customer', items: 'PDF Engine Integration | 1 | 3200\nQA & E2E Suite | 4 | 450' },
    'receipt-generator': { items: 'Annual Pro Plan | 1 | 299\nPriority Support | 1 | 99' },
    'svg-optimizer': { input: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80">\n  <!-- sample comment -->\n  <rect x="8" y="8" width="64" height="64" fill="#2251ff" />\n  <circle cx="40" cy="40" r="18" fill="#ffffff" />\n</svg>' },
    'social-count': { input: 'Shipping 240+ browser-local file, PDF, image, data, and audio tools that work offline with zero uploads.' },
    'thread-splitter': { input: 'Browser-local tools are getting faster every year. With Web Crypto, Canvas 2D, AudioContext, and WebAssembly, you can inspect ZIPs, convert CSV to JSON, edit PDFs, and synthesize WAV audio completely offline without uploading a single byte to external servers.' },
    'hashtag-organizer': { input: 'webdev, #Privacy, browserTools, #webdev, offlineFirst' },
    'resume-layout': { input: 'EXPERIENCE\nStaff Frontend Engineer · Scribbleminds (2023–Present)\n- Architected 240+ browser-local utilities.\n\nSKILLS\nTypeScript, Astro, WebAssembly, Playwright' },
    'cover-letter-layout': { input: 'I am writing to apply for the Senior Frontend Engineer role. My work focuses on privacy-first, offline-capable web applications built with WebAssembly and clean TypeScript.' },
    'keyword-match': { input: 'Experienced TypeScript and Astro engineer building WebAssembly PDF tools and Playwright E2E test suites.', keywords: 'TypeScript, Astro, WebAssembly, Playwright, Docker, GraphQL' },
    'markdown-to-pdf': { input: '# Quarterly Offline Report\n\n## Highlights\n- 100% browser-local execution\n- Zero server uploads\n- Fast multi-page PDF export\n\nGenerated inside Scribbleminds.' },
    'hex-encoder': { input: 'Scribbleminds Offline' },
    'hex-decoder': { input: '53 63 72 69 62 62 6c 65 6d 69 6e 64 73' },
    'binary-converter': { input: 'Offline' },
    'ascii-converter': { input: 'Hello' },
    'unicode-converter': { input: 'Scribble 🚀' },
    'rot13': { input: 'Fpevooyrzvaqf bssyvar gbbyf' },
    'morse-code': { input: 'SOS OFFLINE' },
    'base32-encoder': { input: 'Scribbleminds' },
    'slug-generator': { input: 'How to Ship 370+ Offline Browser Tools!' },
    'hmac-generator': { input: '{"event":"invoice.paid","amount":2900}', secret: 'local-webhook-secret' },
    'jwt-generator': { input: '{"sub":"user_123","role":"editor","offline":true}', secret: 'my-local-dev-secret' },
    'curl-generator': { url: 'https://api.example.com/v1/documents', method: 'POST', body: '{"format":"pdf","local":true}' },
    'fetch-generator': { url: 'https://api.example.com/v1/documents', method: 'POST', body: '{"format":"pdf","local":true}' },
    'sql-minifier': { input: '-- Fetch offline tools\nSELECT id,\n       slug,\n       category\nFROM tools\nWHERE offline = TRUE;' },
    'css-minifier': { input: '/* Primary surface */\n.card {\n  background: #ffffff;\n  border: 1px solid #d9e2ec;\n}' },
    'html-minifier': { input: '<!-- Header -->\n<div class="hero">\n  <h1>Scribbleminds</h1>\n</div>' },
    'character-counter': { input: 'Scribbleminds 2026 runs 370+ offline tools locally!' },
    'reading-time': { input: 'Browser-local tools eliminate waiting for round-trip uploads. '.repeat(25) },
    'reverse-lines': { input: 'First line\nSecond line\nThird line' },
    'remove-empty-lines': { input: 'Alpha\n\nBeta\n   \nGamma' },
    'shuffle-lines': { input: 'Team A\nTeam B\nTeam C\nTeam D' },
    'line-numbers': { input: 'const offline = true;\nexport const ready = offline;' },
    'duplicate-word-finder': { input: 'Local tools run fast because local processing keeps local data private.' },
    'smart-quotes': { input: '"Scribbleminds" is \'100% local\' today.' },
    'fancy-text-generator': { input: 'Scribbleminds Offline' },
    'upside-down-text': { input: 'Scribbleminds' },
    'markdown-toc': { input: '# Overview\n## Architecture\n### Browser Storage\n## Deployment' },
    'markdown-link-extractor': { input: 'Visit [Docs](https://scribbleminds.example/docs) or [Catalog](https://scribbleminds.example).' },
    'json-minifier': { input: '{\n  "site": "Scribbleminds",\n  "offline": true,\n  "tools": 370\n}' },
    'json-sort-keys': { input: '{"z":1,"a":{"d":4,"b":2}}' },
    'json-flatten': { input: '{"app":{"name":"Scribbleminds","flags":{"offline":true}}}' },
    'json-unflatten': { input: '{"app.name":"Scribbleminds","app.flags.offline":true}' },
    'json-escape': { input: 'Line 1\n"Quoted" path: C:\\tools' },
    'json-unescape': { input: '"Line 1\\n\\"Quoted\\" path"' },
    'json-path': { input: '{"users":[{"name":"Alice","role":"admin"},{"name":"Bob","role":"viewer"}]}', path: '$.users[0].name' },
    'csv-to-tsv': { input: 'tool,category\nPDF N-Up,pdf\nHEX Encoder,developer' },
    'tsv-to-csv': { input: 'tool\tcategory\nPDF N-Up\tpdf\nHEX Encoder\tdeveloper' },
    'csv-delimiter-converter': { input: 'tool,category\nBarcode SVG,utilities\nGitignore,developer' },
    'caption-formatter': { input: 'Paragraph one stays crisp.\n\n\nParagraph two keeps vertical spacing.\n\n#offline #privacy' },
    'line-break-formatter': { input: 'Line one\n\nLine two after break' },
    'average-calculator': { input: '14, 22, 19, 31, 27, 45' },
    'weighted-average': { input: '95, 3\n88, 4\n91, 2' },
    'expense-report': { items: 'Flight Ticket | 1 | 420\nHotel Stay | 2 | 185' },
    'packing-slip': { items: 'USB-C Hub | 4 | 0\nMechanical Keyboard | 2 | 0' },
    'purchase-order': { business: 'Test Buyer', customer: 'Test Seller', items: 'Monitor Stand | 10 | 65\nDesk Lamp | 10 | 45' },
    'proforma-invoice': { items: 'Custom Print Run | 500 | 4.5' },
    'credit-note': { items: 'Duplicate Charge Refund | 1 | 120' },
    'pattern-generator': {"pattern":"[a-z]+@[a-z]+\\.[a-z]+","flags":"gi"},
    'css-pattern-generator': {"pattern":"[a-z]+@[a-z]+\\.[a-z]+","flags":"gi"},
    'csv-studio': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'json-studio': {"input":"{\"site\":\"Scribbleminds\",\"offline\":true,\"tools\":612}"},
    'mock-data-generator': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'csv-analyzer': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'csv-chart': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'csv-missing': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'csv-split-column': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'csv-merge-columns': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'csv-sort-filter': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'json-validator': {"input":"{\"site\":\"Scribbleminds\",\"offline\":true,\"tools\":612}"},
    'json-viewer': {"input":"{\"site\":\"Scribbleminds\",\"offline\":true,\"tools\":612}"},
    'json-schema': {"input":"{\"site\":\"Scribbleminds\",\"offline\":true,\"tools\":612}"},
    'json-diff': {"left":"alpha\nbeta\ngamma","right":"alpha\nBETA updated\ngamma\ndelta","input":"{\"site\":\"Scribbleminds\",\"offline\":true,\"tools\":612}"},
    'csv-validator': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'csv-formatter': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'standard-deviation': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'percentile-calculator': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'mock-csv': {"input":"name,city,score\nAlice,New York,98\nBob,Tokyo,85\nCarol,Berlin,90"},
    'url-cleaner': {"input":"https://example.com/page?utm_source=news&utm_medium=email&id=42"},
    'regex-library': {"input":""},
    'yaml-formatter': {"input":"site: Scribbleminds\noffline: true\ntags:\n  - pdf\n  - images"},
    'xml-formatter': {"input":"<root><name>Scribbleminds</name><offline>true</offline></root>"},
    'xml-validator': {"input":"<root><name>Scribbleminds</name><offline>true</offline></root>"},
    'user-agent': {"input":"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"},
    'browser-info': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'octal-converter': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'code-point-converter': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'unicode-inspector': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'utm-cleaner': {"input":"https://example.com/page?utm_source=news&utm_medium=email&id=42"},
    'query-string-builder': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'query-string-parser': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'utm-builder': {"input":"https://example.com/page?utm_source=news&utm_medium=email&id=42"},
    'curl-converter': {"input":"curl -X POST https://api.example.com/v1/items -H \"Content-Type: application/json\" -d '{\"name\":\"sample\"}'"},
    'axios-generator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'httpie-generator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'http-headers-reference': {"input":""},
    'git-commands': {"input":""},
    'ascii-table': {"input":""},
    'git-branch-name': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'semver-calculator': {"input":"1.4.2"},
    'github-url-parser': {"input":"https://github.com/morluto/rea/tree/main/docs"},
    'sql-insert-generator': {"input":"[{\"id\":1,\"name\":\"Alice\"},{\"id\":2,\"name\":\"Bob\"}]","table":"users"},
    'sql-in-clause': {"input":"apple\nbanana\ncherry"},
    'mock-json': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'html-formatter': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'css-formatter': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'javascript-playground': {"input":"console.log('hello from Scribbleminds');\nconst total = [1,2,3].reduce((a,b)=>a+b,0);\nconsole.log('total =', total);"},
    'regex-escape': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'regex-splitter': {"pattern":"[a-z]+@[a-z]+\\.[a-z]+","flags":"gi","input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'regex-match-extractor': {"pattern":"[a-z]+@[a-z]+\\.[a-z]+","flags":"gi","input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'cidr-splitter': {"input":"192.168.1.0/24"},
    'ip-range-to-cidr': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'ipv6-calculator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'code-to-image': {"input":"const offline = true;\nconsole.log('local tools');"},
    'whitespace-visualizer': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'dot-case': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'path-case': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'sentence-case': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'hex-viewer': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'viewport-calculator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'grid-calculator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'golden-ratio': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'secret-generator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'key-pair-generator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'ssh-key-generator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'rsa-key-generator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'text-analyzer': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'extract-mentions': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'markdown-formatter': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'repeated-phrase-finder': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'trim-whitespace': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'remove-extra-spaces': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'strip-html-tags': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'extract-phone-numbers': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'sentence-counter': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'paragraph-counter': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'line-counter': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'markdown-diff': {"left":"alpha\nbeta\ngamma","right":"alpha\nBETA updated\ngamma\ndelta","input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'bold-text-generator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'italic-text-generator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'cursive-text-generator': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'strikethrough-text': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'small-caps-text': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'bubble-text': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'fancy-to-plain-text': {"input":"Scribbleminds runs locally in your browser.\n\nAll processing happens on your device — no uploads, ever."},
    'svg-tools': {"input":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"120\" height=\"80\" viewBox=\"0 0 120 80\"><rect width=\"120\" height=\"80\" fill=\"#2251ff\"/><circle cx=\"60\" cy=\"40\" r=\"18\" fill=\"#ffffff\"/></svg>"},
    'font-inspector': {"input":"Inter, system-ui, sans-serif"},
    'svg-inspector': {"input":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"120\" height=\"80\" viewBox=\"0 0 120 80\"><rect width=\"120\" height=\"80\" fill=\"#2251ff\"/><circle cx=\"60\" cy=\"40\" r=\"18\" fill=\"#ffffff\"/></svg>"},
    'timezone-converter': {"input":"2026-06-15T14:30"},
    'scientific-calculator': {"input":"2*(3+4)^2 + sqrt(144)"},
    'qr': { input: 'https://scribbleminds.example/offline-tools' },
    'qr-generator': { input: 'https://scribbleminds.example/offline-tools' },
    'wifi-qr': { ssid: 'HomeNet', password: 'correct-horse-battery' },
    'vcard-qr': { name: 'Ada Lovelace', phone: '+1-555-0100', email: 'ada@example.com', org: 'Scribbleminds' },
    'add-caption': { caption: 'Captured locally offline' },
    'add-text-to-image': { text: 'Scribbleminds' },
  };

  return { values: textSamples[slug] ?? {} };
}

// Use the public controls, including the separate landing and editor stages.
export async function runFixture(page: Page) {
  const slug = new URL(page.url()).pathname.split('/').filter(Boolean).at(-1)!;
  const { files, values = {} } = await generateSampleForSlug(page, slug);
  if (files) {
    const inputs = await Promise.all(files.map(async file => ({
      name: file.name, mimeType: file.type, buffer: Buffer.from(await file.arrayBuffer()),
    })));
    await page.locator('[data-wb-file]').setInputFiles(inputs);
  }
  const run = page.locator('[data-wb-run]');
  for (const [key, value] of Object.entries(values)) {
    const field = page.locator(`[data-wb-field][name="${key}"]`);
    if (!await field.count()) continue;
    if (!await field.isVisible()) await run.click();
    const kind = await field.evaluate(el => (el as HTMLInputElement).type);
    if (kind === 'select-one') await field.selectOption(value);
    else if (kind === 'checkbox') await field.setChecked(value === 'true');
    else await field.fill(value);
  }
  await run.click();
}
