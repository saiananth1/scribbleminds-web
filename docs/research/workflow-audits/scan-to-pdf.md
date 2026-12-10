# Workflow audit — scan-to-pdf (Scan to PDF, PDF)

- Slug: `scan-to-pdf`
- Category: PDF (scan, OCR, and export group)
- Scribbleminds public route: `/pdf-tools/scan-to-pdf/`
- Scribbleminds app route: `/app/scan-to-pdf/`
- Competitor: Smallpdf — URL actually used: `https://smallpdf.com/pdf-scanner` (fetched 2026-12-10; page resolved, HTTP 200 via fetch reader)
- Fixture used: `tests/fixtures/image-tools/scene.png` (120×80 PNG, 361 bytes) and `tests/fixtures/image-tools/rgb.jpg` (48×24 JPEG, 721 bytes) identified as candidate captured pages; no upload was executed (see method note), so no fixture was actually submitted anywhere
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`tabs.open` returned `[browser.not_attached]`), so no live upload, click-through, camera test, or screenshots were possible. Competitor steps below come from the fetched static page content; interactive workspace/download behaviour is marked unverified. Our-app steps come from the dev-server HTML (both routes returned HTTP 200), source code (`src/tools/pdf/workspace.ts`, `src/tools/pdf/PdfWorkspace.astro`, `src/tools/pdf/image-pdf.ts`, `src/tools/pdf/limits.ts`, `src/tools/definitions/scan-to-pdf/`), and fixture metadata.

## Competitor workflow, step by step (Smallpdf PDF Scanner)

Observed from the fetched page. Short labels quoted; descriptive copy paraphrased. **Key finding: the competitor URL is a mobile-app landing page with no web workflow.** There is no in-browser upload, configure, processing, or result screen to audit at this URL.

1. **Landing screen.** Heading equivalent to "Free PDF Scanner for Your Phone", presenting scanning as a phone-only feature ("turn paper documents and photos into PDFs" on iOS/Android). No "Choose files", no drop zone, no web uploader exists on the page. The only calls to action are App Store / Google Play badges and QR-style store links (onelink.me deep links) plus "Get app" style buttons.
2. **Upload screen (web).** None — not offered. The page's own how-to (paraphrased) is entirely app-based: (a) install the scanner app; (b) tap the round capture button; (c) choose camera scan and photograph the page; (d) optionally apply a filter, crop, or rotate; (e) confirm or scan more pages; (f) tap Finish. None of these steps can be completed on the desktop web.
3. **Configure / workspace (web).** None. The app feature list (paraphrased) mentions per-scan adjustments — filters, crop, rotate — plus OCR to make text searchable/editable, cloud sync via account, and on-the-go compression/conversion/merging. All are described as in-app capabilities, none observed.
4. **Processing state.** Not observable on the web; no spinner/progress labels exist in the fetched copy.
5. **Result screen.** None on the web. Page copy says finished scans can be shared from the phone or synced to the cloud with an account; no web result page, download link, or continue flow exists.
6. **Download behaviour.** NOT observed and NOT applicable to the web flow — there is no web download. No filename, format, size, ZIP-vs-single, Share/Print/Continue behaviour could be captured. (Closest equivalent web flows on Smallpdf, e.g. JPG-to-PDF converter, were out of scope for this assigned audit and were not substituted.)
7. **Reset / add-more / start-over.** Not applicable — no web flow.
8. **Errors and limits.** No web limits published on this page. The FAQ block (questions observed as headings; answers collapsed in fetch) covers app availability, cloud availability of scans, free-vs-paid app use, and conversion of scans to Word/JPG/Excel/PowerPoint — answers not expanded, so no quota numbers captured.

## Competitor control inventory

Everything below is static-page evidence only; "unverified" means named in page copy but not clicked (and mostly not clickable on the web).

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| App Store badge / link | External link | iOS app | Leaves the site for the Apple store (link target observed; not followed) |
| Google Play badge / link | External link | Android app | Leaves the site for the Play store (link target observed; not followed) |
| "Get app" buttons | External links | — | Same store deep links (observed as hrefs; not followed) |
| Round capture button (in-app) | App control (per how-to) | — | Starts a camera scan (unverified — app only) |
| "Scan with camera" choice (in-app) | App control (per how-to) | — | Photo capture flow (unverified) |
| Filter / crop / rotate (in-app) | App controls (per feature list) | — | Per-page cleanup (unverified) |
| "Use" / scan-more / "Finish" (in-app) | App controls (per how-to) | — | Confirm page / add pages / finish document (unverified; labels from how-to text) |
| OCR toggle/result (in-app) | App capability (per feature list) | — | Searchable/editable text layer (unverified) |
| Share from phone / cloud sync | App result actions | Requires account for sync (per copy) | Distribute or sync scans (unverified) |
| FAQ accordions (app availability, cloud availability, free use, scan conversion) | Disclosure list | — | Help content (headings observed; answers unverified) |
| Tool-list nav (Compress, Convert, OCR, PDF↔Image, Office, Organize, Edit, Sign, Protect, AI) | Site navigation | — | Cross-links to web tools (observed as links; not traversed) |

