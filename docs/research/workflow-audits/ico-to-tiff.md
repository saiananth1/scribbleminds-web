# Workflow audit: ico-to-tiff (Convert ICO to TIFF)

- Slug: `ico-to-tiff`
- Category: image conversion pair (ICO input, TIFF output)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/ico-to-tiff/
- Scribbleminds app route: http://127.0.0.1:4321/app/ico-to-tiff/
- Competitor: CloudConvert, actual URL used: https://cloudconvert.com/ico-to-tiff (live, no redirect)
- Fixture: `tests/fixtures/image-tools/red-and-transparent.ico` (single-image 32-bit ICO container, 48x24 px, left half red / right half transparent, 4,862 bytes)
- Access state: guest on both sites (no login, no payment on either side)
- Date of audit: 2026-12-10

## Competitor workflow, step by step (CloudConvert)

Landing / upload screen (observed via screenshot `competitor-landing.png` plus page fetch):

1. Page header with nav (Tools, API, Pricing, Sign in, Sign up), title "ICO to TIFF Converter", and a format-pair selector showing an "ICO" card, a swap control, and a "TIFF" card (both cards have dropdown chevrons, so the pair can be changed in place).
2. Intro line paraphrased: the service converts image files online (PNG, JPG, GIF, WebP, HEIC named as examples) and offers options to control resolution, quality, and file size.
3. Central upload card: heading "Select your file to convert", subtext "or drop your file here", and a "Select File" button with a dropdown chevron (chevron implies alternate source choices such as URL/cloud, but these were not opened).
4. Below the upload card, two format info cards: an ICO card (icon format used for Windows icons and favicons; notes 24-bit color support) and a TIFF card (container for graphic files; notes lossy and lossless compression options and layer support). Each links to its format hub ("ICO Converter", "TIFF Converter").
5. Footer with Company / Resources / Legal / Contact link groups.

Configure screen: NOT verified. The intro copy promises conversion options (resolution, quality, file size), but option controls only appear after a file is added, which was not exercised in this audit.

Processing state: NOT verified (no file uploaded to the competitor).

Result screen: NOT verified (no conversion run on the competitor).

Download behaviour: NOT observed. No competitor download was performed, so filename, format, size prompts, ZIP vs single, and Share/Print/Continue actions are all unverified. No paywall or login wall was encountered because the interactive flow was not attempted (see Blockers).

Reset / add-more / start-over: NOT verified on the competitor.

Error and limit behaviour: NOT verified on the competitor. No invalid-file, oversize, or quota case was exercised; no quota/pricing claims are recorded here (page footer links to Pricing, contents not reviewed).

## Control inventory

### Competitor (from landing screen only; post-upload controls unverified)

| Control | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| ICO format card | selector with dropdown | fixed to ICO | presumably changes input format | not clicked |
| TIFF format card | selector with dropdown | fixed to TIFF | presumably changes output format | not clicked |
| Swap control between cards | button | n/a | presumably swaps input/output | not clicked |
| "Select File" | button with dropdown chevron | n/a | opens file picker; chevron suggests more sources | not clicked |
| Drop zone ("or drop your file here") | drag-drop target | n/a | accepts dropped file | not exercised |
| "ICO Converter" / "TIFF Converter" links | links | n/a | go to format hubs | not followed |
| Sign in / Sign up | links | n/a | guest state kept; not used | n/a |

### Ours, public page + app page (fully exercised via Playwright)

| Control | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| "Choose ICO" / file input | file button (`input[type=file]`) | accept `.ico`, 1 file, 16 MB max | opens workspace on selection | rejects non-ICO bytes with "This file could not be read as a supported image…" |
| Drag-drop onto workspace | drop target ("or drag files here") | same accept/limits | same as file input | same message on invalid content |
| "Convert ICO to TIFF" | action button | enabled after valid file | runs local WASM conversion, shows result card | disabled/empty state before upload |
| Zoom controls (-, 100%, +, Fit) | preview toolbar buttons | 100% | rescale preview only | no effect on output |
| "Download image" | result link/button | filename `<base>.tiff` | downloads converted TIFF | verified `red-and-transparent.tiff`, 342 B, 48x24 px |
| "Upload again" | reset button | n/a | clears result, returns to empty workspace | verified present post-conversion |
| Left rail (Compress/Convert/Organize/Edit/Sign/More, Documents, Account) | nav | Convert active | navigates within `/app/` | app shell only |
| "Share this result" / Share privately | optional sharing action | recipient-email-gated | uploads output to host a link (opt-in) | not exercised with an email |
| Limit/format notes list | static text | n/a | documents ICO/TIFF behaviour and caps | copy only |

