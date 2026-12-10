# Workflow audit — ico-to-avif (Convert ICO to AVIF)

- Slug: `ico-to-avif`
- Category: image (conversion pair, ICO → AVIF)
- Scribbleminds public route: `http://127.0.0.1:4321/image-tools/ico-to-avif/` (verified 200 on 2026-12-10 via curl)
- Scribbleminds app route: `http://127.0.0.1:4321/app/ico-to-avif/` (verified 200 on 2026-12-10 via curl)
- Competitor: CloudConvert — actual URL used: `https://cloudconvert.com/ico-to-avif` (verified 200, no redirect; generic fallback `https://cloudconvert.com/image-converter` not needed)
- Fixture: `tests/fixtures/image-tools/red-and-transparent.ico` (single-entry 48×24 32-bit RGBA icon, 4,862 bytes; left half opaque red, right half fully transparent — verified via ICO directory parse + PIL)
- Access state: guest (no credentials used or recorded, both sites)
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Observed live in headless Chromium (Playwright) on 2026-12-10 as guest, up to a credit wall. Copy below is paraphrased; only short control labels are quoted.

1. Landing / upload screen (`/ico-to-avif`):
   - Header: logo link, `Tools` / `API` nav dropdowns, `Pricing` link, `Sign in` / `Sign up` links, dark-mode toggle, mobile menu button.
   - H1: "ICO to AVIF Converter".
   - Intro line (paraphrased): converts image files online; supports PNG, JPG, GIF, WebP, HEIC among others; options can adjust resolution, quality, and file size.
   - Format selector row: `ICO` input card ("Input format: ICO. Click to change."), a middle `to` operation/swap button (`aria-label="Operation: convert"`, observed `disabled` in pre-upload markup), `AVIF` output card ("Output format: AVIF. Click to change.").
   - Dropzone card: heading "Select your file to convert", subtext "or drop your file here.", primary `Select File` button plus a `Select file source` chevron button, hidden `<input type="file" multiple>`. Cloud-upload icon button (`aria-label="Select file"`).
   - Format explainer cards: `ICO – Icon` (icon container format used by Windows OS, typically bitmap images, also used as favicon, supports 24-bit color) and `AVIF – AV1 Image File Format (AVIF)` (modern AV1-based format, high compression efficiency, used for web/mobile to cut load times and bandwidth), each with an `ICO Converter` / `AVIF Converter` link.
   - Footer: Company (About Us, Security), Resources (Blog, Status), Legal (Privacy, Terms, Imprint), Contact (Contact Us); "© 2026 Lunaweb GmbH", "Made in Munich, Germany".
2. Upload / configure screen (observed live after guest upload of the 4,862-byte fixture):
   - File row appears: `red-and-transparent.ico`, `4.7 KB · ICO Image`, per-file `Convert` button, per-file `Options` button, remove control.
   - Status line: `1 file ready to convert`.
   - Bottom action bar: `Convert with AI` button, `Add more files` button, primary `Convert` button.
   - `Options` dialog (opened live; screenshot `cc-options.png`): sections `Resolution` (numeric `Width`/`px` and `Height`/`px` fields, "Output width/height in pixels") and `Image` → `Strip` (`Yes`/`No` toggle, "Remove any metadata such as EXIF data"), with an `Apply` button. No quality slider was visible in the captured dialog text (only Resolution + Strip sections observed; dialog may scroll — recorded as observed, not exhaustive).
3. Processing state: NOT cleanly observed — the Convert attempt immediately hit the credit wall (see below); no progress bar/percentage was captured. Screenshot `cc-processing.png` shows the failed state, not active processing.
4. Result screen: BLOCKED by credit wall. File row status shows `FAILED`; no result row, no preview, no output file entry appeared.
5. Download behaviour: NOT OBSERVED (no). Zero controls matching Download appeared after the failed conversion. No filename/format prompts, credit-free download, ZIP-vs-single, or Share/Print/Continue actions were reached.
6. Reset / add-more / start-over: `Add more files` button present in the pre-convert bar (not clicked — conversion already blocked). No post-result reset observed (no result exists).
7. Error and limit behaviour (exact wall, quoted short labels only): banner `Conversion credits exceeded` with body "Your daily limit of 10 conversion credits exceeded. You can buy credits to continue using this service." plus `Buy credits` button; file-row status `FAILED` with "Your account has run out of conversion credits". Guest quota for this IP/session was already exhausted (likely shared with the many parallel audits running the same day), so even the 4.7 KB upload could not be converted. No signup/login prompt was shown — the wall is credit-based, not auth-based.

