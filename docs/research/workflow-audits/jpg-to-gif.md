# Competitor workflow audit — Convert JPG to GIF (`jpg-to-gif`)

- **Slug:** `jpg-to-gif`
- **Category:** image (conversion pair, JPG → GIF)
- **Scribbleminds public route:** `/image-tools/jpg-to-gif/`
- **Scribbleminds app route:** `/app/jpg-to-gif/`
- **Competitor:** CloudConvert — URL actually used: `https://cloudconvert.com/jpg-to-gif` (live, HTTP 200, no redirect; fallback `image-converter` not needed)
- **Fixture:** `tests/fixtures/image-tools/rgb.jpg` (JPEG, JFIF, 48×24, 3 components, 721 bytes; `file(1)`-verified). EXIF edge-case fixture: `tests/fixtures/image-tools/oriented.jpg` (same pixels, EXIF orientation = upper-right, i.e. rotate-90-CW display, 1363 bytes)
- **Access state:** guest on both sites (no login, no payment). Competitor upload/convert/download steps: **blocked** (no attached browser in this session — see Evidence and blockers)
- **Date of audit:** 2026-12-10
- **Method note:** No interactive browser was attached to this audit session (`browser.not_attached`), so no uploads, clicks, conversions, or downloads could be executed on either site. Competitor findings below come from the live landing-page document (HTML + embedded page data) fetched during the audit; our-workflow findings come from the live dev-server pages (public + `/app/`, fetched) plus the tool source (`src/tools/definitions/jpg-to-gif/`, `src/tools/image/*`, `src/tools/browser-workflow.ts`, `src/tools/converter-workspace.ts`). Anything not directly observed is marked **[unverified]**.

## Competitor workflow, step by step

Landing page (`/jpg-to-gif`, guest, server-rendered):

1. **Landing / upload screen.** Heading "JPG to GIF Converter" with a one-paraphrase intro: converts image files online, supports formats including PNG, JPG, GIF, WebP, HEIC, and offers options controlling resolution, quality, and file size. Two format cards show the direction (JPG → GIF, each clickable to change format) with a convert-direction control between them. Below, a large dropzone card: heading "Select your file to convert", subtext "or drop your file here", a primary "Select File" split button (main button + "Select file source" chevron for alternate sources such as URL/cloud — **[unverified]** beyond the aria-label), and a hidden multi-file `<input type="file">`. Two info cards describe the JPG input format (lossy 10:1–20:1 photo format) and the GIF output format (256-color, LZW, supports small animations/text). Header nav: Tools, API, Pricing, Sign in, Sign up. Footer: About, Security, Blog, Status, Privacy, Terms, Imprint, Contact.
2. **Configure screen.** **[Unverified — blocked.]** Not reached (no upload possible). The landing copy advertises post-upload options for image resolution, quality, and file size; the exact controls were not observed.
3. **Processing state.** **[Unverified — blocked.]**
4. **Result screen.** **[Unverified — blocked.]** Not observed: result list layout, preview, per-file actions.
5. **Download behaviour.** **[Unverified — blocked.]** No competitor download was performed, so filename pattern, format/size prompts, ZIP-vs-single behaviour, and any credit/sign-in wall at download time are unknown. No paywall or login wall was encountered on the landing page itself (guest fetch returned full content, HTTP 200).
6. **Reset / add-more / start-over.** **[Unverified — blocked.]**
7. **Error and limit behaviour.** **[Unverified — blocked.]** No competitor limits page or error copy was exercised. Public pricing page advertises conversion-credit metering generally, but no JPG→GIF-specific limit was observed — do not treat as a requirement.

## Control inventory

### Competitor (landing screen only; everything below the upload line is unverified)

| Control | Type | Default / options | What happens (observed or blocked) |
|---|---|---|---|
| Input format card (JPG) | Button/popover trigger | JPG | Opens format picker **[unverified]** |
| Output format card (GIF) | Button/popover trigger | GIF | Opens format picker **[unverified]** |
| Operation switcher (convert) | Disabled dropdown trigger on landing | convert | Disabled before file selection (observed `disabled` in markup) |
| Dropzone heading + icon | Static + file trigger | — | Clicking the cloud icon area is part of the file-select affordance |
| Select File | Primary button | — | Opens file picker **[unverified — blocked]** |
| Select file source | Split-button chevron (`aria-label="Select file source"`) | — | Alternate import sources **[unverified — blocked]** |
| Hidden file input | `<input type="file" multiple>` | — | Accepts uploads **[unverified — blocked]** |
| Format info links (JPG Converter, GIF Converter) | Links | — | Route to sibling converter hubs (observed hrefs) |
| Header/footer nav, Sign in/up, Pricing | Links | — | Standard site navigation (observed) |

### Ours (public + app pages, from live fetched markup and source)

