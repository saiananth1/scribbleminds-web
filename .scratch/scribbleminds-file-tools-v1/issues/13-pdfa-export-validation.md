# 13. PDF/A export with declared profile validation

Status: resolved

Implementation notes: PDF->PDF/A-2b runs browser-local in LibreOffice WASM via src/tools/office/convert-pdfa.ts (inputFormat pdf, pdfaLevel nested under pdf:, validated structurally — PDF 1.7, XMP/pdfaid markers, OutputIntents — before download; honest conformance failure offers no file; encrypted inputs rejected). Public + /app/ pages are SSR with COOP/COEP (verified in dev and prod standalone); 1 file, 10 MB; result <stem>-pdfa.pdf; no upload, zero /api/ traffic. veraPDF CLI evidence deferred: no Java runtime locally, so no external conformance is claimed; the page copy discloses the CI gate. Verified: check + build clean; new pdfa-export suite 10/10 (desktop + mobile, incl. keyboard/320px, invalid/oversize/encrypted, app route, independent structural + text verification); office-conversion 14/14, office-suite 16/16 (+4 provider-live skips), document-conversions/ticket-12/catalog/layout/parity regressions all pass; prod standalone verified (headers, engine assets, icon).
Blocked-by: 10-office-conversions-engine-and-word.md

PDF to a named PDF/A profile (choose profile from engine evidence), output validated against declared profile (veraPDF or engine validator evidence recorded), honest failure when conformance cannot be achieved. Parent: 06.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.
