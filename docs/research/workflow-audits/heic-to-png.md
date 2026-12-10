# Workflow audit: heic-to-png

- Slug: `heic-to-png`
- Category: image conversion pair (HEIC -> PNG)
- Our public route: `http://127.0.0.1:4321/image-tools/heic-to-png/`
- Our app route: `http://127.0.0.1:4321/app/heic-to-png/`
- Competitor: CloudConvert
- Competitor URL actually used: `https://cloudconvert.com/heic-to-png` (live, 200, no redirect; generic catalog at `https://cloudconvert.com/image-converter` lists HEIC entry)
- Fixture: `tests/fixtures/image-tools/still.heic` (514 bytes, ISO Media HEIF/HEVC still photo, no alpha)
- Access state: guest (no login) on both sites
- Date of audit: 2026-12-10
- Browser: NOT attached (OpenCode desktop app not connected). No file was uploaded, no Convert/Download was clicked on either site. Competitor post-upload states and download behaviour are unverified and marked blocked below. Our post-upload behaviour is described from served HTML + source (`src/tools/definitions/heic-to-png/`, `src/tools/image/*`, `src/components/BrowserWorkflow.astro`).

## Competitor workflow, step by step

Observed directly (landing HTML + catalog fetch; paraphrased, no marketing copy reproduced):

1. Landing / converter page: heading names the pair (HEIC to PNG), short intro line stating online conversion with adjustable output settings, two format cards (HEIC input card, PNG output card, each with a one-paragraph format explainer and link to the format hub), input/output selector cards, and a dropzone panel.
2. Upload screen: panel headed to the effect of "Select your file" with "or drop your file here", primary "Select File" button plus a source-switcher chevron (alternate import sources), hidden multi-file input. Format cards below explain HEIC (phone-camera still format, roughly half the size of JPG) and PNG (lossless raster, RGB-only, common for web graphics).
3. Configure screen: NOT observed (no upload possible). Page intro states settings can control resolution, quality, and file size. Per catalog pattern, this is the pre-convert options step (format-specific toggles + Convert trigger). Exact HEIC->PNG option list (e.g. width/height/quality/density widgets) was not rendered in server HTML and is therefore unverified — not listed as fact.
4. Processing state: NOT observed. Expected pattern is per-file progress row with cancel/retry; unverified.
5. Result screen: NOT observed. Expected pattern is file row with Download action and add-more/start-over actions; unverified.
6. Download behaviour: NOT observed (no conversion run). Filename pattern, single-vs-ZIP behaviour, size prompt, and Share/Print/Continue actions all unverified.
7. Reset / add-more / start-over: NOT observed; controls exist in the app shell pattern but were not reachable without uploading.
8. Errors / limits: server-rendered landing states no explicit size cap; free-tier quota/paywall thresholds live behind the app/pricing pages and were not exercised. No error text is quoted here beyond what was visible.

## Control inventory (competitor, landing only — actually rendered)

- Header nav: Tools menu, API menu, Pricing link, Sign in, Sign up, dark-mode toggle, mobile menu button.
- Input format card: label "HEIC", activates format picker (change input type).
- Direction swap control: disabled while no file is staged (operation fixed to convert).
- Output format card: label "PNG", activates format picker (change output type).
- Dropzone: cloud-upload icon button ("Select file"), "Select File" primary button, source switcher (alternate import origins), drag-and-drop target ("or drop your file here"), hidden `<input type=file multiple>`.
- Format info links: "HEIC Converter" hub link, "PNG Converter" hub link.
- Footer: About, Security, Blog, Status, Privacy, Terms, Imprint, Contact.

Post-upload controls (options widgets, Convert button, per-file rows, Download, add-more) were not rendered without interaction and are NOT inventoried as observed fact.

## Our current workflow (Scribbleminds today)

From served public/app HTML + source:

1. Landing (`/image-tools/heic-to-png/`): H1 "Convert HEIC to PNG", subtitle (browser-local, solves portal/Windows compatibility), hero workspace dropzone with "Choose HEIC" button + "or drag files here", limits line "HEIC (.heic, .heif) · 1 file · 16 MB per file", editorial sections (how it works, transparency/color fidelity, encoding/file-size, privacy/metadata removal, companion tools, compatibility), 4-step How-To, 6 FAQs, related-tool links (HEIC to JPG/WebP, Remove Background, Images to PDF), standard site footer. Share-privately dialog shell present but closed.
2. App (`/app/heic-to-png/`): same workspace, slim app chrome (left rail, slim header), no editorial sections.
3. Upload: single-file only (`minFiles 1, maxFiles 1`, accept `.heic, .heif, image/heic, image/heif`), 16 MB per file / 16 MB total. Selection list + Clear control appears after picking; validation errors render inline in `data-group-error`.
4. Configure: no user-facing option fields for this pair (`fields` empty). Fixed behaviour is documented in-page: primary still only, 8-bit sRGB, lossless PNG, metadata stripped. Workspace panel shows title "Convert HEIC to PNG", action label "Convert HEIC to PNG", local-processing note ("This tool processes files on your device"), and limitations list (still-HEIC-only note, PNG transparency note, 4,096 px / 12.5 MP ceiling, 8-bit sRGB + metadata-stripped note). Preview thumbnail + dimensions meta render after decode.
5. Processing: submit (`data-run`) disabled until a valid file is staged; status line (`data-status`) announces progress; 35 s worker timeout with "Processing took too long" message; abort supported.
6. Result: success text "Your image is ready to download.", result row with image preview, filename, dimensions, "Download image" button and Share-privately action. Filename rule (from `process-image.ts`): source basename minus extension + `.png` (e.g. `still.heic` -> `still.png`), deduplicated with `-2`, `-3` suffixes.
7. Reset: "Upload again" button + Clear control; no batch add-more (single-file tool).
8. Download: direct blob download, no prompt, no ZIP (single output), no login/paywall.
9. Errors / limits (exact strings in `image-tool.ts` + `formats.ts`):
   - Wrong type / unreadable: "This file could not be read as a supported image. Choose a valid file in one of the listed formats."
   - Over dimension/pixel ceiling: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation."
   - Sequence brand detected (`hevc/hevs/msf1/avis`-style brands): "Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported."
   - Encode failure: "The requested image could not be encoded. Try a smaller image or another output format."
   - Ceilings: 16 MB, 4,096 px per side, 12.5 MP; still photo only; auxiliary images, HDR gain maps, depth maps, EXIF/GPS dropped.

