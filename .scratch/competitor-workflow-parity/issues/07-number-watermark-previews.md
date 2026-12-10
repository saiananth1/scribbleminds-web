# 07. Number Pages placement and Watermark preview

Status: ready-for-agent
Blocked-by: 05-result-zip-summary-startover.md

Number PDF Pages: six-position grid, margin offset, live first-page preview. Watermark PDF: live translucent preview tracking page/zoom, stated appearance, character counter + inline validation, all-pages scope line. Audits: number-pdf-pages, watermark-pdf. Spec: Phase 2.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
