# 09. Split visual picker and Extract separate outputs

Status: done (implemented on t3/09-split-visual-extract-separate @ 0f4221b; check+build+suites green)
Blocked-by: 05-result-zip-summary-startover.md

Visual split picking (thumbnails/between-page marks), every-N shortcut, parsed group preview with page counts, hide range field unless custom; Extract Pages combined-vs-separate choice using ticket 05 ZIP. Audits: split-pdf, extract-pdf-pages. Spec: Phase 2.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
