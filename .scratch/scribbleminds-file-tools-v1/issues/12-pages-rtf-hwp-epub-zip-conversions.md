# 12. Pages, RTF, HWP, EPUB, and ZIP-to-PDF conversions

Status: resolved

Implementation notes: RTF->PDF and ZIP->PDFs run browser-local in LibreOffice WASM (extended convert-office + new zip-entries reader with entry-count/size/zip-bomb guards, shared result/Download-all infra); verified by tests/unusual-conversions.spec.ts 14/14 (desktop + mobile, pdf.js text + ZIP-content checks, guards, keyboard/320px, no unintended upload). EPUB stays unpublished (WASM import fails to load two CRC-valid fixtures), Pages/HWP stay unpublished (engine reports both unrecognized); both are named as unsupported on the new pages, never faked. Re-verified after merging integration tip 7756252 (V1-13): check + build clean, ticket-12 14/14 + pdfa-export 10/10.
Blocked-by: 10-office-conversions-engine-and-word.md

Pages/RTF/HWP/EPUB to PDF individually fixture-verified (unusual formats may land server-side or stay unpublished with honest copy if no engine verifies), ZIP bundle handling reusing shared ZIP/result infra. Parent: 06.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.
