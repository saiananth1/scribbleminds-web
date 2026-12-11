# Office engine evaluation (Tickets 10–13)

Status: decided for Ticket 10 (Word both ways); Excel/PowerPoint/ODF (11),
unusual formats (12), and PDF/A (13) reuse the same infrastructure.

Full exploration notes (Hostinger constraints, candidates, cost snapshot,
fixture matrix, risks R1–R8) live in the agent working file
`/tmp/scribbleminds-office-engine-notes.md`. This file records the decision
and the caveats implementers must respect.

## Decision (Phase-0)

- **Office->PDF: GO browser-first with LibreOffice WASM**
  (`@matbee/libreoffice-converter` 2.7.2, MPL-2.0) for Word and ODT in
  Ticket 10, extending to the Ticket 11/12 formats that verify. No upload,
  consistent with the repo's existing WASM strategy (qpdf, ImageMagick,
  Tesseract). Fallback if phone measurements rule it out: Apryse trial
  (account + contact/sales form required; quote-based pricing).
- **PDF->editable-Office: managed provider from day one.** No browser engine
  meets the editable-elements bar. Adobe Export first, CloudConvert fallback;
  no accounts or payments are created in this repo — without an API key the
  adapter fails honestly (Ticket 10 ships the adapter + job infrastructure
  with the unconfigured error).
- **PDF/A-2b is the single declared V1 profile** (Ticket 13). veraPDF remains
  the conformance gate in CI/dev only — it needs Java and cannot run on
  shared hosting. No conformance claim ships without a recorded veraPDF pass.

## Measured evidence (Phase-0 spike, 2026-12-11, synthetic fixtures only)

- Payload: `wasm/` ships inside the npm package — **~243 MB**
  (`soffice.wasm` 147 MB + `soffice.data` 100 MB). `convertDocument` needs an
  explicit `{ wasmPath }`; the bare `./wasm` default fails with
  `WASM_NOT_INITIALIZED`.
- Browser path (`WorkerBrowserConverter` + `createWasmPaths('/wasm/')`):
  init 534–1916 ms; DOCX->PDF ~800 ms / 8186 B; ODT->PDF ~120 ms / 19379 B.
  Node and browser PDFs are content-identical (differ only in trailer ID /
  timestamps). pdf.js extraction verified exact sentences, tables, XLSX
  formula results, and PPTX bullets. Speaker notes are NOT in PPTX output.
- PDF/A-2b probe: the `pdfaLevel` option is **nested under `pdf:`**
  (`pdf: { pdfaLevel: 'PDF/A-2b' }`) — a flat top-level `pdfaLevel` is
  silently ignored (byte-identical output except trailer ID). Probe output:
  22764 B, `%PDF-1.7`, XMP stream, GTS/pdfaid markers, OutputIntents,
  embedded subset fonts, extractable text.
- Memory (whole-Chrome-process RSS, desktop): 488.8 MB fresh -> ~1.83 GB
  after init (+~1.34 GB), flat across conversions. `performance.memory` JS
  heap (1.0–1.7 MB) is NOT representative — the WASM heap lives outside it.
  **Phone behavior is unmeasured: the biggest residual risk.**
- Fonts: subset LiberationSerif + DejaVuSans, ToUnicode maps (searchable).
  **CJK has no coverage in the base build** — CJK input extracts as fallback
  glyphs. The documented fix (`fonts-cjk.zip` ~250 MB + `loadFontsFromUrl`)
  is untested. CJK limitation is surfaced on the tool pages.

## Caveats implementers must respect

1. `pdfaLevel` nested under `pdf:` (flat key silently ignored).
2. **Mark done before destroy**: record conversion results before tearing
   down the converter — the worker runtime aborts after results and
   `destroy()` may never settle. The browser helper reuses one engine per
   page lifetime instead of destroying per run.
3. **CJK limitation surfaced, not silently shipped**: tool pages disclose it;
   do not claim CJK support without loading the CJK fonts and verifying.
4. **veraPDF claim deferred to Ticket 13**: no PDF/A conformance claim ships
   from Ticket 10 work.
5. Hostinger: async accept -> enqueue -> poll only (120 s request cap, no
   native binaries, no inbound WebSockets/always-on workers); API keys stay
   server-side; temp files cleaned by the scheduled command.
