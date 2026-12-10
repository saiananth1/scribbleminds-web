# 10. Organize and Merge workspace improvements

Status: ready-for-agent
Blocked-by: 05-result-zip-summary-startover.md

Organize: reset-to-original-order, preview/row sync, honest multi-source signposting. Merge: per-file page counts before run, explicit PDF-only scope (or image inputs via existing converter pipeline), in-workspace route to page operations. Audits: organize-pdf, merge-pdf. Spec: Phase 2.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
