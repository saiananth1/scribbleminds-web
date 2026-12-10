# 03. Browser image conversion and editing suite

Status: resolved
Blocked-by: [01](01-site-foundation-and-png-to-jpg.md)

Complete browser-local workflows for the supported JPG, PNG, WebP, AVIF, HEIC, GIF, TIFF, and SVG conversion directions, including HEIC to JPG, plus verified PSD and camera RAW inputs. Add target-size compression, resize by dimensions or scale, bulk resize, crop, rotate, flip, text and basic photo edits, watermark, face blur, transparent background removal, and upscale. See the [V1 spec](../spec.md), [design system](../../../DESIGN.md), and [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

Catalog sources: CloudConvert image converter for conversion pairs and extended inputs; iLoveIMG and ImageResizer as secondary editing benchmarks. See [Tool sources and catalog provenance](../../../docs/research/tool-sources.md).

## Verification

- On Node 26.7 (Hostinger target Node 24), `npm ci`, `npm run check` (0 errors), and `npm run build` passed with pre-rendered image-tool pages.
- Playwright passed 154 tests across desktop Chromium and mobile WebKit (2 desktop-only skips): conversion pairs, EXIF orientation, TIFF first-page, GIF/WebP timing and looping, SVG, PSD, DNG/CR2, resize/bulk-resize, photo edits, watermark, face blur, background removal transparency, crop/rotate/flip/upscale geometry, target-size byte ceiling, limit handling, and no-upload network checks.

## End-to-end acceptance

- A guest opens each published tool or conversion pair directly and downloads a valid result on supported desktop and mobile browsers. Verify format, dimensions, orientation, color, transparency, GIF frame timing and looping, and supported PSD and RAW variants as applicable. Disclose material quality or feature loss and device-tested limits before processing.
- Each advertised edit appears in the downloaded image. Bulk resize applies the chosen settings to all valid inputs, background removal exports transparency, and upscale exports the selected larger dimensions. Every successful target-size result measures at or below the requested byte ceiling, with actionable feedback when the target cannot be met.
- File bytes and derived content stay on-device throughout selection, preview, processing, and retry.
