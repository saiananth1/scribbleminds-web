# Workflow audit — webp-to-gif (Convert WebP to GIF)

- Slug: `webp-to-gif`
- Category: image conversion pair (WebP → GIF)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/webp-to-gif/
- Scribbleminds app route: http://127.0.0.1:4321/app/webp-to-gif/
- Competitor: CloudConvert — https://cloudconvert.com/webp-to-gif (live, no redirect; also checked https://cloudconvert.com/image-converter for catalog context)
- Fixtures used: `tests/fixtures/image-tools/rgba.webp` (48×24 still RGBA, 48 B, transparency source), `tests/fixtures/image-tools/motion.webp` (48×24 animated, 3 frames, 218 B)
- Access state: guest (not signed in) on both sites
- Date: 2026-12-10
- Tool definition: `src/tools/definitions/webp-to-gif/definition.ts` → `conversionDefinition('webp','gif')`; processor `src/tools/definitions/webp-to-gif/processor.ts` → `imageProcessor({from:'webp',to:'gif'})`

## Competitor workflow, step by step

All competitor steps below were actually run headlessly except the final encode, which was blocked by a credits wall. Copy is paraphrased.

1. **Landing.** Title roughly "WEBP to GIF Converter" with a one-paragraph explainer (online conversion; supports common image types; settings can adjust resolution/quality/size). A format switcher shows two cards, source "WEBP" and target "GIF", joined by a "to" swap control. Below is a dropzone card: heading near "Select your file to convert / or drop your file here", a "Select File" button plus a source-selector chevron, and a hidden multi-source file input. Format blurbs for WEBP and GIF sit below with links to each format hub.
2. **Upload.** Setting `rgba.webp` on the file input keeps the URL at `/webp-to-gif` and replaces the dropzone with a file row: filename, byte size ("48 B · WEBP Image"), an "Options" button, and a "Convert"-labeled badge. A summary line reads "1 file ready to convert" with actions "Convert with AI", "Add more files", and a primary "Convert" button. Screenshot: `competitor-upload.png`.
3. **Configure (Options dialog).** Clicking "Options" opens a modal with exactly: `Resolution → Width (px)` ("output width in pixels"), `Height (px)`, an `Image → Strip (Yes/No)` toggle ("remove metadata such as EXIF"), and an `Apply` button. No quality slider appeared for this pair in the dialog observed. Screenshot: `competitor-options.png`.
4. **Processing.** After Apply + Convert, the page showed a per-file "FAILED" state almost immediately — not an encode progress bar. Screenshot: `competitor-processing.png`.
5. **Result / download.** No result row and no Download button ever appeared. A banner read approximately "Conversion credits exceeded — daily limit of 10 conversion credits exceeded. Buy credits to continue", plus a per-file note "account has run out of conversion credits". `wait_for_selector('Download')` timed out after 40 s. **Download observed: no.** Screenshot: `competitor-result.png`.
6. **Reset / add more.** Controls present but not exercised past the blocker: "Add more files" (batch), "Convert with AI", format cards (click to change either end), source chevron on Select File. No reset flow reached because no conversion completed.
7. **Errors and limits.** The only error observed is the guest credits wall above. Stated free tier in-page is a daily credit allowance with upsell to buy credits; sign-in/sign-up links are in the header. No file-size, dimension, or animation limit was reached with the 48 B fixture.

## Control inventory (competitor, actually observed)

| Control | Type | Default / options | What happens |
|---|---|---|---|
| Source format card (WEBP) | button/popover | WEBP | Opens format picker to change input |
| Swap/operation control | disabled dropdown trigger | "convert" | No-op in this state (disabled) |
| Target format card (GIF) | button/popover | GIF | Opens format picker to change output |
| Select File | button + chevron split | local file picker | Opens file dialog; chevron offers alternate sources |
| Dropzone | drag-drop target | — | Same as Select File on drop |
| File row (post-upload) | status row | filename + size + type | Confirms staged file |
| Options | button → modal | — | Opens settings dialog below |
| Options → Width | numeric/text input | blank (px) | Output width override |
| Options → Height | numeric/text input | blank (px) | Output height override |
| Options → Strip | Yes/No toggle | — | Strip metadata or keep it |
| Options → Apply | button | — | Closes dialog, keeps settings |
| Convert (per-file badge + bottom primary) | button | — | Starts server conversion; here it failed on credits |
| Add more files | button | — | Stage additional files (batch) |
| Convert with AI | button | — | Alternate AI path (not clicked) |
| Sign in / Sign up, Pricing, Tools, API | links | — | Navigation; not followed |