Edge case probed (static, 1 pair): sequence-brand HEIC rejected via `sequence` message. `isoFormat()` throws `sequence` for burst/sequence brands before decode, surfaced as the still-only validation error. Live upload of a sequence HEIC was NOT executed (no browser); behaviour is code-verified, not click-verified. No fixture mutation was made.

## Gap analysis

P0 (missing/broken):
- None found in the defined scope: still-HEIC -> lossless PNG path, limits, and error strings are wired and consistent with the fixture type.

P1 (usability, vs competitor pattern):
- No output-size control: PNG output is frequently larger than the HEIC source and the page says so, but there is no width/scale control to shrink it before export. Competitor advertises resolution/file-size controls; ours forces a round-trip through Resize/Compress Image.
- Single-file only: competitor dropzone accepts multiple files; ours caps at 1 file with no batch queue or ZIP download.
- No pre-convert output preview of estimated size/dimensions; user only learns the PNG byte size after conversion.
- Cloud/URL import absent (by design for privacy, but a gap vs competitor source switcher).

P2 (polish):
- HEIC decode has no progress affordance beyond the generic status line; large 16 MB files on slow devices may appear stalled before the 35 s timeout.
- Result row could surface "lossless PNG may be larger than source" inline (currently only in FAQ/marketing) to pre-empt support confusion.
- No "convert another" shortcut preserving scroll position; "Upload again" returns to the top dropzone.

## Intern implementation spec

Build/change only what is listed; no competitor assets or copy.

1. Keep the existing single-file flow unchanged: dropzone -> selection list + Clear -> fixed-option panel -> Convert HEIC to PNG (`data-run`) -> status -> result with Download image + Share privately + Upload again.
2. Preserve exact strings: choose "Choose HEIC", limits "HEIC (.heic, .heif) · 1 file · 16 MB per file", success "Your image is ready to download.", download "Download image", processing note "This tool processes files on your device.", and the four limitation bullets (still-HEIC primary-only; PNG keeps transparency/lossless; 4,096 px / 12.5 MP; 8-bit sRGB, metadata removed).
3. Preserve filename rule: `<sanitized-basename>.png`, duplicates get `-2`, `-3`. Sanitize `/ \ x00-x1f` to `_`, fall back to `image.png`.
4. Preserve validation mapping: unidentified bytes -> `invalid`; over 4,096 px/side or 12.5 MP -> `dimensions`; sequence brands -> `sequence`; post-decode encode mismatch -> `encode`; worker boot failure -> `worker`; 35 s stall -> `timeout`.
5. Suggested P1 addition (optional, behind existing patterns): add a "Max width / Scale %" option reusing the resize-field pattern so users can cap PNG bytes before export; default to original dimensions so current behaviour is unchanged. Do not add quality sliders (PNG is lossless).
6. Suggested P1 addition: show decoded dimensions + output byte size in the result meta line (already available as `width/height` + `blob.size` in the processor reply).
7. Responsive/keyboard: keep dropzone keyboard-operable (Enter/Space on Choose), keep `aria-live` error region, keep focus on result heading after conversion, keep 48 px Convert target on mobile.
8. Do not add login, paywall, cloud import, or multi-file batch in this task.

## Acceptance checklist

- [ ] Dropping `still.heic` stages one file, enables Convert, shows preview + dimensions.
- [ ] Clicking Convert produces `still.png` (lossless PNG, 8-bit sRGB, opaque) with success text and working Download.
- [ ] Oversize file (>16 MB or >4,096 px/side or >12.5 MP) shows the dimensions error, no Download.
- [ ] Non-HEIC file (e.g. renamed `.png`) shows the invalid-format error.
- [ ] Sequence-brand HEIC shows the still-only (`sequence`) error.
- [ ] Output filename sanitization and `-2` dedup work as specified.
- [ ] Share privately remains optional and never blocks Download.
- [ ] Page works keyboard-only and at 360 px width with no clipped controls.

## Evidence and blockers

- Evidence saved (HTML snapshots; no pixel screenshots — browser unavailable):
  - `.scratch/workflow-audits/heic-to-png/competitor-landing-html.html` (50 KB)
  - `.scratch/workflow-audits/heic-to-png/ours-public-html.html` (279 KB)
  - `.scratch/workflow-audits/heic-to-png/ours-app-html.html` (157 KB)
- Fixture: `tests/fixtures/image-tools/still.heic` (514 bytes, confirmed `ISO Media, HEIF Image HEVC Main or Main Still Picture Profile`).
- Competitor download observed: NO (blocked — no browser attached, so no upload/Convert/Download run; no paywall or login wall was reached or tested).
- Our download observed: NO via click (blocked — same reason); behaviour documented from served HTML + `process-image.ts` / `image-codecs.ts` / `image-worker.ts` instead.
- Other blockers: competitor configure-screen options, processing/result/download/filename details, quota/limit walls, and the one live edge-case upload could not be verified and must not be treated as requirements.
- No source files edited; only this audit file and the `.scratch` evidence files were written.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
