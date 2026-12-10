# 02. Browser PDF viewing and page tools

Status: resolved
Blocked-by: [01](01-site-foundation-and-png-to-jpg.md)

Implement browser-local PDF viewing and printing, merge, split by page or range, extract, delete, reorder, rotate, crop, numbering, watermarking, scan to PDF, images to PDF, PDF to JPG and PNG, and embedded-image extraction where supported. See the [V1 spec](../spec.md), [design system](../../../DESIGN.md), and [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

Catalog source: Smallpdf PDF catalog and app workspaces. See [Tool sources and catalog provenance](../../../docs/research/tool-sources.md).

## End-to-end acceptance

- From the published tool URLs, a guest opens and prints PDFs and can complete each page operation with representative multipage files. Independent readers confirm output page counts, order, rotation, crop, numbering, and watermarks as applicable. Touch and keyboard controls support page selection, reordering, and crop adjustment.
- A mobile guest can capture or import page images and download a PDF in the chosen order. PDF page exports decode as the selected image type, and embedded-image extraction returns the expected assets on supported inputs.
- The workflows disclose supported inputs and limits, report actionable errors and allow retry, and keep file bytes and derived content on-device on supported desktop and mobile browsers.

## Verification

- On Node.js 24, `npm run check` and `npm run build` passed. The development server and standalone build each passed 42 Playwright tests across desktop Chromium and mobile WebKit, with two existing skips in each run. A separate private-sharing run passed 12 tests.
- Browser tests observed no file bytes sent during the tested local workflows. Embedded-image extraction supports 8-bit grayscale and RGB JPEGs. Raster printing supports up to 30 pages.
- Native printer output and capture with a physical phone camera remain pending for launch verification.
