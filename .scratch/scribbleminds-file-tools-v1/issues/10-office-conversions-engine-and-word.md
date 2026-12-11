# 10. Office conversions: engine evaluation, server jobs, Word both ways

Status: resolved

Implementation notes: Word/ODT->PDF run browser-local in LibreOffice WASM (@matbee/libreoffice-converter) served from /office-wasm/ + /office-dist/ with COOP/COEP on SSR office pages (public + app); engine JS boots from Blob URLs (classic workers blocked under COEP in headless shell). PDF->Word is a disclosed-upload async job API (accept->enqueue->poll + retry/download) with validation, file/job/spending caps, lease/retryable recovery, and a scheduled temp-cleanup script; the managed-provider adapter returns an honest unconfigured error (never fake output). Verified: check + build clean; office-conversion suite 14/14 (desktop + mobile); catalog/document-conversions/ticket-12/layout regression 44/44; prod standalone verified (headers, API, wasm).
Blocked-by: none

First evaluate browser vs server engines with representative fixtures (fonts/tables/charts) and record decision + costs/limits in docs/research/ (see exploration notes). Then implement disclosed-upload server job infrastructure (validation, job/spending limits, retry, temp cleanup, Hostinger 120s limit) and Word->PDF + PDF->Word (editable DOCX verified). Parent: 06.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.
