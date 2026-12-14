import type { InputFormat, OutputFormat } from './formats';
import type { ToolMarketingContent } from '../types';

interface InputProfile {
  label: string;
  pluralNoun: string;
  hasAlpha: boolean;
  isAnimated: boolean;
  isCameraRaw?: boolean;
  decodeSummary: string;
  faqQuestion: (toLabel: string) => string;
  faqAnswer: (to: OutputFormat, toLabel: string) => string;
}

interface OutputProfile {
  label: string;
  extension: string;
  compressionSummary: string;
  supportsAlpha: boolean | 'binary';
  supportsAnimation: boolean;
  bestFor: string;
  encodingDetail: string;
  faqQuestion: (fromLabel: string) => string;
  faqAnswer: (from: InputFormat, fromLabel: string, isPngToJpg: boolean) => string;
}

const inputProfiles: Record<InputFormat, InputProfile> = {
  jpg: {
    label: 'JPG',
    pluralNoun: 'JPG photos',
    hasAlpha: false,
    isAnimated: false,
    decodeSummary: 'Applies EXIF orientation tags automatically before normalizing pixels to 8-bit sRGB and stripping embedded camera metadata.',
    faqQuestion: (toLabel) => `Does converting JPG to ${toLabel} restore lost photo detail or fix rotated phone photos?`,
    faqAnswer: (to, toLabel) =>
      `EXIF orientation metadata in your JPG is applied automatically so rotated portrait shots export right-side up before metadata is stripped. Converting cannot reconstruct detail discarded by earlier JPEG compression, though ${
        to === 'png' || to === 'webp' || to === 'tiff'
          ? `saving as lossless ${toLabel} prevents any additional compression damage during later edits.`
          : `exporting as ${toLabel} preserves current visual quality using modern encoding.`
      }`,
  },
  png: {
    label: 'PNG',
    pluralNoun: 'PNG graphics and screenshots',
    hasAlpha: true,
    isAnimated: false,
    decodeSummary: 'Decodes still PNG pixel data (including 8-bit alpha where present) at full display resolution in 8-bit sRGB.',
    faqQuestion: (toLabel) => `Are animated PNG (APNG) files supported when converting to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `No. Only still PNG images are accepted; APNG sequences trigger a clear validation error rather than silently dropping frames. To convert multi-frame animations into ${toLabel}, use a GIF or WebP source instead.`,
  },
  webp: {
    label: 'WebP',
    pluralNoun: 'WebP images and animations',
    hasAlpha: true,
    isAnimated: true,
    decodeSummary: 'Reads still and animated WebP images, coalesces multi-frame animations, and normalizes ICC profiles to 8-bit sRGB.',
    faqQuestion: (toLabel) => `What happens to animated WebP files when converting to ${toLabel}?`,
    faqAnswer: (to, toLabel) =>
      to === 'gif'
        ? 'Animated WebP frames are coalesced and exported as an animated GIF while carrying over loop count and per-frame timing (rounded to the nearest 10 ms centisecond, minimum 1 cs), up to 48 frames and 12 million pixels across frames.'
        : `Because ${toLabel} is exported here as a still image, only the first displayed frame of an animated WebP is saved. Use WebP to GIF if you need to keep motion intact.`,
  },
  avif: {
    label: 'AVIF',
    pluralNoun: 'AVIF images',
    hasAlpha: true,
    isAnimated: false,
    decodeSummary: 'Decodes still AVIF images (including alpha transparency) and maps colors into 8-bit sRGB while rejecting AVIS animation sequences.',
    faqQuestion: (toLabel) => `Why can highlights or vivid colors shift slightly when converting AVIF to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `Many AVIF images store HDR brightness or wide-gamut color spaces that standard web workflows cannot display uniformly. Exporting to ${toLabel} maps pixels into 8-bit sRGB for reliable viewing everywhere, which can subtly adjust extreme highlights or saturated colors. Animated AVIS sequences are not supported.`,
  },
  gif: {
    label: 'GIF',
    pluralNoun: 'GIF graphics and animations',
    hasAlpha: true,
    isAnimated: true,
    decodeSummary: 'A GIF can store only the parts of a picture that change between frames. The converter rebuilds the displayed picture before saving it.',
    faqQuestion: (toLabel) => `Does converting GIF to ${toLabel} keep animation and loop timing?`,
    faqAnswer: (to, toLabel) =>
      to === 'webp'
        ? 'Yes. Multi-frame GIFs are coalesced and exported as animated WebP, preserving loop counts and per-frame delays within the 48-frame and 12-million-pixel animation ceiling.'
        : `No. Exporting GIF to ${toLabel} writes a single still image using the first displayed frame. Choose GIF to WebP whenever you need to preserve animation and gain full alpha support.`,
  },
  tiff: {
    label: 'TIFF',
    pluralNoun: 'TIFF scans and print images',
    hasAlpha: true,
    isAnimated: false,
    decodeSummary: 'Reads page 1 of an 8-bit RGB or RGBA TIFF, applies EXIF orientation tags, and converts color profiles to 8-bit sRGB.',
    faqQuestion: (toLabel) => `Are multi-page, 16-bit, or CMYK TIFF files supported when converting to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `The converter reads only the first page of 8-bit RGB or RGBA TIFF files and applies EXIF orientation before writing ${toLabel}. Extra pages in multi-page TIFF files are omitted, and 16-bit, grayscale, or CMYK TIFF files must be converted to 8-bit RGB first.`,
  },
  heic: {
    label: 'HEIC',
    pluralNoun: 'iPhone and iPad HEIC photos',
    hasAlpha: false,
    isAnimated: false,
    decodeSummary: 'Extracts and decodes the primary still HEIC photo locally into 8-bit sRGB pixels while discarding auxiliary images and Apple gain maps.',
    faqQuestion: (toLabel) => `Why do upload portals reject HEIC files, and what happens to Live Photos or HDR gain maps when converting to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `Most Windows programs and web forms still require standard formats like JPG or PNG and block .heic files. Converting exports the primary still photo as a clean 8-bit sRGB ${toLabel} while discarding auxiliary depth maps, Apple HDR gain maps, and location metadata. Burst or HEVC sequences are rejected.`,
  },
  svg: {
    label: 'SVG',
    pluralNoun: 'SVG vector graphics',
    hasAlpha: true,
    isAnimated: false,
    decodeSummary: 'Renders self-contained SVG XML in your browser at its declared pixel width/height or viewBox size without external network requests.',
    faqQuestion: (toLabel) => `How are pixel dimensions chosen for SVG, and do web fonts or SVG animations carry into ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `The rasterizer reads explicit pixel width and height attributes on the <svg> tag—or uses the viewBox width and height when percentage or missing sizes are given (up to 4,096 px per side and 12.5 megapixels). External fonts, remote images, scripts, and SMIL animation elements are excluded so ${toLabel} rasterization stays safe and offline.`,
  },
  psd: {
    label: 'PSD',
    pluralNoun: 'Adobe Photoshop PSD files',
    hasAlpha: true,
    isAnimated: false,
    decodeSummary: 'Reads the saved composite image embedded inside an 8-bit RGB PSD (8BPS) file and normalizes it to 8-bit sRGB.',
    faqQuestion: (toLabel) => `Do Photoshop layers stay editable when converting PSD to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `No. Browser PSD export reads the flattened composite preview saved inside an 8-bit RGB PSD and writes a single ${toLabel} file—editable layers, adjustment masks, and layer effects are discarded. Ensure your PSD was saved with Maximize Compatibility enabled so the composite preview is present.`,
  },
  cr2: {
    label: 'CR2',
    pluralNoun: 'Canon CR2 RAW photos',
    hasAlpha: false,
    isAnimated: false,
    isCameraRaw: true,
    decodeSummary: 'Demosaics supported full-size Bayer-mosaic Canon CR2 RAW sensor data in WebAssembly using camera white balance into 8-bit sRGB.',
    faqQuestion: (toLabel) => `Why can a Canon CR2 exported to ${toLabel} look darker or flatter than the camera LCD preview?`,
    faqAnswer: (_to, toLabel) =>
      `A CR2 file stores unprocessed Bayer sensor measurements alongside a camera-baked preview thumbnail. Browser conversion develops the RAW sensor data into 8-bit sRGB ${toLabel} using camera white balance without Canon's in-camera contrast curve, so exposure and saturation can differ. You can adjust brightness, contrast, and saturation afterward in Edit photo.`,
  },
  dng: {
    label: 'DNG',
    pluralNoun: 'Adobe DNG RAW photos',
    hasAlpha: false,
    isAnimated: false,
    isCameraRaw: true,
    decodeSummary: 'Demosaics supported Bayer-mosaic DNG sensor data in WebAssembly with camera white balance into 8-bit sRGB pixels.',
    faqQuestion: (toLabel) => `Why does a DNG converted to ${toLabel} differ in brightness or color from my photo viewer preview?`,
    faqAnswer: (_to, toLabel) =>
      `DNG files bundle raw sensor data with an embedded preview tuned by your phone or camera app. Local conversion demosaics the Bayer sensor grid directly into 8-bit sRGB ${toLabel} with camera white balance, so tones may look flatter or brighter than the preview—tweak them quickly in Edit photo if needed.`,
  },
  bmp: {
    label: 'BMP',    pluralNoun: 'BMP bitmaps',
    hasAlpha: true,
    isAnimated: false,
    decodeSummary: 'Decodes uncompressed or run-length encoded 24-bit and 32-bit BMP bitmaps into 8-bit sRGB pixels, preserving 32-bit alpha.',
    faqQuestion: (toLabel) => `Why are BMP files so large, and does converting BMP to ${toLabel} lose quality?`,
    faqAnswer: (_to, toLabel) =>
      `BMP stores pixels with little or no compression, so files are far larger than equivalents in modern formats. Converting to ${toLabel} re-encodes the exact same pixels—lossless targets preserve every pixel while lossy targets apply their normal quality-controlled compression.`,
  },
  ico: {
    label: 'ICO',
    pluralNoun: 'Windows ICO icons',
    hasAlpha: true,
    isAnimated: false,
    decodeSummary: 'Reads the largest embedded entry of a multi-size Windows icon container into 8-bit sRGB pixels.',
    faqQuestion: (toLabel) => `Which icon size is used when converting ICO to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `Windows icon files bundle several sizes of the same artwork. Conversion exports the single largest embedded image as ${toLabel} so you keep maximum detail; recreate smaller sizes afterward with Resize image if you need a full favicon set.`,
  },
  tga: {
    label: 'TGA',
    pluralNoun: 'Targa images',
    hasAlpha: true,
    isAnimated: false,
    decodeSummary: 'Decodes uncompressed 24-bit and 32-bit Targa (TGA) images into 8-bit sRGB pixels, preserving 32-bit alpha.',
    faqQuestion: (toLabel) => `Are RLE-compressed or color-mapped TGA files supported when converting to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `The converter reads uncompressed 24-bit and 32-bit true-color TGA files. Run-length encoded, color-mapped, or 16-bit TGA variants must first be saved as uncompressed true-color TGA before converting to ${toLabel}.`,
  },
};

