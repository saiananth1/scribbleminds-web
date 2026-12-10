# Competitor Workflow Parity Fixes

Status: ready-for-agent

## Problem Statement

Scribbleminds now publishes 112 working tools, but a tool-by-tool audit against Smallpdf (PDF tools and app screens) and CloudConvert (image conversions and options) found that most core jobs work while the surrounding workflow often falls short of competitor parity. Users hit dead-end result screens with no bundled download, no summary of what was produced, and no way to continue into the next tool. Several tools ask users to work blind (no preview of page numbers, watermarks, signatures, or split groups before running), force typed syntax where competitors offer visual picking, or silently lose information (multi-size ICO entry selection, remote SVG layers, unsupported PSD variants, multi-page TIFF truncation). A few audits could only verify our side from source because competitor guest quotas, Pro gates, and missing browser access blocked the competitor's post-upload steps, so some parity claims must be treated as unverified until re-checked.

## Solution

Close the audited gaps in phases without changing Scribbleminds' fundamentals: processing stays browser-local by default, uploads happen only for explicit hosted sharing, copy and assets remain original, and a tool only claims a capability after its downloaded output is independently verified. Phase 0 fixes correctness and trust defects. Phase 1 brings every result screen to parity: bundled ZIP download for multi-output tools, result summaries with totals and before/after deltas, thumbnails where the format allows, clear start-over actions, and continue-in-tool links. Phase 2 closes PDF workspace gaps (page-number placement, watermark and signature previews, visual split picking, separate-page extraction, redact review aids, broader Images-to-PDF inputs). Phase 3 adds image conversion options (resize and quality where the engine supports them) and editing upgrades (multi-face blur, logo watermark). A verification pass closes the audit debt for tools whose competitor flow could not be observed, using headless-browser runs and saved evidence rather than assumptions.

## User Stories

