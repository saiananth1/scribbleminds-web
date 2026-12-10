# 14. Blur multi-face and Watermark logo mode

Status: ready-for-agent
Blocked-by: 05-result-zip-summary-startover.md

Blur Faces: multiple areas with per-area include/exclude in one export. Watermark Image: logo/image mode with opacity + corner presets alongside text mode. Audits: blur-faces, watermark-image. Spec: Phase 3.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
