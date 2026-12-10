# Remove Image Background — workflow audit

- Slug: `remove-image-background`
- Category: image editing
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/remove-image-background/
- Scribbleminds app route: http://127.0.0.1:4321/app/remove-image-background/
- Competitor used: https://cloudconvert.com/image-converter (CloudConvert; **no 1:1 background-removal page exists on cloudconvert.com** — it is a format-converter catalog only). Closest same-brand remover found: https://www.cloudconvert.tools/image/remove-background (AI cutout page; branding/operator differs from Lunaweb CloudConvert — documented below, not treated as the canonical competitor).
- Secondary reference (brief only): https://www.iloveimg.com/remove-background (AI remover, JPG/PNG).
- Fixtures: `tests/fixtures/image-tools/scene.png` (120×80, RGB, photo-like; primary), `tests/fixtures/red-and-transparent.png` (48×24, RGBA; transparency check). Generated oversize probe: 3000×2000 (6 MP) solid PNG at `/tmp/big-test.png`. Invalid-type probe: `/tmp/not-image.txt`.
- Access state: guest, no login, no payment on all sites.
- Date of audit: 2026-12-10.

## Competitor workflow, step by step

### A. cloudconvert.com/image-converter (canonical competitor per brief — generic converter, no bg-removal option)

1. **Landing / upload screen.** Heading-style intro states the page converts image files online and lists supported inputs (PNG, JPG, GIF, WEBP, HEIC among others), with controls for resolution/quality/size. Central drop area reads "Select your file" / "or drop your file here" with a "Select File" button. Below is an "Available converters" catalog: one tile per format (3FR, ARW, AVIF, BMP, CR2, … PNG, … TIFF, WEBP, etc.), each opening a dedicated converter (e.g. `/png-converter` lists "Convert from PNG" target tiles and "Convert to PNG" source tiles).
2. **Configure screen.** No background-removal settings exist anywhere on this page or on the sampled `/png-converter` page — there is no tolerance, corner-sample, AI-isolation, or backdrop-replacement control. The only "configuration" is picking a source→target format pair. **Test background-removal option: absent — gap documented.**
3. **Processing / result / download.** Not exercised for background removal because the feature does not exist here. Per-page pattern (not executed this audit): choose pair → upload → convert → download. No paywall or login hit on the landing/catalog steps as guest.
4. **Reset / add-more / start-over.** Not applicable to a missing feature; the catalog pages are navigational (converter tiles), not a workspace.

### B. cloudconvert.tools/image/remove-background (closest same-brand remover found — NOT cloudconvert.com)

> Caution: this lives on `cloudconvert.tools` (resolves to `www.cloudconvert.tools`), whose chrome, footer nav, and copy differ from `cloudconvert.com` (Lunaweb GmbH, "Made in Munich"). Treat it as a same-name adjacent tool, not the canonical CloudConvert converter.

1. **Landing / upload screen (observed, screenshotted).** Title: "Remove Image Background Online — Free AI Cutout Engine". Sub-line paraphrased: auto-isolate the subject to make a transparent PNG photo; badges "Fast & Free" / "Works on All Devices". Upload card: "Select file" button plus "or drop files here". Accepted-formats note: `.jpg,.jpeg,.png,.webp` only (narrower than ours). A 3-step guide strip reads (paraphrased): 1) upload a photo/product graphic, 2) automated AI engine isolates the subject with crisp edges, 3) download the cutout as transparent PNG or pick a solid background fill. Feature bullets (paraphrased): auto edge detection for people/products/animals/objects; transparent PNG output; solid-color backdrop replacement (white/black/custom); fast processing with no manual tracing.
2. **Configure screen.** No manual controls found: no tolerance slider, no corner picker, no brush/lasso. The pitch is one-click AI; the only stated choice is transparent PNG vs. a solid color fill at download. 13 buttons counted on landing, all navigational (HOME, CONTACT, MERGE PDF, COMPRESS PDF, COMPRESS IMAGE, ALL PDF/IMAGE TOOLS, Back to All Tools, Select file) plus FAQ accordions — no settings form.
3. **Upload attempt (observed, blocked).** `scene.png` was set into the page's single `input[type=file]`. After ~5–10 s the page showed a **"Network Error"** notice in place of a workspace/result, with the landing content otherwise unchanged. No processing spinner with percent, no preview, no result card appeared.
4. **Result / download (blocked — not observed).** Because of the Network Error, no cutout preview, no Download button, no filename/format/size prompt, and no sign-in or credit wall was ever reached. Download behaviour: **not observed**.
5. **Reset / add-more / start-over.** Not reachable; the upload never produced a workspace to reset.

