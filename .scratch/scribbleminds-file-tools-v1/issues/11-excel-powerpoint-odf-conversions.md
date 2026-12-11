# 11. Excel, PowerPoint, and OpenDocument conversions

Status: resolved

Implementation notes: Excel/PowerPoint/ODS/ODP->PDF run browser-local in LibreOffice WASM on the ticket-10 infrastructure (extended OfficeInput; SSR pages + app twins; caps 1 file/10 MB; print areas honored, speaker notes excluded, CJK disclaimed). PDF->Excel/PowerPoint share a parameterized server workspace driver with PDF->Word (thin wrapper, unchanged behavior); /api/office-jobs is direction-aware (direction field, default pdf-to-word, unknown 400) with per-direction provider token, result extension, MIME, and honest unconfigured messages; same caps/retry/cleanup. Verified: check + build clean; office-suite 20/20 incl. stub-backed editable-download verification (printArea defined name, sheet/slide text, OOXML MIME); office-conversion 14/14; catalog/document-conversions/ticket-12-scan/layout 44/44; prod standalone verified (headers, engine, per-direction API). Fixes: downloadUrl trailing slash (404'd), 6 missing tool icons. No accounts, payments, or real vendor keys; phone memory unmeasured (disclosed).
Blocked-by: none

Excel and PowerPoint both directions plus ODT/ODP/ODS to PDF on the ticket-10 infrastructure, each verified with independent readers (editable elements, print areas). Parent: 06.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.