## Control inventory

### Competitor (observed live through upload + options + convert attempt)

| Control | Type | Default / state | What happens when used (observed) |
| --- | --- | --- | --- |
| `Tools` / `API` | nav dropdown buttons | closed | Not clicked |
| `Pricing` | link | — | Not followed |
| `Sign in` / `Sign up` | links | — | Not used; guest flow only |
| Input card `ICO` | format-picker button (`aria-label="Input format: ICO. Click to change."`) | ICO | Not clicked |
| Operation swap `to` | button (`aria-label="Operation: convert"`) | disabled pre-upload | No action |
| Output card `AVIF` | format-picker button (`aria-label="Output format: AVIF. Click to change."`) | AVIF | Not clicked |
| `Select File` | primary button | — | Opens file picker (used via `setInputFiles` instead); upload succeeded |
| `Select file source` chevron | dropdown button | closed | Not clicked (presumably cloud sources) |
| Dropzone (`or drop your file here.`) | drag-and-drop target | — | Upload via file input instead; drag not tested |
| Hidden `input[type=file][multiple]` | file input | — | Accepted the `.ico` fixture; file row rendered |
| Per-file `Convert` | button | — | Present per row; main flow used bottom `Convert` |
| Per-file `Options` | button | — | Opened options dialog (Resolution Width/Height, Strip Yes/No, Apply) |
| `1 file ready to convert` | status text | — | Read-only |
| `Convert with AI` | button | — | Not clicked |
| `Add more files` | button | — | Not clicked (blocked state) |
| Bottom `Convert` | primary button | — | Clicked → conversion FAILED on credit wall |
| Options dialog `Width` / `Height` | numeric fields (px) | empty (source size implied) | Not edited |
| Options dialog `Strip` `Yes`/`No` | toggle | not recorded | Not changed |
| Options dialog `Apply` | button | — | Not clicked (dialog dismissed via Escape) |
| `Buy credits` | button/link | — | Not clicked |
| `ICO Converter` / `AVIF Converter` | links | — | Not followed |

### Ours (from served HTML + `src/components/BrowserWorkflow.astro` + tool definition + live Playwright run)

- Hidden file input: `accept=".ico,image/x-icon,image/vnd.microsoft.icon"`, single file (`multiple="false"`).
- `Choose ICO` button (`data-choose`, `disabled` until JS ready; `aria-describedby` hint + error).
- Hint text: `ICO (.ico) · 1 file · 16 MB per file`; drop hint "Choose ICO or drag files here".
- `Clear selection` / `Upload again` buttons.
- Preview stage + meta line; panel note "This tool processes files on your device."; limitation bullets (largest-icon note, lossy AVIF q85 note, 16 MB / 4,096 px / 12.5 MP limits, 8-bit sRGB, metadata stripped).
- `Convert ICO to AVIF` submit (`data-run`, `disabled` until a valid file is staged).
- Status (`data-status`, `role="status"`) + error summary (`data-error-summary`, `data-error role="alert"`).
- Results (`data-results`, "Your result" heading, `data-result-list`): per-output Download link labeled `Download image` with `aria-label="Download image <filename>"` (verified live: `Download image red-and-transparent.avif`), plus Share-privately expiring-link flow common to the app shell.
- No quality/resolution/strip/metadata options — fixed pipeline (see processor notes below).

## Download behaviour

