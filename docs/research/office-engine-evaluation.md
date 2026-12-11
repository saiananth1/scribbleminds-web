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

## Ticket-10 implementation (this worktree)

- `word-to-pdf`, `odt-to-pdf`: browser workflow, LO-WASM via
  `src/tools/office/convert-office.ts`, engine served from
  `/office-wasm/` + `/office-dist/` by `officeAssets()` (dev + build),
  cross-origin isolation headers for those pages in dev middleware and
  `src/middleware.ts` (prod). Caps: 1 file, 10 MB.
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
