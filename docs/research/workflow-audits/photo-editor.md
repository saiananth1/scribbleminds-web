# Workflow audit — Edit Photo (`photo-editor`)

- **Slug:** `photo-editor`
- **Category:** Image editing (brightness/contrast/saturation + caption)
- **Scribbleminds public route:** `/image-tools/photo-editor/`
- **Scribbleminds app route:** `/app/photo-editor/`
- **Competitor:** CloudConvert — Image Converter (no 1:1 photo-editor page exists)
- **Competitor URL actually used:** https://cloudconvert.com/image-converter (page loads normally; it is a format converter, not a photo editor — there are no brightness/contrast/saturation/caption controls to walk through, so those fixture steps are documented as absent, not as blocked clicks)
- **Secondary reference (brief):** iLoveIMG Photo Editor, https://www.iloveimg.com/photo-editor — positions itself as add-text/stickers/effects/filters editor; used only for pattern notes, no hands-on session (see Blockers)
- **Fixture:** `tests/fixtures/image-tools/scene.png` (120×80 photo-like PNG, verified: PNG image data, 120×80, 8-bit RGB) as primary sample; `tests/fixtures/red-and-transparent.png` for transparency behaviour (alpha-preservation check)
- **Access state:** guest for competitor landing content (no login); Scribbleminds dev server local (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes, fetched 2026-12-10) plus workspace source (`src/tools/image/edit-tools.ts`, `src/tools/image/image-edits.ts`, `src/tools/definitions/photo-editor/definition.ts`). Competitor steps below are from live fetched page content, not a live upload session.

## Competitor workflow, step by step (CloudConvert Image Converter)

How-to sequence as published on the competitor page itself (paraphrased, short labels only). There is **no 1:1 Edit Photo equivalent** on CloudConvert — the page converts between formats; it does not edit tone, color, or captions.

1. **Landing / upload screen** — Hero headed "Image Converter" with a "Select File" button and an "or drop your file here" drop zone, plus "ANY to ANY" format pickers. Pitch line: convert image files online, supporting PNG, JPG, GIF, WEBP, HEIC among others, with options controlling resolution, quality, and file size.
2. **Configure screen** — Format-to-format converter settings (input/output format selection; per-conversion options around resolution, quality, file size). No brightness slider, no contrast slider, no saturation control, no caption/text-overlay field, no crop/rotate-watermark fields exist on this page.
3. **Processing state** — Not observed hands-on (no upload performed; see Blockers). Server-side conversion job pattern is implied by the catalog structure.
4. **Result screen** — Not observed hands-on. Catalog implies per-file download of the converted image.
5. **Download behaviour** — **Not observed.** Filename pattern, format/size prompts, ZIP vs single, Share/Print/Continue actions, and any sign-in, credit, or paywall walls were **not verified** (no file was uploaded or converted; no credentials were used or recorded).
6. **Reset / add-more / start-over** — Not observed hands-on.
7. **Errors and limits** — No explicit free-tier caps, credit costs, or file-size ceilings were captured from the fetched landing content. Treat all quota/paywall behaviour as blocked, not as requirements.

### Secondary pattern note (iLoveIMG Photo Editor, brief)

- iLoveIMG offers a dedicated `/photo-editor` page whose headline promises adding text, stickers, effects, and filters to photos online, behind an upload-then-edit flow ("Select image" / "or drop image here"). Control-level details (exact sliders, filter list, text styling, download flow) were not walked through hands-on in this audit; its relevance is scoping only — it confirms the expected pattern of *upload → visual edit workspace → result download*, which matches our tool's shape more closely than CloudConvert's converter does.

## Control inventory (competitor — CloudConvert image-converter, from fetched page content)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| Select File | button | — | Opens file picker | Formats per catalog (PNG, JPG, GIF, WEBP, HEIC, plus long tail: BMP, ICO, TGA, PSD, RAW variants, etc.) |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Same formats |
| Input format picker ("ANY") | select | ANY | Chooses source format | — |
| Output format picker ("ANY") | select | ANY | Chooses target format | Raster outputs incl. JPG, PNG, WebP, AVIF, GIF, TIFF (per tool-sources map) |
| Converter links (3FR, ARW, AVIF, BMP, …) | links | — | Each opens a dedicated per-format converter | — |
| Brightness control | — | **absent** | n/a — no tone editing on this page | — |
| Contrast control | — | **absent** | n/a | — |
| Saturation control | — | **absent** | n/a | — |
| Caption / text-overlay field | — | **absent** | n/a | — |
| Convert / Download | buttons | — | Not walked through hands-on | Blocked — filename, prompts, paywall unverified |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; workspace behaviour below is traced through `edit-tools.ts` + `image-edits.ts` + `photo-editor/definition.ts` and the fetched SSR markup (not hands-on clicked — no browser attached).

