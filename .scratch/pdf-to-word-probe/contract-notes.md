# pdf-to-word job-API contract notes (from code only, no server started)

Sources read 2026-12-15:
- src/tools/definitions/pdf-to-word/definition.ts
- src/tools/definitions/pdf-to-word/workspace.astro
- src/tools/office/pdf-to-word-workspace.ts -> office-export-workspace.ts
- src/tools/office/limits.ts
- src/office/server/jobs.ts
- src/pages/api/office-jobs/index.ts, retry.ts, download.ts
- src/layouts/UtilityLayout.astro (lines 47-53, 108-119)

## UtilityLayout rendering (verified)
- `loadWorkspace` via import.meta.glob('../tools/definitions/*/workspace.astro'); custom workflow requires it.
- `loadLanding` via import.meta.glob('../tools/definitions/*/landing.astro'); `Landing = (!appMode && loadLanding ? await loadLanding() : ToolMarketingSections)`.
- For custom tools, Landing is rendered inside <Workspace slot="after-hero"> only when !appMode, with props {marketing, slug, locale}.
- Conclusion: a sibling landing.astro for pdf-to-word IS rendered the same way on the public page; /app/ stays noindex with no landing. No difference found.

## Workspace controls (workspace.astro verbatim labels)
- Section: aria-label = copy.title ("Convert PDF to Word"), data-pdf-to-word, data-locale="en"
- Picker input: type=file accept=".pdf,application/pdf" data-picker hidden
- Choose button: "Choose PDF" data-choose (disabled in markup, enabled by attachOfficeExport)
- Drop hint: "or drop a PDF here"; drop zone data-drop
- Format line: "PDF (.pdf) · 1 file · 10 MB per file"
- Pick error: p.group-error role=alert data-pick-error
- Workspace panel: data-workspace hidden, data-pdf-to-word-workspace
- Panel heading: "Export to editable Word" data-title tabindex=-1
- Disclosure (data-disclosure): "This uploads your file to Scribbleminds for a conversion service to process. Retryable uploads and downloads are stored temporarily and removed by scheduled cleanup."
- Selection line: data-selection (filled by driver: "{name} · {KB} KB — uploads only when you choose Upload and convert.")
- Actions: data-upload "Upload and convert"; data-retry "Retry conversion" hidden; data-replace "Choose another PDF"
- Status: p.status data-status role=status aria-atomic=true
- Error summary: data-error-summary hidden tabindex=-1 > p data-error role=alert
- Result: section.results data-result hidden > h3 "Result", p data-result-note, a.button data-download "Download Word file"
- Details in workspace: summary "Server processing and limits" + copy.processingNote + copy.limitations

## Client driver (office-export-workspace.ts, direction pdf-to-word, ext .docx, label Word)
- readyNote fallback: "Your editable Word file is ready to download."
- Selecting a file never uploads (validate only). Upload posts only on "Upload and convert".
- Validate at pick time, in order:
  1. name not .pdf (case-insensitive): "Choose a PDF file (.pdf)."
  2. empty: "\"{name}\" is empty. Choose a file that contains data."
  3. >10 MiB: "\"{name}\" exceeds the 10 MB limit. Choose a smaller file."
  4. first 5 bytes != "%PDF-": "This file is not a valid PDF. Choose an unlocked .pdf file."
- Accept: POST /api/office-jobs/ multipart fields document=file, direction=pdf-to-word -> 202 {id,status,direction,pollAfterMs}
- Poll: GET /api/office-jobs/?id={id} with backoff 500ms doubling to 4000ms cap; timeout 110000ms (officePollTimeoutMs) -> error "The job took too long. You can retry it without uploading again."
- Poll statuses text: queued "Job queued — waiting for the converter…"; processing "Converting on the server…"; uploading "Uploading and starting the conversion job…"; retrying "Retrying the conversion job…"; terminal ok "Conversion finished."; terminal fail "Conversion failed."
- Poll 404 -> "Unknown conversion job."; other non-ok -> "Conversion is unavailable right now. Try again later."
- Create 413 -> "The file exceeds the 10 MB limit. Choose a smaller file."; other non-ok uses server {error} or fallback above.
- Succeeded + downloadUrl: result shown, download filename = file stem (strip .pdf, trim, fallback "document") + ".docx"; link text "Download Word file {stem}.docx"; note = server message ?? readyNote.
- Failed: error = "{server message ?? 'Conversion failed.'}{uploadDeleted && ' Your upload was deleted and no file was produced.'}"; Retry button shown only if failed && retryable.
- Retry: POST /api/office-jobs/retry/ JSON {id} -> 202, then poll again. Non-ok uses server {error} ?? "This job cannot be retried."

