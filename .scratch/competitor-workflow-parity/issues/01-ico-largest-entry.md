# 01. ICO largest-entry export and copy correction

Status: ready-for-agent
Blocked-by: none

Fix ICO conversion (all six outputs) to export the largest embedded entry by pixel area, or correct copy if product decides otherwise. Add smallest-first and largest-first multi-entry fixtures; assert output dimensions/alpha. Audits: ico-to-avif, ico-to-gif, ico-to-jpg, ico-to-png, ico-to-tiff, ico-to-webp. Spec: Phase 0.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