6. Never fake output: unconfigured provider = explicit honest error, upload
   deleted, no file offered. No accounts, no payments.
7. **Boot engine JS from Blob URLs under cross-origin isolation.**
   `crossOriginIsolated` pages need the engine, but classic
   `new Worker(url)` and in-worker `importScripts(url)` fetches are blocked
   (`ERR_BLOCKED_BY_RESPONSE`) in some Chromium builds — notably the
   headless shell Playwright drives — even for same-origin URLs with CORP
   set. Blob-URL workers boot fine, including Blob workers nested inside
   Blob workers (the engine's helper threads). `convert-office.ts` therefore
   fetches the worker bundle, `soffice.js`, and `soffice.worker.js` and
   boots from object URLs, with absolute `http(s)` URLs for the
   `.wasm`/`.data` fetches. Full desktop Chrome boots the classic path
   too; the Blob boot keeps every engine build working.

## Ticket-10 verification (2026-12-11, this worktree)

- `npm run check`: 0 errors (astro + tests tsc). `npm run build`: complete,
  office engine copied to `dist/client/office-wasm/` (241 MB) + worker dist.
- New suite `tests/office-conversion.spec.ts`: 14/14 pass on
  desktop-chromium and mobile-webkit against a dev server on a dedicated
  port — browser DOCX/ODT conversions with independent pdf.js text
  verification and zero `/api/` traffic; wrong-type/oversize rejection with
  no POST; server lifecycle (accept -> enqueue -> poll -> honest
  unconfigured terminal, no download); Retry requeues a failed job;
  API validation (400/413/404/409/503 paths); keyboard-only flow at 320px
  (Option+Tab on WebKit, whose plain Tab skips buttons by platform design).
- Related suites (catalog, document-conversions, ticket-12 scan/converter,
  smallpdf layout): all pass — the pdf-converter copy update breaks nothing.
- Stale-lease interruption -> retryable failure -> Retry -> requeue verified
  against a dev server with short-lease env (separate run, curl).
- Scheduled cleanup verified by running `scripts/cleanup-office-jobs.mjs`
  against a scratch data dir (deleted the expired job, kept the fresh one).
- Prod build verified on the standalone Node server: office pages return
  COOP/COEP on GET, wasm/worker/dist serve, API lifecycle works with
  browser-like headers; Astro's built-in cross-site POST check is off
  because the Office API does its own Host-based same-origin validation.
- Honest limits: unconfigured provider = explicit error, never fake output;
  upload kept temporarily for retry (24 h cron expiry); CJK openly
  disclaimed; phone memory unmeasured (disclosed 1.3 GB); veraPDF deferred
  to ticket 13; no accounts or payments created.

## Ticket-11 verification (2026-12-11, this worktree)

- `npm run check`: 0 errors (astro + tests tsc). `npm run build`: complete,
  office engine copied to `dist/client/office-wasm/`, 6 new tool icons in
  `dist/client/icons/tools/`.
- New suite `tests/office-suite.spec.ts`: 20 tests (10 per project) on
  desktop-chromium and mobile-webkit against dedicated dev servers —
  browser Excel/PowerPoint/ODS/ODP conversions with independent pdf.js text
  verification and zero `/api/` traffic; wrong-type/oversize rejection with
  no POST; server lifecycle per direction (accept -> enqueue -> poll ->
  honest unconfigured terminal, no download); direction validation
  (unknown direction 400, omitted direction defaults to pdf-to-word); Retry
  requeues failed jobs; keyboard-only Excel flow at 320px. The 2
  provider-live tests per project verify editable downloads through the
  managed-provider adapter against the local test stub
  (`tests/helpers/stub-office-provider.mjs`, hand-built OOXML): the xlsx
  download parses as a ZIP whose sheet XML carries the editable cell and
  whose workbook XML carries the `_xlnm.Print_Area` defined name; the pptx
  slide XML carries the editable shape; both arrive with the correct OOXML
  MIME types. They run only with `OFFICE_LIVE_PROVIDER=1` against a
  stub-backed server and skip otherwise — never fake output.
- Prod build verified on the standalone Node server: all 6 browser/server
  tool pages return COOP/COEP on GET, engine/worker assets serve, API
  lifecycle works per direction.
- Fixes found by the new tests: the Ticket 10 `downloadUrl` missed the
  `trailingSlash: 'always'` slash (`/api/office-jobs/download?id=` 404'd in
  dev and prod; now `/api/office-jobs/download/?id=`), and 6 tool icons were
  missing (generated via `scripts/generate-tool-icons.mjs`, which now takes
  an optional slug filter and carries Excel/PPT/ODS/ODP palette entries plus
  `powerpoint-to-pdf`/`pdf-to-powerpoint` custom entries using the `PPT`
  label — `POWERPOINT` overflows the pair-icon box).
- Honest limits carried over: unconfigured provider = explicit error, never
  fake output; upload kept temporarily for retry (24 h cron expiry); CJK
  openly disclaimed; phone memory unmeasured (disclosed 1.3 GB); veraPDF
  deferred to ticket 13; no accounts or payments created.

## Ticket-11 implementation (this worktree)

- `excel-to-pdf` (.xlsx), `powerpoint-to-pdf` (.pptx), `ods-to-pdf`, and
  `odp-to-pdf`: browser workflow, LO-WASM via the Ticket 10
  `src/tools/office/convert-office.ts` (extended `OfficeInput`), served from
  `/office-wasm/` + `/office-dist/` by `officeAssets()`. New pages (plus
  their `/app/` twins) are SSR (`prerender = false`, explicit routes) so
  `src/middleware.ts` keeps their cross-origin isolation headers. Caps:
  1 file, 10 MB. Print areas are honored (verified: the fixture's A1:C4
  area renders on one page); content outside a print area is excluded;
  speaker notes are not exported (disclosed).
- `pdf-to-excel` (.xlsx) and `pdf-to-powerpoint` (.pptx): custom server
  workspaces sharing one parameterized driver
  (`office-export-workspace.ts`; `pdf-to-word-workspace.ts` is now a thin
  word-configured wrapper with unchanged behavior). Job lifecycle at
  `/api/office-jobs` (+ `/retry`, `/download`) is direction-aware
  (`direction` form field, default `pdf-to-word`; unknown direction 400):
  same caps (10 MB file, 10/day/IP, 2 concurrent, 500/month), lease 110 s,
  3 attempts, per-direction provider output token, result extension, MIME,
  and honest messages. Failed jobs stay retryable with the upload kept
  temporarily; final failures and successes delete the upload promptly, and
  `scripts/cleanup-office-jobs.mjs` crons temp files.
- Evidence: `tests/office-suite.spec.ts` (browser conversions with
  independent pdf.js text verification — formula results, multi-sheet/slide
  output, print-area paging — server lifecycle per direction incl. retry,
  disclosed-upload-only-after-action, wrong-type/oversize rejection,
  keyboard + 320 px + no-unintended-upload, stub-backed editable-download
  verification).

## Ticket-10 implementation (this worktree)

- `word-to-pdf`, `odt-to-pdf`: browser workflow, LO-WASM via
  `src/tools/office/convert-office.ts`, engine served from
  `/office-wasm/` + `/office-dist/` by `officeAssets()` (dev + build).
  These two pages (plus their `/app/` twins) are SSR (`prerender = false`,
  explicit routes in `src/pages/pdf-tools/` and `src/pages/app/`) because
  prerendered pages bypass Astro middleware in the built Node server and
  would lose their cross-origin isolation headers; `src/middleware.ts` sets
  COOP/COEP on them in dev and prod. Caps: 1 file, 10 MB.
  Engine JS boots from Blob object URLs: classic `new Worker(url)` and
  in-worker `importScripts(url)` are blocked under COEP in some Chromium
  builds (notably headless shell) even for same-origin URLs, while Blob
  workers boot fine — including Blob workers nested inside Blob workers.
- `pdf-to-word`: custom server workspace (`Upload and convert` only uploads
  on explicit action), job lifecycle at `/api/office-jobs` (+ `/retry`,
  `/download`), caps (10 MB file, 10/day/IP, 2 concurrent, 500/month),
  lease 110 s, 3 attempts. Failed jobs stay retryable with the upload kept
  temporarily (an administrator may configure a provider later); final
  failures and successes delete the upload promptly, and
  `scripts/cleanup-office-jobs.mjs` crons temp files.
- Evidence: `tests/office-conversion.spec.ts` (browser conversions with
  independent pdf.js text verification, server lifecycle incl. retry and
  cleanup half, disclosed-upload-only-after-action, wrong-type/oversize
  rejection, keyboard + 320 px + no-unintended-upload).

## Ticket-12 verification (2026-12-11, this worktree)

- `npm run check`: 0 errors (astro + tests tsc). `npm run build`: complete,
  office engine copied to `dist/client/office-wasm/`, 2 new tool icons in
  `dist/client/icons/tools/`.
- New suite `tests/unusual-conversions.spec.ts`: 14/14 pass on
  desktop-chromium and mobile-webkit against a dev server on a dedicated
  port — browser RTF conversion with independent pdf.js text verification
  (heading, table cells, reference numbers) and zero `/api/` traffic;
  mixed ZIP (RTF + XLSX + unsupported TXT) converting to one PDF per entry
  with the TXT skipped by name and the shared result infrastructure bundling
  both PDFs behind Download all (verified ZIP contents); Pages/HWP entries
  skipped by name while the supported RTF entry still converts (no faked
  support); crafted-ZIP guards (21-entry count, declared-11 MB size,
  encrypted flag, non-ZIP magic, 11 MB archive) each rejected with honest
  copy and no POST; wrong-type/oversize rejection; app-route RTF conversion;
  keyboard-only RTF flow at 320 px.
- Related suites (catalog, document-conversions, ticket-12 scan/converter,
  office-conversion, office-suite, pdfa-export, smallpdf layout): all pass
  — the pdf-converter copy update breaks nothing.
- Prod build verified on the standalone Node server: new SSR tool pages
  return COOP/COEP on GET, engine/worker assets serve, browser conversions
  produce verified PDFs.
- Honest limits carried over: EPUB stays unpublished (see below); Pages/HWP
  stay unpublished and are named as skipped wherever relevant; unconverted
  entries never produce files; CJK openly disclaimed; phone memory
  unmeasured (disclosed 1.3 GB); no accounts or payments created.

## Ticket-12 implementation (this worktree)

- `rtf-to-pdf` (.rtf): browser workflow, LO-WASM via the Ticket 10
  `src/tools/office/convert-office.ts` (extended `OfficeInput` with a
  `{\rtf` magic check — RTF is plain text, not a ZIP, so ODF/OOXML inputs
  keep their ZIP-magic gate). Served from `/office-wasm/` + `/office-dist/`
  by `officeAssets()`; new page plus its `/app/` twin are SSR
  (`prerender = false`, explicit routes) so `src/middleware.ts` keeps their
  cross-origin isolation headers. Caps: 1 file, 10 MB.
- `zip-to-pdf` (.zip): browser workflow reusing the shared result
  infrastructure (one PDF per entry, generic Download-all ZIP bundling, no
  new upload path). New `src/tools/office/zip-entries.ts` reads stored +
  DEFLATE entries through the central directory so declared sizes are known
  BEFORE inflating: at most 20 entries, 10 MB per entry inflated, 30 MB
  total (the zip-bomb guard); encrypted entries, unsupported methods, and
  directory traversal are rejected; macOS metadata is skipped. Each entry
  whose extension maps to a verified `officeInputFor` format converts
  through the shared `convertOfficeBytes` singleton (engine boot failure
  aborts the batch; per-file password/invalid problems skip that file with
  a warning and never sink the batch). Duplicate stems are disambiguated
  (`stem-2.pdf`). Caps: 1 archive, 10 MB.
- EPUB stays unpublished: two structurally valid fixtures (EPUB3 without
  NCX, EPUB2 with NCX + DEFLATE, both CRC-clean per Python zipfile) fail
  identically in the engine harness (`CONVERSION_FAILED: Failed to load
  document: loadComponentFromURL returned an empty reference`) while RTF
  converts in the same harness — the WASM build's EPUB import does not
  load documents. `officeInputFor` deliberately excludes `epub` (with a
  comment recording the probe), and the ZIP/RTF pages name EPUB alongside
  Pages/HWP as unsupported rather than faking support.
- Pages/HWP stay unpublished: the engine metadata reports both as
  unrecognized inputs (`isInputFormatSupported` false), so no variant could
  verify. Both tool pages disclose this; the ZIP processor routes by
  `officeInputFor`, so Pages/HWP entries can only ever be skipped by name.
- Evidence: `tests/unusual-conversions.spec.ts` (see verification above)
  plus `tests/fixtures/office/memo.rtf` (headings, table, reference
  numbers), `mixed.zip` (RTF + XLSX + TXT), and `pages-hwp.zip`
  (RTF + fake Pages/HWP).

## Ticket-13 verification (2026-12-11, this worktree)

- `npm run check`: 0 errors (astro + tests tsc). `npm run build`: complete,
  office engine copied to `dist/client/office-wasm/`, pdf-to-pdfa icon +
  SSR page chunks in `dist/client/` + `dist/server/`.
- New suite `tests/pdfa-export.spec.ts`: 10/10 pass on desktop-chromium
  and mobile-webkit against a dev server on a dedicated port (4363; the
  user server on 4321 untouched) — browser PDF->PDF/A-2b conversion with
  independent structural verification (PDF 1.7 header, XMP/pdfaid markers,
  OutputIntents) plus pdf.js text extraction, zero `/api/` traffic;
  validator unit coverage for the honest-failure path (plain PDFs report
  missing markers); wrong-type/oversize/encrypted rejection with no POST;
  app-route smoke test; keyboard-only flow at 320 px.
- Related suites (document-conversions, ticket-12 scan/converter, catalog,
  ui-smallpdf-layout + result-parity, office-conversion,
  office-suite): all pass — the pdf-converter copy update breaks nothing.
- Prod build verified on the standalone Node server: both pdf-to-pdfa
  pages return COOP/COEP on GET, engine/worker/icon assets serve.
- veraPDF: DEFERRED. No Java runtime is available locally
  (`java -version` fails; no veraPDF CLI on PATH), so no external
  conformance run was possible and none is claimed. The page copy discloses
  this ("External conformance validation (veraPDF) runs in CI where Java
  is available"). CI/dev gate before any conformance claim: run the
  official veraPDF CLI/Docker against release-candidate fixture outputs and
  record version + profile + pass/fail here.

## Ticket-13 implementation (this worktree)

- `pdf-to-pdfa`: browser workflow, LO-WASM via new
  `src/tools/office/convert-pdfa.ts` (same engine/singleton-per-page,
  Blob-URL boot, and never-destroy teardown discipline as
  `convert-office.ts`), served from `/office-wasm/` + `/office-dist/` by
  `officeAssets()`. Public + `/app/` pages are SSR (`prerender = false`,
  explicit routes) so `src/middleware.ts` keeps their isolation headers.
  Caps: 1 file, 10 MB. Conversion uses `inputFormat: 'pdf'` with
  `pdf: { pdfaLevel: 'PDF/A-2b' }` NESTED under `pdf:` (flat key silently
  ignored — Phase-0 finding). PDFs are imported as Draw documents; output
  is structurally gated by pure `src/tools/office/pdfa-validate.ts`
  (PDF 1.7 header, OutputIntents, pdfaid markers): a non-conformant export
  throws the honest `conformance` message and no file is offered.
  Encrypted inputs are rejected (`/Encrypt` scan + PASSWORD_REQUIRED
  mapping). Result filename is `<stem>-pdfa.pdf`.
- Copy updates: `pdf-converter` limitations and the converter-workspace
  panel note now route archival work to the dedicated page instead of
  saying PDF/A is unavailable.
- Evidence: `tests/pdfa-export.spec.ts` (browser conversion with
  independent structural + text verification, validator honest-failure
  unit coverage, wrong-type/oversize/encrypted rejection,
  keyboard + 320 px + no-unintended-upload).
- Honest limits carried over: external (veraPDF) conformance deferred to
  CI — no conformance claim ships without a recorded veraPDF pass;
  scanned pages need OCR first (disclosed); CJK/phone-memory caveats from
  Phase-0 still apply and are disclosed on the page.