## Our current workflow (verified end to end with Playwright)

1. Landing (public and app share the same workspace): title "Convert ICO to TIFF", "Choose ICO / or drag files here", accept note "ICO (.ico) · 1 file · 16 MB per file", plus benefit bullets and how-to/FAQ sections on the public page.
2. Upload: fixture selected via file input (also verified pattern via `setInputFiles` in the shared spec). Preview renders the 48x24 image with zoom controls and shows `red-and-transparent.ico (4.7 KB)` plus "Upload again".
3. Configure: no options exist. Behavioural notes are shown instead ("Reads the largest embedded image of a Windows icon…", "TIFF keeps transparency in a single losslessly compressed page", 4,096 px / 12.5 MP caps, 8-bit sRGB + metadata stripped).
4. Processing: local worker run (brief; "This tool processes files on your device"). No upload occurs.
5. Result: "Your image is ready to download." + "Your result" card showing `red-and-transparent.tiff · 342 B · 48 × 24 px` and a "Download image" control. Verified output via sharp in the repo spec: TIFF format, 48x24, red pixel dominant on the left, alpha 0 on the right.
6. Reset: "Upload again" clears the result (button visible in `ours-result.png`).

## Gap analysis

### P0 (missing / broken)

- **P0-1 — Multi-size ICO exports the first directory entry, not the largest.** Verified: a synthetic 3-entry ICO (16/32/48 px stored ascending, `/tmp/multi.ico`, generated for this audit) converted to a **16x16** TIFF (`META: tiff 16 16` logged by Playwright; download `multi.tiff`). The engine reads with `frameCount: 1` (`image-codecs.ts` → `readImages`), i.e. frame 0 = first ICO directory entry. The on-page note "Reads the largest embedded image" is therefore wrong for ascending-order icon files (common for favicons: 16, 32, 48). Files that store the largest entry first are unaffected in practice, which is likely why the existing single-image fixture test passes.

### P1 (usability)

- **P1-1 — No conversion settings.** Competitor landing copy promises options for resolution, quality, and file size; ours has zero controls (fixed Zip-compressed 8-bit sRGB TIFF at source dimensions). Users wanting a smaller TIFF, a different compression, or DPI metadata have no recourse in-tool. (Competitor option specifics unverified — do not spec them from this audit.)
- **P1-2 — Misleading "largest" copy (companion to P0-1).** Until P0-1 is fixed, the notes, how-to step ("The largest embedded icon image is used"), and FAQ answer about which size is used must say "first embedded image" or similar.

### P2 (polish)

- **P2-1 — No per-size visibility.** For multi-image ICOs, the UI never says how many entries the file had or which dimensions were exported. Showing "entry 1 of N · exported 16x16" in the result meta would pre-empt confusion.
- **P2-2 — Result meta omits compression note.** Result card shows name/size/dimensions; adding "Zip, single page" would match the marketing claim and reassure print/archival users.
- **P2-3 — Competitor parity unknowns.** Competitor configure/result/download/error/limit behaviour is entirely unverified (see Blockers); any parity claims beyond the landing screen need a follow-up interactive audit.

## Intern implementation spec

Build/change exactly the following; no other behaviour changes.

1. **Pick largest ICO entry (fix P0-1).** In the image pipeline, when `from === 'ico'`, read all directory entries (do not cap `frameCount` to 1 for ICO), select the entry with the greatest pixel area (tie-break: greatest width, then first), and encode only that entry as the single TIFF page. Keep `identify()`-based format gating unchanged.
   - Suggested original wording for the notes list (replace existing ICO note): "Reads every image inside a Windows icon and exports the largest one as a single still frame."
   - Suggested how-to step 2 replacement: "Check the exported size in the result card — the largest icon image is used."
   - Suggested FAQ answer (which size is used): "The largest image wins. If your icon holds 16, 32, and 48 px versions, the download is 48 px across."