1. As a visitor, I want every tool's landing page to state its real inputs and limits up front, so that I do not upload a file the tool will reject.
2. As a guest, I want to complete every tool without an account, so that I can finish a one-off job without signing up.
3. As a desktop user, I want to upload a sample file, adjust every setting, and click Download on both the public page and the app page, so that both routes behave identically.
4. As a keyboard user, I want crop handles, page selection, reordering, and every setting operable without a pointer, so that I can finish any job without a mouse.
5. As a mobile user, I want the workspace, previews, and result actions to remain usable at phone widths, so that I can complete the same job on my phone.
6. As a file owner, I want to see a preview of the result before downloading where placement matters, so that I do not waste runs on blind settings.
7. As a PDF user, I want to choose where page numbers appear (top/bottom × left/centre/right) with a margin offset, so that numbers avoid letterheads and footers.
8. As a PDF user, I want a live first-page preview of page-number placement, so that I can confirm the numbers clear the content before running.
9. As a PDF user, I want to see my watermark rendered on the page before downloading, with its angle, colour, and opacity stated, so that I know exactly what will be stamped.
10. As a PDF user, I want a character counter and immediate validation for watermark text, so that I am not surprised by silent truncation or a late, cryptic error.
11. As a signer, I want to click to place, move, and resize my signature on any page, so that it lands on the signature line instead of being fixed to the bottom-left corner.
12. As a signer, I want to preview the signed page before downloading, so that I can confirm placement before sending the file.
13. As a signer, I want to draw a signature as well as type one, so that the result looks like signing rather than a printed name.
14. As a form user, I want the Fill PDF Form warning to name unsupported fields that were skipped, so that no entries are silently lost.
15. As a form user, I want field labels that help me map side-panel fields to the page, so that cryptic internal field names do not force guessing.
16. As a document owner, I want to redact a repeated secret across all pages with one box, so that copy-to-all-pages does not require re-drawing per page.
17. As a document owner, I want a whole-document review list of redaction marks before export, so that I can scan every marked region at once.
18. As a document owner, I want a post-export confirmation restating page and mark counts and that redacted text is no longer selectable, so that I can share the file with confidence.
19. As a PDF user, I want to pick split points visually (click between pages or tick thumbnails) instead of typing range syntax, so that splitting is not typo-prone.
20. As a PDF user, I want a one-click "every N pages" split shortcut, so that a 60-page packet does not need 60 typed outputs.
21. As a PDF user, I want a parsed preview of each split group ("File 2 = pages 5, 7–9 · 4 pages") before running, so that I can catch mistakes before generating files.
22. As a PDF user, I want the range text box hidden unless custom ranges are selected, so that irrelevant inputs do not invite invalid entries.
23. As a PDF user, I want a download-all ZIP for multi-output jobs (split pages, PDF-to-image pages, separate extracted pages), so that retrieving results does not take one click per file.
24. As a PDF user, I want extracted pages to optionally download as one file per page, so that I can share or file pages individually without re-running.
25. As a PDF user, I want a result summary ("Done · name · size · N pages/files") and a before/after size delta on compression results, so that I can confirm the outcome at a glance.
26. As a PDF user, I want continue-in-tool actions on result screens (for example into Compress, Merge, Split, Protect, Sign, or Annotate), so that follow-up steps do not require re-uploading.
27. As a PDF user, I want a labelled Start over action distinct from Upload again, so that clearing results and input is one obvious click.
28. As a PDF user, I want per-page operations available inside Merge and Organize (preview, reorder, rotate, delete) or an honest in-workspace route to them, so that assembling a document is one job, not five trips.
29. As a PDF user, I want a Reset-order action in Organize, so that I can return to the original sequence without re-uploading.
30. As a PDF user, I want Merge and Organize to either accept the image inputs our converter already supports or state PDF-only up front, so that expectations match behaviour.
31. As a mobile user, I want to photograph pages and continue straight into Make PDF Searchable, so that a scanned document becomes searchable without leaving the flow.
32. As a mobile user, I want a clear message when camera permission is denied or no camera exists, so that I know to import photos instead.
33. As an applicant, I want Images to PDF to accept the photo formats phones actually produce (including HEIC and WebP), so that I do not need a separate converter trip first.
34. As a PDF user, I want margin and per-image paper choices when assembling images into a PDF, so that bordered print-ready pages are possible.
35. As a PDF user, I want to see each image's effective export size before building, so that silent downscaling never surprises me.
36. As a document owner, I want to type and repeat a password with mismatch validation when protecting a PDF, so that a typo cannot permanently lock my file.
37. As a PDF user, I want a busy/progress state when unlocking or compressing a large file, and the decrypted output rendered in the preview after success, so that the workspace does not look stuck or broken.
38. As a PDF viewer user, I want a Fit-width zoom option and selectable text or find-in-document where the rendering model allows, so that reading long documents is comfortable.
39. As an image user, I want resize and quality options on conversion pages where the format supports them, so that I can control output size without a second tool trip.
40. As an image user, I want an honest note that metadata is always stripped for privacy, so that the absence of a metadata toggle is a stated choice, not a missing control.
41. As an image user, I want result thumbnails for AVIF and GIF outputs, so that I can visually confirm results the way I can for PNG/JPEG/WebP.
42. As an ICO user, I want the largest embedded icon image exported (or the copy corrected to say first entry), so that behaviour matches what the page promises.
43. As an SVG user, I want a dismissible notice when remote-asset layers were omitted, so that conversions never silently lose artwork.
44. As an SVG user, I want to choose output pixel size (and, for GIF, an animation choice), so that large viewBox artwork does not force oversized or first-frame-only outputs without warning.
45. As a PSD user, I want a specific recovery message for unsupported PSD variants (CMYK, grayscale, 16-bit, missing composite), so that I know what to fix instead of retrying blindly.
46. As a TIFF user, I want the tool to state detected page count and the first-page-only rule before converting, so that multi-page truncation is never silent.
47. As a TGA user, I want a targeted hint for run-length-encoded files, so that I know to re-save uncompressed instead of seeing a generic error.
48. As a photographer, I want HEIC uploads to show a neutral file card instead of a broken-image glyph where the browser cannot preview HEIC.
49. As an editor, I want to blur several faces in one run with per-face toggles, so that I do not need a download/re-upload loop per face.
50. As an editor, I want logo/image watermarking with corner presets and opacity, so that branding jobs are not limited to typed text on one anchor line.
51. As an editor, I want result and limit feedback (output dimensions, byte ceilings, over-limit hints before running) on edit tools, so that failed runs are predictable.
52. As a batch user, I want multi-output tools to keep their current single-file scope honestly labelled, so that limits are discovered before upload, not after.
53. As a site editor, I want every audit's unverified claims resolved or explicitly retired, so that implementation never builds on guessed competitor behaviour.
54. As an intern implementer, I want each audit's spec, screenshots, and acceptance checklist consolidated into one backlog, so that I can pick up any tool without re-auditing the competitor.

