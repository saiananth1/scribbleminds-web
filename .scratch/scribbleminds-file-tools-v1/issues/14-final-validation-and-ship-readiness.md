# 14. Final V1 validation and ship readiness

Status: ready-for-agent
Blocked-by: 08-pdf-text-editing-and-insertion.md, 09-pdf-annotations-drawing.md, 11-excel-powerpoint-odf-conversions.md, 12-pages-rtf-hwp-epub-zip-conversions.md, 13-pdfa-export-validation.md, ../../../compress-levels-result/issues/03-continue-in-list.md

Run ticket 07 acceptance end to end on the final catalog (every tool guest flow + verified downloads, sharing journeys incl. signed PDF, SEO/metadata, 320px/keyboard/network), reconcile counts/docs (tool-sources, audits), production Hostinger checklist (origin/env/cron/Resend) documented in README, physical-device limits honestly recorded. This ticket is the ship gate.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.

## Release evidence

- The catalog has 126 tools (41 PDF and 85 image). The production build served all 126 public tool routes and 126 matching app routes. Public pages had a canonical, a description, and structured data. App tool pages returned `noindex`. A build with a configured HTTPS origin emitted absolute public canonicals.
- Node 24 type checks and the standalone build passed. The full regression run passed the 528 non-PDF/A cases with 6 expected skips. The PDF/A layout patch landed while that run was in progress. All 10 PDF/A cases passed separately against a rebuild with the final patch.
- The isolated sharing suite passed all 14 tests, including signing locally, confirming the explicit upload, and downloading the exact signed bytes as the verified recipient. The Office cleanup command deleted an expired result and requeued a stranded job in isolated storage.
- The PDF/A engine could leave fonts unembedded and change mixed-size pages to a single size. The fallback rebuilds visible pages at their original dimensions and keeps the archival metadata and color profile. Both browser exports passed veraPDF 1.30.4 against the PDF/A-2b profile for a two-page fixture with mixed sizes and a rotation. A separate export with embedded fonts also passed and retained selectable text. Image-based output loses selectable text and form interactivity. The browser does a structural check on each export.
- The local provider stub exercised editable Word, Excel, and PowerPoint output on Chromium and WebKit. Production conversion quality still depends on the configured provider.

## Production gate

- Apply the [Hostinger launch checklist](../../../README.md#deploy-on-hostinger), including the real HTTPS origin, Resend sender, private storage, and both cleanup jobs. Verify real email delivery and private link access on the hosted site.
- Configure and test a live conversion service for PDF to editable Word, Excel, and PowerPoint. Pages, EPUB, and HWP inputs remain unpublished after engine verification failed.
- Run the Office/PDF/A engine and large photo workflows on physical phones. Browser emulation covers interaction and fixtures. It leaves physical-device performance and peak memory unverified.
