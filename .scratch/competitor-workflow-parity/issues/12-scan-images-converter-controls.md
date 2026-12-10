# 12. Scan continuation, Images-to-PDF inputs, Converter image controls

Status: ready-for-agent
Blocked-by: 05-result-zip-summary-startover.md

Scan: camera-denied guidance + continue-to-OCR path. Images to PDF: accept verified BMP/GIF/HEIC/WebP/TIFF stills via image pipeline, margin choices, effective-size readout. PDF Converter image panel reuses those controls. Audits: scan-to-pdf, images-to-pdf, pdf-converter. Spec: Phase 2.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
