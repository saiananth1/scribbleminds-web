# 15. Close competitor verification debt

Status: resolved
Blocked-by: none

For audits whose competitor steps were blocked (no browser, CloudConvert guest credit wall, Smallpdf Pro/login gates), re-observe with headless browser runs or saved evidence and amend audit files with observed states/downloads or explicit retired claims. No product code. Spec: Phase 4 / Testing Decisions.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
## Completion record (2026-12-11, branch t3/960d6b62, head 308358e)

- Amended 112 audit files + workflow-audits README with a dated
  `Verification-debt closure (2026-12-11)` section; no product code changed.
- 13 audits keep observed competitor guest-download evidence with only named
  unverified sub-steps retired; 99 blocked audits cite fresh headless evidence
  for our side and explicitly retire blocked competitor post-upload steps.
- `npm run check`: 0 errors. `npm run build`: pass.
- Relevant Playwright suites (desktop Chromium + mobile WebKit): 300 passed,
  2 skipped (pre-existing mobile skips), 0 failed across png-to-jpg,
  image-tools, pdf-tools, catalog, advanced-pdf, document-conversions,
  ui-smallpdf-layout, targeted-errors-notices.
- Merged integration/scribbleminds-v1 tip 8e29d76 before committing.
- Note: one load-flaky CR2-to-PNG desktop assertion under machine load
  (avg 33) passed in isolation and in the final full run; isolated probe
  verified the download (valid PNG, 13.3 MB) — environmental, not a regression.
