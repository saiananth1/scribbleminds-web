# Workflow audit — Convert HEIC to AVIF (`heic-to-avif`)

- **Slug:** `heic-to-avif`
- **Category:** Image conversion pair (HEIC → AVIF)
- **Scribbleminds public route:** `/image-tools/heic-to-avif/`
- **Scribbleminds app route:** `/app/heic-to-avif/`
- **Competitor:** CloudConvert — HEIC to AVIF Converter
- **Competitor URL actually used:** https://cloudconvert.com/heic-to-avif (loads directly, HTTP 200; no redirect or fallback to `/image-converter` needed)
- **Fixture:** `tests/fixtures/image-tools/still.heic` (514 B, still photo, no alpha; copied to `.scratch/workflow-audits/heic-to-avif/input.heic`)
- **Access state:** guest on competitor (no account, no credentials used); local dev server, no account exists in this product
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser is attached to this audit session, so all hands-on work was done with headless Playwright runs (Chromium/WebKit) against the local dev server and the live competitor page instead of the in-app browser. Our full convert flow is verified end to end; competitor convert/download is blocked by a credits wall (see Blockers).

## Competitor workflow, step by step (CloudConvert HEIC to AVIF)

Paraphrased; short labels only. Upload and pre-convert states observed hands-on via headless Chromium; conversion execution and download blocked (see §Errors).

1. **Landing screen** — Heading "HEIC to AVIF Converter" plus a short pitch: converts image files online, supports common raster inputs (PNG, JPG, GIF, WebP, HEIC), and offers settings to control resolution, quality, and file size. Two format tiles show the direction (HEIC → TO → AVIF); each tile is a dropdown so the direction can be changed. A "Select File" button plus an "or drop your file here" drop zone starts the flow. Below the fold: short format blurbs for HEIC (phone-photo format, roughly half the size of JPG) and AVIF (AV1-based web format for fast loading), each linking to its format converter page.
2. **Upload / file-added state** — After choosing `still.heic`, a file row appears: file icon, name "still.heic", size/type line "514 B · HEIC Image". Per-file controls on the row: a small "Convert" link, an input-format badge ("HEIC"), an arrow, an output-format dropdown (preset to "AVIF"), an "Options" button, and an X remove button. A sticky bottom bar shows "1 file ready to convert" with "Convert with AI", an "Add more files" split button (batch uploads), and a large red "Convert" button.
3. **Configure (Options)** — Each file row has an "Options" button; the landing copy says settings cover image resolution, quality, and file size. The panel contents were **not observed** (clicking Options in the headless run surfaced no visible dialog; see Blockers). Treated as unverified, not as a requirement.
4. **Processing state** — Clicking the red "Convert" button submits the job. The normal progress UI (spinner/percentage) was **not observed**: the guest quota on this network was already exhausted, so the job went straight to FAILED (see §Errors).
5. **Result screen** — **Not observed** (blocked). No result row, preview, or post-convert actions were rendered for the failed job.
6. **Download behaviour** — **Not observed (no).** The failed file row shows only a "FAILED" badge plus the message "Your account has run out of conversion credits"; no Download link, no filename, no format/size prompt, no ZIP-vs-single evidence. All download facts are unverified.
7. **Reset / add-more / start-over** — Observed: X on the file row removes that file; "Add more files" appends more inputs (batch supported). No explicit "start over" label observed.
8. **Errors and limits** — Observed hands-on: a banner reading (paraphrased) "Conversion credits exceeded — your daily limit of 10 conversion credits [is] exceeded; you can buy credits to continue", with a "Buy credits" button; the file row reads "FAILED — your account has run out of conversion credits". Header offers "Sign in / Sign up", nav has "Pricing" and "API". Exact guest caps beyond the 10-credits/day message, per-file size caps, and paywall triggers were not mapped (blocked).

