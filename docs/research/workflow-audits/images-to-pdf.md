# Workflow audit — images-to-pdf (Images to PDF, PDF)

- Slug: `images-to-pdf`
- Category: PDF (scan / OCR / export group; image-to-PDF assembly)
- Scribbleminds public route: `/pdf-tools/images-to-pdf/`
- Scribbleminds app route: `/app/images-to-pdf/`
- Competitor: Smallpdf — URL actually used: `https://smallpdf.com/jpg-to-pdf` (fetched 2026-12-10; page resolved HTTP 200 via fetch reader — it is a real web workflow page, not a 404/redirect and not a mobile-app-only landing)
- Fixture used: `tests/fixtures/image-tools/scene.png` (120×80, 8-bit RGB, 361 bytes) and `tests/fixtures/red-and-transparent.png` (48×24, 8-bit RGBA, 109 bytes); planned upload order: `scene.png` then `red-and-transparent.png` (2 of the allowed 1–30), exercising ordering controls — neither file was actually uploaded (see method note)
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`browser.tabs.list` returned `connected: false`), so no live upload, click-through, or screenshots were possible. Competitor steps below come from the fetched static page content (landing copy, listed formats, published how-to and FAQ); interactive workspace/download behaviour is marked unverified. Our-app steps come from the dev-server HTML (both routes returned HTTP 200), source code (`src/tools/pdf/workspace.ts`, `src/tools/pdf/PdfWorkspace.astro`, `src/tools/pdf/image-pdf.ts`, `src/tools/pdf/limits.ts`, `src/tools/definitions/images-to-pdf/`), and the Playwright spec (`tests/pdf-tools.spec.ts`, images/scan order test).

## Competitor workflow, step by step (Smallpdf JPG to PDF)

Observed from the fetched page. Short labels quoted; descriptive copy paraphrased.

1. **Landing / upload screen.** Heading "Convert JPG to PDF for Free". Primary button "Choose Files" plus "or drop files here". Secondary prompt "Select files" with text "Add PDF, image, Word, Excel, and PowerPoint files". Supported formats listed on the picker card: PDF, DOC, XLS, PPT, PNG, JPG. So the competitor funnels a broad mix of office and image inputs into an image-to-PDF style flow, not JPG-only despite the URL slug.
2. **Configure / workspace screen (described on page, not interactively verified).** Page copy says uploaded images get previews and the user can adjust settings before converting, add more images (multiple inputs are combined into one PDF), and tune output appearance including page size, orientation, and margins. Published how-to sequence, paraphrased: (a) upload or drag an image into the converter; (b) adjust size, orientation, and margin settings as needed; (c) press the convert action and wait briefly; (d) download or share the finished PDF.
3. **Processing state.** Not observed. Page describes conversion as fast ("wait just a second") and cloud-based (runs in the cloud, no install, no device CPU use); no spinner/progress labels captured.
4. **Result screen.** Not observed interactively. Page advertises two result actions: Download and share the converted PDF. A follow-up path into other tools is implied by the site-wide tool catalogue (converter family), but no explicit "continue in another tool" control was captured on this page.
5. **Download behaviour.** NOT observed (blocked — see below). Advertised options are direct download and share. Actual filename, format, size prompts, ZIP-vs-single behaviour, and any free-tier gating prompts are unverified.
6. **Reset / add-more / start-over.** Not observed interactively. Page copy confirms additional images can be added after the first upload ("add more images … combined into a single PDF"); exact controls and remove/retry behaviour unverified.
7. **Errors and limits.** Not observed interactively. Only stated policies captured: transfers protected in transit (TLS) and files auto-deleted from servers one hour after conversion. Supported inputs per FAQ/copy: JPG/JPEG, PNG, BMP, GIF, HEIC, WebP, TIFF, plus Word (DOC/DOCX), Excel (XLS/XLSX), PowerPoint (PPT/PPTX), and other document types. No explicit per-file size, page-count, or free-tier quota numbers were captured from the fetched copy.

## Competitor control inventory