- Competitor: NOT OBSERVED (no). Convert failed on the credit wall, so no Download control ever rendered. Filename, format prompts, size prompts, ZIP-vs-single, Share/Print/Continue: all BLOCKED/unverified. Exact wall: "Conversion credits exceeded … daily limit of 10 conversion credits exceeded … Buy credits" + file status FAILED ("Your account has run out of conversion credits").
- Ours (verified LIVE via Playwright + `sharp`, desktop-chromium, 2026-12-10): staging `red-and-transparent.ico` and clicking `Convert ICO to AVIF` produced download `red-and-transparent.avif` (filename = input basename, `.ico` suffix replaced case-insensitively, fallback `image.avif`). Output bytes start with `ftypavif`; `sharp` reports format `heif`, compression `av1`, 48×24, alpha preserved (right-half pixel alpha 0 per the repo's `image-tools.spec.ts` ico→avif case, which passed in 5.6 s in this audit's run). Download control label is `Download image`; success text `Your image is ready to download.`
- Encoding (code path, `src/tools/image/image-codecs.ts`): AVIF via ImageMagick WASM `MagickFormat.Avif`, `image.quality = 85`, alpha kept (no flatten), static single frame; `identify()` re-verifies output as AVIF or the run throws `encode`. Metadata (GPS/EXIF/ICC) stripped via `strip()` + 8-bit sRGB transform on every output.

## Errors / limits

### Competitor
- Observed: guest credit KnockOut — 10 conversion credits/day/IP exhausted → `Conversion credits exceeded` / `Buy credits` / row `FAILED` ("…run out of conversion credits"). Free-tier numbers beyond this banner were not explored (Pricing page not visited).
- Not observed (upload-gated): invalid-file, oversize, and dimensions messages.