## Implementation Decisions

### Sequencing and evidence

- Work in four phases. Phase 0 (correctness and trust) ships first and independently. Phase 1 (result-screen parity) is shared infrastructure and precedes tool-specific workspace work. Phase 2 (PDF workspaces) and Phase 3 (image options and editing) follow. Phase 4 (verification debt) runs continuously and gates any item whose audit evidence was blocked.
- Treat audit findings marked unverified (no browser, guest credit wall, Pro gate, login wall) as hypotheses, not requirements. Before building a parity item that rests only on such evidence, re-observe that step with a headless browser run or existing saved screenshots; if it still cannot be observed, implement the conservative version (honest copy, no fake setting) or defer with a recorded decision.
- Keep the contextual source mapping: Smallpdf for PDF tools and app-shell patterns, CloudConvert for image conversion breadth and options, iLoveIMG/ImageResizer as secondary editing references. Adapt patterns only; wording, icons, and assets stay original.

### Phase 0 — Correctness and trust

- ICO conversion must export the largest embedded entry by pixel area (both decode paths that read icon containers), with fixtures covering smallest-first and largest-first multi-entry files; until shipped, correct all copy that claims largest-entry export.
- Password protection requires a confirmation field with mismatch validation before processing; the existing show/hide password affordance is retained.
- Targeted, recoverable errors replace generic invalid messages where the audit proved a specific cause: unsupported PSD variants, run-length-encoded TGA, unsupported TIFF encodings, and wrong-type selection that already names the expected format.
- Pre-upload notices where silent data loss is possible: SVG remote-asset omission (dismissible notice after detection), TIFF page-count and first-page-only statement, multi-page and transparency consequences already disclosed in limitations copy must also surface in the workspace before running.
- Crop handles must be keyboard-operable (focusable handles with arrow-key and numeric routes equivalent to dragging), not pointer-only.

### Phase 1 — Result-screen parity (shared)

- Every multi-output tool offers Download all as a client-side ZIP (PDF-to-JPG, PDF-to-PNG, Split PDF, Extract Pages in separate mode, PDF Converter image exports), generated locally with the original per-file downloads retained.
- Result sections gain a summary line: completion state, file name, output size, page/file count, and before/after delta where an input size exists (compression first).
- Result rows show thumbnails for renderable outputs including AVIF and GIF, and a converted/current state that prevents silent duplicate re-runs.
- One labelled Start over action (clear results and selection, return to upload state) replaces overlapping reset paths, consistently across browser tools and PDF workspaces.
- Continue-in-tool links appear on result screens (PDF tools route among Compress/Merge/Split/Protect/Sign/Annotate; image results route to Compress/Resize/Images-to-PDF). Phase 1 links navigate without carrying file bytes; in-app, links point to the corresponding app tool page. Carrying the result blob across tools is a later, separately specced convenience, not part of this spec.
- Busy states are visible and announced for long operations (unlock, compress, OCR page progress), and successful results re-render in the preview pane where the tool already shows previews.

### Phase 2 — PDF workspace parity

