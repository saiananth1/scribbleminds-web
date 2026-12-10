# Workflow audit — Convert ICO to GIF (`ico-to-gif`)

- **Slug:** `ico-to-gif`
- **Category:** Image conversion pair (ICO → GIF)
- **Scribbleminds public route:** `/image-tools/ico-to-gif/`
- **Scribbleminds app route:** `/app/ico-to-gif/`
- **Competitor:** CloudConvert — ICO to GIF converter
- **Competitor URL actually used:** https://cloudconvert.com/ico-to-gif (loads normally, HTTP 200 as guest; interactive convert/download steps below are from the fetched page content, not a live upload session — see Blockers). Fallback `https://cloudconvert.com/image-converter` was not needed.
- **Fixture:** `tests/fixtures/image-tools/red-and-transparent.ico` (4,862 bytes; parsed header: type 1 icon container, count = 1; single 48×48 entry at 32 bpp — a single-image 32-bit icon, matching the assigned fixture description)
- **Access state:** guest on competitor (no login); Scribbleminds dev server local at `http://127.0.0.1:4321` (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session (`browser.not_attached`), so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes, full page text extracted) plus the tool source (`src/tools/definitions/ico-to-gif/`, `src/tools/image/image-tool.ts`, `formats.ts`, `process-image.ts`, `image-codecs.ts`, `conversion-marketing.ts`, `src/components/BrowserWorkflow.astro`). Competitor internals were audited from the live page fetched 2026-12-10.

## Competitor workflow, step by step (CloudConvert ICO to GIF)

Reconstructed from the fetched landing content (paraphrased, short labels only). The converter itself is a JS widget, so post-upload steps are structure-level, not hands-on verified:

1. **Landing / upload screen** — Hero headed "ICO to GIF Converter". Pitch: converts image files online, supports PNG, JPG, GIF, WEBP and HEIC "amongst many others"; a settings note says options can control image resolution, quality and file size. Format pair selector shows "ICO → to → GIF". Upload block: "Select your file to convert", "or drop your file here", plus a "Select File" button.
2. **Configure screen** — Not hands-on observed. The page promises conversion options (resolution, quality, file size) but the option list itself renders inside the JS widget and was not captured in the fetch. Exact ICO→GIF option set (resize fields, quality slider, transparency handling) is **blocked**.
3. **Processing state** — Not observed (blocked: no interactive session).
4. **Result screen** — Not observed (blocked). No evidence captured of preview, file list, or continue actions.
5. **Download behaviour** — Not observed (blocked). Exact download filename pattern, file size, single-vs-ZIP behaviour, and any prompts were not captured. No claim is made about free-vs-signup download gating — CloudConvert's nav shows "Sign in / Sign up" and "Pricing" links, but whether ICO→GIF download requires an account was **not tested**.
6. **Reset / add-more / start-over** — Not observed (blocked).
7. **Errors and limits** — No explicit per-conversion size/page caps appear in the fetched landing content. Format blurbs on the page: ICO described as an icon image format used in Windows OS and as website favicons, typically holding bitmap images at 24-bit color; GIF described as an image format supporting animated images, up to 256 colors, lossless compression, usable for small animations in web publishing. Quota/paywall triggers **not observed** (blocked).

## Control inventory (competitor — from fetched page content; widget controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| ICO → GIF pair selector | format switcher | From: ICO, To: GIF | Changes conversion direction | — |
| Select File | button | — | Opens file picker | Presumably ICO-family inputs; not verified |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Not verified |
| Conversion options (resolution / quality / file size) | settings panel | Mentioned in pitch copy | Adjust output per pitch | Contents not captured (JS widget) |
| Convert (implied) | primary button | — | Starts server-side conversion | Not observed |
| Download (implied) | button/link | — | Downloads result | Not observed; gating unknown |
| ICO Converter / GIF Converter | links | — | Cross-link to sibling format pages | Static links, observed in fetch |
| Tools / API / Pricing / Sign in / Sign up | nav links | — | Site navigation | Observed in fetch |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; workspace behaviour below is traced through the extracted page text plus `BrowserWorkflow.astro` + `image-tool.ts` + `process-image.ts` + `image-codecs.ts` (not hands-on clicked — no browser attached).