| Control | Type | Default / options | Behaviour |
|---|---|---|---|
| Source dropzone ("Choose JPG or drag files here") | Button + drag-drop zone | Accepts `.jpg .jpeg .jfif .jpe`, `image/jpeg`; 1 file; 16 MB max | File click opens picker; drag-drop supported; validation errors for wrong type / empty file / oversize (`browser-workflow.ts` `selectFiles`) |
| Clear selection | Button | — | Clears chosen file, hides workspace |
| Upload again | Button | — | Re-select after a run (present in app-page markup) |
| Convert JPG to GIF | Primary action button | — | Runs local WASM conversion, original display dimensions, 8-bit sRGB, 256-color GIF palette |
| Behaviour-note list | Static text | — | "EXIF orientation is applied before export", GIF 256-palette/1-bit-transparency note, 4,096 px / 12.5 MP limits, metadata-removal note |
| Result block ("Your result" + success text) | Status/result list | — | One row: `Download image <filename>` link (`download` attr), dimensions detail, optional Share button |
| Download image | Anchor with `download` attr | Filename `<base>.gif` (sanitised, de-duplicated) | Browser download, no server round-trip |
| Share ("Share this result" / share button) | Button + dialog | Recipient email + expiry (24 h–3 months) | Uploads result for private expiring link; requires sign-in |
| How-to steps, FAQs, related-tools links (public page) | Static content | — | Guidance + sibling converters (JPG→PNG/WebP/AVIF, crop, images-to-PDF) |

## Download behaviour

- **Ours (code-verified, not click-verified):** single-file output `<original-basename>.gif` (extension swapped, unsafe chars replaced, `-2`, `-3`… suffixes on collision); `Content` is a browser-generated Blob (GIF89a) downloaded via object URL — fully offline, no prompts, no ZIP (single file), no account. Dimensions line (e.g. "48 × 24") shown beside the link; inline image thumbnail is **not** rendered for GIF blobs (preview `<img>` is only injected for PNG/JPEG/WebP result types — `browser-workflow.ts`).
- **Competitor:** not observed — **no** (see blockers).

## Errors and limits

- **Ours (source-verified):** wrong-type ("could not be read as a supported image…"), empty file, per-file 16 MB ceiling, dimension ceiling (4,096 px per side / 12.5 MP → "exceeds the dimension or frame limits"), encode failure, 35 s worker timeout, worker-start failure; single-file only (extra files rejected with max-files message). JPG input is still-only by nature; no animation settings exist and none are needed.
- **Competitor:** not exercised — blocked. Advertised option surface (resolution/quality/file size) implies configurable outputs, but exact validation and limits are **[unverified]**.

## Our current workflow (same steps as competitor, today)

1. **Landing/upload:** public page hero + embedded converter widget; app page the same widget in the `/app/` shell (left rail, slim header, sign-in). Dropzone states the contract up front: format, 1 file, 16 MB.
2. **Configure:** none — by design there are no settings for this pair (fixed: original dimensions, sRGB, 256-color palette). Behaviour notes are shown instead of controls.
3. **Processing:** in-browser worker with status text; cancel/reset via Clear selection.
4. **Result:** success message + one download row with dimensions; optional private Share link. No "convert another / start over" button beyond Upload again/Clear selection.
5. **Edge case (specified, not browser-executed):** `oriented.jpg` (EXIF orientation upper-right) must export with orientation baked in — display dims flip 48×24 → 24×48 — and all outputs strip EXIF/GPS/ICC metadata. No transparency handling is needed (JPG input is always opaque; GIF 1-bit transparency simply never triggers). Invalid-file case (e.g. a `.png` renamed to `.jpg`, or a text file) must show the invalid-image message and no result row.

## Gap analysis

- **P0 (missing/broken):** None proven from the evidence available. Interactive end-to-end verification (upload → convert → download on both sites) is itself the open P0-grade work — it was blocked in this session and must be re-run with an attached browser before implementation claims are final.
- **P1 (usability):**
  1. GIF results get no inline thumbnail (preview `<img>` only for PNG/JPEG/WebP outputs) — the user cannot visually confirm a GIF conversion without downloading or opening it. Add GIF (`image/gif`) to the previewable result types.
  2. No explicit "Convert another / Start over" action after success — user must discover Clear selection / Upload again. Add a labelled reset that returns focus to the dropzone.
- **P2 (polish):**
  1. Competitor advertises optional resolution/quality/file-size controls; ours is fixed-settings by design (simpler and private). If parity is ever wanted, scope it as a separate enhancement — do not add knobs in this pair's spec.
  2. Public-page copy mentions "animation timing" generically for GIF output; for JPG input that line is harmless but could confuse (JPG never animates). Consider hiding animation notes when the input format is still-only.
  3. Result row exposes Share only when eligible; keep behaviour but ensure the Share button has a visible focus style and keyboard-reachable dialog parity with Download.

## Intern implementation spec

Build/verify (no competitor assets or copy — all wording below is original):