## Control inventory (competitor — pre-convert observed hands-on; post-convert blocked)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| Select File | button | — | Opens file picker | Accepts image files (HEIC observed) |
| Drop zone ("or drop your file here") | drag-and-drop target | — | Same as Select File | Same |
| Source format tile (HEIC) | dropdown | HEIC | Changes conversion source | — |
| Target format tile (AVIF) | dropdown | AVIF | Changes conversion target | — |
| File row (name · size · type) | status display | — | Shows "still.heic · 514 B · HEIC Image" | — |
| Per-file Convert | link/button | — | Converts that file only (presumed; not executed successfully) | Blocked |
| Input badge (HEIC) | display | — | Shows detected input format | — |
| Output dropdown (AVIF) | dropdown | AVIF | Changes per-file target | — |
| Options | button | — | Opens per-file settings (resolution/quality/size per page copy) | Contents unverified (blocked) |
| X (remove file) | button | — | Removes the file row | — |
| 1 file ready to convert | status text | — | Counts queued files | — |
| Convert with AI | button | — | AI-assisted flow (not clicked) | Blocked |
| Add more files | split button | — | Appends more inputs (batch) | — |
| Convert (large, red) | primary button | — | Submits all files; here produced FAILED (credits) | Blocked past submit |
| Buy credits | button (banner) | — | Upsell when credits exhausted | Observed (wall) |
| Sign in / Sign up, Pricing, API | links | — | Account/billing paths (not followed) | — |

## Our current workflow, step by step (Scribbleminds today)

Verified hands-on via headless Playwright against the dev server (landing, upload, convert, download, error case), plus source (`src/tools/image/*`, `src/tools/browser-workspace.ts`, `src/components/BrowserWorkflow.astro`).

1. **Landing / upload screen (`/app/heic-to-avif/`)** — Drop zone with "Choose HEIC" button (enabled once JS loads; file input accepts `.heic, .heif, image/heic, image/heif`) and "or drag files here" hint; formats note "HEIC (.heic, .heif) · 1 file · 16 MB per file". No settings/options fields — conversion tools intentionally expose none.
2. **File selected** — Selection row lists the file; status reads "1 file selected."; primary button "Convert HEIC to AVIF" enables. A workspace panel shows a zoom toolbar (− / 100% / + / Fit), a preview stage, "still.heic (514 B)" meta, and an "Upload again" button. Note: in Chromium the preview stage renders a broken-image glyph with alt text "1 file selected." because HEIC bytes are not renderable in an `<img>` tag (see P1-1). Public page (`/image-tools/heic-to-avif/`) embeds the same workspace plus how-to steps, FAQs, and sibling-tool links.
3. **Configure screen** — None by design. Encode is fixed: AVIF at quality 85 (lossy), original display dimensions, 8-bit sRGB, metadata stripped (`prepareOutput`: `if (to === 'avif') image.quality = 85`). Limits shown under the panel: still-HEIC-only note, AVIF-lossy note, 4,096 px/side + 12.5 MP note, 8-bit-sRGB/metadata-removal note.
4. **Processing state** — Clicking Convert disables controls, runs the ImageMagick-WASM worker (35 s timeout), then reports "Your image is ready to download."
5. **Result screen** — "Your result" section with one row: "still.avif · 361 B · 48 × 24 px", a "Download image" button (aria-label "Download image still.avif"), and a "Share privately" button. No inline result thumbnail is rendered for AVIF outputs (preview allowlist is png/jpeg/webp only — see P1-2).
6. **Download behaviour** — Observed yes: blob URL + `download="still.avif"`; `suggestedFilename()` is `still.avif` (stem preserved, extension swapped, no suffix). Saved bytes verified `ftypavif` (brands `mif1/avif/miaf`); the repo Playwright matrix asserts sharp reports format `heif` with `compression: av1` at 48×24 px with correct red-pixel color. Single file only — no ZIP path exists for this tool.
7. **Reset / add-more / start-over** — No add-more (single file by design). "Upload again" reopens the picker and replaces the file; re-selecting clears prior results. App-shell reset aborts the job.
8. **Errors and limits** — Verified hands-on: uploading PNG bytes renamed to `.heic` and converting shows the `role="alert"` error "This file could not be read as a supported image. Choose a valid file in one of the listed formats." with no Download link — detection is content-sniffed (`identify()` magic bytes + `ftyp` brand check), not extension-based. From source: HEVC-sequence brands (`hevc/hevx/msf1/avis`) raise the sequence error ("Choose a still PNG, AVIF or HEIC image…"); oversize/over-dimension inputs raise the dimensions error; caps are 1 file, 16 MB in, 4,096 px per side, 12.5 MP; decode keeps the primary still image only and discards auxiliary images, HDR gain maps, EXIF/location metadata; worker/timeout/encode fallbacks exist. HEIC has no alpha, so AVIF output is opaque.