const outputProfiles: Record<OutputFormat, OutputProfile> = {
  jpg: {
    label: 'JPG',
    extension: '.jpg',
    compressionSummary: 'lossy JPEG compression',
    supportsAlpha: false,
    supportsAnimation: false,
    bestFor: 'camera photography, ID uploads, email attachments, and web forms requiring universal .jpg compatibility',
    encodingDetail: 'Encodes with quality-92 lossy JPEG compression and flattens any alpha channel against solid white (#FFFFFF) because JPEG has no transparency layer.',
    faqQuestion: (fromLabel) => `Does converting ${fromLabel} to JPG shrink file size or reduce sharpness?`,
    faqAnswer: (from, fromLabel, isPngToJpg) =>
      `JPG applies lossy compression (quality 92) tuned to cut byte size while keeping photographic detail crisp. ${
        from === 'svg' || from === 'png' || from === 'psd'
          ? `Photos shrink significantly compared to ${fromLabel}, though razor-sharp vector text or thin UI lines can show slight JPEG softening—keep ${from === 'png' ? 'the original PNG' : 'a lossless PNG'} if pixel-exact edges matter.`
          : `Converting ${fromLabel} to JPG works well for sharing and strict upload portals. Keep the original ${fromLabel} file if you need an untouched copy later.`
      }${isPngToJpg ? ' Need a stricter byte cap? Run Compress image afterward.' : ''}`,
  },
  png: {
    label: 'PNG',
    extension: '.png',
    compressionSummary: 'lossless PNG compression',
    supportsAlpha: true,
    supportsAnimation: false,
    bestFor: 'logos, screenshots, UI text, diagrams, and transparent graphics needing zero compression artifacts',
    encodingDetail: 'PNG uses lossless compression. Saving all the colors of a rendered frame can produce a larger file than the original.',
    faqQuestion: (fromLabel) => `Why can the exported PNG be larger than my original ${fromLabel}?`,
    faqAnswer: (from, fromLabel) =>
      `PNG uses lossless compression so no pixels are discarded or blurred. When converting from ${
        from === 'jpg' || from === 'heic' || from === 'avif' || from === 'webp'
          ? `a compact format like ${fromLabel}`
          : fromLabel
      }, the uncompressed RGB/RGBA bitmap expands to preserve every pixel exactly—use Compress image if you later need a smaller JPG or WebP.`,
  },
  webp: {
    label: 'WebP',
    extension: '.webp',
    compressionSummary: 'lossless WebP compression',
    supportsAlpha: true,
    supportsAnimation: true,
    bestFor: 'fast websites, transparent UI assets, and lossless animations that outperform legacy GIFs',
    encodingDetail: 'Encodes using lossless WebP (method 3) with full alpha support, and preserves frame timing and looping when converting from animated GIF.',
    faqQuestion: (fromLabel) => `Does ${fromLabel} to WebP use lossless compression, and where are WebP files supported?`,
    faqAnswer: (from, fromLabel) =>
      `Yes—this converter encodes WebP losslessly by default (method 3) while keeping full alpha transparency, making it sharper and often smaller than PNG${from === 'gif' ? ' while replacing legacy GIF color limits' : ` for ${fromLabel} graphics`}. All modern browsers support WebP, though older desktop apps or strict upload forms may still prefer JPG or PNG.`,
  },
  avif: {
    label: 'AVIF',
    extension: '.avif',
    compressionSummary: 'lossy AV1 compression',
    supportsAlpha: true,
    supportsAnimation: false,
    bestFor: 'ultra-compact web delivery combining small file sizes with full alpha transparency',
    encodingDetail: 'Encodes using lossy AV1-based AVIF compression (quality 85) with full alpha transparency in a static single-frame image.',
    faqQuestion: (fromLabel) => `How does AVIF compare to JPG or WebP when converting ${fromLabel}?`,
    faqAnswer: (_from, fromLabel) =>
      `AVIF uses modern AV1 compression (quality 85) to produce dramatically smaller files than JPG or PNG for most ${fromLabel} images while still keeping full alpha transparency. It works across current Chrome, Safari, Firefox, and Edge browsers, though legacy desktop tools and some upload portals have not added AVIF support yet.`,
  },
  gif: {
    label: 'GIF',
    extension: '.gif',
    compressionSummary: '256-color palette encoding',
    supportsAlpha: 'binary',
    supportsAnimation: true,
    bestFor: 'simple flat-color graphics, retro stickers, and universally playable animated loops',
    encodingDetail: 'Quantizes frames to a palette of up to 256 colors with 1-bit transparency (pixels are strictly transparent or opaque) and keeps animation timing when fed animated WebP.',
    faqQuestion: (fromLabel) => `Why can photos or gradients show color banding after converting ${fromLabel} to GIF?`,
    faqAnswer: (_from, fromLabel) =>
      `GIF is limited to at most 256 colors per frame and supports only 1-bit (on/off) transparency without soft semi-transparent edges. Smooth skies, skin tones, or gradients in a ${fromLabel} image naturally quantize into visible color bands—use PNG or WebP for smooth gradients or feathered alpha.`,
  },
  tiff: {
    label: 'TIFF',
    extension: '.tiff',
    compressionSummary: 'lossless Zip (Deflate) compression',
    supportsAlpha: true,
    supportsAnimation: false,
    bestFor: 'desktop publishing, print layouts, and lossless single-page archival without JPEG artifacts',
    encodingDetail: 'Writes a single losslessly Zip-compressed 8-bit sRGB TIFF page, preserving full alpha transparency where present.',
    faqQuestion: (fromLabel) => `What compression and color format does the exported TIFF use after converting ${fromLabel}?`,
    faqAnswer: (_from, fromLabel) =>
      `The exported file is a single-page 8-bit sRGB TIFF compressed losslessly with Zip (Deflate) while keeping any alpha transparency from your ${fromLabel}. It opens cleanly in desktop print, publishing, and archival tools without introducing JPEG block artifacts.`,
  },
};