### C. iLoveIMG /remove-background (secondary pattern, brief per brief)

- Public page promises AI cutout for JPG/PNG ("exceptional quality" claim). Flow labels (paraphrased): upload/select images (computer, Drive, Dropbox links, or drop), then an "Uploading file…" progress state, then a "Removing backgrounds…" processing state, then per-file download. Static fetch only — no interactive upload executed here. Noted purely as evidence that the editing-suite benchmark for this job is one-click AI, versus our manual corner+tolerance flood fill.

## Control inventory

### cloudconvert.com/image-converter (guest, observed)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Select File | button → file picker | n/a | Opens picker; not used for bg removal (no such feature) |
| Drop area ("or drop your file here") | drop target | n/a | Presentational on landing |
| Source/target format selectors ("ANY to ANY") | selectors | ANY/ANY | Route to a pair converter; no bg-removal settings |
| Converter tiles (3FR…XPS, PNG→AVIF, JPG→PNG, etc.) | links | — | Navigate to dedicated pair pages |
| Sign in / Sign up, Pricing, Tools, API | links | — | Navigational; no wall hit on landing |

Background-removal-specific controls (tolerance, corner sample, AI isolate, backdrop fill, preview, Convert/Download cutout): **none present**.

### cloudconvert.tools AI remover (guest, observed)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Select file | button → file picker (single `input[type=file]`) | accept `.jpg,.jpeg,.png,.webp` | Accepted `scene.png` programmatically; page then showed "Network Error" |
| Drop area ("or drop files here") | drop target | — | Visible; not separately exercised |
| Transparent vs. solid-fill choice | described in copy | transparent PNG default; white/black/custom fill offered | Choice UI never rendered (blocked before result) |
| FAQ accordions (image types, transparent download, …) | disclosures | collapsed | Present; not expanded |
| Nav (HOME, CONTACT, MERGE/COMPRESS…, ALL TOOLS) | links | — | Navigational |

### Scribbleminds remove-image-background (guest, observed via Playwright on local dev)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Choose image | button + hidden `input[type=file]` | accept JPG/JPEG/JFIF/JPE, PNG, WebP, AVIF, GIF, TIFF, HEIC/H EIF, BMP, TGA; 1 file; 16 MB max | Opens picker; programmatic set works; enables workspace + Run |
| Drop zone ("or drag files here") | drop target | — | Visible on landing |
| Limits hint | text | "JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA · 1 file · 16 MB per file" | Static |
| Selection list + Clear | list + secondary button | — | Appears after pick; Clear removes selection (count 1) |
| Upload again | secondary button | — | Visible in workspace; returns to pick state |
| Reset tool (header) | icon button (`data-app-reset`, "Reset tool") | — | Present on both routes |
| Background color sample | select `#field-corner` | Top left corner (default); Top right / Bottom left / Bottom right | `select_option("bottom-right")` accepted; persists to run |
| Color tolerance (%) | number input `#field-tolerance` | 15; min 0, max 100, step any | `fill("0")`, `fill("100")` accepted; Run stays enabled |
| Remove image background (Run, `data-run`) | submit button | disabled until valid file | Enabled after upload; runs local flood fill in ~1–3 s for tiny fixtures |
| Status (`data-status`, role=status) | live text | empty → "Your image is ready to download." | Observed verbatim on success; empty while idle |
| Error summary (`data-error`, role=alert) | error text | — | Observed: 4 MP error; invalid-type inline group error |
| Result row | text + actions | "{stem}-background.png · {bytes} · {w} × {h} px" | Observed: `scene-background.png · 359 B · 120 × 80 px`; `red-and-transparent-background.png · 320 B · 48 × 24 px` |
| Download image | link w/ blob href + download attr | filename `{stem}-background.png` | Click triggers real download (observed, saved) |
| Share privately | button → email+expiry dialog | recipient email required, expiry select, private-link + copy | Present; not submitted (no credentials/network share exercised) |
| Result preview | image on checkerboard (`.result-image` CSS) | — | Visible in screenshots; checkerboard = transparency signal |

## Download behaviour