## Server (jobs.ts + limits.ts)
- officeServerBytes = 10*1024*1024 (10 MiB). executive caps: dailyCapPerIp=10, maxConcurrent=2, monthlyCap=500, leaseMs=110000, maxAttempts=3, pollStart=500, pollMax=4000, pollTimeout=110000.
- validateUpload (server): non-.pdf -> "Only PDF files (.pdf) are accepted for Office export."; empty -> "The file is empty. Choose a file that contains data."; over cap -> "The file exceeds the 10 MB limit. Choose a smaller file." (413); magic != %PDF- -> "This file is not a valid PDF. Choose an unlocked .pdf file."
- createJob guards: monthly spent -> 429 "Conversion is temporarily unavailable because the monthly budget is spent. Try again next month."; daily -> 429 "Too many conversions from this address today. Try again tomorrow."; concurrent -> 503 "Conversions are busy right now. Try again in a moment."
- Direction pdf-to-word config: output docx, ext .docx, mime application/vnd.openxmlformats-officedocument.wordprocessingml.document, label Word.
- UNCONFIGURED (no OFFICE_CONVERT_API_KEY): code "provider-unconfigured", retryable=true, message VERBATIM: "PDF to Word conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced."
- Misconfigured (key set, no OFFICE_PROVIDER_URL): code "provider-misconfigured", retryable=false, "The conversion provider is misconfigured. An administrator needs to set the provider endpoint."
- Provider unreachable: "The conversion provider could not be reached. You can retry this job." (retryable)
- Provider 429/5xx: "The conversion provider failed ({status}). You can retry this job." (retryable)
- Provider other non-ok: "The conversion provider rejected the file ({status})." (not retryable, upload deleted)
- Provider invalid (non-ZIP magic): "The conversion provider returned an invalid file. You can retry this job." (retryable)
- Success: writes result, DELETES upload, message "Your editable Word file is ready to download.", resultFilename = filename.replace(/\.pdf$/i,'') + '.docx' (e.g. notes.pdf -> notes.docx, my.notes.pdf -> my.notes.docx).
- Retryable failure KEEPS upload (so Retry works without re-upload, incl. unconfigured case); non-retryable deletes upload promptly.
- Interrupted (lease expired while processing): code "interrupted", retryable, "The conversion was interrupted before it finished. You can retry this job without uploading again."
- Missing upload at settle: code "expired", not retryable, "The uploaded file expired before conversion finished."
- retryJob errors: unknown id 404 "Unknown conversion job."; not failed/retryable 409 "This job cannot be retried."; attempts exhausted 409 "This job has used all of its retries. Upload the file again to start over."; upload cleaned up 409 "The uploaded file has already been cleaned up. Upload the file again to start over."
- API index errors: non-multipart/no file -> "Choose a PDF file to continue."; oversize body -> 413 "The file exceeds the 10 MB limit. Choose a smaller file."; upload timeout -> 408 "The upload took too long. Try again."; unreadable -> "The upload could not be read. Try again."; bad direction -> "Unknown conversion direction. Choose Word, Excel, or PowerPoint export."; poll unknown -> 404 "Unknown conversion job."; unhandled -> 503 "Conversion is unavailable right now. Try again later."
- Download: non-succeeded/unknown -> 404 "File unavailable."; succeeded but file gone -> 410 "File unavailable."; OK sets Content-Type docx mime + Content-Disposition attachment with sanitized filename (non [A-Za-z0-9._-] -> _, max 120 chars, fallback "document").
- Cleanup sweepJobs (scripts/cleanup-office-jobs.mjs): terminal (failed/succeeded) older than 24h deleted; abandoned queued/processing older than 2h deleted; stale processing with live upload and expired lease requeued (not deleted). deleteJobFiles removes meta + upload + all three direction result names.

## Definition copy (definition.ts verbatim, for guide accuracy)
- title "Convert PDF to Word"; description "Export a PDF to an editable Word document through a disclosed server conversion with automatic cleanup."
- processingNote: "This tool uploads your file to Scribbleminds for conversion."
- limitations (5, see definition.ts lines 13-17): unlocked PDF up to 10 MB + OCR hint for scans; temporary retention only while job runs, deleted afterwards; runs on server after "Upload and convert", nothing leaves device before that; editable export rebuilds structure so complex layouts/charts/fonts may differ; converter not configured on this server yet -> honest unavailable message and no file.
- instructions: "Choose an unlocked PDF." / "Review the upload and temporary-retention notice." / "Select Upload and convert, then download the Word file."
- marketing.subtitle: "Convert a PDF to an editable Word document. This tool uploads your file for server processing."
- FAQs cover: upload only after explicit action; retention/cleanup; unavailable behavior + temporary keep for retry; retry for interrupted jobs; layout-may-differ + proofread; free within per-address/monthly caps.

## Locked-only / unlocked
- Client + server check %PDF- magic only; neither checks encryption directly. Definition/copy says "unlocked PDF" and guide must say password-protected files need unlocking first (provider would reject). Do NOT claim the tool detects encryption locally — it does not in code read. Correct phrasing: choose an unlocked PDF; a password-protected file cannot be converted here.

## Fixture (probe output)
- tests/fixtures/examples/pdf-to-word/notes.pdf built deterministically (probe.mjs, fixed 2024-01-01 dates, useObjectStreams:false).
- 2021 bytes, sha256 d63daf8570b360e77114b2259ff65aff822314746eb489797247617f01c6053c (identical across two runs).
- 1 page (pdf-lib + pdf.js agree), extracted text: "Scribbleminds PDF to Word Notes Summary line for the pdf to word export check. - First export item - Second export item".
- No live server was running (curl 127.0.0.1:49995 -> connection refused), so no landing HTML was fetched and no live replay was executed in this session; replay is specified in the landing spec for CI.
