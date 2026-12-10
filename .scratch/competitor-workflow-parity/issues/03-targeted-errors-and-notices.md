# 03. Targeted conversion errors and pre-upload notices

Status: ready-for-agent
Blocked-by: none

Replace generic invalid errors with targeted recoverable messages for PSD variants (CMYK/gray/16-bit/no composite), RLE TGA, unsupported TIFF encodings; add SVG remote-asset omission notice, TIFF detected page-count/first-page statement, and HEIC neutral preview card. Audits: psd-*, tga-*, tiff-*, svg-*, heic-to-avif. Spec: Phase 0.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
