# 11. Redact copy-to-all-pages, review list, verification readout

Status: ready-for-agent
Blocked-by: 05-result-zip-summary-startover.md

Copy a redaction box to all pages, whole-document mark review (page/location/size), post-export verification readout (pages/marks/non-selectable note). Audit: redact-pdf. Spec: Phase 2.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