1. **Screens/states** (single-file browser workflow, reuse the standard image-tool shell):
   - `empty`: dropzone ("Choose JPG or drag files here"), limits line "JPG (.jpg, .jpeg, .jfif, .jpe) · 1 file · 16 MB per file".
   - `selected`: file row (name + size), image preview of the original, Clear selection; primary button "Convert JPG to GIF" enabled.
   - `processing`: disabled controls + status text ("This tool processes files on your device."), cancellable via reset.
   - `done`: "Your image is ready to download." + result row: `Download image <name>.gif`, dimensions detail ("48 × 24"), inline GIF thumbnail (P1 fix), Share button when eligible, "Convert another image" reset button (P1 fix) returning focus to Choose.
   - `error`: inline + alert-region message per case below; no result row; selection preserved where valid.
2. **Conversion behaviour (already implemented — verify, do not change):** decode JPG → apply EXIF orientation → normalise to 8-bit sRGB → quantize to ≤256-color GIF palette → strip all metadata (EXIF/GPS/ICC) → emit `GIF89a`, filename `<sanitised-base>.gif`. Keep original display dimensions exactly.
3. **Wording (original, reuse existing strings):** title "Convert JPG to GIF"; limits "EXIF orientation is applied before export." / "GIF reduces colors to a palette of up to 256 entries and supports fully transparent or fully opaque pixels." / "Images can have up to 4,096 pixels on either side and 12.5 megapixels." / "Exports use 8-bit sRGB pixels. Embedded metadata such as location and camera details is removed." Errors: reuse `imageMessages` (`invalid`, `dimensions`, `encode`, `timeout`, `worker`, wrong-type/empty/too-large).
4. **Responsive + keyboard/accessibility:** dropzone is a real button (Enter/Space opens picker); full flow keyboard-only feasible; result and error regions use live-region announcements already in the shell — keep; thumbnail gets `alt` "Preview of the finished image"; focus moves to Convert on selection and back to Choose on reset; mobile: stacked layout, 44 px targets, drag-drop degradation to tap-to-choose.
5. **Edge cases to handle:** EXIF-rotated JPG (`oriented.jpg` → 24×48 output); CMYK or progressive JPGs decode if the engine supports them, else clean `invalid` message; corrupt/renamed files → `invalid`; >16 MB → too-large; >4,096 px side or >12.5 MP → `dimensions`; zero-byte → empty-file; duplicate basenames → `-2` suffixing; Share dialog requires sign-in (guest sees sign-in prompt, result retained).

## Acceptance checklist

- [ ] Upload `rgb.jpg` on `/app/jpg-to-gif/` → Convert enabled → click → success message → `rgb.gif` downloads with `GIF89a` magic, 48×24 dims, ≤256 colors, fully offline (no non-local requests beyond tool assets).
- [ ] Upload `oriented.jpg` → output `oriented.gif` renders rotated (24×48), no EXIF segment in output bytes.
- [ ] Photo-gradient JPG converts without error; banding note present in public copy (informational only).
- [ ] Wrong-type file (e.g. `.txt`, `.png` renamed `.jpg`) → invalid-image message, no result row.
- [ ] File >16 MB → too-large message naming the 16 MB ceiling; image >4,096 px per side → dimension-limit message.
- [ ] GIF result shows inline thumbnail + dimensions + working Download and Share actions; keyboard-only run passes; reset ("Convert another image") restores empty state and focus.
- [ ] No login, payment, or upload-to-server at any step before Share; Share flow prompts sign-in and offers 24 h–3 month expiries.
- [ ] Competitor re-check (with browser): upload same fixture to `https://cloudconvert.com/jpg-to-gif`, record options/processing/result/download + any wall; append results to Evidence.

## Evidence and blockers

- **Screenshots:** none — `.scratch/workflow-audits/jpg-to-gif/` contains only `BLOCKED-no-browser.txt` (this session had no attached desktop-app browser: `browser.not_attached`; uploads/clicks/downloads impossible). Capture on re-run: `01-competitor-landing.png`, `02-competitor-configure.png`, `03-competitor-processing.png`, `04-competitor-result.png`, `05-ours-public.png`, `06-ours-app-empty.png`, `07-ours-selected.png`, `08-ours-result.png`.
- **Competitor download observed:** **no** (blocked before upload; no wall encountered because no gated step was reached — landing page itself is guest-accessible, HTTP 200).
- **Blockers:** (1) no attached browser → all interactive steps on both sites unverified; (2) CloudConvert configure/processing/result/download specifics unknown — recorded as blocked, never inferred; (3) our conversion/download details verified from source + live markup only, not by click — re-verify by running `tests/image-tools.spec.ts`-style Playwright flow with `rgb.jpg`/`oriented.jpg` and `sharp` metadata assertions.
- **Do not copy:** competitor marketing sentences, artwork, or icons were not reproduced; control labels paraphrased to short functional names.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