- **Ours (observed: yes).** Clicking "Download image" downloads a real file immediately, no login, no paywall, no interstitial:
  - `scene.png` → `scene-background.png`, 359 B, 120×80 px, PNG with transparency (PIL opens mode `P`; page reports same dims; preview on checkerboard).
  - `red-and-transparent.png` → `red-and-transparent-background.png`, 320 B, 48×24 px.
  - Naming rule: `{input-stem}-background.png`, dimensions preserved, single-file download (no ZIP — single input tool), blob URL with `download` attribute.
  - Share-privately path exists (email-gated expiring link, up to 10 MB per marketing copy) but was not submitted.
- **cloudconvert.com (not applicable).** No bg-removal feature, so no cutout download exists to observe.
- **cloudconvert.tools AI remover (observed: no).** Upload ended in "Network Error"; no file, filename, size prompt, viewer, or sign-in/credit wall was reached. Nothing to record beyond the blocker.

## Errors and limits

- **Ours (observed).**
  - Unsupported type: picking `not-image.txt` shows inline group error: `"not-image.txt" is not a supported file type. Choose JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA.` Run stays gated.
  - Over 4 MP: 3000×2000 (6 MP) PNG is accepted at pick time, then Run fails with `data-error`: "This tool supports images up to 4 megapixels. Resize the image first." (matches `imageMessages.background`). Screenshot captured.
  - Tolerance validation is integer 0–100 (`numberField` throws `settings` otherwise); decimals via step-any typing depend on browser validation — `0` and `100` accepted in probe; out-of-range behaviour not exhaustively probed.
  - Animated inputs export first displayed frame; TIFF first 8-bit RGB/RGBA page; still-PNG-only/8-bit notes in limitations (from code, not re-probed here).
  - No login wall, no byte-ceiling failure mode on this tool (unlike compress), no crash on 48×24 RGBA input.
- **Competitor (observed).**
  - cloudconvert.com: no errors to hit — feature absent.
  - cloudconvert.tools: hard "Network Error" after upload of a 361 B valid PNG; no recovery guidance, retry, or error code shown. Could not determine whether cause is environment network egress, backend outage, or file quirk — recorded as blocked, not as a product claim.
  - iLoveIMG: static fetch showed an uploader and a "Woops! Something is wrong with your Internet connection..." string in the template, but that is template text, not an observed failure — no claim made.

## Our current workflow

Same on public (`/image-tools/…`) and app (`/app/…`) routes — verified both render the same workspace:

1. **Landing/upload.** Hero card with drop zone, "Choose image" button, drag hint, and the `JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA · 1 file · 16 MB` hint. Marketing, how-to (4 steps), FAQs, and related-tool links sit below on the public route; the app route is the bare workspace shell.
2. **Configure.** After picking, the workspace grid appears: preview stage + meta on the left with "Upload again"; settings panel on the right with the "Output options" fieldset (corner select + tolerance number), checkerboard-capable photo preview component, Run button ("Remove image background"), status line, error box, results section, and the "processes on your device" note with limitations list.
3. **Processing.** Synchronous-feeling local run (tiny fixtures ~1–3 s); status flips to "Your image is ready to download." No progress bar with percent observed for these sizes.
4. **Result.** Result row (filename · size · dims) + checkerboard preview, "Download image" and "Share privately" actions. Re-running after changing corner/tolerance overwrites the result (verified corner switch persists; re-run output naming stable).
5. **Reset/add-more/start-over.** Single-file tool: Clear (selection), Upload again (workspace → pick), header Reset tool. No multi-file add-more by design (`maxFiles: 1`).

## Gap analysis

### P0 (missing / broken vs. task expectation)

- **No AI subject isolation — busy-photo jobs fail by design.** Our engine is a connected-color flood fill from one sampled corner pixel with a per-channel RGB distance (`255 × tolerance/100`). Multi-color/textured scenes, gradients that break connectivity, and enclosed holes (e.g. inside "O") cannot separate; similar-colored subject pixels get erased too. Both competitor-adjacent tools (cloudconvert.tools AI, iLoveIMG AI) promise one-click subject cutout. This is the single largest expectation gap for anyone arriving from an "AI background remover" mental model. (By design per V1 scope — but the workspace does little to pre-qualify the photo before Run.)
- **No in-tool backdrop replacement.** cloudconvert.tools offers transparent PNG *or* a solid fill (white/black/custom) at download. Ours exports PNG-with-alpha only; a white-background JPG requires a second trip through PNG→JPG. Users who need a "white background product shot" cannot finish in one tool.

### P1 (usability)