1. **Landing / upload screen (`/image-tools/photo-editor/` and `/app/photo-editor/`)** — Drop zone with "Choose image" button and "or drag files here" hint; formats note "JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA · 1 file · 16 MB per file". Guide text: adjust photo, optionally add text; saturation at 0 makes grayscale. Marketing promises browser-local pixel editing, RGB brightness/contrast/saturation plus optional captions, no sign-up.
2. **Configure / workspace screen (fields, from `edit-tools.ts`)** — Seven controls:
   - Brightness, number, −100…100, default 0
   - Contrast, number, −100…100, default 0
   - Saturation (%), number, 0…200, default 100 (0 = grayscale, 100 = natural, 200 = vivid)
   - Caption text, free text, optional, max 100 chars (blank = color-correction only)
   - Text placement, select Top / Center / Bottom, default Bottom
   - Text color, select White / Black, default White
   - Text size (%), number, 3…40, default 12, measured as % of the shorter image side
   Photo preview (`imagePreview: 'photo'`) is wired for this tool. Limits shown: adjustments and text are applied to a new PNG; first displayed GIF/WebP frame or first TIFF page is used; still PNG/AVIF/HEIC and 8-bit RGB TIFFs expected.
3. **Processing state** — Engine runs locally (`editImage`, `edit: 'photo'` in `image-edits.ts`): brightness/contrast applied together via ImageMagick brightness-contrast on RGB channels only (alpha untouched); saturation via modulate when ≠100%; caption drawn when non-blank via bold sans-serif canvas text with contrasting outline (white-on-black or black-on-white), full opacity, single line centered in a band at top/center/bottom with 4% margin. Whether the preview updates live per keystroke/slider or only after an explicit run action was **not verified hands-on** (see Blockers); definition how-to copy says "then select Edit photo", implying an explicit run button labelled "Edit photo".
4. **Result screen** — Per definition copy: "Inspect the result preview and click Download image to save your new PNG, or share it privately." Output is always PNG at original dimensions/orientation (auto-orientation applied on decode; EXIF camera/GPS tags stripped on export; 8-bit sRGB). Transparency-safe: tone ops target RGB channels, alpha preserved (relevant for `red-and-transparent.png`). Animated inputs collapse to first frame; TIFF uses first page.
5. **Download behaviour** — "Download image" saves a PNG (exact filename pattern not verified hands-on — expected `<stem>`-derived PNG name per app-shell convention; treat as blocked detail). "Share privately" opens the one-to-one share dialog on eligible results ≤10 MB (single verified recipient email, expiring link). No hands-on download was captured, so filename, size, and MIME are source-traced, not observed.
6. **Reset / add-more / start-over** — Single-file tool; no add-more by design. App-shell reset ("Clear selection"-equivalent path + shell reset button) clears files/results; re-running after edits clears stale results per shell convention (not hands-on verified for this tool).
7. **Errors and limits** — Invalid settings (non-integer/out-of-range numbers) throw a `settings` error surfaced as a form error. Hard caps: 1 file, 16 MB in; stills/first-frames only; output bounded (marketing: up to 4,096 px per side, 12.5 MP; background-removal 4 MP cap does not apply here). EXIF orientation applied before editing; GPS/device tags discarded.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload of `scene.png`, slider/text entry, run, preview render, Download, Share dialog, and the `red-and-transparent.png` alpha check were traced in code but never executed. A hands-on pass in a browser-attached session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **Competitor has no 1:1 page — scope is ours to justify, not to match** — CloudConvert's image-converter offers zero tone/caption editing, so there is nothing to parity-check. Do not add format-conversion options to this tool to "match" CloudConvert; the iLoveIMG pattern (upload → visual edit → download) is the closer benchmark. Keep this tool editing-only and keep pointing format-switchers at the conversion pairs.

### P1 (usability)

