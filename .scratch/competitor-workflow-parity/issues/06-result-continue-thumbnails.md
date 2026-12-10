# 06. Continue-in links and result thumbnails

Status: ready-for-agent
Blocked-by: 05-result-zip-summary-startover.md

Add continue-in-tool links on result screens (navigation to public/app tool pages, no blob carry) and inline result thumbnails for AVIF/GIF outputs. Audits: pdf-to-jpg, flatten-pdf, gif-to-jpg, heic-to-avif. Spec: Phase 1.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