Everything below is static-page evidence only; "unverified" means the control is named in page copy but was not clicked.

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "Choose Files" | Button (landing) | — | Opens file picker (unverified — not clicked). |
| Drop zone ("or drop files here") | Drop target | — | Accepts dropped files (unverified). |
| "Select files" + format list (PDF, DOC, XLS, PPT, PNG, JPG) | Hint/list | — | Communicates accepted inputs (observed in copy). |
| Image thumbnail previews | Workspace display (per copy) | — | Shows uploaded images pre-conversion (unverified). |
| Size setting | Workspace setting (per how-to) | — | Sets output page/image size (unverified; options unknown). |
| Orientation setting | Workspace setting (per how-to) | — | Portrait/landscape choice (unverified; options unknown). |
| Margin setting | Workspace setting (per how-to) | — | Adjusts page margins (unverified; options unknown). |
| Add more images | Workspace control (per copy) | Image + document types | Appends inputs into one PDF (unverified). |
| Convert action ("Click 'Convert'" per how-to) | Primary action | — | Runs the conversion (unverified; exact label styling unknown). |
| Download | Result action | — | Saves converted PDF (unverified). |
| Share | Result action | — | Shares converted PDF (unverified). |
| FAQ accordions (formats, merging multiple JPGs, quality, Mac/Windows, security, free use) | Disclosure list | — | Help content (observed as headings; answers not expanded). |
| Tool rating (4.5/5) | Display | — | Social proof (observed). |

## Our current workflow, step by step

Verified via dev-server HTML + source + existing Playwright coverage (no live clicks this session).

1. **Landing (`/pdf-tools/images-to-pdf/`).** Hero drop zone with "Choose images" and (hidden until files exist) "Clear selection". Hints: "or drop images here" and "Choose or drop images here to add pages." File input is `accept=".jpg,.jpeg,.png,image/jpeg,image/png"` and `multiple`. Below: original marketing copy (subtitle, trust bullets, 6 feature cards), a 4-step how-to (choose/drag up to 30 JPEG/PNG; inspect preview, rotate, drag or move rows into order; pick Paper size; "Create PDF" then download/share), format-companion links (Scan to PDF, HEIC to JPG, WebP to JPG, PDF Converter), and 6 FAQs. `<noscript>` note: "Enable JavaScript to use this tool." Stated limits block: "1–30 still JPEG or PNG images, up to 10 MB each and 50 MB combined. Each image may have up to 24 megapixels and 8,192 pixels per side." plus "Images are saved as JPEG with a white background and scaled down if above 2,400 pixels on either side or 5 megapixels. The PDF can be up to 80 MB."
2. **Upload.** "Choose images" opens a multi-file picker; drag-and-drop onto the zone works the same way (`chooseFiles` → `addImages`). Each batch is validated immediately: wrong type/empty/oversize single file → "`<name>` must be a nonempty JPEG or PNG no larger than 10 MB. Export HEIC photos as JPEG first."; >30 files or >50 MB combined → "Choose up to 30 images and keep their combined size within 50 MB." Valid adds announce "`N` `image(s)` selected." Animated PNGs are rejected at render time ("Choose a still PNG. Animated PNGs are unsupported."); unreadable/corrupt input → "This image could not be opened. Try a fresh JPEG or PNG copy." / "Use a valid still JPEG or PNG. Export other photo formats such as HEIC as JPEG first." Over-dimensioned input (24 MP / 8,192 px cap checked from file headers before decode) → "An image exceeds 24 megapixels or 8,192 pixels on one side. Resize it and try again."
3. **Configure / order.** Fieldset legend "Pages and preview" with an ordered list; each row shows "`<position>`. `<name>`" plus "`+<rotation>°`" when rotated, a thumbnail (object-URL `<img>`, rotated via CSS transform), and buttons: "Preview" (opens that image in the preview drawer), "Move up" / "Move down" (disabled at the ends; drag-and-drop reorder also supported and announces "`<name>` moved to position `N`."), "Rotate right" (increments that image's rotation by 90°, re-renders thumbnail and preview, focus follows the row's rotate button), and "Remove" (removes the image, re-indexes `source` pointers, announces "`<name>` removed. `N` images selected.", focuses neighbour Preview or Choose). "Paper size" select: "Fit each image" (default in images mode), "A4", "US Letter". Changing paper clears results. The primary button "Create PDF" (`workspaceActions.images`) stays disabled until ≥ 1 image is queued. Preview drawer: "Previous page" / "Next page", numeric "Page" input with total count, "Zoom out" / "Zoom in" with live "`N`%" indicator, "Close preview", scrollable image stage with per-scale re-render (`renderImage` at up to 2,400 px / 3 MP for preview), and a status line. Current row is highlighted (`data-current`, `aria-current` on its Preview button).
4. **Processing.** Clicking "Create PDF" sets busy state (controls disabled, `aria-busy`, status "Processing…" then per-image "Adding image `N` of `M`…"). Engine (`imagesToPdf`): EXIF orientation respected via `createImageBitmap(..., imageOrientation: 'from-image')`; white `#fff` background fill (transparency flattened); per-image downscale to ≤ 2,400 px longest side and ≤ 5 MP; JPEG encode at quality 0.92; one PDF page per image — page sized to the image when paper is Fit (zero margin), otherwise fixed A4 (595.28×841.89 pt) or US Letter (612×792 pt) with 18 pt margins and centered placement. Output cap 80 MB enforced at save (`savePdf`).
5. **Result.** Status "Your PDF is ready to download." plus a Downloads section: a "Download PDF" link (`aria-label` "Download PDF images.pdf") and a "`images.pdf` · `<size>`" caption. Filename is always `images.pdf` (scan mode uses `scan.pdf`). If the result is ≤ 10 MB, a "Share privately `images.pdf`" button opens the share dialog (guest state shows "Sign in in a new tab" link plus "Check sign-in"; recipient email + expiry select 24 h–3 months; "Upload and create link"). No save-to-cloud and no continue-in-another-tool actions exist on the result.
6. **Reset / add-more / start-over.** "Clear selection" empties files, pages, results, and errors, announcing "Selection cleared." and focusing Choose. In `/app/` mode the header reset control does the same plus resets paper to Fit. App mode also renders a "+ Add images" card row and an "Add more files" toolbar button (both re-open the picker). There is no one-click "build again with same files" — after building, results persist until the file list, rotations, or paper choice change (any change clears results via `afterChange`).
7. **Errors and limits (exact strings).** "Choose up to 30 images and keep their combined size within 50 MB." / "`<name>` must be a nonempty JPEG or PNG no larger than 10 MB. Export HEIC photos as JPEG first." / "Choose a still PNG. Animated PNGs are unsupported." / "Use a valid still JPEG or PNG. Export other photo formats such as HEIC as JPEG first." / "An image exceeds 24 megapixels or 8,192 pixels on one side. Resize it and try again." / "This image could not be opened. Try a fresh JPEG or PNG copy." Stated limits: 1–30 still JPEG/PNG, 10 MB each, 50 MB combined, 24 MP / 8,192 px per side input, JPEG re-encode capped at 2,400 px / 5 MP per page, 80 MB max output. All processing is local (Playwright spec asserts zero file-traffic requests during the images-to-pdf order test; only the share-session check hits the network, and only when Share is clicked).
8. **Order correctness (test-verified).** `tests/pdf-tools.spec.ts` ("a guest can use images-to-pdf and keep photos in the chosen order") uploads `camera.jpg` (generated JPEG) then `import.png` (the `red-and-transparent.png` fixture), asserts the `camera.jpg` preview image is visible, clicks "Move import.png up", selects Fit paper, clicks "Create PDF", and asserts the downloaded PDF has 2 pages with boxes [[0,0,612,306],[0,0,612,428]] — i.e. the PNG lands on page 1 after the move — plus zero network file traffic.