2. **Copy corrections (P1-2, same change set):** update `inputNotes.ico` in `src/tools/image/image-tool.ts`, the conversion-marketing copy for `ico-to-*`, and the public-page FAQ/how-to answers so nothing claims "largest" until (1) ships — or ship together.
3. **Result meta line (P2-1/P2-2, small):** extend the result meta to `name · size · WxH · entry i of N` for ICO sources (omit the entry part for single-image files) and keep the TIFF page note. No new controls.
4. **No new settings controls.** Do not add quality/resize/compression options in this change; P1-1 is documented demand, not a build instruction (competitor option set unverified).
5. **Responsive/keyboard/accessibility:** no layout change beyond a slightly longer meta line — it must wrap cleanly at 360 px width; keep the Download control a real link with an accessible name (`Download image <filename>` pattern already used). No new focus targets.
6. **Edge cases to handle:**
   - Single-image ICO (current fixture): byte-identical behaviour to today; existing spec `ico to tiff downloads the expected format, dimensions and color` must keep passing.
   - Ascending multi-size ICO (16/32/48): output must be 48x48.
   - Descending multi-size ICO (48/32/16): output must be 48x48 (guards against a "just take last" regression).
   - ICO whose entries exceed 4,096 px / 12.5 MP: still rejected with the dimensions message, evaluated against the *selected largest* entry.
   - Corrupt ICO / renamed non-image: unchanged invalid-file message.

## Acceptance checklist

- [ ] Uploading `/tmp`-style 16/32/48 ascending ICO yields a 48x48 TIFF; result meta names the exported size.
- [ ] Uploading a descending 48/32/16 ICO also yields 48x48.
- [ ] `npx playwright test tests/image-tools.spec.ts -g "ico to tiff"` passes (both projects).
- [ ] On-page copy (workspace note, how-to, FAQ) consistently describes largest-entry behaviour; no remaining "largest" claim if the fix is deferred.
- [ ] Invalid file still shows the invalid-image alert; oversize entry still shows the dimensions alert.
- [ ] Download filename remains `<base>.tiff`; output still verifies as TIFF via `identify` (Zip-compressed single page, alpha preserved).
- [ ] No new network requests during conversion (local-only preserved).

## Evidence and blockers

- Screenshots (all under `.scratch/workflow-audits/ico-to-tiff/`):
  - `competitor-landing.png` — CloudConvert ICO→TIFF landing (header, pair selector, upload card, format cards, footer).
  - `ours-public-landing.png` — Scribbleminds public tool landing.
  - `ours-app-landing.png` — Scribbleminds `/app/` landing.
  - `ours-uploaded.png` — post-upload state (preview + zoom toolbar).
  - `ours-result.png` — result card (`red-and-transparent.tiff · 342 B · 48 × 24 px`, "Your image is ready to download.", Download + Upload again).
- Download observations: ours downloaded and verified (TIFF, 48x24, alpha intact; multi-size edge case downloaded as 16x16, proving P0-1). Competitor download NOT observed.
- Playwright runs: `tests/image-tools.spec.ts -g "ico to tiff"` → 2 passed (desktop-chromium, mobile-webkit); ad-hoc multi-size edge spec → confirmed 16x16 output (spec removed after run; generator: PIL-saved 16/32/48 PNG-compressed ICO).
- Blockers / not verified: (a) no in-app browser session was attached, so interactive inspection used Playwright over the local dev server instead; (b) no file was uploaded to CloudConvert and no guest conversion was run there — competitor configure/processing/result/download/error/limit behaviour is unverified, and no wall (login/paywall/quota) was encountered or tested; (c) competitor option specifics (resolution/quality/size controls) are known only from its landing copy, not from interaction; (d) Share-privately email flow on ours not exercised.
- No source files were edited. Temporary specs (`tests/edge-ico-tmp.spec.ts`, `tests/shot-ico-tmp.spec.ts`) were created for verification/screenshots and removed afterwards.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