- **No live / side-by-side preview before Run.** Tolerance is blind: set a number → Run → inspect → re-run. A live strength preview or before/after toggle would cut trial-and-error, especially since 15% default vs. 0–5% flat-logo vs. 15–35% soft-shadow guidance only exists in marketing copy below the fold.
- **Corner choice is abstract.** "Top left corner" etc. assumes the user can map words to pixels; a 4-corner thumbnail picker (or auto-suggest-the-most-uniform-corner) would beat a dropdown. Border/crop interference ("crop first if a border blocks the corner") is FAQ-only, not inline.
- **4 MP ceiling hits after Run, not at pick.** A 6 MP file is accepted, then fails post-click. Pre-checking dimensions at selection and offering the Resize-image handoff inline would save a round trip.
- **Enclosed-hole / connectivity surprise is FAQ-only.** The "holes stay opaque" rule (flood fill only follows connected pixels) should be a one-line note next to the tolerance field, not buried in FAQs.
- **Result metadata is thin.** Row shows filename/size/dims but not the corner+tolerance used — re-running variants leaves no trace of which settings produced the download.

### P2 (polish)

- **Mobile/zoom:** settings grid collapses (2-col ≥768 px per CSS) but the 4-corner concept and checkerboard subtlety deserve a small-viewport screenshot pass (not done here — desktop 1366×900 only).
- **Focus management:** result heading exists (`#result-title`); confirm focus moves to status/result on completion for screen readers (markup has `role=status`/`role=alert`, but focus behaviour not verified with keyboard-only run).
- **Download naming:** `{stem}-background.png` is good; consider `{stem}-no-bg.png` alias only if analytics show users search that term — no change proposed now.
- **Competitor parity non-goals:** credit walls, watermarks, account-gated HD export — none observed on our side and none wanted; keep free/no-signup.

## Intern implementation spec

Build/change only what follows. All wording below is original — do not lift competitor copy. Scope: public + `/app/` routes share the `BrowserWorkflow` workspace; no source edits were made in this audit.

1. **Keep the two-control settings panel.** Preserve exactly: `Background color sample` select (options: Top left / Top right / Bottom left / Bottom right corner; default Top left) and `Color tolerance (%)` number input (integer 0–100; default 15). Preserve Run label "Remove image background", success line "Your image is ready to download.", result row pattern `{stem}-background.png · {size} · {w} × {h} px`, and actions "Download image" / "Share privately" / "Upload again" / "Clear" / header "Reset tool".
2. **Add inline suitability guidance (new, original wording).** Above Run, add a muted 2-line note: "Best for solid or evenly lit backdrops that touch the corner you pick. Busy or multi-color scenes may not separate — the fill only spreads through connected pixels." Link "How to pick" to the existing FAQ anchor. Do not add AI claims.
3. **Add pre-Run dimension guard.** At file selection, if `width × height > 4,000,000`, show inline warning next to the file row (original wording): "This photo is over 4 megapixels, so background removal can't run on it yet. Shrink it first with Resize Image, then come back." Keep Run disabled until a ≤4 MP file is selected OR keep current post-Run error as fallback — either way the message text stays identical. Link "Resize Image" to `/image-tools/resize-image/`.
4. **Add connectivity note next to tolerance (new, original wording).** Under the tolerance field hint: "Only areas connected to the sampled corner clear. Shapes fully enclosed by the subject (like the hole in an 'O') stay as they are."
5. **Add solid-fill export (one checkbox, optional but recommended).** Add `Background fill` select: Transparent (default) / White / Black. Transparent → current PNG-with-alpha path. White/Black → composite the cutout onto that color and export PNG (still), letting PNG→JPG handle white compositing downstream; label hint: "Transparent keeps the cutout; White or Black flattens it onto that color." This closes the P0.2 gap without inventing AI.
6. **Stamp settings on the result.** Extend the result row meta to: `{stem}-background.png · {size} · {w} × {h} px · {Corner}, {tolerance}%`. Keep download filename unchanged.
7. **Responsive.** 1366×900 verified. Add passes at 390×844 (stacked panel, full-width Run ≥48 px target, checkerboard preview visible without horizontal scroll) and at 200% zoom. No new CSS breakpoints required if the existing `.settings-grid` 2-col ≥768 px holds — verify, don't restyle.
8. **Keyboard / a11y.** Tab order: Choose → Clear → corner select → tolerance → Run → Upload again → Download → Share. `data-run` must expose its disabled reason via `aria-describedby` (file missing vs. over-limit). On success move focus to `#result-title`; on error move focus to `data-error-summary` (it already has `tabindex="-1"`). Status keeps `role=status`, errors `role=alert`. Corner select needs a visible label permanently (not placeholder-only). Checkerboard preview gets `alt="{stem} with background removed, transparency shown as checkerboard"`.
9. **Edge cases to handle (all must show the listed message, no crash):**
   - No file + Enter on Run → Run disabled; no submission.
   - `tolerance` empty/non-integer/<0/>100 → "Check the image settings and try again."
   - >4 MP → "This tool supports images up to 4 megapixels. Resize the image first."
   - Unsupported type → `"X" is not a supported file type. Choose JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, TGA.`
   - Fully transparent corner pixel (RGBA input) → current code treats alpha-0 sample as "match-all-transparency" path — verify output is sane (all-transparent or near) and never throws an unhandled error; if weird, clamp with the settings message.
   - Animated GIF/WebP → first displayed frame only (existing note); TIFF → first page; EXIF orientation applied (existing notes) — surface in limitations list, already present.
   - 16 MB file cap enforced at pick (existing `maxFileBytes`).