1. **PNG-only output with no format/quality choice** — every edit exports a lossless PNG at original dimensions, which can be much larger than an input JPG/WebP. Users needing a small upload must discover Compress/convert tools themselves (marketing links cover Crop/Rotate/Watermark/Compress but not PNG→JPG). Consider an output-format hint or deep link near Download ("Need a smaller file? Compress image · PNG to JPG").
2. **First-frame collapse is silent data loss for animated inputs** — GIF/WebP animations and multi-page TIFFs reduce to one frame/page with only a limits-note warning. Confirm the warning is visible in the workspace (not just marketing) before the run, so users don't lose animation unexpectedly.
3. **Caption is single-style only** — bold sans-serif, white/black, top/center/bottom, one size %, max 100 chars, single line with max-width squeeze (`fillText` with maxWidth). Long captions shrink to fit and may become unreadable on the 120×80-scale small images; no wrap, no font/size-per-line, no opacity, no rotation. Acceptable for a caption feature, but the 100-char limit and squeeze behaviour should be preview-visible before download.
4. **No before/after comparison affordance (to verify)** — whether the photo preview shows original vs edited side-by-side or toggle is unknown from SSR markup. If the workspace lacks it, judging −100…+100 brightness/contrast tweaks is guesswork — a compare toggle is the highest-value editing-workspace addition.
5. **Number inputs for −100…100 ranges are coarse without sliders** — if the workspace renders plain number fields with no range-slider pairing, fine-tuning tone on mobile is painful. Verify control rendering hands-on; pair each numeric field with an accessible slider if missing.

### P2 (polish)

1. **Fixed filename pattern, no rename** — downloads presumably use a fixed `<stem>`-derived PNG name; repeated edits of one photo collide via browser dedup naming. Low priority.
2. **No batch, no in-screen crop/rotate** — single file, tone/caption only; framing changes require leaving for Crop/Rotate/Resize. Marketing cross-links exist, so this is acceptable scoping, not a defect.
3. **Caption contrast on mid-tone images** — outline is a fixed 11%-of-font-size contrasting stroke; on noisy mid-gray photos legibility may suffer with no halo-strength control. Only address if users complain.

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts. Do not copy competitor text, artwork, or layout — all wording below is original.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose image" + "or drag files here" + formats note ("JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA · 1 file · 16 MB per file"). **Do now:** no change.
2. **Settings form (file loaded, before run)** — seven controls in this order with these exact labels, types, and defaults:
   - "Brightness" — number + slider pair, −100…100, default 0, hint "0 leaves tones unchanged."
   - "Contrast" — number + slider pair, −100…100, default 0, hint "0 leaves tones unchanged."
   - "Saturation (%)" — number + slider pair, 0…200, default 100, hint "0 is grayscale, 100 is natural, 200 is vivid."
   - "Caption text" — text input, optional, maxlength 100, hint "Leave empty for color correction only."
   - "Text placement" — select Top / Center / Bottom, default Bottom.
   - "Text color" — select White / Black, default White.
   - "Text size (%)" — number, 3…40, default 12, hint "Percent of the shorter image edge."
   **Do now:** if the workspace currently renders numbers without sliders, add `<input type="range">` mirrors sharing the same value, label, and error path (one control, two affordances, single validation: integer within range or "settings" error). Keep validation message text unchanged.
3. **Photo preview** — keep the photo preview above/beside the form. **Do now:** add a "Compare with original" press-and-hold (pointer) / toggle (keyboard, `aria-pressed`) button that swaps the preview to the unedited source while active. Label: "Hold to compare", aria-label "Hold to compare with original photo".
4. **Processing** — run button "Edit photo" applies brightness/contrast (RGB only), saturation, then caption in that order; controls disabled + busy status while running; result preview replaces/updates with "Your image is ready to download." **Do now:** no engine change (order and RGB-only behaviour are correct and transparency-safe). Ensure the busy state announces via the existing status region.
5. **Result** — keep "Download image" (PNG, original dimensions) + conditional "Share privately" (≤10 MB, single verified recipient, expiring link). **Do now:** add one companion line under Downloads: "Need a smaller file? Compress image · PNG to JPG" (plain links to the two app routes). No new output formats in this ticket.
6. **Animated/multi-page warning** — when the decoded input is GIF/WebP with >1 frame or TIFF with >1 page, show a dismissible notice before run: "Only the first frame (or first TIFF page) will be edited. Animation and extra pages are not kept." **Do now:** add the notice; it must appear before the user clicks "Edit photo", not after.
7. **Error states** — keep all current messages verbatim. **Do now:** no message changes; sliders must feed the same integer validation path so out-of-range typing still yields the existing settings error.

### Copy (original wording — do not copy competitor text)

- Brightness hint: "0 leaves tones unchanged."
- Saturation hint: "0 is grayscale, 100 is natural, 200 is vivid."
- Caption hint: "Leave empty for color correction only."
- Compare control: visible label "Hold to compare", aria-label "Hold to compare with original photo".
- First-frame notice: "Only the first frame (or first TIFF page) will be edited. Animation and extra pages are not kept."
- Companion line: "Need a smaller file? Compress image · PNG to JPG".

### Responsive

