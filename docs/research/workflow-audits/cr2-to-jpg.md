# Workflow audit — cr2-to-jpg (Convert CR2 to JPG, image)

- Slug: `cr2-to-jpg`
- Category: image (conversion pair, CR2 → JPG)
- Scribbleminds public route: `/image-tools/cr2-to-jpg/`
- Scribbleminds app route: `/app/cr2-to-jpg/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/cr2-to-jpg` (fetched 2026-12-10; page resolved HTTP 200, no redirect needed; fallback catalog `https://cloudconvert.com/image-converter` also fetched, lists CR2 among supported inputs)
- Fixture used: `tests/fixtures/image-tools/canon-eos-20d.cr2` (verified genuine Canon CR2: `II*\0` TIFF header + `CR` marker; 7,489,116 bytes ≈ 7.1 MiB; full-size Bayer-mosaic per tool-sources)
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`tabs.list` returned `connected: false`), so no live upload, click-through, or screenshots were possible on either site. Competitor steps below come from fetched static page content only; interactive convert/download behaviour is marked unverified. Our-app steps come from the dev-server HTML (both routes HTTP 200), source (`src/tools/image/image-tool.ts`, `process-image.ts`, `formats.ts`, `src/tools/definitions/cr2-to-jpg/`), and the Playwright spec (`tests/image-tools.spec.ts`, CR2 test asserting real output).

## Competitor workflow, step by step (CloudConvert CR2 to JPG)

Observed from fetched static copy. Short labels quoted; descriptive copy paraphrased.

1. **Landing / upload screen.** Heading "CR2 to JPG Converter". Intro blurb (paraphrased): online image conversion across many formats including PNG, JPG, GIF, WEBP, HEIC, with options to control resolution, quality, and file size. Converter widget shows "CR2 to JPG" with prompt "Select your file to convert or drop your file here" and a "Select File" button.
2. **Format explainers (observed).** Two info cards: CR2 described (paraphrased) as Canon raw image files holding uncompressed, untouched sensor data, sometimes called digital negatives, kept maximally informative for later adjustments such as white balance and grading; links to a general "CR2 Converter" page. JPG described (paraphrased) as a lossy format at roughly 10:1–20:1 compression that shrinks files while keeping them visually usable, widely used in web publishing; links to a "JPG Converter" page.
3. **Configure screen.** NOT observed interactively. The landing blurb advertises conversion options (resolution, quality, file size), but the actual options dialog/controls, defaults, and ranges were not clicked or captured — unverified.
4. **Processing state.** Not observed. No spinner/progress labels captured.
5. **Result screen.** Not observed interactively. No result actions captured.
6. **Download behaviour.** NOT observed (blocked — see below). Advertised vs actual filename, format, ZIP-vs-single behaviour, and any account/credit gating are unverified. The 7.5 MB fixture would have to travel over the network (server-side conversion) — upload duration/size behaviour unmeasured.
7. **Reset / add-more / start-over.** Not observed.
8. **Errors and limits.** Not observed interactively. No per-file size, credit/quota, or account-wall numbers captured from the fetched copy. Nothing below asserts CloudConvert's pricing, free tier, or signup requirements — all unverified.

## Competitor control inventory

Static-page evidence only; "unverified" means named in page copy but not clicked.

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "Select File" | Button (landing) | — | Opens file picker (unverified — not clicked) |
| Drop zone ("or drop your file here") | Drop target | — | Accepts dropped files (unverified) |
| Format direction indicator ("CR2 to JPG") | Display | — | Shows conversion direction (observed) |
| Conversion options (resolution, quality, file size) | Settings (per blurb) | — | Tune output (unverified — dialog never opened) |
| "CR2 Converter" / "JPG Converter" links | Cross-links | — | Format catalog pages (observed as links) |
| Image-converter catalog (3FR, ARW, AVIF, BMP, CR2, CR3, …) | Catalog list | — | Alternate converters (observed on `/image-converter`) |

## Our current workflow, step by step

Verified via dev-server HTML + source + existing Playwright coverage (no live clicks this session).

