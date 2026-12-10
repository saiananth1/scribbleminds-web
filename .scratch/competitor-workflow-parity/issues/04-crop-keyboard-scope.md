# 04. Crop PDF keyboard handles and non-destructive scope

Status: ready-for-agent
Blocked-by: none

Make crop drag handles keyboard-operable (focusable, arrows + numeric equivalence), stop scope radios silently rewriting selection, unify public/app guide visibility, add inline over-constraint warnings and kept-area readout. Audit: crop-pdf-pages. Spec: Phase 0 + Phase 2 crop.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