## Our current workflow (actually run)

1. **Landing (public + app share the same workspace).** H1 "Convert WebP to GIF", sub-copy about browser-local conversion preserving timing/loop/disposal. Limits line: "WebP (.webp) · 1 file · 16 MB per file". Workspace: "Choose WebP" button + "or drag files here", hidden `input[type=file][accept=".webp,image/webp"]`, "Clear selection", Convert button disabled until a file is staged. Marketing sections below (how it works, transparency note, timing note, privacy/metadata note, sibling links, how-to steps, FAQ, guides, related tools). Screenshots: `ours-landing.png`, `ours-app.png`.
2. **Upload.** `rgba.webp` stages a preview (checkerboard transparency backdrop, zoom controls −/100%/+/Fit, filename + byte size), "Upload again", and enables "Convert WebP to GIF". Screenshot: `ours-upload-rgba.png`. Animated `motion.webp` behaves the same. Screenshot: `ours-upload-motion.png`.
3. **Convert / processing.** Clicking Convert runs locally (WASM worker, ~instant for tiny fixtures; "This tool processes files on your device"). No server upload.
4. **Result.** Heading "Your image is ready to download" + "Your result" card: `rgba.gif · 112 B · 48 × 24 px` with "Download image" (`a[download]`) and "Share privately" (recipient email + expiry select + "Upload and create link" + copy-link field). Behavior notes list: still+animated WebP accepted; ≤256-color palette with on/off transparency; timing/loop carry-over with centisecond rounding; ≤48 frames / 12 M px across frames; ≤4,096 px per side / 12.5 MP; 8-bit sRGB; metadata removed. Screenshots: `ours-result-rgba.png`, `ours-result-motion.png`.
5. **Download (observed: yes).** Still: `rgba.gif`, 112 B, GIF89a, 48×24, P mode, 1 frame, transparency index 0. Animated: `motion.gif`, 283 B, GIF89a, 48×24, P mode, 3 frames, animated, loop=2, per-frame durations ≈ [70, 140, 230] ms — timing and looping carried over. Filenames derive from the source basename (`rgba.webp` → `rgba.gif`).
6. **Edge case tested (transparency + animation + invalid).**
   - Transparency: `rgba.webp` (RGBA still) → GIF keeps binary transparency (transparency index present); soft-alpha warning is documented in-page ("semi-transparent shadows snap to fully clear/solid").
   - Animation: `motion.webp` 3-frame WebP → 3-frame GIF with loop and per-frame delays preserved (see durations above).
   - Invalid: staging `invalid.txt` is rejected inline: "is not a supported file type. Choose WebP (.webp)." (also surfaced via `[data-error]` / `#file-image-error` / `[role=alert]`). Run stays disabled. Screenshot: `ours-invalid.png`.
7. **Limits enforced (from code + copy, consistent with observed):** 1 file, `.webp` only, 16 MB/file; 4,096 px per side, 12.5 MP; animations ≤48 frames and 12 M px across full-size frames; 35 s worker timeout; outputs keep source display size; EXIF/ICC/GPS stripped (8-bit sRGB).

## Gap analysis

**P0 (missing/broken):** none — upload → convert → download works for still and animated WebP, including timing/loop carry-over and invalid-file rejection.

**P1 (usability gaps vs competitor):**
1. No output size controls. Competitor offers Width/Height overrides in Options; ours always exports at source display size and points at the separate Resize tool. Acceptable for a local pair tool, but users wanting a smaller GIF in one step must do two conversions.
2. No batch. Competitor has "Add more files" batch conversion; ours is single-file by design (`maxFiles: 1`). Fine for parity of the pair, but worth stating.
3. No metadata toggle. Competitor's Strip Yes/No lets users keep EXIF; ours always strips (privacy-first). Documented, but a user comparing side by side may expect a choice.