## Our current workflow, step by step

Verified via dev-server HTML + source (no live click-through; behaviour below is code-read, not click-observed).

1. **Landing (`/pdf-tools/scan-to-pdf/`).** Hero drop zone with two pickers: "Choose images" (multi-file picker, `accept=".jpg,.jpeg,.png,image/jpeg,image/png"`) and "Use camera" (hidden input `accept="image/*"` + `capture="environment"`, enabled via JS after attach). Hints: "or drop images here" and "Choose or drop images here to add pages." Marketing subtitle stresses rear-camera capture or photo import with local-only processing; trust bullets state the 30-page / 50 MB budget and A4-default paper options. A 4-step how-to (photograph or pick JPEG/PNG; preview/rotate/order; confirm paper size; "Save scanned PDF" then download/share ≤ 10 MB), six feature/FAQ blocks (camera behaviour, HEIC fallback via HEIC-to-JPG, no auto-crop/OCR with pointer to Crop PDF Pages, 1–30 page budget, local-only privacy, reorder/remove), and related-tool links. `<noscript>` note present.
2. **Upload.** "Choose images" opens the JPEG/PNG picker (multi); drag-and-drop onto the zone calls the same `chooseFiles` path. "Use camera" clicks the hidden capture input (mobile browsers open the rear camera; each shot flows into `chooseFiles` as a File). Per-batch validation: over-count/over-combined-bytes → "Choose up to 30 images and keep their combined size within 50 MB."; single bad file → "`<name>` must be a nonempty JPEG or PNG no larger than 10 MB. Export HEIC photos as JPEG first." Animated PNG/GIF-like inputs are rejected downstream ("Choose a still PNG. Animated PNGs are unsupported."). Status announces "`N` image(s) selected."; oversize-dimension images (24 MP / 8,192 px side) fail at render time ("An image exceeds 24 megapixels or 8,192 pixels on one side. Resize it and try again."). Camera permission allow/deny is owned by the browser chrome — deny leaves the list unchanged with no app error string (code path: empty file list → `chooseFiles([])` adds nothing).
3. **Configure / workspace.** Same `PdfWorkspace` grid as Images-to-PDF in `scan` mode: ordered page list (one row per image, "`<position>`. `<name>`" plus "`+<rotation>°`" when rotated), each row with "Preview", "Move up" / "Move down" (disabled at ends), "Rotate right" (+90° steps, announced and re-rendered), "Remove", and full-row drag-and-drop reorder. "Paper size" select: A4 (default, 595.28×841.89 pt), US Letter (612×792), Fit each image (page sized to the image, no margin); A4/Letter centre the photo with an 18 pt margin. Preview drawer: Previous/Next page, page-number input, Zoom in/out with live % readout, Close preview, scrollable stage, `role="status"` preview hint. App route adds the slim header shell (rail, "Add more files" / "+ Add images" card, Reset tool); public route shows the same list with the limits list and processing note above the controls.
4. **Processing.** Primary button "Save scanned PDF" (label from `workspaceActions.scan`; disabled while a job runs). Status sequence: "Processing…" then per-page "Adding image `i` of `N`…" Engine (`imagesToPdf` with `scan=true`): each image is dimension-checked, drawn to canvas (EXIF orientation honoured, rotation applied, white background, downscaled to ≤ 2,400 px side / 5 MP), JPEG-encoded at quality 0.92, and placed one per page. Abort on navigation (`pagehide` clears job/files/results).
5. **Result.** Status "Your PDF is ready to download." plus Downloads section: "Download PDF" link for **`scan.pdf`** with human-readable size caption; images-mode equivalent is `images.pdf`. Share button appears only when the output is ≤ 10 MB ("Share privately `scan.pdf`"), opening the share dialog (guest sees sign-in prompt; link creation needs sign-in and a verified recipient email). No print button, no save-to-cloud, no continue-in-another-tool links on the result.
6. **Reset / add-more / start-over.** "Clear selection" (public) / header Reset (app) empties files, results, errors, resets paper select, announces "Selection cleared." Any list change post-result clears results (`afterChange`). No "scan again with same pages" shortcut.
7. **Errors and limits (exact strings).** Pick-time: "Choose up to 30 images and keep their combined size within 50 MB." / "`<name>` must be a nonempty JPEG or PNG no larger than 10 MB. Export HEIC photos as JPEG first." Render-time: "An image exceeds 24 megapixels or 8,192 pixels on one side. Resize it and try again." / "This image could not be opened. Try a fresh JPEG or PNG copy." / animated-PNG and non-JPEG/PNG decode rejections. Stated limits: 1–30 still JPEG/PNG, 10 MB each, 50 MB combined input, 24 MP / 8,192 px per source side, rendered pages ≤ 2,400 px / 5 MP, output PDF ≤ 80 MB, `scan.pdf` filename; no perspective/edge auto-crop, no OCR; camera availability is device/browser-dependent.

