# pdf-to-excel probe notes (from code, no server run)

## Fixture
- `make-fixture.mjs` (pdf-lib, Helvetica, 612x792): two saves byte-identical,
  1064 bytes, sha256 fa50ae38e001c1acf4c0014ff756f58be64ae94d07d5f1112d7c5879880f999d,
  magic `%PDF-`. Copied to `tests/fixtures/examples/pdf-to-excel/export.pdf`.
- Text lines: title, a header row (`Item Quantity Price`), a summary line,
  a total row. One page.

## Job API contract (src/pages/api/office-jobs/, src/office/server/jobs.ts)
- Create: `POST /api/office-jobs/` multipart/form-data, fields `document`
  (File, .pdf) + `direction` = `pdf-to-excel`. Same-origin required.
  -> 202 `{ id, status: 'queued', direction, pollAfterMs: 500 }`.
- Poll: `GET /api/office-jobs/?id=<24-hex>` -> `{ id, status, direction,
  code?, message?, retryable?, uploadDeleted?, downloadUrl?, pollAfterMs? }`.
  First poll claims queued -> processing (lease 110s, settle 500ms).
- Retry: `POST /api/office-jobs/retry/` JSON `{ id }` -> 202 `{ id, status, pollAfterMs }`.
  Only for failed+retryable jobs; maxAttempts 3.
- Download: `GET /api/office-jobs/download/?id=...` only when succeeded.
- Caps (src/tools/office/limits.ts defaults): file 10 MiB (10*1024*1024),
  daily 10/address, monthly 500, concurrent 2. Poll start 500ms, max 4000ms,
  client timeout 110s.
- Validation order (client office-export-workspace.ts validate + server
  validateUpload): `.pdf` name -> non-empty -> <=10MB -> `%PDF-` magic.

## Unconfigured behaviour (no OFFICE_CONVERT_API_KEY)
- `convertWithProvider` returns code `provider-unconfigured`, retryable true,
  message verbatim: "PDF to Excel conversion is not configured on this server
  yet. Your upload is kept temporarily so you can retry later, and no file was
  produced."
- settle(): retryable failures KEEP the upload (uploadDeleted=false) so Retry
  re-runs without re-upload; non-retryable failures and successes delete the
  upload. (jobs.ts doc comment at convertWithProvider says "the upload is
  deleted" for unconfigured — stale; the settle() code + definition FAQ say
  kept temporarily for retry. Code behaviour wins.)
- Cleanup sweep (sweepJobs): terminal jobs >24h deleted; abandoned
  queued/processing >2h deleted; stale processing with live upload requeued.
- Proven end-to-end by tests/office-suite.spec.ts "pdf-to-excel discloses the
  upload and fails honestly without a provider" (same verbatim message,
  Retry conversion visible, no Download link, no API traffic before upload).

## Rendering path (UtilityLayout.astro)
- Custom workflow: workspace loaded from definitions/<slug>/workspace.astro;
  landing auto-discovered via glob `../tools/definitions/*/landing.astro` and
  rendered into the workspace `after-hero` slot only when `!appMode`.
- So `/pdf-tools/pdf-to-excel/` renders landing.astro inside ToolLandingGuide;
  `/app/pdf-to-excel/` renders workspace only (no guide).
- isPublicToolIndexable (tool-seo.ts): provider tools are noindex without
  OFFICE_CONVERT_API_KEY + OFFICE_PROVIDER_URL, and get no JSON-LD. Spec must
  not assert canonical/FAQ structured data for the public page.
- No local server was running (curl 127.0.0.1:49995 refused); landing HTML not
  curled. No server started.