## Gap analysis

P0 (missing or broken vs the competitor flow):
- P0-1 Narrow accepted input. Smallpdf accepts JPG/JPEG, PNG, BMP, GIF, HEIC, WebP, TIFF plus office documents into its converter; we accept still JPEG/PNG only and reject everything else (including HEIC/WebP photos users commonly have) with an error. Mitigations exist in-page (companion links to HEIC/WebP converters, PDF Converter for single files), but a user arriving with iPhone HEIC photos cannot finish here. If scope stays JPEG/PNG-only, keep the upfront accept list and the exact error strings; if scope expands, this is the largest functional gap.
- P0-2 No margin control; no per-image paper choice. Competitor advertises size, orientation, and margin adjustments pre-convert; we offer one global Paper select (Fit/A4/Letter) and per-image 90° rotation only. Users wanting bordered Fit pages or mixed paper sizes have no path.

P1 (usability):
- P1-1 Silent downscale. Images over 2,400 px / 5 MP are quietly re-encoded smaller; the only pre-export hint is a static limitations bullet. Show the effective export size per image (or a "will be scaled to fit quality cap" badge) before the user clicks Create PDF.
- P1-2 Result is a dead end for follow-up work. Competitor-adjacent flows continue into other tools; our result has Download + Share only. Add "Next steps" links (Merge, Compress, Reorder) carrying plain navigation so a multi-photo PDF can be combined or shrunk in one click.
- P1-3 Filename is fixed (`images.pdf`). Repeated builds overwrite each other in Downloads; keep the default but consider a rename affordance.
- P1-4 No combined-size feedback before building. Byte caps are enforced at pick time, but there is no running "`N` images · `S` of 50 MB" total or estimated output size; users discover the 80 MB output cap only at save time.

