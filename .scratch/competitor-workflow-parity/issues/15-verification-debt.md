# 15. Close competitor verification debt

Status: ready-for-agent
Blocked-by: none

For audits whose competitor steps were blocked (no browser, CloudConvert guest credit wall, Smallpdf Pro/login gates), re-observe with headless browser runs or saved evidence and amend audit files with observed states/downloads or explicit retired claims. No product code. Spec: Phase 4 / Testing Decisions.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