/**
 * Only link to conversion slugs that exist under `src/tools/definitions/`.
 * CR2 currently exposes `cr2-to-jpg` and `cr2-to-png` only.
 */
const existingTargetsByInput: Record<InputFormat, readonly OutputFormat[]> = {
  jpg: ['png', 'webp', 'avif', 'tiff', 'gif'],
  png: ['jpg', 'webp', 'avif', 'tiff', 'gif'],
  webp: ['png', 'jpg', 'gif', 'avif', 'tiff'],
  avif: ['jpg', 'png', 'webp', 'tiff', 'gif'],
  gif: ['webp', 'png', 'jpg', 'avif', 'tiff'],
  tiff: ['png', 'jpg', 'webp', 'avif', 'gif'],
  heic: ['jpg', 'png', 'webp', 'avif', 'tiff', 'gif'],
  svg: ['png', 'webp', 'jpg', 'avif', 'tiff', 'gif'],
  psd: ['png', 'jpg', 'webp', 'avif', 'tiff', 'gif'],
  cr2: ['jpg', 'png'],
  dng: ['jpg', 'png', 'webp', 'avif', 'tiff', 'gif'],
  bmp: ['jpg', 'png', 'webp', 'avif', 'tiff', 'gif'],
  ico: ['jpg', 'png', 'webp', 'avif', 'tiff', 'gif'],
  tga: ['jpg', 'png', 'webp', 'avif', 'tiff', 'gif'],
};

