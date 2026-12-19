# watermark-pdf audit coverage

Date: 2026-12-19. Server: http://127.0.0.1:4361. Routes: `/pdf-tools/watermark-pdf/`, `/app/watermark-pdf/`.
Scripts: `audit-corpus.mjs`, `audit-options.mjs`, `layout.mjs`, `verify-corpus-offline.mjs`, plus focused probes (`probe-*`). Reports: `corpus-report.json`, `options-report.json`. Screenshots: `shots/`.

## Verified

- Corpus (16 files): 12 accepted PDFs (simple-3p, mixed-sizes, rotated, images, tables, acroform, attachment, scanned, one-page, twelve-pages, sixty-pages, blank-mixed) each stamped and verified with pdfjs/pdf-lib: page count kept, watermark on every page, diagonal ~30°, centred; 4 rejects (corrupt, zero-byte, not-a-pdf, protected) each explained in the UI with no result.
- Text variants: short, exactly 80 chars, supported unicode (accents, quotes, en dash, euro), unsupported glyphs (inline + summary error, text preserved), 81 chars programmatic, control char 0x01, empty, whitespace-only; run-button gating (no file / cleared / empty text).
- Opacity: 1%, 30% (default), 100%, verified via pdfjs gState `ca` in each stamped page.
- Preview overlay: one diagonal translucent stamp per rendered page, opacity slider sync, clears with text, auto-fits 80 chars, stays inside rotated / mixed-size / CropBox-offset sheets at both viewports.
- Limits: 101 pages rejected, exactly 100 pages accepted and verified.
- Layout: both routes at 1440x1000, 390x844 and 320x700 in empty / file / result states: no horizontal overflow, clipped text, control overlap or missing run/download controls.
- No console errors, page errors or failed requests in any run.

## Not part of this tool

Image watermark, rotation, position, scale and page-range controls do not exist here: the form exposes only `text` and `opacity` (Helvetica-Bold diagonal stamp at a fixed 30° angle, auto-scaled, applied to every page). Image watermarking is a separate tool (`/image-tools/watermark-image/`).
