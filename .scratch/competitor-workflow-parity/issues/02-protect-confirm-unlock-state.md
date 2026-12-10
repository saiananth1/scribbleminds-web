# 02. Protect confirmation and unlock busy/preview state

Status: ready-for-agent
Blocked-by: none

Add confirm-password field with mismatch validation to Password Protect PDF. Give Unlock PDF a visible busy state on large files and render decrypted output in preview after success. Audits: protect-pdf, unlock-pdf. Spec: Phase 0 + Phase 1 busy states.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