const isPngToJpgPair = (from: InputFormat, to: OutputFormat) => from === 'png' && to === 'jpg';

function buildSubtitle(from: InputFormat, to: OutputFormat): string {
  const src = inputProfiles[from];
  const dst = outputProfiles[to];

  if (src.isAnimated) {
    return dst.supportsAnimation
      ? `Convert a still or animated ${src.label} to ${dst.label}. Animated files keep their frame order and looping.`
      : `Save a still ${src.label} or the first frame of an animation as a ${dst.label} image. Keep the original size or resize it before downloading.`;
  }
  if (from === 'svg') return `Turn a self-contained SVG into a ${dst.label} image at its declared dimensions or a size you choose.`;
  if (from === 'psd') return `Save the composite preview of an 8-bit RGB Photoshop file as a flat ${dst.label} image.`;
  if (src.isCameraRaw) return `Develop a compatible ${src.label} camera file into an 8-bit sRGB ${dst.label} image in your browser.`;
  if (from === 'ico') return `Save the largest image in a Windows icon file as a ${dst.label} image.`;
  if (from === 'tiff') return `Save the first page of an 8-bit RGB or RGBA TIFF as a ${dst.label} image.`;
  return `Convert ${src.pluralNoun} to ${dst.label} in your browser. Keep the original dimensions or set a new size before saving.`;
}

