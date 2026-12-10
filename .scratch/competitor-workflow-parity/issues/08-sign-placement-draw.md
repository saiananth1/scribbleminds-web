# 08. Sign PDF placement, preview, and draw mode

Status: ready-for-agent
Blocked-by: 05-result-zip-summary-startover.md

Click-to-place/move/resize signature on any page with pre-download signed preview; add draw-your-own signature alongside typed. Audit: sign-pdf. Spec: Phase 2.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
