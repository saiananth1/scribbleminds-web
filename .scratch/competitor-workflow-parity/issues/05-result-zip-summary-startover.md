# 05. Shared result parity: ZIP download-all, summaries, Start over

Status: ready-for-agent
Blocked-by: none

Add client-side ZIP download-all for multi-output tools (Split, PDF-to-JPG/PNG, Extract separate, PDF Converter), result summary lines (state/name/size/pages/delta), converted/current state, and one labelled Start over action across browser tools and PDF workspaces. Audits: pdf-to-jpg, pdf-to-png, split-pdf, compress-pdf, pdf-converter. Spec: Phase 1.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