- Number PDF Pages: six-position grid (top/bottom × left/centre/right), margin preset/offset, live first-page preview, and a busy-footer caution hint; typography stays fixed and consistent.
- Watermark PDF: live translucent preview on the current page that tracks paging/zoom, stated appearance (angle/colour/opacity), character counter with pre-validation, and an "applied to all N pages" scope line.
- Sign PDF: click-to-place with move/resize on any page, signed-page preview before download, and a draw-your-own signature mode alongside typed signatures.
- Split PDF: visual page picking (thumbnails with between-page split marks), every-N-pages shortcut, parsed group preview with resolved page counts, range field shown only in custom mode, and ZIP download-all from Phase 1.
- Extract PDF Pages: combined vs separate-files output choice, reusing the Phase 1 ZIP.
- Organize family: Reset to original order; per-page preview sync (scroll row into view); add-more-sources where the engine already supports the input type; in-workspace delete/duplicate/rotate only where the shared page-workspace engine makes it a single coherent change — otherwise signpost the dedicated tools at the point of need.
- Merge: state PDF-only scope plainly on the landing page unless image inputs (already supported by the image-to-PDF engine) are accepted by converting them first; per-file page counts shown before merging so the page cap surfaces before running.
- Merge/Organize mixed Office inputs remain out of scope until the document-conversion work lands; the page must say so rather than rejecting files cryptically.
- Crop PDF Pages: keyboard-operable handles (Phase 0), non-destructive scope behaviour (changing selection must not silently rewrite the scope choice), identical public/app guide visibility rules, inline over-constraint warning, resulting kept-area readout, and pre-run confirmation of pages affected.
- Redact PDF: copy a redaction box to all pages, whole-document mark review list (page + location + size), and post-export verification readout (pages, marks, non-selectable confirmation).
- Fill PDF Form: unsupported-field summary, human-readable field labelling assistance (heavier overlay editing is out of scope except labelling), and a consistent house filename convention confirmed across form/flatten tools.
- Flatten PDF: two large mode choices with consequence lines (replacing the compact dropdown), result summary with page count, and continue-in links from Phase 1.
- Scan to PDF: camera-denied/unavailable guidance, and a Make-searchable continuation into the existing OCR tool; automatic edge detection/deskew is explicitly deferred (see Out of Scope).
- Images to PDF: accept the additional still-image inputs the image engine already verifies (BMP, GIF, HEIC, WebP, TIFF) by converting them through the existing image pipeline before assembly; add margin choices and per-image effective-size readout; Office inputs remain out of scope.
- PDF Viewer: Fit-width zoom control; find-in-document and selectable text are architectural (page-image rendering) and deferred unless the rendering model changes under separate review.
- PDF Converter: result summary and ZIP from Phase 1; image-to-PDF orientation/margin/separate-vs-combined choices reuse the Images-to-PDF controls rather than duplicating them; document-panel copy must not overpromise OCR-like behaviour for plain text inputs.

### Phase 3 — Image options and editing parity

- Conversion pages gain shared optional fields only where the engine supports them: output width/height (fit within the published dimension caps) for all pairs, and quality for lossy outputs (JPG, WebP, AVIF). Lossless outputs state that quality does not apply. Metadata stripping remains always-on for privacy and is disclosed; no metadata-retention toggle is added.
- Pre-convert summaries state expected dimensions and any first-frame/animation consequence before conversion, so still-only exports of animated inputs are never silent.
- HEIC staged preview uses a neutral file card when the browser cannot render HEIC, instead of a broken-image glyph.
- Blur Faces supports multiple selected areas with per-area include/exclude in one run and one export.
- Watermark Image gains an image/logo mode (second file input, opacity, corner presets) alongside text mode.
- SVG conversions gain an output-size choice (declared size by default); animated-SVG handling for GIF output is an explicit choice (first frame vs omit animation with notice), never silent.
- CR2 and other RAW target sets expand only one verified direction at a time with fixture-level evidence; the competitor's full direction list is a backlog, not a promise.

### Cross-cutting decisions

- Single-file scope stays where audits recorded it as deliberate (most pair converters, form/flatten/sign tools): state it at the drop zone, and do not add batch modes in this spec except where a tool already accepts multiple files.
- All new controls live in the existing second-screen workspace and app pages, never on SEO landing pages (dropzone-only landing rule is preserved).
- New copy is original Scribbleminds wording; competitor labels may be referenced in audits but product strings must be rewritten.
- No server processing is introduced by this spec. Hosted sharing remains the only upload path and stays behind the existing explicit Share privately action.

## Testing Decisions

