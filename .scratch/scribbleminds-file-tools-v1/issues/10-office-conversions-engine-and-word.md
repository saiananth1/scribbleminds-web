# 10. Office conversions: engine evaluation, server jobs, Word both ways

Status: ready-for-agent
Blocked-by: none

First evaluate browser vs server engines with representative fixtures (fonts/tables/charts) and record decision + costs/limits in docs/research/ (see exploration notes). Then implement disclosed-upload server job infrastructure (validation, job/spending limits, retry, temp cleanup, Hostinger 120s limit) and Word->PDF + PDF->Word (editable DOCX verified). Parent: 06.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.