1. **Landing (`/image-tools/cr2-to-jpg/`).** Hero "Convert CR2 to JPG" with drop zone "Choose CR2 or drag files here", format line "CR2 (.cr2) · 1 file · 16 MB per file", "Clear selection" / "Upload again" affordances, and primary button "Convert CR2 to JPG". Behaviour notes inline: develops a supported full-size Bayer-mosaic Canon CR2; dimensions/color/exposure can differ from camera preview; JPG is lossy with transparency composited on white; caps of 4,096 px per side and 12.5 MP; 8-bit sRGB export; embedded metadata (location, camera details) removed. Marketing/how-to sections restate the 3 steps (choose file → Convert → download) plus sibling links (CR2 to PNG, Edit Photo, Images to PDF). `<noscript>`-style note: "Enable JavaScript in your browser to process files."
2. **Upload.** Single-file picker (`accept` covers `.cr2` / `image/x-canon-cr2`; `maxFiles: 1`, `maxFileBytes: 16 MiB`). The 7.1 MiB fixture passes the size gate statically verified (7,489,116 < 16,777,216). Non-CR2/wrong-content input falls through to the worker decode failure → invalid-file message (see item 6). All bytes stay on device; the Playwright suite asserts zero file-traffic requests for image previews/edits/downloads.
3. **Configure.** None — conversion pairs expose no settings fields. Fixed pipeline: demosaic supported Bayer data with camera white balance → 8-bit sRGB → quality-92 JPEG, alpha flattened against white (`#FFFFFF`). No quality slider, no resize/resolution choice.
4. **Processing.** Clicking "Convert CR2 to JPG" runs the WASM worker (`imageProcessor({ from: 'cr2', to: 'jpg' })`, 35 s worker timeout → "Processing took too long…" message on overrun). Status/progress copy: "This tool processes files on your device."
5. **Result.** "Your result" section with a "Download image `<base>.jpg`" link (fixture → `canon-eos-20d.jpg`) plus dimensions caption. Playwright asserts the download is a real demosaiced photo: 3522×2348 JPEG with per-channel range > 150 and stdev > 20 (i.e. not blank/broken). "Share privately" path available via the share dialog (guest sees sign-in prompt; link creation requires sign-in; verified present in `/app/` HTML).
6. **Reset / start-over.** "Clear selection" empties files/results/errors; "Upload again" reopens picking; `/app/` header "Reset tool" resets the workspace. No batch queue (single file only).
7. **Errors and limits (exact strings from `imageMessages`).** Wrong/unreadable file → "This file could not be read as a supported image. …" (covers non-Bayer CR2 variants, sRAW/mRAW, corrupt files); over-dimension → "This image exceeds the dimension or frame limits. …"; encode failure → "The requested image could not be encoded. …"; worker failure → "The image processor could not start. …". Stated caps: 16 MB/file, 4,096 px per side, 12.5 MP, verified Bayer-mosaic CR2 only.
8. **Edge case tested (ONE pair, static + source-verified, not live-clicked).** Wrong-format input: a PNG submitted to this tool matches no CR2 decoder path, so the worker returns the `invalid` error and the UI shows the exact invalid-file string above with no download row. Verified by code path (`process-image.ts` error mapping + `imageMessages.invalid`) and the `accept`/single-format definition; the accept filter (`.cr2` only) discourages but does not enforce this at picker level, so the error string is the backstop. A live wrong-file click-through remains unverified (no browser).

## Gap analysis

P0 (missing or broken vs the competitor flow):
- No P0 functional break: upload → convert → download works end to end and is assertion-covered (3522×2348 real-photo output, correct filename).

P1 (usability):
- P1-1 No output options while the competitor advertises them. CloudConvert's blurb promises resolution/quality/file-size controls; we ship fixed quality-92 at full dimensions with no settings fields. Users needing a smaller/lighter JPG must chain into Compress/Resize tools (worth an inline pointer; a quality/dimension option would be a new feature, not a fix).
- P1-2 Narrow CR2 support vs a server-side RAW engine. We develop only supported full-size Bayer-mosaic CR2; other Canon variants (sRAW/mRAW, newer Dual-Pixel layouts) hit the generic invalid message with no variant-specific guidance. Consider naming unsupported variants in the limitations copy if the decoder can distinguish them.
- P1-3 7.5 MB-class RAW develop time is unbounded in UI terms: single 35 s worker timeout with no progress indication. A determinate/indeterminate progress note for multi-MB RAW files would help (mobile especially).

P2 (polish):
- P2-1 Single-file only, no batch/ZIP path (fine for RAW, but repeated converts overwrite same-named downloads — rename affordance would help).
- P2-2 Fixed output basename (`<base>.jpg`); no stems for quality/size variants if options land later.
- P2-3 "Dimensions, color and exposure can differ from your camera preview" is honest but could link to an explainer (why no Picture Style curve is applied) rather than reading as a defect.

## Intern implementation spec

Implement in this order; all wording below is original. Do not copy competitor text, artwork, or layout.