function buildAlphaNote(from: InputFormat, to: OutputFormat): string {
  const src = inputProfiles[from];
  const dst = outputProfiles[to];

  if (src.hasAlpha && to === 'jpg') {
    return `Since JPEG has no alpha channel, transparent pixels in your ${src.label} are composited onto a solid white canvas so edges export cleanly without dark halos.`;
  }
  if (src.hasAlpha && to === 'gif') {
    return `GIF supports only binary 1-bit transparency across a 256-color palette, so semi-transparent shadows or anti-aliased edges snap to either fully clear or fully solid pixels.`;
  }
  if (src.hasAlpha && dst.supportsAlpha === true) {
    return `Transparent areas in your ${src.label} stay transparent in the ${dst.label}. An opaque background stays opaque.`;
  }
  if (!src.hasAlpha && dst.supportsAlpha === true) {
    return `Your ${src.label} starts without an alpha channel, so the converted ${dst.label} opens opaquely—ready for background removal or compositing afterward without extra compression loss.`;
  }
  if (!src.hasAlpha && to === 'gif') {
    return `Opaque ${src.label} imagery maps across an adaptive 256-color GIF palette; choose PNG or WebP if you need smooth photographic gradients or alpha transparency.`;
  }
  return `Pixels from your opaque ${src.label} convert cleanly into 8-bit sRGB ${dst.label} without unexpected color shifts across desktop and mobile viewers.`;
}