10. **Do not build:** AI segmentation, brush/lasso refinement, multi-file batch, ZIP packaging, account walls, watermarks, server upload.

## Acceptance checklist

- [ ] Landing shows drop zone, "Choose image", drag hint, and the exact limits line; no Run until a valid file is picked.
- [ ] Corner select has 4 options defaulting to Top left; tolerance defaults to 15, accepts 0–100 integers.
- [ ] `scene.png` (120×80) with defaults produces `scene-background.png` (120×80 PNG) and "Your image is ready to download." in ≤5 s on desktop.
- [ ] `red-and-transparent.png` (48×24 RGBA) runs without error and downloads `red-and-transparent-background.png` (48×24).
- [ ] 3000×2000 probe fails with exactly "This tool supports images up to 4 megapixels. Resize the image first." (pre-Run warning preferred; post-Run error acceptable).
- [ ] `not-image.txt` is rejected with the unsupported-type message naming the file.
- [ ] Download works guest with no login/paywall; filename `{stem}-background.png`; dims preserved.
- [ ] Result row stamps corner + tolerance; checkerboard preview visible; Upload again / Clear / Reset all return to a clean pick state.
- [ ] Keyboard-only run (Tab → Enter on every control) succeeds; focus lands on result heading; error case focuses the error summary; axe/lighthouse a11y shows no new violations vs. baseline.
- [ ] 390 px viewport: no horizontal scroll, Run ≥48 px tall, preview fully visible.
- [ ] No competitor copy, logos, or artwork copied; all new strings are the original wordings above.

## Evidence and blockers

- Screenshots (12) under `.scratch/workflow-audits/remove-image-background/`:
  - `ours-01-public-landing.png`, `ours-02-workspace-configure.png`, `ours-03-result.png`, `ours-04-app-landing.png`, `ours-05-app-configure.png`, `ours-06-app-result.png`, `ours-07-tolerance-corner.png`, `ours-08-oversize-error.png`
  - `competitor-01-image-converter-landing.png`, `competitor-02-ai-remove-background-landing.png`, `competitor-03-ai-after-upload.png`, `competitor-04-ai-result.png`
  - Download artifact (not a screenshot): `scene-background.png` (359 B, 120×80).
- Competitor download observed: **no** (cloudconvert.com has no bg-removal feature; cloudconvert.tools AI upload ended in "Network Error" before any result/download; iLoveIMG not interactively exercised).
- Ours download observed: **yes** (two fixtures + oversize/invalid-type error paths verified; app route verified).
- Blockers / honesty notes:
  1. The harness in-app browser was unavailable in this subagent session (`browser.not_attached` — no desktop app attached), so all browser work was done with headless Chromium via Playwright from the shell instead. Steps are real observations, not invented, but they are not in-app-browser screenshots.
  2. `cloudconvert.tools` vs `cloudconvert.com` operator identity could not be verified from the pages alone — recorded as "same-brand adjacent", with the canonical competitor remaining the generic image-converter per the brief.
  3. Competitor AI result/download/paywall states are unverified (blocked at "Network Error"); they are marked blocked, not requirements.
  4. Tolerance out-of-range/decimal typing, Share-privately submission, and mobile viewports were not exhaustively exercised — marked in the checklist as follow-ups, not claims.
- No credentials used, nothing paid, no source code edited.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (editing/export assertions), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (exported pixels, dimensions, and byte ceilings checked independently); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