## Gap analysis

P0 (missing/broken vs the competitor flow):
- P0-1 No OCR / searchable-text option. The competitor's headline app capability is scan-plus-OCR; our page honestly states OCR is unavailable, but users coming from the competitor URL expect it. Options: add an OCR follow-up path (open result in PDF OCR) or keep scope and keep the explicit no-OCR statement — the current statement is correct, the follow-up link is missing (see P1-1).
- P0-2 No automatic edge detection / perspective deskew. Competitor app offers crop/straighten assist; we place the full photo centred on white. Honestly disclosed, but largest quality gap for "scan" framing. No code change proposed here — needs its own design (corner detection UI); keep the disclosure and the Crop-PDF-Pages pointer.

P1 (usability):
- P1-1 Result is a dead end for natural follow-ups. No "Make searchable (OCR)", "Crop borders", "Rotate pages", or "Compress PDF" links after saving, though the marketing copy itself points at those tools pre-run. Add a "Next steps" row under the download (same pattern as other audits): OCR, Crop, Rotate, Compress.
- P1-2 Fixed filename `scan.pdf`. Repeat scans overwrite each other in Downloads; keep the default but consider a rename affordance or a run-stamped suggestion in help text.
- P1-3 Camera-deny/failure path is silent. Denying permission or a desktop browser with no camera just returns no files with no guidance. Show a one-line hint in `data-error` when the camera input closes with zero files chosen after a camera click (wording must distinguish "no photo taken" from picker cancel — only fire for the camera input, not the regular picker).
- P1-4 No per-page zoom-to-text aid beyond the shared preview. The preview exists, but legibility checking for dense receipts would benefit from a higher default preview scale for scan mode (render path already supports scale; this is a default-scale suggestion, verify against perf).

P2 (polish):
- P2-1 Paper-size select sits in different visual spots on public (sidebar block) vs app (inline toolbar) — consistent values, inconsistent placement; align labelling ("Paper size" wording already matches; keep it).
- P2-2 Scan and Images-to-PDF are near-duplicates (same engine, different defaults: A4 vs Fit, `scan.pdf` vs `images.pdf`, plus camera button). Consider a cross-link line on each page ("Importing finished photos? Use Images to PDF" / vice versa) so users land on the right default.
- P2-3 No filter (grayscale/contrast) controls; competitor app lists filters. Out of scope for this pass — photo-editor-adjacent feature needing its own design; do not bundle with P1 fixes.

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy competitor text, artwork, or layout — all wording below is original and ready to use.

1. **Result "Next steps" links (P1-1).**
   - Where: `showResults` in `src/tools/pdf/workspace.ts`, scan mode only (mirror for images mode only if trivially shared — otherwise scan only).
   - What: under the download row render "Next steps:" followed by links "Make searchable (OCR)" → PDF OCR route, "Crop borders" → Crop PDF Pages, "Rotate pages" → Rotate PDF Pages, "Compress PDF" → Compress PDF. Use the current page base (`/app/…` on app route, `/pdf-tools/…` on public route) for hrefs. Original wording above the links: "Need searchable text or tighter borders? Continue with the finished scan next."
   - Edge cases: plain navigation links (no blob handoff — note in code comments); keep Share behaviour unchanged; links appear only after a successful run.

2. **Camera-cancel/deny hint (P1-3).**
   - Where: camera input `change` handler in `workspace.ts` (the `data-camera` listener), scan mode only.
   - What: track that the change event came from a camera click; if `camera.files` is empty, write to `data-error`: "No photo was added. If the camera did not open, take a JPEG photo in your camera app and add it with Choose images." Do NOT show this for the regular picker (cancel there stays silent, current behaviour).
   - Edge cases: permission-denied with an error event behaves the same as cancel (no files) — the hint covers both; clear the hint on the next successful add; announce via existing `role="alert"` region (no new live regions).

3. **Filename help text (P1-2, docs-only).**
   - Where: `src/tools/definitions/scan-to-pdf/definition.ts` FAQ ("How many scanned pages…") or how-to step 4.
   - What: append "The file downloads as `scan.pdf`; rename it after downloading to keep multiple scans apart." No code change to `image-pdf.ts` (keep `scan.pdf` default so tests stay stable).

