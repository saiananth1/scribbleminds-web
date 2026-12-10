# 12. Pages, RTF, HWP, EPUB, and ZIP-to-PDF conversions

Status: ready-for-agent
Blocked-by: 10-office-conversions-engine-and-word.md

Pages/RTF/HWP/EPUB to PDF individually fixture-verified (unusual formats may land server-side or stay unpublished with honest copy if no engine verifies), ZIP bundle handling reusing shared ZIP/result infra. Parent: 06.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.