function buildTransparencyFaq(from: InputFormat, to: OutputFormat): { question: string; answer: string } {
  const src = inputProfiles[from];
  const dst = outputProfiles[to];
  const alphaAlts = (['png', 'webp', 'tiff', 'avif'] as const)
    .filter((fmt) => fmt !== from)
    .slice(0, 2)
    .map((fmt) => outputProfiles[fmt].label);

  if (src.hasAlpha && to === 'jpg') {
    return {
      question: `What happens to transparent regions when converting ${src.label} to JPG?`,
      answer: `JPG files do not support transparency, so any see-through background in your ${src.label} is composited over a solid white backdrop during export. If you need to keep alpha transparency intact, convert ${src.label} to ${alphaAlts[0]} or ${alphaAlts[1]} instead.`,
    };
  }
  if (src.hasAlpha && to === 'gif') {
    return {
      question: `Does ${src.label} to GIF preserve semi-transparent shadows and smooth alpha edges?`,
      answer: `GIF supports only 1-bit transparency, meaning every pixel must be either 100% transparent or 100% opaque. Feathered drop shadows or soft edges in a ${src.label} will become hard-edged; export to ${alphaAlts[0]} or ${alphaAlts[1]} to retain smooth alpha.`,
    };
  }
  if (src.hasAlpha) {
    return {
      question: `Will ${src.label} transparency stay intact in the downloaded ${dst.label}?`,
      answer: `Yes. ${dst.label} supports full 8-bit alpha transparency, so see-through backgrounds, logos, and feathered cutouts from your ${src.label} remain transparent at the exact original dimensions.`,
    };
  }
  if (dst.supportsAlpha === true) {
    return {
      question: `Does converting ${src.label} to ${dst.label} make the background transparent automatically?`,
      answer: `No. ${src.label} sources do not carry transparency, so the ${dst.label} exports with an opaque frame. Once exported, you can use Remove image background to clear a solid-colored backdrop into transparent ${dst.label === 'PNG' ? 'PNG' : 'pixels'}.`,
    };
  }
  return {
    question: `How are backgrounds and color handled when converting ${src.label} to ${dst.label}?`,
    answer: `${src.label} sources contain opaque pixel data, and exporting converts them to standard 8-bit sRGB ${dst.label} at original display width and height—no white padding or cropping is added.`,
  };
}

function buildRelatedSlugs(from: InputFormat, to: OutputFormat): string[] {
  const candidates: string[] = [];
  const current = `${from}-to-${to}`;
  const src = inputProfiles[from];

  for (const alt of existingTargetsByInput[from]) {
    if (alt !== to) candidates.push(`${from}-to-${alt}`);
  }

  if (from === 'cr2') {
    candidates.push('photo-editor', 'dng-to-jpg', 'compress-image', 'resize-image', 'images-to-pdf');
  } else if (src.isCameraRaw) {
    candidates.push('photo-editor', 'compress-image', 'resize-image', 'crop-image', 'images-to-pdf');
  } else if (from === 'gif' || from === 'webp') {
    const reverse = `${to}-to-${from}`;
    if (to === 'gif' || to === 'webp') candidates.push(reverse);
    candidates.push('compress-image', 'resize-image', 'crop-image', 'images-to-pdf');
  } else if (from === 'svg' || from === 'psd') {
    candidates.push('resize-image', 'compress-image', 'remove-image-background', 'upscale-image', 'images-to-pdf');
  } else {
    const reverse = `${to}-to-${from}`;
    if (from === 'jpg' || from === 'png' || from === 'avif' || from === 'tiff') {
      candidates.push(reverse);
    }
    candidates.push('compress-image', 'resize-image', 'remove-image-background', 'images-to-pdf');
  }

  const deduped: string[] = [];
  for (const slug of candidates) {
    if (slug !== current && !deduped.includes(slug)) deduped.push(slug);
    if (deduped.length >= 6) break;
  }
  return deduped;
}

function altRecommendation(from: InputFormat, to: OutputFormat): string {
  const sibling = existingTargetsByInput[from].find((candidate) => candidate !== to);
  if (!sibling) return '';
  if (to === 'jpg') {
    return ` Need alpha transparency or lossless edges instead? Try ${inputProfiles[from].label} to ${outputProfiles[sibling].label}.`;
  }
  if (to === 'png' && from !== 'cr2') {
    const compactAlt = from === 'jpg' ? 'WebP' : 'JPG or WebP';
    return ` Need a smaller web file instead? Try ${inputProfiles[from].label} to ${compactAlt}.`;
  }
  return ` Want a different trade-off between size and compatibility? Try ${inputProfiles[from].label} to ${outputProfiles[sibling].label}.`;
}