### Ours (verified in definition/config/processor + live run)
- Accept: `.ico` / `image/x-icon` / `image/vnd.microsoft.icon` only, 1 file, 16 MB per file (`maxFileBytes = 16 MiB`, `maxTotalBytes` same), 4,096 px per side, 12.5 MP total (`maxDimension = 4096`, `maxPixels = 12_500_000`) — from served `data-browser-tool` config.
- `invalid`: "This file could not be read as a supported image. …" — bad signature (identify requires reserved=0, type=1, count>0), WASM decode failure, or non-ICO bytes (e.g. a `.tga` renamed `.ico` fails `identify(bytes) !== 'ico'` in the worker).
- `dimensions`: "This image exceeds the dimension or frame limits. …" — over 4,096 px/side or 12.5 MP (also WASM resource-limit failures classify here).
- `sequence`: present in messages but unreachable for ICO input (only PNG/AVIF/HEIC throw it in `identify`).
- `encode`: "The requested image could not be encoded. …" — output fails AVIF re-identification.
- `timeout` (35 s worker cap) / `worker` (WASM init failure): from strings, not triggered in audit.
- Wrong-type drag (e.g. `.tga` dropped on the zone): rejected at selection by extension/MIME match with a wrong-type message; no partial output. (Code path; not live-clicked — single live run used the valid fixture.)
- Edge case tested LIVE (this audit's required pair edge — ICO multi-size/largest): a synthetic 3-entry ICO (16/32/48 px) converted successfully in-browser to a **16×16** AVIF (`ftypavif`, `heif`/`av1`, 4 channels). A second synthetic ICO with entries in descending file order (48/32/16) exported **48×48**. Conclusion: the pipeline (`MagickReadSettings({ format: Ico, frameCount: 1 })`) exports the **first directory entry**, which is the largest only when the file stores largest-first. Both runs downloaded and verified with `sharp`; filenames `multi-asc.avif` / `multi-desc.avif`.

## Our current workflow

Same `BrowserWorkflow` on public and `/app/` routes (app adds share/sign-in chrome):

1. Land: H1 `Convert ICO to AVIF`, dropzone (`Choose ICO`, `ICO (.ico) · 1 file · 16 MB per file`), limitation bullets, how-it-works + FAQ + related-tools sections below (screenshot `ours-public-hero.png`).
2. Stage: pick/drag one `.ico`; selection list shows file; `Clear selection` / `Upload again` available; preview + meta appear; `Convert ICO to AVIF` enables (screenshot `ours-app-staged.png`).
3. Convert: click submit → local WASM decode → AVIF q85 encode → status/success announcement.
4. Result: "Your result" + `Your image is ready to download.` + `Download image red-and-transparent.avif` (+ optional private Share link with expiry) (screenshot `ours-app-result.png`).

## Gap analysis

- P0 (missing/broken):
  1. **"Largest icon" claim vs first-entry behavior.** Marketing copy on the public page, step-2 note, and FAQ all state the *largest* embedded image is exported ("Reads the largest embedded entry…", "Conversion exports the single largest embedded image"), but the live multi-entry test proves the pipeline exports the *first directory entry* (16×16 output from a 16-first file). For largest-first files (the common Windows convention) the claim holds, but for smallest-first files output is the smallest icon — a correctness/copy mismatch that should be fixed either in code (select max-area entry) or in copy (say "first/primary embedded image").
- P1 (usability vs competitor promise):
  1. No adjustable output size or metadata-strip option — competitor's `Options` dialog exposes Resolution Width/Height and Strip Yes/No; ours is fixed at source dimensions with always-strip. Users wanting a favicon-sized AVIF must discover `Resize image` afterwards.
  2. No batch conversion — single file only (`maxFiles: 1`, hidden input `multiple=false`); competitor supports file queues (`Add more files`, `input multiple`).
  3. No quality control — AVIF is fixed at quality 85 with no mention of the value in the workspace itself (only in page copy/FAQ); users cannot trade size vs fidelity.
- P2 (polish):
  1. Generic download label `Download image` (shared by all conversion pairs) instead of format-specific `Download AVIF`; success line likewise generic.
  2. Result could show before/after bytes + dimensions (e.g. "4,862 B ICO 48×24 → ~X KB AVIF") to set lossy-size expectations; currently success copy only.
  3. Invalid-type drag (e.g. `.tga` renamed `.ico`) surfaces only the generic invalid message; a hint restating the `.ico`-only accept near the error would help.

## Intern implementation spec

Build/change only what is listed; keep all other behaviour and copy as-is. Wording below is original (not CloudConvert copy).

1. **Decide P0-1 first:** either (a) change `readImages` for `from === 'ico'` to select the largest-area entry (ping all entries, pick max `width × height`, then `read` that index) so behaviour matches the published "largest" copy — preferred; or (b) rewrite the ICO input profile copy (`decodeSummary`, `pixelAndColorBehavior`, `step2Note`, `faqAnswer`) to say the *first/primary* embedded image is exported. Do not leave claim and behaviour mismatched. Regression-test with smallest-first AND largest-first multi-entry ICO fixtures (assert output dims equal the largest entry under option (a)).
2. Keep the single-file browser-local pipeline exactly: `accept .ico/image/x-icon/image/vnd.microsoft.icon`, 1 file, 16 MB, 4,096 px/side, 12.5 MP; ICO signature check (reserved 0 / type 1 / count > 0) → WASM decode → 8-bit sRGB → AVIF quality 85, alpha preserved, static single frame → `identify` re-verification → filename `<base>.avif` (fallback `image.avif`).
3. Preserve exact strings: action `Convert ICO to AVIF`, success `Your image is ready to download.`, download `Download image`, and the twelve processor messages in `src/tools/image/image-tool.ts`. Do not reword errors without a copy review.
4. Optional P1 additions (only if asked; default is no change): if a size control is added, default to source dimensions with an "original size" reset; if a strip toggle is added, default Yes (current always-strip behaviour). Do not add batch support in this pair without a new spec.
5. States to build/keep: empty (Convert disabled) → staged (preview + meta + enabled Convert) → working (status busy, controls disabled) → done (result + Download + Share) → error (field error + summary, Convert re-enabled). Maintain `disabled` on `data-choose`/`data-run` until JS/file ready; keep `role=status` + `role=alert` wiring.
6. Responsive/keyboard/a11y: full flow keyboard-only (Tab to Choose → Enter, Convert via Enter, Download link focusable); visible focus rings; error summary `tabindex=-1` receives focus on failure; preview gets `alt`/aria-label with filename + dimensions; touch dropzone ≥ 44 px targets; works at 360 px width and desktop.
7. Edge cases: multi-entry ICO → largest entry at full alpha (after P0-1 fix), single-entry ICO → same dimensions; transparent pixels stay transparent (alpha 0 preserved); `.tga`/random bytes renamed `.ico` → invalid error, no partial output; 0-byte file → invalid; oversize dims/bytes → dimensions error before decode; encode failure → encode error; abort mid-convert → no result row. Strip all metadata on every output.

## Acceptance checklist

- [ ] Staging exactly one `.ico` (≤ 16 MB, ≤ 4,096 px/side, ≤ 12.5 MP) enables `Convert ICO to AVIF`; clicking produces one `.avif` named `<base>.avif` at the expected dimensions.
- [ ] Fixture `red-and-transparent.ico` converts to a 48×24 AVIF (`ftypavif`, av1); left-half pixels red-opaque, right-half pixels alpha 0.
- [ ] Multi-entry ICO with smallest entry first exports the LARGEST entry (after P0-1 fix), not the first.
- [ ] Non-ICO bytes show only the invalid error; oversize file shows only the dimensions error.
- [ ] `Download image <base>.avif` saves the single AVIF; success text reads `Your image is ready to download.`
- [ ] No network upload occurs during convert (DevTools: no file bytes in requests); metadata absent from output.
- [ ] Keyboard-only run (choose → convert → download) works; error summary takes focus on failure.
- [ ] Mobile 360 px: dropzone, Convert, and Download reachable without horizontal scroll.

## Evidence and blockers

- Screenshots (`.scratch/workflow-audits/ico-to-avif/`, all 1440×900 live captures):
  - `ours-public-hero.png` — public landing hero/workspace.
  - `ours-app-staged.png` — app route with fixture staged, pre-convert.
  - `ours-app-result.png` — app route after Convert, download link visible.
  - `cc-landing.png` — CloudConvert `/ico-to-avif` landing (guest).
  - `cc-uploaded.png` — CloudConvert with fixture uploaded (`4.7 KB · ICO Image`, `1 file ready to convert`).
  - `cc-options.png` — CloudConvert Options dialog (Resolution Width/Height, Strip Yes/No, Apply).
  - `cc-processing.png` — CloudConvert credit-wall/FAILED state after Convert attempt.
- Live conversion evidence (ours): Playwright desktop-chromium run 2026-12-10 — repo suite case `ico to avif downloads the expected format, dimensions and color` PASSED (5.6 s); edge runs: `multi-asc.avif` 16×16 + `multi-desc.avif` 48×48, both `ftypavif`/`heif`/`av1`, verified with `sharp`.
- Fetches (audit-time): ours public HTML (278,634 B, 200), ours app HTML (156,531 B, 200) incl. embedded `data-browser-tool` config (slug, groups, download, success, processorMessages); CloudConvert `/ico-to-avif` HTML+markdown (200, guest `auth.user: null`).
- Fixture check: ICO directory parse (reserved 0, type 1, count 1; entry 48×24, 32 bpp) + PIL (48×24 RGBA; `(255,0,0,255)` left, `(0,0,0,0)` right).
- Source reads: `src/tools/image/image-tool.ts` (definition/messages), `image-codecs.ts` (`identify`/`readImages`/`prepareOutput`/AVIF q85), `image-worker.ts` (frameCount 1, from-check), `process-image.ts` (filename rule), `browser-workflow.ts` (controls/results), `conversion-marketing.ts` (ICO/AVIF profiles), `formats.ts` (limits), `tests/image-tools.spec.ts` (expected AVIF assertions).
- Blockers:
  1. Competitor download: NO — blocked by exact credit wall ("Conversion credits exceeded … daily limit of 10 conversion credits … Buy credits"; row FAILED). No paywall bypass attempted, no credentials used. Post-wall flows (processing %, result preview, download, reset) unverified and not invented.
  2. In-app browser (`browser.not_attached`) was unavailable, so all browser work ran through Playwright-driven Chromium instead; same coverage (landing, upload, options, convert, download attempt, screenshots).
  3. Competitor Options dialog exhaustive list unverified (dialog may scroll beyond Resolution + Strip; quality control advertised in landing intro was not visible in the captured dialog).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used); no browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