**P2 (polish):**
- Competitor's format switcher (clickable WEBP/GIF cards) is more discoverable than our sibling-link list (WebP→PNG/JPG, Crop, Images to PDF).
- No encode progress indicator on ours (conversions are fast/local, so low value).
- Our "Share privately" flow has no competitor equivalent on the converter page — an advantage, not a gap; keep.

## Intern implementation spec (build/keep as-is)

- Keep the exact current states — do not add settings unless asked:
  1. Idle: "Choose WebP" + drag-drop, accept `.webp`, hint "1 file · 16 MB per file".
  2. Staged: image preview on checkerboard, zoom controls, filename + size, "Upload again" / "Clear selection", Convert enabled.
  3. Working: disable Convert, process locally with existing worker (no upload).
  4. Done: "Your image is ready to download", result card `{basename}.gif · {bytes} · {w} × {h} px`, "Download image", "Share privately" (email + expiry + copy link).
  5. Error: wrong-type message "`{name}` is not a supported file type. Choose WebP (.webp)."; oversized/dimension failures use existing `dimensions` / `dimensions or frame limits` strings; encode failures use `encode`.
- Wording (original, keep short): title "Convert WebP to GIF"; action "Convert WebP to GIF"; download "Download image"; success "Your image is ready to download."; limits "Supports still and animated WebP." / "GIF reduces colors to a palette of up to 256 entries and supports fully transparent or fully opaque pixels." / animation + frame + dimension notes as today.
- Behavior: preserve source display dimensions; coalesce WebP frames before GIF encode; carry loop count and per-frame delay (nearest 10 ms, min 1 cs); cap 48 frames / 12 M px; quantize to ≤256 colors with 1-bit transparency; normalize to 8-bit sRGB; strip all metadata.
- Responsive/keyboard: file input reachable by keyboard; focus preview heading on stage; announce result and errors via the existing alert region; zoom buttons real `<button>`s; touch drag-drop fallback is the Choose button.
- Do not copy competitor text, artwork, or option labels verbatim.

## Acceptance checklist

- [ ] Staging `rgba.webp` enables Convert and shows preview with size.
- [ ] Convert produces downloadable `rgba.gif` (GIF, 48×24, 1 frame, binary transparency).
- [ ] Staging `motion.webp` produces animated GIF with all 3 frames, loop and per-frame timing preserved.
- [ ] Staging a non-WebP file shows the unsupported-type message and keeps Convert disabled.
- [ ] Files >16 MB or beyond 4,096 px / 12.5 MP / 48-frame limits are rejected with the dimension/frame message.
- [ ] Output is 8-bit sRGB with metadata stripped; bytes never leave the device (no network upload except explicit Share).
- [ ] `/app/webp-to-gif/` matches the public workspace behavior.

## Evidence and blockers

- Screenshots + outputs in `.scratch/workflow-audits/webp-to-gif/`: `ours-landing.png`, `ours-upload-rgba.png`, `ours-result-rgba.png`, `ours-output-rgba.gif`, `ours-upload-motion.png`, `ours-result-motion.png`, `ours-output-motion.gif`, `ours-invalid.png`, `ours-app.png`, `competitor-landing.png`, `competitor-upload.png`, `competitor-options.png`, `competitor-processing.png`, `competitor-result.png`.
- Competitor download observed: **no** — guest Convert failed with "daily limit of 10 conversion credits exceeded / account out of conversion credits" upsell; no Download button rendered. Options dialog contents and pre-convert flow were observed directly; anything past Convert (progress, result row, filename, quality) is unverified — treat as blocked, not as requirement.
- In-app browser tool was unavailable in this session (no desktop client attached), so all interactions were run via headless Chromium (Playwright) against the same URLs; screenshots are real page renders.
- Our download observed: **yes** (filenames, sizes, and GIF properties listed above).
- Competitor copy above is paraphrased; only short control labels are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
