import 'regenerator-runtime/runtime.js';
import fontkit from '@pdf-lib/fontkit';
import type { PDFDocument, PDFFont } from 'pdf-lib';
import latin from './fonts/noto-sans-latin-400-normal.ttf?url';
import extended from './fonts/noto-sans-latin-ext-400-normal.ttf?url';
import vietnamese from './fonts/noto-sans-vietnamese-400-normal.ttf?url';
import cyrillic from './fonts/noto-sans-cyrillic-400-normal.ttf?url';
import arabic from './fonts/amiri-arabic-400-normal.ttf?url';
import bengali from './fonts/noto-sans-bengali-bengali-400-normal.ttf?url';
import khmer from './fonts/noto-sans-khmer-khmer-400-normal.ttf?url';
import sinhala from './fonts/noto-sans-sinhala-sinhala-400-normal.ttf?url';
import thaana from './fonts/noto-sans-thaana-thaana-400-normal.ttf?url';
import thai from './fonts/noto-sans-thai-thai-400-normal.ttf?url';
import { DocumentError } from './text-pdf';

function fontUrl(ch: string) {
  if (/\p{Script_Extensions=Arabic}/u.test(ch)) return arabic;
  if (/\p{Script=Cyrillic}/u.test(ch)) return cyrillic;
  if (/\p{Script=Bengali}/u.test(ch)) return bengali;
  if (/\p{Script=Khmer}/u.test(ch)) return khmer;
  if (/\p{Script=Sinhala}/u.test(ch)) return sinhala;
  if (/\p{Script=Thaana}/u.test(ch)) return thaana;
  if (ch === '฿' || /\p{Script=Thai}/u.test(ch)) return thai;
  if (/[\u1ea0-\u1ef9]/u.test(ch)) return vietnamese;
  if (ch === 'ʻ' || ch === 'ı') return latin;
  return extended;
}

export async function csvFonts(document: PDFDocument, missing: Set<string>, signal: AbortSignal) {
  document.registerFontkit(fontkit);
  const fonts = new Map<string, PDFFont>();
  let amiri: { font: PDFFont; bytes: Uint8Array } | undefined;
  const urls = new Set(Array.from(missing, fontUrl));
  await Promise.all(Array.from(urls, async url => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new DocumentError('characters');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const font = await document.embedFont(
      bytes,
      url === vietnamese ? { subset: true, features: { ccmp: false } } : { subset: true },
    );
    if (url === arabic) amiri = { font, bytes };
    const supported = new Set(font.getCharacterSet());
    for (const ch of missing) {
      if (fontUrl(ch) !== url) continue;
      if (!supported.has(ch.codePointAt(0)!)) throw new DocumentError('characters');
      fonts.set(ch, font);
    }
  }));
  return { fonts, amiri };
}