## Gap analysis

### P0 (missing / broken)

1. **No P0 functional gap found.** Upload → convert → download of the assigned fixture passes on desktop Chromium and mobile WebKit (`heic to avif downloads the expected format, dimensions and color`, 2 passed), and the wrong-bytes edge case is rejected cleanly. Nothing in the core job is missing or broken.

### P1 (usability)

1. **Source preview shows a broken-image glyph in Chromium/Edge.** HEIC bytes cannot render in an `<img>` tag, so the workspace preview stage displays a broken icon with alt text instead of any preview. Safari renders HEIC natively, so this is browser-dependent, but in Chrome it reads as a broken page. Fix: when selected bytes are not browser-renderable (HEIC, and any format the `<img>` element rejects), render a neutral file card (icon + name + size) instead of an `<img>`.
2. **No result thumbnail for AVIF output.** `renderResults` only inlines a preview `<img>` for png/jpeg/webp blobs, yet every target browser renders AVIF in `<img>` fine. One-line-class fix with visible payoff (user can confirm the conversion visually before downloading).
3. **No quality / resolution options.** The competitor exposes per-file settings (resolution, quality, file size per its page copy); ours pins AVIF quality 85 with no size ceiling control. Users wanting a smaller file must discover Compress Image themselves. At minimum, add companion links under the result ("Need it smaller? Compress image · Resize image"); a quality selector is a scope decision, not a defect.
4. **Single-file only vs competitor batch.** CloudConvert queues multiple files ("Add more files"); ours accepts exactly one. This matches the conversion-tool design (bulk exists only for resize), so keep — but say so on the page if batch requests recur.

### P2 (polish)

1. **Fixed output filename, no rename.** Always `<stem>.avif`; repeat converters get silent browser-dedup names (`still (1).avif`). Acceptable; revisit only with a global rename pattern.
2. **Marketing copy redundancy.** The public page repeats the transparency/alpha story in three sections ("Transparency, Color & Pixel Fidelity", "Encoding, File Size & AVIF Quality", FAQ "Does converting … make the background transparent"). Trim to one canonical note.
3. **"Share privately" always offered when eligible.** Fine as-is, but the dialog copy is generic ("We'll upload and host this file…") — no change needed unless sharing language is standardized globally.

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose HEIC" + "or drag files here" + "HEIC (.heic, .heif) · 1 file · 16 MB per file". **Do now:** no change.
2. **File-selected state** — keep selection row, "1 file selected." status, enabled "Convert HEIC to AVIF", "Upload again", limits list. **Do now:** replace the `<img>` preview with a neutral file card (format glyph + filename + byte size) whenever the selected bytes are not browser-renderable — at minimum for HEIC input. Keep the zoom toolbar wired for formats that do render; hide it for the file-card variant. Announce "File ready to convert." via the existing status live region.
3. **Processing** — keep: controls disabled, then "Your image is ready to download." **Do now:** no change.
4. **Result** — keep "Download image" + "Share privately" + "still.avif · {size} · {w} × {h} px" line. **Do now:**
   - Render an inline `<img>` thumbnail for `image/avif` result blobs (extend the existing png/jpeg/webp preview allowlist), reusing the same `result-image` class and alt text.
   - Append a companion line under the result: "Need it smaller? Compress image · Resize image" (plain links to the two app routes).
5. **Error states** — keep all current messages verbatim. **Do now:** no new messages; the wrong-bytes and sequence paths already behave correctly (verified).
6. **Public page** — **Do now:** condense the three alpha/transparency passages into the single FAQ answer; keep the how-to steps and limits; no layout change.

### Copy (original wording — do not copy competitor text)

- File-card title: filename + byte size (already shown); card label: "Preview not available for this format — your converted file will open normally."
- Companion line: "Need it smaller? Compress image · Resize image".
- No changes to button labels ("Choose HEIC", "Convert HEIC to AVIF", "Download image", "Upload again") or error strings.