1. **Landing / upload screen (public `/image-tools/ico-to-gif/` and `/app/ico-to-gif/`)** — Hero "Convert ICO to GIF" with "Choose ICO" button and "or drag files here" hint; formats note "ICO (.ico) · 1 file · 16 MB per file". File input accepts `.ico` (plus `image/x-icon`, `image/vnd.microsoft.icon` MIME aliases). "Clear selection" / "Upload again" buttons hidden until a file is chosen. Convert submit button labelled "Convert ICO to GIF", disabled until a file is selected. Status `role="status"` and error `role="alert"` regions.
2. **Upload validation** — Single-file only (`minFiles 1, maxFiles 1`, `maxFileBytes` 16 MB). Wrong-format/oversize/empty inputs surface the shared `imageMessages` copy: "This file could not be read as a supported image…", dimension-limit message ("…dimension or frame limits…"), 35 s worker timeout message, processor-start failure message. Magic-byte sniffing (`identify()`) recognises ICO by the reserved/type/count header triple, so mislabelled extensions are handled.
3. **Configure screen** — There is none beyond the file picker: `conversionDefinition('ico', 'gif')` passes no `fields`, so no quality/resize/dither settings exist. Behaviour notes shown under "This tool processes files on your device.": largest embedded icon image is exported as a single still frame; GIF 256-color palette with fully-transparent-or-opaque pixels; 4,096 px per side / 12.5 MP caps; 8-bit sRGB export with embedded metadata stripped.
4. **Processing state** — File is decoded and re-encoded locally in a Web Worker (`imageProcessor`, ImageMagick WASM). ICO is read with a single-frame setting, so multi-size containers yield one still frame (marketed as the largest embedded image). Status region announces progress; controls disable while busy.
5. **Result screen** — "Your image is ready to download." One result row with a "Download image" link (blob URL + `download` attribute). Filename = source stem + `.gif` (no conversion suffix; duplicates get `-2`, `-3`); e.g. fixture would download as `red-and-transparent.gif`. No byte-size ceiling is applied to conversion outputs. Optional "Share privately" action opens the expiring-link dialog (sign-in gated: "Sign in in a new tab to keep this result here…", recipient email + 24 h–3 month expiry).
6. **Reset / add-more / start-over** — No add-more (single file by design). "Clear selection" empties files/results and returns focus to "Choose ICO". Re-converting after a result replaces the Downloads section.
7. **Errors and limits** — Inline `role="alert"` errors per `imageMessages`; hard caps 1 file, 16 MB in, 4,096 px per side, 12.5 MP, 35 s processing timeout. Output keeps source display width/height; over-limit files are rejected with guidance to shrink via Resize/Compress first (also covered in FAQ #4).
8. **Edge case (assigned pair: ICO multi-size/largest)** — Code-level only, not executed: `readImages()` reads ICO with a one-frame cap and the tool copy states the largest embedded entry is exported as a single still frame; smaller size variants are omitted. The assigned fixture is single-image, so the multi-size path is untested hands-on. GIF-side behaviour: 32-bit alpha in the ICO quantizes to GIF's 1-bit transparency (semi-transparent edge pixels snap to fully clear or fully solid) and colors quantize to ≤256 entries — both documented in limits + FAQs, which steer smooth-alpha/gradient work to PNG or WebP.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload, Convert, result render, Download, Share dialog, and the multi-size ICO path were traced in code/page text but never executed. A hands-on pass in a browser-attached session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **No output controls vs competitor's options promise** — CloudConvert advertises resolution/quality/file-size options; ours offers zero settings (fixed original dimensions, fixed palette quantization). Users wanting a smaller GIF or a resized icon must leave for Resize/Compress/Image-to-PDF companions. If scope stays one-click conversion, this is by design — but it is the largest functional gap vs the competitor.

### P1 (usability)

1. **Transparency flattening is documented but only pre-convert** — a 32-bit ICO with soft alpha edges will come out hard-edged, and the user only learns this from the limits list/FAQ. Consider a post-decode inline note when the source actually contains semi-transparent pixels (e.g. "Source has soft transparency; GIF output will be fully clear or fully solid here").
2. **No batch conversion** — single file per run; icon sets / favicon workflows need repeated runs. Related-tool cross-links exist (ICO→JPG/PNG/WebP), but no multi-file path.
3. **Result filename is fixed-pattern** — always `<stem>.gif` with no rename option; repeated conversions of same-named sources rely on browser dedup naming.

### P2 (polish)

1. **Share dialog sign-in friction** — "Share privately" requires signing in in a new tab and returning; the "Checking sign-in…" state plus manual "Check sign-in" step could confuse. No change proposed beyond verifying the round-trip hands-on.
2. **Marketing copy overstates animation carry-over for this pair** — the GIF output blurb mentions keeping "animation timing when fed animated WebP", which cannot apply to an ICO source. Harmless but slightly confusing on this page; consider hiding the animation clause when the input format is still-only.
3. **Post-result continue actions are links only** — related tools (Crop, Resize, Images to PDF) are linked in marketing sections, not as one-click "take this result into…" actions; results are blob URLs so handoff would need a mechanism.

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose ICO" + "or drag files here" + "ICO (.ico) · 1 file · 16 MB per file". **Do now:** no change.
2. **File selected (pre-convert)** — keep: file chip, enabled "Convert ICO to GIF" submit, limits list visible. **Do now:** no change.
3. **Processing** — keep status announcements + disabled controls. **Do now:** no change.
4. **Result** — keep "Your image is ready to download." + "Download image" (`<stem>.gif`) + conditional "Share privately". **Do now:**
   - Add a "Start over" secondary button beside the Downloads heading that clears results + selection and returns focus to "Choose ICO" (same handler path as "Clear selection").
   - When the decoded source contains semi-transparent pixels (alpha values strictly between 0 and 255 present), show one inline note under the result: "Soft transparency became fully clear or fully solid pixels. For smooth edges, convert to PNG or WebP instead." Plain text, no new controls.
5. **Error states** — keep all current `imageMessages` verbatim. **Do now:** no new messages.
6. **Copy-note fix** — **Do now:** suppress the GIF animation-timing clause in the "Encoding, File Size & GIF Quality" section on still-only input pages (ICO, BMP, JPG, PNG, TIFF, HEIC, SVG, PSD, DNG, CR2, TGA): drop "and keeps animation timing when fed animated WebP" when `from` is not GIF/WebP.

### Copy (original wording — do not copy competitor text)

- Start-over button label: "Start over".
- Transparency note: "Soft transparency became fully clear or fully solid pixels. For smooth edges, convert to PNG or WebP instead."
- No other copy changes.

### Responsive

- ≤640 px: keep existing stacked layout; action button already full-width; verify no horizontal overflow at 360 px with a long ICO filename in the result row (filenames use `overflow-wrap: anywhere`).

### Keyboard / accessibility

- "Start over" must be a real `<button>`, reachable by Tab after the Download link, with focus moved to "Choose ICO" on activation.
- Transparency note is plain text inside the results region (announced via the existing status/live region on render, not a separate alert).
- Status (`role="status"`) and error (`role="alert"`) regions unchanged.

### Edge cases

- Multi-size ICO: output is the single largest embedded image at original display dimensions — add a `tests/fixtures/image-tools/multi-size.ico` fixture (≥2 entries, e.g. 16 + 32 + 48 px) and assert output dimensions equal the largest entry. **Do now:** fixture + assertion only; decode path already caps to one frame.
- Single-image 32-bit ICO (current fixture): output `<stem>.gif`, 1-bit transparency, ≤256 colors.
- Non-ICO file renamed `.ico`: rejected by magic-byte identification with the "could not be read as a supported image" message.
- Over-limit ICO (>16 MB or >4,096 px/side or >12.5 MP): rejected with the dimension-limit message pointing to Resize/Compress.
- Re-convert after result: replaces Downloads (already true); "Start over" clears to empty state.

## Acceptance checklist

- [ ] Upload `red-and-transparent.ico` on `/app/ico-to-gif/`, click Convert, preview/result appears, Download saves `red-and-transparent.gif` that opens as a valid GIF.
- [ ] Multi-size ICO fixture converts to the largest embedded dimensions as a single still frame.
- [ ] Non-ICO-bytes file named `.ico` shows the invalid-image error, no result row.
- [ ] "Start over" clears to the empty state with focus on "Choose ICO".
- [ ] Semi-transparent source shows the new transparency note; fully opaque-or-clear source does not.
- [ ] GIF quality section no longer mentions animation timing on this page.
- [ ] 360 px viewport: no horizontal overflow; touch targets ≥44 px.
- [ ] Keyboard-only full run (choose → convert → download → start over) completes with accurate status announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive screenshots (landing, upload, options, processing, result) could not be captured for either site. Screenshot folder `.scratch/workflow-audits/ico-to-gif/` was created and is empty.
- **Competitor download observed: no.** Landing content fetched live (HTTP 200, guest) and paraphrased above; the upload → options → Convert → Download flow, exact download filename, and any signup/paywall gating are unverified — treat them as blocked, not as requirements.
- **Our download observed: no (hands-on).** Both routes serve HTTP 200; Convert → `<stem>.gif` output, validation messages, and limits are verified in source and extracted page text, but no file was uploaded or downloaded in a live browser.
- **Fixture:** `tests/fixtures/image-tools/red-and-transparent.ico` (4,862 bytes, single 48×48 32-bpp entry) — matches the assigned single-image 32-bit icon description; no generated input needed.
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, walk CloudConvert options + Convert + Download with gating notes, run our Convert + Download + "Start over", capture filename + byte size, exercise a multi-size ICO) from a browser-attached session, save captures to `.scratch/workflow-audits/ico-to-gif/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Gated steps require an account and no account was used, so they were never observed; no browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
