import type { InputFormat, OutputFormat } from './formats';
import type { ToolFeatureBlock, ToolMarketingContent } from '../types';

interface InputProfile {
  label: string;
  pluralNoun: string;
  extensions: string;
  hasAlpha: boolean;
  isAnimated: boolean;
  isCameraRaw?: boolean;
  whyConvert: string;
  decodeSummary: string;
  pixelAndColorBehavior: string;
  step2Note: string;
  faqQuestion: (toLabel: string) => string;
  faqAnswer: (to: OutputFormat, toLabel: string) => string;
}

interface OutputProfile {
  label: string;
  extension: string;
  compressionSummary: string;
  alphaClause: string;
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
    extensions: '.jpg or .jpeg',
    hasAlpha: false,
    isAnimated: false,
    whyConvert: 'Switch from lossy JPEG when you need alpha-ready editing, lossless archiving, modern web payloads, or print-grade files.',
    decodeSummary: 'Applies EXIF orientation tags automatically before normalizing pixels to 8-bit sRGB and stripping embedded camera metadata.',
    pixelAndColorBehavior: 'Sideways EXIF orientation tags are baked into the pixel grid automatically, and ICC color profiles convert cleanly to standard 8-bit sRGB. Because JPEG is already lossy, converting stops future re-save artifacts without inventing lost detail.',
    step2Note: 'EXIF rotation is applied automatically and camera metadata is removed during export.',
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
    extensions: '.png',
    hasAlpha: true,
    isAnimated: false,
    whyConvert: 'Turn heavy lossless PNG screenshots, logos, or transparent artwork into lighter web formats, print TIFFs, or universally accepted photos.',
    decodeSummary: 'Decodes still PNG pixel data (including 8-bit alpha where present) at full display resolution in 8-bit sRGB.',
    pixelAndColorBehavior: 'Still PNGs decode without introducing compression halos around sharp text, icons, or UI screenshots. Animated PNG (APNG) files are rejected so frame sequences are never silently truncated.',
    step2Note: 'Still PNG pixels and transparency map cleanly at full display dimensions (APNG sequences are rejected).',
    faqQuestion: (toLabel) => `Are animated PNG (APNG) files supported when converting to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `No. Only still PNG images are accepted; APNG sequences trigger a clear validation error rather than silently dropping frames. To convert multi-frame animations into ${toLabel}, use a GIF or WebP source instead.`,
  },
  webp: {
    label: 'WebP',
    pluralNoun: 'WebP images and animations',
    extensions: '.webp',
    hasAlpha: true,
    isAnimated: true,
    whyConvert: 'Convert WebP graphics and animations into formats accepted by older editors, office tools, upload portals, or classic GIF feeds.',
    decodeSummary: 'Reads still and animated WebP images, coalesces multi-frame animations, and normalizes ICC profiles to 8-bit sRGB.',
    pixelAndColorBehavior: 'Multi-frame WebP animations are coalesced prior to encoding so partial frame updates and transparent frame disposal render properly across output frames.',
    step2Note: 'Still and animated WebP files decode cleanly with ICC color profiles converted to 8-bit sRGB.',
    faqQuestion: (toLabel) => `What happens to animated WebP files when converting to ${toLabel}?`,
    faqAnswer: (to, toLabel) =>
      to === 'gif'
        ? 'Animated WebP frames are coalesced and exported as an animated GIF while carrying over loop count and per-frame timing (rounded to the nearest 10 ms centisecond, minimum 1 cs), up to 48 frames and 12 million pixels across frames.'
        : `Because ${toLabel} is exported here as a still image, only the first displayed frame of an animated WebP is saved. Use WebP to GIF if you need to keep motion intact.`,
  },
  avif: {
    label: 'AVIF',
    pluralNoun: 'AVIF images',
    extensions: '.avif',
    hasAlpha: true,
    isAnimated: false,
    whyConvert: 'Convert next-gen AVIF images into broader formats compatible with desktop design software, legacy browsers, and document portals.',
    decodeSummary: 'Decodes still AVIF images (including alpha transparency) and maps colors into 8-bit sRGB while rejecting AVIS animation sequences.',
    pixelAndColorBehavior: 'AVIF HDR luminance and wide-gamut color spaces are normalized to 8-bit sRGB for consistent cross-app rendering, which can produce subtle contrast or saturation shifts on HDR captures.',
    step2Note: 'Still AVIF pixels normalize to 8-bit sRGB (HDR or wide-gamut tones may shift slightly; animated AVIS is unsupported).',
    faqQuestion: (toLabel) => `Why can highlights or vivid colors shift slightly when converting AVIF to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `Many AVIF images store HDR brightness or wide-gamut color spaces that standard web workflows cannot display uniformly. Exporting to ${toLabel} maps pixels into 8-bit sRGB for reliable viewing everywhere, which can subtly adjust extreme highlights or saturated colors. Animated AVIS sequences are not supported.`,
  },
  gif: {
    label: 'GIF',
    pluralNoun: 'GIF graphics and animations',
    extensions: '.gif',
    hasAlpha: true,
    isAnimated: true,
    whyConvert: 'Upgrade 256-color GIF animations to crisp lossless WebP motion, or pull clean first-frame stills for documents and thumbnails.',
    decodeSummary: 'Decodes still and animated GIF frames, coalescing frame deltas and binary transparency before converting to 8-bit sRGB.',
    pixelAndColorBehavior: 'Animated GIF frame disposal is resolved cleanly via frame coalescing so overlapping regions render accurately before conversion.',
    step2Note: 'GIF frame disposal and timing are resolved before export (still targets save frame 1).',
    faqQuestion: (toLabel) => `Does converting GIF to ${toLabel} keep animation and loop timing?`,
    faqAnswer: (to, toLabel) =>
      to === 'webp'
        ? 'Yes. Multi-frame GIFs are coalesced and exported as animated WebP, preserving loop counts and per-frame delays within the 48-frame and 12-million-pixel animation ceiling.'
        : `No. Exporting GIF to ${toLabel} writes a single still image using the first displayed frame. Choose GIF to WebP whenever you need to preserve animation and gain full alpha support.`,
  },
  tiff: {
    label: 'TIFF',
    pluralNoun: 'TIFF scans and print images',
    extensions: '.tif or .tiff',
    hasAlpha: true,
    isAnimated: false,
    whyConvert: 'Convert heavy archival or scanner TIFFs into web-ready formats for portals, email attachments, and everyday sharing.',
    decodeSummary: 'Reads page 1 of an 8-bit RGB or RGBA TIFF, applies EXIF orientation tags, and converts color profiles to 8-bit sRGB.',
    pixelAndColorBehavior: 'Only the first page of multi-page TIFF stacks is exported, and 16-bit, grayscale, or CMYK TIFF encodings are rejected so color fidelity stays predictable in sRGB.',
    step2Note: 'The first page of an 8-bit RGB or RGBA TIFF is read with EXIF orientation applied.',
    faqQuestion: (toLabel) => `Are multi-page, 16-bit, or CMYK TIFF files supported when converting to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `The converter reads only the first page of 8-bit RGB or RGBA TIFF files and applies EXIF orientation before writing ${toLabel}. Extra pages in multi-page TIFF files are omitted, and 16-bit, grayscale, or CMYK TIFF files must be converted to 8-bit RGB first.`,
  },
  heic: {
    label: 'HEIC',
    pluralNoun: 'iPhone and iPad HEIC photos',
    extensions: '.heic or .heif',
    hasAlpha: false,
    isAnimated: false,
    whyConvert: 'Turn Apple HEIC photos into standard images accepted by Windows PCs, Android apps, job boards, and government upload forms.',
    decodeSummary: 'Extracts and decodes the primary still HEIC photo locally into 8-bit sRGB pixels while discarding auxiliary images and Apple gain maps.',
    pixelAndColorBehavior: 'Only the primary still image is exported; HDR gain maps, portrait depth maps, and EXIF camera/location tags are dropped, and burst/HEVC sequences are unsupported.',
    step2Note: 'The primary still HEIC photo decodes to 8-bit sRGB while depth maps, gain maps, and EXIF metadata are stripped.',
    faqQuestion: (toLabel) => `Why do upload portals reject HEIC files, and what happens to Live Photos or HDR gain maps when converting to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `Most Windows programs and web forms still require standard formats like JPG or PNG and block .heic files. Converting exports the primary still photo as a clean 8-bit sRGB ${toLabel} while discarding auxiliary depth maps, Apple HDR gain maps, and location metadata. Burst or HEVC sequences are rejected.`,
  },
  svg: {
    label: 'SVG',
    pluralNoun: 'SVG vector graphics',
    extensions: '.svg',
    hasAlpha: true,
    isAnimated: false,
    whyConvert: 'Rasterize scalable SVG logos, icons, and diagrams into fixed-resolution bitmaps for social posts, emails, slides, and upload portals.',
    decodeSummary: 'Renders self-contained SVG XML in your browser at its declared pixel width/height or viewBox size without external network requests.',
    pixelAndColorBehavior: 'External stylesheets, web fonts, linked remote images, and DOCTYPE/entity blocks are omitted for offline security, and SVG animation tags are stripped so output is a crisp static frame.',
    step2Note: 'Self-contained SVG markup rasterizes at its declared pixel or viewBox size without fetching remote assets.',
    faqQuestion: (toLabel) => `How are pixel dimensions chosen for SVG, and do web fonts or SVG animations carry into ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `The rasterizer reads explicit pixel width and height attributes on the <svg> tag—or uses the viewBox width and height when percentage or missing sizes are given (up to 4,096 px per side and 12.5 megapixels). External fonts, remote images, scripts, and SMIL animation elements are excluded so ${toLabel} rasterization stays safe and offline.`,
  },
  psd: {
    label: 'PSD',
    pluralNoun: 'Adobe Photoshop PSD files',
    extensions: '.psd',
    hasAlpha: true,
    isAnimated: false,
    whyConvert: 'Extract a flattened, shareable image from an Adobe Photoshop PSD file right in your browser without opening Creative Cloud.',
    decodeSummary: 'Reads the saved composite image embedded inside an 8-bit RGB PSD (8BPS) file and normalizes it to 8-bit sRGB.',
    pixelAndColorBehavior: 'Editable layers, smart objects, masks, and live layer effects are discarded—only the saved composite raster preview is exported.',
    step2Note: 'The saved composite preview of your 8-bit RGB PSD is extracted without needing Photoshop.',
    faqQuestion: (toLabel) => `Do Photoshop layers stay editable when converting PSD to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `No. Browser PSD export reads the flattened composite preview saved inside an 8-bit RGB PSD and writes a single ${toLabel} file—editable layers, adjustment masks, and layer effects are discarded. Ensure your PSD was saved with Maximize Compatibility enabled so the composite preview is present.`,
  },
  cr2: {
    label: 'CR2',
    pluralNoun: 'Canon CR2 RAW photos',
    extensions: '.cr2',
    hasAlpha: false,
    isAnimated: false,
    isCameraRaw: true,
    whyConvert: 'Develop Canon DSLR CR2 sensor files directly in your browser into portable 8-bit images without Lightroom or Canon software.',
    decodeSummary: 'Demosaics supported full-size Bayer-mosaic Canon CR2 RAW sensor data in WebAssembly using camera white balance into 8-bit sRGB.',
    pixelAndColorBehavior: 'Because RAW sensor data is demosaiced directly to 8-bit sRGB without your camera Picture Style curve, brightness, shadows, and color saturation can differ from the preview shown on your camera screen.',
    step2Note: 'Canon CR2 Bayer-mosaic sensor data is demosaiced with camera white balance into 8-bit sRGB.',
    faqQuestion: (toLabel) => `Why can a Canon CR2 exported to ${toLabel} look darker or flatter than the camera LCD preview?`,
    faqAnswer: (_to, toLabel) =>
      `A CR2 file stores unprocessed Bayer sensor measurements alongside a camera-baked preview thumbnail. Browser conversion develops the RAW sensor data into 8-bit sRGB ${toLabel} using camera white balance without Canon's in-camera contrast curve, so exposure and saturation can differ. You can adjust brightness, contrast, and saturation afterward in Edit photo.`,
  },
  dng: {
    label: 'DNG',
    pluralNoun: 'Adobe DNG RAW photos',
    extensions: '.dng',
    hasAlpha: false,
    isAnimated: false,
    isCameraRaw: true,
    whyConvert: 'Convert Adobe Digital Negative (DNG) captures from phones, drones, or mirrorless cameras into standard shareable images locally.',
    decodeSummary: 'Demosaics supported Bayer-mosaic DNG sensor data in WebAssembly with camera white balance into 8-bit sRGB pixels.',
    pixelAndColorBehavior: 'Developing straight from Bayer sensor values to 8-bit sRGB bypasses proprietary app tone curves, so brightness, dynamic range, and contrast can vary compared to the embedded preview.',
    step2Note: 'DNG Bayer-mosaic sensor data is developed to 8-bit sRGB using camera white balance.',
    faqQuestion: (toLabel) => `Why does a DNG converted to ${toLabel} differ in brightness or color from my photo viewer preview?`,
    faqAnswer: (_to, toLabel) =>
      `DNG files bundle raw sensor data with an embedded preview tuned by your phone or camera app. Local conversion demosaics the Bayer sensor grid directly into 8-bit sRGB ${toLabel} with camera white balance, so tones may look flatter or brighter than the preview—tweak them quickly in Edit photo if needed.`,
  },
  bmp: {
    label: 'BMP',    pluralNoun: 'BMP bitmaps',
    extensions: '.bmp',
    hasAlpha: true,
    isAnimated: false,
    whyConvert: 'Shrink heavy Windows BMP bitmaps into light web formats, portal-ready photos, or lossless archival TIFFs without Paint or Photoshop.',
    decodeSummary: 'Decodes uncompressed or run-length encoded 24-bit and 32-bit BMP bitmaps into 8-bit sRGB pixels, preserving 32-bit alpha.',
    pixelAndColorBehavior: 'BMP pixels map one-to-one into 8-bit sRGB without color reinterpretation; 32-bit alpha carries through while 24-bit files export opaquely.',
    step2Note: 'BMP bitmap pixels decode at full resolution (32-bit alpha is preserved).',
    faqQuestion: (toLabel) => `Why are BMP files so large, and does converting BMP to ${toLabel} lose quality?`,
    faqAnswer: (_to, toLabel) =>
      `BMP stores pixels with little or no compression, so files are far larger than equivalents in modern formats. Converting to ${toLabel} re-encodes the exact same pixels—lossless targets preserve every pixel while lossy targets apply their normal quality-controlled compression.`,
  },
  ico: {
    label: 'ICO',
    pluralNoun: 'Windows ICO icons',
    extensions: '.ico',
    hasAlpha: true,
    isAnimated: false,
    whyConvert: 'Extract the largest image embedded in a Windows icon file into a standard shareable image for docs, previews, or favicon redesigns.',
    decodeSummary: 'Reads the largest embedded entry of a multi-size Windows icon container into 8-bit sRGB pixels.',
    pixelAndColorBehavior: 'Only the single largest embedded icon image is exported; smaller size variants inside the container are omitted from the output.',
    step2Note: 'The largest embedded icon image is used for export.',
    faqQuestion: (toLabel) => `Which icon size is used when converting ICO to ${toLabel}?`,
    faqAnswer: (_to, toLabel) =>
      `Windows icon files bundle several sizes of the same artwork. Conversion exports the single largest embedded image as ${toLabel} so you keep maximum detail; recreate smaller sizes afterward with Resize image if you need a full favicon set.`,
  },
  tga: {
    label: 'TGA',
    pluralNoun: 'Targa images',
    extensions: '.tga',
    hasAlpha: true,
    isAnimated: false,
    whyConvert: 'Convert legacy Targa files from games, 3D renders, or video pipelines into modern formats accepted by browsers, editors, and upload portals.',
    decodeSummary: 'Decodes uncompressed 24-bit and 32-bit Targa (TGA) images into 8-bit sRGB pixels, preserving 32-bit alpha.',
    pixelAndColorBehavior: 'Targa pixels decode without color reinterpretation in 8-bit sRGB; RLE-compressed variants are not supported so unusual encodings trigger a clear validation error.',
    step2Note: 'Uncompressed 24-bit or 32-bit Targa pixels decode at full resolution.',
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
    alphaClause: 'compositing transparent regions onto a solid white backdrop',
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
    alphaClause: 'preserving full 8-bit alpha transparency',
    supportsAlpha: true,
    supportsAnimation: false,
    bestFor: 'logos, screenshots, UI text, diagrams, and transparent graphics needing zero compression artifacts',
    encodingDetail: 'Encodes with lossless PNG compression and preserves full 8-bit RGBA transparency with sharp edges around text and vector shapes.',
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
    alphaClause: 'preserving full alpha transparency',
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
    alphaClause: 'preserving full alpha transparency',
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
    alphaClause: 'mapping pixels to a 256-color palette with 1-bit transparency',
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
    alphaClause: 'preserving full 8-bit alpha transparency',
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

  if (src.isAnimated && dst.supportsAnimation) {
    return `Convert ${src.label} animations and still frames into ${dst.label} inside your browser while preserving frame timing, loop counts, and transparent frame disposal—no desktop install or account required.`;
  }
  if (src.isAnimated && !dst.supportsAnimation) {
    return `Export the opening frame of an animated or still ${src.label} into a clean 8-bit sRGB ${dst.label} right in your browser, ${dst.alphaClause} at original display dimensions with zero server uploads.`;
  }
  if (from === 'svg') {
    return `Rasterize self-contained ${src.label} vectors into sharp ${dst.label} bitmaps inside your browser at their declared pixel or viewBox size, ${dst.alphaClause} with zero external network calls.`;
  }
  if (from === 'psd') {
    return `Extract the saved 8-bit RGB composite of an Adobe ${src.label} file into ${dst.label} directly in your browser—no Photoshop license needed, ${dst.alphaClause} at original display dimensions.`;
  }
  if (src.isCameraRaw) {
    return `Develop supported Bayer-mosaic ${src.label} camera RAW photos into ready-to-share 8-bit sRGB ${dst.label} files locally in your browser—preserving full dimensions without uploading RAW captures.`;
  }
  if (from === 'heic') {
    return `Convert Apple iPhone and iPad ${src.label} photos into universally readable ${dst.label} images locally in your browser, solving portal and Windows compatibility issues with zero server uploads.`;
  }
  const detailClause = src.hasAlpha ? dst.alphaClause : `delivering 8-bit sRGB pixels with ${dst.compressionSummary}`;
  return `Convert ${src.pluralNoun} to ${dst.label} locally inside your browser at original display dimensions, ${detailClause} and no account sign-up.`;
}