### Responsive

- ≤640 px: preview/file-card stacks above the panel (current DOM order already does this); Convert and Download buttons stay ≥44 px targets; result row wraps filename before actions. Verify at 360 px with no horizontal overflow.

### Keyboard / accessibility

- File card is `role="img"` with the filename as its accessible name; zoom toolbar hidden with the card (no focusable disabled controls left behind).
- Result `<img>` thumbnail is decorative-duplicate: `alt=""` (the row text already names file, size, dimensions) so screen readers announce the row once.
- Keep existing `role="status"` / `role="alert"` wiring unchanged.

### Edge cases

- PNG/JPG bytes with a `.heic` extension → invalid error, no Download link (already true; regression-test it).
- HEVC-sequence HEIC (burst/Live Photo container) → sequence error ("Choose a still PNG, AVIF or HEIC image…"), no partial result.
- 16 MB+ file → file-too-large message at selection; >4,096 px/side or >12.5 MP → dimensions error after decode starts.
- Re-convert after "Upload again" → old result row and object URL revoked, single fresh row.
- Animated input N/A (HEIC treated as still-only; multi-image containers export primary image only).

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/still.heic` on `/app/heic-to-avif/`, click Convert, Download yields `still.avif` with `ftypavif` header and AV1 compression at source dimensions.
- [ ] Pre-convert stage shows a neutral file card (no broken-image glyph) in desktop Chromium; status announces readiness.
- [ ] Result shows an inline AVIF thumbnail plus "Download image", "Share privately", dimensions line, and the Compress/Resize companion line.
- [ ] Uploading non-HEIC bytes named `.heic` shows the invalid-file alert and no Download link.
- [ ] 360 px viewport: no horizontal overflow; Convert/Download targets ≥44 px; keyboard-only run (Tab → Choose → Convert → Download) completes with correct announcements.
- [ ] Existing matrix test `heic to avif downloads the expected format, dimensions and color` still passes on both projects.

## Evidence and blockers

- **Screenshots (in `.scratch/workflow-audits/heic-to-avif/`):**
  - `ours-01-public-landing.png` — public page hero + workspace + marketing sections.
  - `ours-02-app-empty.png` — app empty state.
  - `ours-03-after-upload.png` — file selected; broken-image preview glyph visible (evidence for P1-1).
  - `ours-04-result.png` — "Your image is ready to download.", `still.avif · 361 B · 48 × 24 px`, Download + Share privately.
  - `ours-05-invalid-error.png` — wrong-bytes upload rejected with the invalid-file alert (and the PNG payload visibly renders in the preview stage, confirming extension-agnostic handling).
  - `competitor-01-landing.png` — CloudConvert hero, format tiles, Select File/drop zone.
  - `competitor-02-after-upload.png` / `competitor-03-before-convert.png` — file row with per-file controls + bottom Convert bar.
  - `competitor-05-processing.png` / `competitor-06-result.png` — credits-exceeded banner + FAILED file row (evidence of the wall).
  - `competitor-04-options.png` — captured but shows no open Options panel (panel contents unverified).
  - `input.heic` — fixture copy. `still.avif` — actual downloaded output (361 B, `ftypavif`, brands `mif1/avif/miaf`).
- **Our download observed: yes.** `still.avif` via blob download; existing matrix test passes on desktop-chromium and mobile-webkit; one-off wrong-extension edge test passed (then removed).
- **Competitor download observed: no (blocked).** Conversion submit is gated by a credits wall on the guest path from this network: banner "Conversion credits exceeded — daily limit of 10 conversion credits exceeded, buy credits to continue" and per-file "FAILED — account has run out of conversion credits". No Download link, filename, or result preview was rendered. No credentials were used and none will be; do not treat competitor result/download/Options-panel details as requirements.
- **Could not verify:** competitor Options panel fields, processing progress UI, result screen, download filename/format prompts, ZIP-vs-single behavior, exact free-tier caps, paywall/login triggers. Re-run the interactive competitor portion from a network with fresh guest credits to fill these in.
- **Working notes:** no desktop browser is attached to this audit session, so screenshots were captured with headless Playwright (temporary spec files, deleted after the runs; fixture/pristine specs untouched). No source files were edited.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