/**
 * Generates format-pair-specific marketing content for any supported image conversion tool.
 */
export function conversionMarketing(from: InputFormat, to: OutputFormat): ToolMarketingContent {
  const src = inputProfiles[from];
  const dst = outputProfiles[to];
  const pngToJpg = isPngToJpgPair(from, to);

  // `png-to-jpg` has higher standalone Canvas limits (20 MB, 8,192 px, 16 MP) than the magick-wasm worker conversions.
  const maxFileText = pngToJpg ? '20 MB' : '16 MB';
  const maxDimText = pngToJpg ? '8,192 px per side and 16 MP' : '4,096 px per side and 12.5 MP';
  const animatedBoth = src.isAnimated && dst.supportsAnimation;
  const animatedTruncated = src.isAnimated && !dst.supportsAnimation;

  const compressionFeatureBody = animatedBoth
    ? `Frames from your ${src.label} animation are coalesced first so overlapping transparent regions stay clean. Loop counts and per-frame delays transfer directly into ${dst.label}${to === 'gif' ? ' (rounded to the nearest 10 ms centisecond, minimum 1 cs)' : ''}, up to 48 frames and 12 million pixels across frames.`
    : animatedTruncated
      ? `${dst.encodingDetail} To keep the animation, use ${src.label} to ${from === 'gif' ? 'WebP' : 'GIF'} instead.`
      : `${dst.encodingDetail} Best suited for ${dst.bestFor}.`;

  return {
    subtitle: buildSubtitle(from, to),
    limitationsHeading: `${src.label} to ${dst.label} file requirements`,
    trustBullets: [
      'Converted on your device',
      animatedBoth ? 'Keeps animation and looping' : animatedTruncated ? 'Saves the first frame only' : `Uses ${dst.compressionSummary} by default`,
      'Optional resize before download',
    ],
    features: [
      {
        icon: 'image',
        title: `Reading the ${src.label} file`,
        body: src.decodeSummary,
      },
      {
        icon: 'layers',
        title: `Color and transparency in ${dst.label}`,
        body: buildAlphaNote(from, to),
      },
      {
        icon: 'sliders',
        title: animatedBoth ? 'Frame timing and looping' : `${dst.label} quality and file size`,
        body: compressionFeatureBody,
      },
    ],
    howToHeading: `How to convert ${src.label} to ${dst.label}`,
    howToSteps: [
      `Choose a ${src.label} file or drag it into the area above.`,
      `Enter a width or height to resize the image, or leave both fields blank to keep its dimensions.`,
      `Select Convert ${src.label} to ${dst.label}, then download the ${dst.extension} file.`,
    ],
    artworkVariant: 'image-convert',
    faqsHeading: `${src.label} to ${dst.label} FAQs`,
    faqs: [
      buildTransparencyFaq(from, to),
      {
        question: src.faqQuestion(dst.label),
        answer: src.faqAnswer(to, dst.label),
      },
      {
        question: dst.faqQuestion(src.label),
        answer: dst.faqAnswer(from, src.label, pngToJpg),
      },
      {
        question: `What are the file size, pixel dimension, and frame limits for ${src.label} to ${dst.label}?`,
        answer: `You can convert ${src.label} files up to ${maxFileText} and ${maxDimText}.${
          src.isAnimated ? ' Animated files support up to 48 frames and 12 million pixels across all full-size frames.' : ''
        } With the size fields blank, your ${dst.label} keeps the source display width and height. If a file exceeds these ceilings, shrink it first with Resize image or Compress image.`,
      },
      {
        question: `Does converting ${src.label} to ${dst.label} upload my files or keep EXIF location data?`,
        answer: `No file bytes leave your browser during ${src.label} to ${dst.label} conversion — decoding and encoding run locally in your active tab, and embedded metadata such as GPS location, camera details, and ICC profiles are removed. Nothing is uploaded unless you explicitly click Share privately on a finished result.`,
      },
      {
        question: `Is ${src.label} to ${dst.label} free on iPhone, Android, Mac, and Windows?`,
        answer: `Yes. Scribbleminds image converters are completely free with no watermarks, daily paywalls, or account sign-up across mobile and desktop browsers.${altRecommendation(from, to)}`,
      },
    ],
    relatedSlugs: buildRelatedSlugs(from, to),
  };
}