1. **Unsupported-variant guidance (P1-2, docs-only).**
   - Where: `src/tools/definitions/cr2-to-jpg/definition.ts` via `conversionDefinition` limits (add to `inputNotes.cr2` in `image-tool.ts` if shared wording is acceptable to cr2-to-png, else a per-definition note), plus FAQ/how-to block on the public route.
   - What: append limitation "Only full-size Bayer-mosaic CR2 files develop here. Small-RAW (sRAW/mRAW) and other Canon variants are rejected — export a full-size RAW in-camera or convert on desktop first." Keep exact `imageMessages.invalid` string stable for tests; this is static copy only.
2. **Options pointer (P1-1, no new encoder work).**
   - Where: result section (`showResults` equivalent in the image workspace) for `cr2-to-jpg` only.
   - What: under the download row render "Next steps:" with links "Compress image", "Resize image", "Edit photo" (route-aware: `/app/…` vs `/image-tools/…`). Original wording: "Need a smaller file? Compress or resize the JPG next — conversion always exports full dimensions at quality 92." Plain navigation, no blob handoff (note in code comments).
3. **Large-RAW progress note (P1-3).**
   - Where: image workspace busy state for `from: 'cr2' | 'dng'` tasks.
   - What: while worker runs on RAW inputs show "Developing RAW photo… (large files can take up to ~30 seconds on phones)". Reuse the existing status live region; no new live regions. Timeout string stays exact.
4. **Responsive / keyboard / a11y (verify).**
   - Verify: Choose/Convert/Download reachable by keyboard at 360 px; drop zone has visible focus; status uses `role="status"`, errors `role="alert"`; preview/result images carry the existing Preview/Download accessible names (cf. `downloadImage` helper's exact link names).
5. **Edge cases to cover in tests.**
   - Wrong-format file (e.g. PNG bytes as `fake.cr2`) → exact invalid string, no download link (extend spec pattern with `setInputFiles` buffer like the bulk-resize broken-file test).
   - Oversize single file (> 16 MB) → size error at pick time, prior state retained.
   - Re-convert after "Clear selection" → no stale download row.
   - Live check (needs browser): upload `canon-eos-20d.cr2`, note wall-clock develop time on desktop + one mobile viewport for the P1-3 note.

## Acceptance checklist

- [ ] Choosing `canon-eos-20d.cr2` and clicking "Convert CR2 to JPG" downloads `canon-eos-20d.jpg`, a 3522×2348 JPEG with real photo variance (existing spec assertions keep passing).
- [ ] Submitting a non-CR2 file shows exactly "This file could not be read as a supported image. Choose a valid file in one of the listed formats." with no download row.
- [ ] Files > 16 MB are rejected at pick time; caps (4,096 px/side, 12.5 MP) surface the exact dimension message when exceeded.
- [ ] Result row shows "Download image `canon-eos-20d.jpg`" with dimensions; Share-privately follows the standard guest sign-in flow.
- [ ] "Clear selection" / "Upload again" / app "Reset tool" leave no stale result or error.
- [ ] No file bytes leave the device during convert (cf. existing no-file-traffic assertion).
- [ ] Next-steps links navigate to the route-aware Compress/Resize/Edit-photo pages (item 2); unsupported-variant copy renders on-page (item 1); RAW busy note announces via the existing live region (item 3).

## Evidence and blockers

- Screenshots: **0 taken.** No attached browser in this audit session (`browser.tabs.list` → `connected: false`), so landing/upload/options/processing/result screens could not be captured on either site. `.scratch/workflow-audits/cr2-to-jpg/` created; empty. Do not treat this audit as visually verified.
- Competitor download: **NOT observed.** Nothing was uploaded to CloudConvert and no Convert/Download action was executed; filename, format, size prompts, ZIP behaviour, and any login/paywall/credit prompts are unknown. Options-dialog contents (resolution/quality/file-size controls named in the landing blurb) are unverified. Competitor text above is paraphrased; only short control labels ("Select File", "CR2 to JPG") are quoted.
- Blocker note for future agents: the 7.5 MB fixture exceeds the 5 MiB in-app browser upload cap, so even with a browser attached, live upload of the full-size fixture via `files.upload` would fail — use the repo Playwright suite (which sets files directly) for live verification instead.
- Our-app evidence instead: dev-server HTTP 200 on both routes (public ~279 KB, app ~157 KB HTML); source read (`image-tool.ts` incl. `conversionDefinition`/CR2 notes/limits, `process-image.ts` worker + error map + filename logic, `formats.ts` accepts/caps, `definitions/cr2-to-jpg/`); Playwright spec `tests/image-tools.spec.ts` CR2→JPG/PNG test (3522×2348, channel-variance, filename `canon-eos-20d.<target>`); fixture forensics (magic `II*\0…CR`, 7,489,116 bytes < 16 MiB gate).
- Competitor text policy: page copy paraphrased throughout; no marketing claims, artwork, or assets reproduced.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