P2 (polish):
- P2-1 Rotation is right-only (90° steps, no rotate-left / straighten / arbitrary angle). Adequate for sideways phone photos; note it in help copy so left-rotation seekers know three clicks turn left.
- P2-2 App-mode vs public-route preview parity: public route uses the side-by-side editor layout while `/app/` uses the grid studio with the "+ Add images" card — verify both at 360 px width so the ordered list, thumbnails, and Paper select never clip.
- P2-3 No save-to-cloud or anyone-with-link path; Share is recipient-verified-only by design — keep, but make sure result copy states that plainly (it does).

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy competitor text, artwork, or layout — all wording below is original and ready to use.

1. **Pre-export totals + downscale badge (P1-1, P1-4).**
   - Where: `src/tools/pdf/workspace.ts` images branch (`addImages` / `draw`), both routes.
   - What: after each successful add, render a status line "N photos · S of 50 MB" reusing `fileSize()`. For each row whose header dimensions exceed the 2,400 px / 5 MP encode caps, append a non-blocking badge "Scaled for PDF" with `title` "Large photos are reduced to 2,400 px / 5 MP per page at high quality." Reuse the header-only `imageDimensions` probe path where cheap; never decode twice just for the badge — compute lazily and cache per File.
   - States: while probing, show "Checking photos…"; probe failure leaves no badge and lets build-time validation produce the authoritative error.
   - Edge cases: images removed before probing resolves (guard with the existing `thumbGeneration` pattern); EXIF-rotated dimensions (badge uses decoded bitmap size when available, header size otherwise — state approximation in a code comment).
   - A11y: announce totals through the existing `data-status` live region only (no new live regions); badge is plain text, not a live update.

2. **Result continue links (P1-2).**
   - Where: `showResults` in `workspace.ts`, images mode only.
   - What: under the Download row, render "Next steps:" followed by links "Merge PDFs", "Compress PDF", "Reorder pages" pointing at `/app/merge-pdf/`, `/app/compress-pdf/`, `/app/organize-pdf/` (app route) or `/pdf-tools/...` (public route, matching current page base). Original wording: "Need to combine or shrink this PDF? Merge, compress, or reorder it next."
   - Edge cases: links are plain navigation (no blob handoff — state that in code comments so nobody tries to pass Blobs through URLs); keep Share button behaviour unchanged.

3. **Rename affordance (P1-3, optional).**
   - Where: `showResults` row for images mode.
   - What: keep the default filename `images.pdf`; add a small text input prefilled `images` plus Download applying `<value or 'images'>.pdf` (strip path separators, cap at 60 chars). If product rejects renaming, close this item as wont-do — the fixed default stays correct.
   - Tests: default download still named `images.pdf`; custom name sanitised; empty input falls back to `images.pdf`.

4. **Input-scope messaging (P0-1, docs-only if scope stays JPEG/PNG-only).**
   - Where: `src/tools/definitions/images-to-pdf/definition.ts` limitations + hero formats line in `PdfWorkspace.astro`.
   - What: keep accept list exact ("still JPEG or PNG"); keep error strings stable for tests; ensure the FAQ/limitations pointer names the two one-click escapes: "iPhone HEIC or WebP photos? Convert to JPG first, or convert single files with PDF Converter." No parser changes in this pass.

5. **Margin option evaluation (P0-2, design only).**
   - Do NOT build per-image paper or margin controls in this pass. Recommended: a global "Margins: None / Small / Large" select applying only to Fit pages (e.g. 0 / 18 / 36 pt padding with white fill), reusing the existing paper-change plumbing. If product wants parity with the competitor's margin editing, that needs its own design (per-page vs global, preview rendering) — flag as out of scope here.