function buildTrustMiddleBullet(from: InputFormat, to: OutputFormat): string {
  const src = inputProfiles[from];
  const dst = outputProfiles[to];

  if (src.isAnimated && dst.supportsAnimation) {
    return 'Preserves frame timing, loop counts, and transparent disposal (up to 48 frames)';
  }
  if (src.isAnimated && !dst.supportsAnimation) {
    return `Exports the opening frame cleanly to 8-bit sRGB ${dst.label} at original dimensions`;
  }
  if (src.isCameraRaw) {
    return `Develops Bayer-mosaic ${src.label} sensor data to 8-bit sRGB ${dst.label}`;
  }
  if (from === 'svg') {
    return `Rasterizes declared pixel or viewBox size while ${dst.alphaClause}`;
  }
  if (from === 'psd') {
    return `Extracts the saved 8-bit RGB composite while ${dst.alphaClause}`;
  }
  if (src.hasAlpha) {
    return `Keeps exact display dimensions while ${dst.alphaClause}`;
  }
  return `Exports exact display dimensions in 8-bit sRGB using ${dst.compressionSummary}`;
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
    return `Full alpha transparency from your ${src.label} carries cleanly into the exported ${dst.label} pixel-for-pixel at original display dimensions.`;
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

function buildCompressionLinks(from: InputFormat, to: OutputFormat): ToolFeatureBlock['links'] {
  const links: { label: string; href: string }[] = [];
  if (from === 'gif' && to !== 'webp') {
    links.push({ label: 'GIF to WebP', href: '/image-tools/gif-to-webp/' });
  } else if (from === 'webp' && to !== 'gif') {
    links.push({ label: 'WebP to GIF', href: '/image-tools/webp-to-gif/' });
  }
  if (to === 'jpg' || to === 'webp' || to === 'avif' || to === 'png') {
    links.push({ label: 'Compress Image', href: '/image-tools/compress-image/' });
  }
  links.push({ label: 'Resize Image', href: '/image-tools/resize-image/' });
  return links;
}

function buildWorkflowLinks(from: InputFormat, to: OutputFormat): { label: string; href: string }[] {
  const links: { label: string; href: string }[] = [];
  const src = inputProfiles[from];

  for (const alt of existingTargetsByInput[from]) {
    if (alt === to) continue;
    links.push({
      label: `${src.label} to ${outputProfiles[alt].label}`,
      href: `/image-tools/${from}-to-${alt}/`,
    });
    if (links.length >= 2) break;
  }

  if (src.isCameraRaw) {
    links.push({ label: 'Edit Photo', href: '/image-tools/photo-editor/' });
  } else if (!src.hasAlpha && outputProfiles[to].supportsAlpha === true) {
    links.push({ label: 'Remove Background', href: '/image-tools/remove-image-background/' });
  } else if (from === 'svg') {
    links.push({ label: 'Upscale Image', href: '/image-tools/upscale-image/' });
  } else {
    links.push({ label: 'Crop Image', href: '/image-tools/crop-image/' });
  }

  links.push({ label: 'Images to PDF', href: '/pdf-tools/images-to-pdf/' });
  return links;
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
      ? `Because ${dst.label} here produces a single still image, animated ${src.label} inputs export their first displayed frame only. ${dst.encodingDetail} Want to keep multi-frame motion? Convert directly between GIF and WebP instead.`
      : `${dst.encodingDetail} Best suited for ${dst.bestFor}.`;

  const workflowFeatureBody = src.isCameraRaw
    ? `Need to tweak RAW exposure, saturation, or framing after demosaicing? Open your exported ${dst.label} in Edit photo, shrink its byte size for sharing, resize dimensions, or combine photos into a PDF.`
    : !src.hasAlpha && dst.supportsAlpha === true
      ? `Your exported ${dst.label} is ready for workflows that require transparency or further prep—remove solid backdrops, resize pixel dimensions, switch to a sibling format, or combine images into a PDF.`
      : from === 'svg'
        ? `After rasterizing your SVG at its declared size, enlarge dimensions up to 4× if needed, resize to exact portal dimensions, switch to a sibling image format, or bundle graphics into a PDF.`
        : `Need to fine-tune the exported ${dst.label} before uploading? Crop margins, resize exact pixel dimensions, hit a tight byte ceiling, convert to a sibling format, or bundle pages into a PDF.`;

  return {
    subtitle: buildSubtitle(from, to),
    limitationsHeading: `Limits for ${src.label} to ${dst.label} conversion`,
    trustBullets: [
      from === 'svg'
        ? '100% browser-local conversion — zero uploads or external asset fetches'
        : `${src.label} to ${dst.label} runs in your browser — image bytes never leave your device`,
      buildTrustMiddleBullet(from, to),
      `Supports ${src.extensions} up to ${maxFileText}, ${maxDimText} across desktop & mobile`,
    ],
    features: [
      {
        icon: 'zap',
        title: `How ${src.label} to ${dst.label} Conversion Works`,
        body: `${src.whyConvert} ${src.decodeSummary}`,
      },
      {
        icon: 'layers',
        title: `Transparency and color when converting ${src.label} to ${dst.label}`,
        body: `${buildAlphaNote(from, to)} ${src.pixelAndColorBehavior}`,
      },
      {
        icon: 'sliders',
        title: animatedBoth ? 'Frame Timing & Motion Preservation' : `Encoding, File Size & ${dst.label} Quality`,
        body: compressionFeatureBody,
        links: buildCompressionLinks(from, to),
      },
      {
        icon: 'shield',
        title: `Private on-device ${src.label} to ${dst.label} conversion`,
        body: `All ${src.label}-to-${dst.label} decoding and encoding executes inside your browser tab using ${
          pngToJpg ? 'native browser Canvas APIs' : from === 'svg' ? 'local DOM vector rasterization and WebAssembly' : 'local WebAssembly codecs'
        }. Embedded GPS coordinates, camera serial numbers, ICC profiles, and auxiliary metadata are stripped automatically.`,
      },
      {
        icon: 'wand',
        title: `After ${src.label} to ${dst.label}: editing and next steps`,
        body: workflowFeatureBody,
        links: buildWorkflowLinks(from, to),
      },
      {
        icon: 'share',
        title: `Opening your ${dst.label} converted from ${src.label}`,
        body: `Convert ${src.label} to ${dst.label} in Chrome, Safari, Firefox, or Edge on Windows, Mac, Linux, iOS, and Android. Download straight to your device or choose Share privately to generate an expiring link locked to one verified email.`,
        links: [{ label: 'Shared files', href: '/shared-files/' }],
      },
    ],
    howToHeading: `How to Convert ${src.label} to ${dst.label} Free Online`,
    howToSteps: [
      `Choose or drag your ${src.label} (${src.extensions}) file into the workspace above (up to ${maxFileText}, ${maxDimText}).`,
      `Review the format behavior notes: ${src.step2Note}`,
      `Click Convert ${src.label} to ${dst.label} to run the local browser encoding in 8-bit sRGB.`,
      `Save your ${dst.extension} output using the download button, or use Share privately to send an expiring link to one recipient email.`,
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
        } Your ${dst.label} output keeps the source display width and height; if a file exceeds these ceilings, shrink it first with Resize image or Compress image.`,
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