4. **Cross-link between Scan and Images-to-PDF (P2-2, docs-only).**
   - Where: scan definition `relatedSlugs` already includes `images-to-pdf`; add one sentence to the scan marketing how-to intro: "Adding finished photos without the camera? Images to PDF uses the same steps with Fit-each-image as the default." Mirror one line on the images-to-pdf definition if that file is touched for its own audit — otherwise scan side only.

5. **Responsive / keyboard / a11y (verify, already mostly present).**
   - Verify at 360 px: page-list rows wrap (Move/Rotate/Remove reachable, ≥ 44 px targets); Paper-size select fully visible; preview toolbar wraps without clipping Zoom %; focus after Remove goes to the neighbouring row's Preview button (already implemented via `data-preview-page` focus) and after move to the moved control — add regression test if missing.
   - Keep `aria-label="Pages"` on the ordered list, `aria-label="Preview <name>"` per row, `role="status"`/`role="alert"` regions as-is; thumbnails (app mode) stay decorative.
   - Touch: "Use camera" and "Choose images" are the two largest targets — keep order (Choose first, Camera second) on both routes.

6. **Edge cases to cover in tests.**
   - 0 files → primary action produces no output (button disabled until ≥ 1 image; status guides selection).
   - 31st image or > 50 MB combined → exact "Choose up to 30…" error, prior selection retained.
   - `.heic`/`.webp` file → exact "`<name>` must be a nonempty JPEG or PNG…" error.
   - Animated PNG → still-PNG rejection message at run time; no download row.
   - Camera input closed with no file → P1-3 hint shown (new test); regular picker cancel → no error (existing behaviour, guard with test).
   - Rotate → run → output page carries +90° rotation; reorder via Move up → output page order matches announced order.
   - Any list change after success → results clear (no stale `scan.pdf`).

## Acceptance checklist

- [ ] "Choose images" accepts JPEG/PNG multi-select; "Use camera" opens the device camera path on supported browsers; both feed the same page list.
- [ ] Adding a 31st image or exceeding 50 MB combined shows exactly "Choose up to 30 images and keep their combined size within 50 MB." and keeps the prior selection.
- [ ] Adding a non-JPEG/PNG (e.g. `.heic`, `.webp`) shows "`<name>` must be a nonempty JPEG or PNG no larger than 10 MB. Export HEIC photos as JPEG first."
- [ ] Paper size defaults to A4; switching to US Letter or Fit each image changes output page dimensions; rotation and Move up/down + drag reorder are reflected in the saved PDF.
- [ ] Clicking "Save scanned PDF" downloads `scan.pdf` (one photo per page, white background, JPEG-encoded pages) with status "Your PDF is ready to download."
- [ ] Result offers Download plus Share-privately (≤ 10 MB, sign-in required) and the new Next-steps links navigate to the OCR/Crop/Rotate/Compress routes.
- [ ] Cancelling/denying the camera shows the P1-3 hint; cancelling the regular picker stays silent.
- [ ] Focus management (remove/move/preview) and 360 px layout verified; no file bytes leave the device except an explicit Share upload.

## Evidence and blockers

- Screenshots: **0 taken.** No attached browser in this audit session (`tabs.open` → `[browser.not_attached]`), so landing/upload/configure/processing/result screens could not be captured. `.scratch/workflow-audits/scan-to-pdf/` was created and is empty. Do not treat this audit as visually verified.
- Competitor download: **NOT observed (not applicable).** `https://smallpdf.com/pdf-scanner` is a mobile-app landing page with no web upload or download; no file was uploaded to Smallpdf and no web Download/Share action exists to execute. Filename, format, size, and paywall behaviour for the web are therefore unknown by construction, not by omission.
- Our-app interactive verification: **blocked.** Both routes return HTTP 200 and the full workspace markup (Choose images / Use camera / drop hints) is present in served HTML, but no upload, camera, reorder, Save, or Download click was executed without a browser. Behaviour above is sourced from `workspace.ts` (choose/validate/camera/paper/run/results paths), `PdfWorkspace.astro` (scan-mode controls), `image-pdf.ts` (render caps, paper geometry, `scan.pdf` naming), `limits.ts`, and the scan definition copy.
- Fixtures: `scene.png` (120×80, 361 bytes) and `rgb.jpg` (48×24, 721 bytes) confirmed present; suitable as captured-page stand-ins for a future browser pass (plus a real phone photo for the camera path, deny-permission case included).
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Use", "Finish", "Scan with camera" style how-to labels, store-badge names) are referenced.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): The competitor page is a mobile-app landing with no web upload or download, so web download behaviour is not applicable (not a wall to work around). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