6. **Responsive / keyboard / a11y (verify, already mostly present).**
   - Verify: Move up/down, Rotate right, Remove, and Preview buttons reachable and visible at 360 px width; drag reorder is enhancement-only (buttons are the accessible path — keep focus management: after move, focus follows the moved row's button in the same direction; after remove, focus goes to neighbour Preview or Choose — already implemented, add regression test if missing).
   - Ordered list keeps `aria-label="Pages"` (public) / `"Pages"` (app grid); status/error regions keep `role="status"`/`role="alert"`; thumbnails `alt=""` (decorative — filename caption carries meaning); preview `%` indicator has `aria-live="polite"`.
   - Touch: row buttons ≥ 44 px targets; Paper select is a native `<select>` (keep it native).

7. **Edge cases to cover in tests.**
   - 0 files → "Create PDF" disabled; status empty.
   - 31st file or >50 MB combined → exact "Choose up to 30…" error and prior selection retained.
   - Non-JPEG/PNG (e.g. `.heic`/`.webp`/`.gif`) → exact "`<name>` must be a nonempty JPEG or PNG…" error.
   - Animated PNG → exact still-PNG error at build.
   - Transparent PNG (use `red-and-transparent.png`) → builds; page background is white (assert no transparency / JPEG output).
   - Oversize dimensions → exact 24 MP / 8,192 px error.
   - Reorder (Move up + drag) then build → output page order matches announced order (extend existing spec pattern with the two named fixtures: `scene.png` first, `red-and-transparent.png` second, then move second up).
   - Rotate right twice then build → second page rotation is 180° (assert via page box or render).
   - Build → change order/paper → results clear (no stale download).

## Acceptance checklist

- [ ] Uploading `scene.png` + `red-and-transparent.png` and clicking "Create PDF" downloads `images.pdf` with 2 pages in displayed order (one image per page, white background, JPEG encoding).
- [ ] "Create PDF" is disabled with zero images; adding images enables it.
- [ ] Adding a 31st image or exceeding 50 MB combined shows exactly "Choose up to 30 images and keep their combined size within 50 MB." and keeps the prior selection.
- [ ] Adding a non-JPEG/PNG (e.g. `.heic`/`.webp`/`.gif`) shows "`<name>` must be a nonempty JPEG or PNG no larger than 10 MB. Export HEIC photos as JPEG first."
- [ ] Move up/down + drag reorder, Rotate right, Remove, Preview (with Previous/Next, page input, Zoom out/in, Close preview), Paper size (Fit/A4/Letter), Clear selection, and "Add more files"/"+ Add images" all work; status announcements fire; focus lands per spec item 6.
- [ ] Result row shows "Download PDF" (`images.pdf`) with human-readable size; Share button appears only for results ≤ 10 MB and guest dialog offers sign-in.
- [ ] Transparent PNG exports onto white (no transparency artefacts); oversize inputs show the exact dimension error; animated PNG shows the exact still-PNG error.
- [ ] No file bytes leave the device during build (no file-traffic requests; cf. existing `watchFileTraffic` assertion).
- [ ] Pre-export totals + downscale badge show when implemented (item 1); continue links navigate to the right tool route (item 2).

## Evidence and blockers

- Screenshots: **0 taken.** No attached browser in this audit session (`browser.tabs.list` → `connected: false`), so landing/upload/configure/processing/result screens could not be captured. No screenshot files exist under `.scratch/workflow-audits/images-to-pdf/` (directory created; empty). Do not treat this audit as visually verified.
- Competitor download: **NOT observed.** No file was uploaded to Smallpdf and no Convert/Download/Share action was executed; filename, format, size, ZIP behaviour, and any login/paywall prompts are unknown. The configure/result claims above come from static page copy only and paraphrase it.
- Blockers: (1) in-app browser unavailable — full click-through (upload, size/orientation/margin settings, Convert, Download) blocked on both sites; (2) Smallpdf interactive workspace is a JS app unreachable to the fetch reader — post-upload controls, processing UI, quotas, and paywalls unverified; never logged in, never paid, no credentials involved.
- Our-app evidence instead: dev-server HTTP 200 on both routes; source files read (`workspace.ts` incl. `addImages`/`removeImage`/`imagesToPdf` wiring/`showResults`/`move`, `PdfWorkspace.astro` images-mode markup, `image-pdf.ts` render/encode/paper logic, `limits.ts`, images-to-pdf definition); Playwright spec `tests/pdf-tools.spec.ts` images order test asserts reorder-then-build page order, Fit page boxes, and zero network traffic.
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Choose Files", "Download", "Convert") are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/pdf-tools.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