- Good tests assert externally visible behaviour only: what a guest sees, clicks, and downloads on the public page or app page. They must assert the downloaded artifact independently (format, dimensions, page count/order, text extractability, encryption, ZIP contents) rather than trusting UI status text, and must survive component or engine changes.
- One primary seam for everything: drive the public website (public route and app route) as a guest through upload → configure → run → download, across desktop Chromium and mobile WebKit, following the existing Playwright suites for image tools, PDF tools, advanced PDF tools, document conversions, catalog, and app layout/UI.
- Phase 0 tests: ICO largest-entry fixtures in both entry orders (assert output dimensions/alpha for all six outputs); protect confirmation mismatch blocks processing and matching passwords encrypt; targeted errors for PSD variant, RLE TGA, unsupported TIFF, and wrong-type inputs with no download offered; keyboard-only crop adjustment produces the same crop box as typed margins.
- Phase 1 tests: ZIP downloads contain exactly the expected files with expected names/sizes; result summaries (totals, deltas, page counts) match the artifacts; Start over clears results and selection on browser tools and PDF workspaces; continue-in links land on the correct app tool pages.
- Phase 2 tests: page-number position/margin geometry verified from extracted text coordinates; watermark and signature previews appear before download and match the exported placement; visual split picking and every-N produce the expected groups and filenames; separate extraction yields one PDF per page; redact-all-pages removes the marked string from every page's extracted text; scan continuation opens OCR with the scanned result reachable; Images-to-PDF accepts HEIC/WebP fixtures and applies margins.
- Phase 3 tests: conversion options change output dimensions/quality as selected (and defaults preserve current behaviour byte-for-byte where unspecified); metadata remains stripped with the toggle absent; multi-face blur exports all chosen areas in one file; logo watermark composites at the chosen corner/opacity; SVG remote-asset notice appears and output size choice is honoured.
- Verification-debt tests: for each audit whose competitor evidence was blocked, either capture the missing competitor state with a headless run and update the audit, or keep the item explicitly unverified — acceptance for the related fix requires fresh evidence, not the blocked audit alone.
- Prior art: the existing image/PDF Playwright suites already verify downloaded artifacts with independent readers (Sharp metadata/pixels, PDF text extraction, password open/wrong-password rejection) and assert zero file uploads for browser-local tools; new tests extend those fixtures and patterns (multi-entry ICO, AcroForm PDF, animated inputs, multi-page TIFF) instead of adding a new test harness.
- Every changed tool also gets: invalid-input recovery, keyboard-only completion of the core flow, 320px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing.

## Out of Scope

- PDF to editable Office and Office-to-PDF expansions, PDF/A export, and the remaining document-conversion formats (separate tickets already track these).
- Full PDF editor/annotator (freehand drawing, highlights, shapes) beyond the placement/preview fixes explicitly listed for Sign, Watermark, Number Pages, and Redact.
- Carrying result files between tools (session handoff of blobs); continue-in links navigate without file bytes in this spec.
- Batch/multi-file modes for pair converters and other deliberately single-file tools, beyond honest labelling of the limit.
- Automatic face detection, AI background removal/upscaling models, scan edge detection and perspective deskew, and find-in-document/selectable text in the viewer (architectural, needs its own design).
- Metadata-retention toggles, cloud saving, anyone-with-the-link sharing, accounts/paywalls, and any server-side conversion.
- Copying competitor marketing text, artwork, icons, or branding; competitor Pro/credit-wall behaviours are documented as gaps to avoid, not features to reproduce.

## Further Notes

- Evidence base: 112 per-tool workflow audits (27 PDF vs Smallpdf, 85 image vs CloudConvert/iLoveIMG/ImageResizer), of which 43 include screenshot evidence and the remainder are source/fetch-verified with interactive steps explicitly marked blocked. Several audits used headless Chromium fallbacks when the in-app browser was unavailable; those runs are real observations and should be weighted above fetch-only summaries.
- Recurring competitor patterns worth keeping in view: Smallpdf's result screens always summarise ("Done", name, size, pages) and chain into the next tool; CloudConvert's converter always offers resolution/quality/metadata options before converting. Scribbleminds adopts the structures with original wording and its always-strip-metadata privacy stance.
- Suggested ticket split when this spec is broken down: (1) Phase 0 correctness fixes, (2) Phase 1 shared result/ZIP/summary infrastructure, (3) PDF workspace parity batch, (4) image options and editing batch, (5) verification-debt closure for blocked audits. Phase 0 and the verification pass can start immediately and in parallel.
- Physical-device performance (large HEIC/CR2, long OCR, big-PDF operations) remains unverified and is not claimed by any audit; representative phone measurements should accompany the relevant fixes.