- ≤640 px: form stacks below preview; sliders remain ≥44 px touch targets; caption text input keeps full width; result Downloads section wraps without horizontal overflow at 360 px.
- Preview image caps at viewport width; caption band math is engine-side (unchanged), so small-screen layout never alters output pixels.

### Keyboard / accessibility

- Every slider mirrors its number field with the same accessible name; arrow keys move sliders by 1, PageUp/PageDown by 10; typed values validate identically.
- "Hold to compare" is a real `<button>` with `aria-pressed`; keyboard focus + Space/Enter toggles the original view, release or second press restores the edit.
- First-frame notice uses `role="status"` (advisory, not `role="alert"`); validation errors keep `role="alert"`.
- All seven controls keep visible labels; status and error live regions unchanged.

### Edge cases

- All three tone values at defaults + blank caption: run is allowed and yields a PNG re-encode of the source (no new warning; re-encode may change bytes but not pixels).
- Saturation 0 + caption: grayscale conversion happens first, caption draws white/black on top (correct order — do not draw then desaturate).
- `red-and-transparent.png`: alpha channel must survive all three tone ops; verify pixel alpha byte-identical before/after with blank caption.
- 120×80 `scene.png` with 100-char caption at 40%: text squeezes via maxWidth — preview must show the squeeze honestly; no truncation, no overflow outside image bounds (margin 4% each side respected).
- 16 MB / 4,096-px / 12.5-MP ceilings: oversize inputs rejected with the existing limits error before decode; no partial preview left behind.
- Re-edit after download: changing any control clears the stale Download (existing shell `afterChange → clearResults` path) and requires a fresh run.
- TIFF multipage / animated GIF/WebP: notice shown; output is a still PNG of frame/page one.

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/scene.png`, set Brightness +40 / Contrast +20 / Saturation 0, run "Edit photo" — preview shows grayscale brightened image, Download saves a PNG at 120×80.
- [ ] Blank caption + defaults run yields a PNG with RGB altered only where expected and alpha intact on `tests/fixtures/red-and-transparent.png` (alpha byte-identical).
- [ ] 100-char caption at Text size 40%, placement Top/Center/Bottom each render inside image bounds with contrasting outline; preview matches download.
- [ ] "Hold to compare" shows the unedited source while active and restores the edit on release/second press, keyboard-operable with `aria-pressed`.
- [ ] Animated GIF / multipage TIFF shows the first-frame notice before run; output is a still PNG of frame/page one.
- [ ] Out-of-range typing (e.g. Brightness 101, Saturation 201) yields the existing settings error; sliders cannot produce out-of-range values.
- [ ] "Share privately" appears for results ≤10 MB and opens the verified-email dialog; Download works without any account.
- [ ] 360 px viewport: no horizontal overflow; slider touch targets ≥44 px.
- [ ] Keyboard-only full run (upload → sliders → caption → run → download) completes with accurate status announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive screenshots (landing, upload, configure, processing, result) could not be captured for either site. Screenshot folder `.scratch/workflow-audits/photo-editor/` was created and is empty.
- **Competitor download observed: no.** CloudConvert's image-converter was fetched as page content only; no file was uploaded, no conversion was run, no download was captured, and no paywall/credit wall was reached. This is inherent to the tool (no 1:1 editor page exists), not just a session limitation — do not treat converter quotas as photo-editor requirements. iLoveIMG `/photo-editor` was fetched as page content only for pattern context; its workspace was not walked through.
- **Our download observed: no (hands-on).** "Edit photo" → Download-image PNG output is verified in source (`image-edits.ts` `case 'photo'`, `encode(image, 'png')`; fields/defaults in `edit-tools.ts`) and both routes serve HTTP 200, but no file was uploaded, edited, or downloaded in a live browser. Run-button label "Edit photo", Download label "Download image", live-vs-explicit preview behaviour, and exact download filename are definition-copy/source-traced and need hands-on confirmation.
- **Fixtures:** `tests/fixtures/image-tools/scene.png` (120×80, 8-bit RGB — small but photo-like; tone shifts will be subtle at this size, use a larger photo for visual QA if available) and `tests/fixtures/red-and-transparent.png` (alpha-preservation check; engine targets `Channels.RGB` so alpha should be untouched).
- **Follow-up to unblock:** re-run the interactive portion (upload `scene.png` to our `/app/photo-editor/`, exercise all seven controls, run, compare preview vs download pixels, repeat with `red-and-transparent.png` + caption, capture Download filename/size, attempt a CloudConvert converter run only if converter parity is ever questioned) from a browser-attached session, save captures to `.scratch/workflow-audits/photo-editor/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
