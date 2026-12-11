# Tool sources and catalog provenance

This note records where the scope and workflow patterns for every published
Scribbleminds tool came from. It is the canonical source map for the tool
catalog; the [README](../../README.md), [design system](../../DESIGN.md), the
[V1 spec](../../.scratch/scribbleminds-file-tools-v1/spec.md), and the research
notes link here instead of repeating the mapping.

Counts below match the published catalog: **115 tools — 30 PDF and 85 image**.
Each tool has one public catalog page (`/pdf-tools/<slug>/` or
`/image-tools/<slug>/`) and one internal app page (`/app/<slug>/`); that is one
tool with two routes, not two tools.

## How to read "source"

- **Catalog source** means the reference catalog used to decide that a tool or
  conversion direction belongs in scope, and to study its workflow pattern
  (upload screen, settings, result actions). It does **not** mean copied code,
  copied marketing text, copied illustrations/icons, or a runtime dependency.
- **Implementation** is Scribbleminds' own code. PDF tools run on
  [pdf-lib](https://github.com/Hopding/pdf-lib),
  [PDF.js](https://pdfjs-dist.com/) (`pdfjs-dist`), qpdf-wasm, and Tesseract.js
  where noted. Image tools run on the pinned ImageMagick WASM build and browser
  Canvas APIs. Browser-facing license notices for the WASM module are in
  [public/licenses](../../public/licenses/).
- All user-facing copy, icons, and illustrations are original Scribbleminds
  work. Reference sites were used for feature scope and interaction patterns
  only; their trademarks, marketing claims, and assets are not reproduced.
- A direction is only listed as published after it is verified end to end.
  Formats or tools that exist on a reference site but are not verified here are
  listed under [Audited but not published](#audited-but-not-published).

## Reference catalogs

| Reference | Used for | Catalog URL |
| --- | --- | --- |
| Smallpdf (PDF catalog and logged-in app screens) | PDF tool scope, PDF Converter pattern, and the `/app/` shell patterns: left rail, slim header, post-upload workspace, result and continue flows | [smallpdf.com/pdf-tools](https://smallpdf.com/pdf-tools) · [smallpdf.com/pdf-converter](https://smallpdf.com/pdf-converter) |
| CloudConvert (image converter catalog) | Image format breadth and conversion-pair enumeration, including BMP, ICO, TGA, PSD, and camera RAW inputs | [cloudconvert.com/image-converter](https://cloudconvert.com/image-converter) |
| iLoveIMG · ImageResizer | Secondary benchmarks for the image *editing* suite (resize, bulk resize, crop, compress, watermark, background removal, upscale) from the original V1 scope | [iloveimg.com](https://www.iloveimg.com/) · [imageresizer.com](https://imageresizer.com/) |

## PDF tools — source: Smallpdf

All 27 PDF tools trace to the Smallpdf PDF catalog and its logged-in app
screens (upload → workspace → result), adapted to Scribbleminds' design tokens
and browser-local processing. Implementation engines are listed per group.

### Viewing, page organization, and stamps

Implementation: PDF.js previews with pdf-lib page assembly.

| Scribbleminds tool | Slug | Smallpdf pattern |
| --- | --- | --- |
| PDF Viewer | `pdf-viewer` | Reader/editor studio landing |
| Merge PDFs | `merge-pdf` | Organize studio (merge mode) |
| Reorder PDF Pages | `organize-pdf` | Organize studio (reorder mode) |
| Split PDF | `split-pdf` | Organize studio (split mode) |
| Extract PDF Pages | `extract-pdf-pages` | Organize studio (extract mode) |
| Delete PDF Pages | `delete-pdf-pages` | Organize studio (delete mode) |
| Rotate PDF Pages | `rotate-pdf-pages` | Organize studio (rotate mode) |
| Crop PDF Pages | `crop-pdf-pages` | Editor studio crop mode |
| Number PDF Pages | `number-pdf-pages` | Page-numbers settings panel |
| Watermark PDF | `watermark-pdf` | Editor studio watermark mode |

### Editing, forms, redaction, and signing

Implementation: pdf-lib, plus pixel rebuild for redaction so exported files
contain no source text or images beneath redaction boxes.

| Scribbleminds tool | Slug | Smallpdf pattern |
| --- | --- | --- |
| Edit PDF | `edit-pdf` | Editor studio text, image, and shape tools |
| Fill PDF Form | `fill-pdf-form` | Form filler / Fill & Sign studio |
| Flatten PDF | `flatten-pdf` | Flatten tool choices |
| Redact PDF | `redact-pdf` | Editor studio redact mode |
| Sign PDF | `sign-pdf` | Sign studio (own signature; no multi-party requests) |

### Protection and compression

Implementation: qpdf-wasm (AES-256 protect/unlock, structure optimization).

| Scribbleminds tool | Slug | Smallpdf pattern |
| --- | --- | --- |
| Compress PDF | `compress-pdf` | Compress configure → result flow |
| Password Protect PDF | `protect-pdf` | Protect password panel |
| Unlock PDF | `unlock-pdf` | Unlock password prompt |

### Scan, OCR, and PDF/image export

Implementation: Canvas camera capture and pdf-lib assembly; Tesseract.js for
OCR text layers; PDF.js rendering for page exports.

| Scribbleminds tool | Slug | Smallpdf pattern |
| --- | --- | --- |
| Scan to PDF | `scan-to-pdf` | Scanner page assembly |
| Images to PDF | `images-to-pdf` | PDF Converter (image input) |
| Convert PDF to JPG | `pdf-to-jpg` | PDF ↔ Image result list |
| Convert PDF to PNG | `pdf-to-png` | PDF ↔ Image result list |
| Extract Images from PDF | `extract-pdf-images` | PDF asset extraction |
| Make PDF Searchable | `pdf-ocr` | PDF OCR result workspace |

### PDF to editable Word (server-backed)

Implementation: disclosed-upload async job (`/api/office-jobs` accept,
enqueue, poll, retry) with validation, file/job/spending caps, and scheduled
temp-file cleanup (`scripts/cleanup-office-jobs.mjs`); managed-provider
adapter with an honest unconfigured error when no provider key is set.

| Scribbleminds tool | Slug | Smallpdf pattern |
| --- | --- | --- |
| Convert PDF to Word | `pdf-to-word` | PDF ↔ Office export tiles |

### Document-to-PDF and the universal converter

Implementation: Scribbleminds' own text/CSV/HTML layout engines on pdf-lib.

| Scribbleminds tool | Slug | Smallpdf pattern |
| --- | --- | --- |
| PDF Converter | `pdf-converter` | Universal PDF Converter (any-to-PDF / PDF-to-image tiles) |
| Convert TXT to PDF | `txt-to-pdf` | Convert-to-PDF family |
| Convert CSV to PDF | `csv-to-pdf` | Convert-to-PDF family |
| Convert HTML to PDF | `html-to-pdf` | Convert-to-PDF family |
| Convert Word to PDF | `word-to-pdf` | Convert-to-PDF family |
| Convert ODT to PDF | `odt-to-pdf` | Convert-to-PDF family |

Implementation: Scribbleminds' own text/CSV/HTML layout engines on pdf-lib;
Word/ODT through LibreOffice WASM (`@matbee/libreoffice-converter`,
browser-local, no upload).

## Image tools — source: CloudConvert (conversions), iLoveIMG/ImageResizer (editing)

### Conversion pairs (74 tools)

Primary source: the [CloudConvert image converter catalog](https://cloudconvert.com/image-converter),
which enumerates supported input formats and any-to-any directions. Scribbleminds
only publishes a direction after the browser-local engine produces a verified
output for it (see the [image verification notes](browser-image-verification.md)
for format limits). Outputs are the six raster formats
JPG, PNG, WebP, AVIF, GIF, and TIFF unless noted.

| Source input | Published outputs | Notes |
| --- | --- | --- |
| JPG | `jpg-to-avif`, `jpg-to-gif`, `jpg-to-png`, `jpg-to-tiff`, `jpg-to-webp` | `.jfif`/`.jpe` aliases accepted, as listed by CloudConvert |
| PNG | `png-to-avif`, `png-to-gif`, `png-to-jpg`, `png-to-tiff`, `png-to-webp` | Still PNG only; animated PNG is rejected with guidance |
| WebP | `webp-to-avif`, `webp-to-gif`, `webp-to-jpg`, `webp-to-png`, `webp-to-tiff` | Animated WebP preserved only for GIF/WebP outputs |
| AVIF | `avif-to-gif`, `avif-to-jpg`, `avif-to-png`, `avif-to-tiff`, `avif-to-webp` | Still AVIF only |
| GIF | `gif-to-avif`, `gif-to-jpg`, `gif-to-png`, `gif-to-tiff`, `gif-to-webp` | Animated GIF preserved only for WebP output |
| TIFF | `tiff-to-avif`, `tiff-to-gif`, `tiff-to-jpg`, `tiff-to-png`, `tiff-to-webp` | First page of 8-bit RGB/RGBA TIFF |
| HEIC | `heic-to-avif`, `heic-to-gif`, `heic-to-jpg`, `heic-to-png`, `heic-to-tiff`, `heic-to-webp` | Still HEIC photos; primary image only |
| SVG | `svg-to-avif`, `svg-to-gif`, `svg-to-jpg`, `svg-to-png`, `svg-to-tiff`, `svg-to-webp` | Self-contained SVG rasterized locally; no external resources |
| PSD | `psd-to-avif`, `psd-to-gif`, `psd-to-jpg`, `psd-to-png`, `psd-to-tiff`, `psd-to-webp` | Saved 8-bit RGB composite only |
| DNG | `dng-to-avif`, `dng-to-gif`, `dng-to-jpg`, `dng-to-png`, `dng-to-tiff`, `dng-to-webp` | Verified Bayer-mosaic DNG variants |
| CR2 | `cr2-to-jpg`, `cr2-to-png` | Verified full-size Bayer Canon CR2 only |
| BMP | `bmp-to-avif`, `bmp-to-gif`, `bmp-to-jpg`, `bmp-to-png`, `bmp-to-tiff`, `bmp-to-webp` | 24/32-bit BMP, as listed by CloudConvert |
| ICO | `ico-to-avif`, `ico-to-gif`, `ico-to-jpg`, `ico-to-png`, `ico-to-tiff`, `ico-to-webp` | Largest embedded icon image |
| TGA | `tga-to-avif`, `tga-to-gif`, `tga-to-jpg`, `tga-to-png`, `tga-to-tiff`, `tga-to-webp` | Uncompressed 24/32-bit Targa |

### Editing tools (11 tools)

Primary scope benchmark from the original V1 catalog: iLoveIMG and ImageResizer
(bulk resize and target-size workflows). The same jobs are also offered by
CloudConvert's image tools, so CloudConvert is a secondary reference here.
These accept the basic inputs (JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA).

| Scribbleminds tool | Slug | Pattern source |
| --- | --- | --- |
| Compress Image | `compress-image` | Target-byte-size compression |
| Resize Image | `resize-image` | Dimension/scale resize |
| Bulk Resize Images | `bulk-resize-images` | Batch resize (ImageResizer benchmark) |
| Crop Image | `crop-image` | Crop selection |
| Rotate Image | `rotate-image` | Quarter/half turns |
| Flip Image | `flip-image` | Mirror |
| Edit Photo | `photo-editor` | Brightness/contrast/saturation + caption |
| Watermark Image | `watermark-image` | Text watermark |
| Blur Faces | `blur-faces` | Manual face-area blur |
| Remove Image Background | `remove-image-background` | Connected-color background removal |
| Upscale Image | `upscale-image` | Enlarge (Lanczos) |

Total: 74 conversion pairs + 11 editing tools = **85 image tools**.

## App-shell patterns

The `/app/` workspace (left rail, slim header with logo and Sign in, reset
button, post-upload preview + actions, result downloads) follows the structure
of Smallpdf's logged-in app screens, restyled with Scribbleminds tokens from
[DESIGN.md](../../DESIGN.md). The public landing pages (`/pdf-tools/`,
`/image-tools/`, guides) keep the editorial Scribbleminds layout. In-app
navigation (rail, cards, Documents, Sign in) stays under `/app/`.

## Audited but not published

These were observed on the reference sites during the catalog audit but are
**not** currently published Scribbleminds tools. Do not document them as
available until each is implemented and verified:

- Smallpdf: PDF ↔ Excel/PowerPoint, Excel/PowerPoint/Office-to-PDF beyond the
  published Word and ODT directions, PDF/A export, hosted signature requests and audit
  trails, AI PDF tools (chat, summarize, translate, quiz generation).
- CloudConvert: the long tail of RAW/container formats it lists (for example
  ARW, NEF, CR3, RAF, RW2, ORF, EPS, PSB, ICNS, JXL) and BMP/ICO-style outputs
  beyond the verified six raster outputs. Each new format needs its own
  fixture-level verification in the browser engine first.

## Keeping this map current

When a tool is added, removed, or re-scoped:

1. Add or update its entry here (slug, primary catalog source, implementation).
2. Update the counts at the top of this file.
3. Link the tool's definition or ticket to this file instead of adding a new
   one-off source claim elsewhere.
4. If the catalog source changes (for example a new CloudConvert format family
   is adopted), record it here first, then mirror the reference in the spec,
   feasibility note, and verification notes.
