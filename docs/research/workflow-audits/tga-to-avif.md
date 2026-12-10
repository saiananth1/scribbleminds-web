# TGA to AVIF — workflow audit

- Title: Convert TGA to AVIF
- Slug: `tga-to-avif`
- Category: image conversion pair (TGA → AVIF)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/tga-to-avif/
- Scribbleminds `/app/` route: http://127.0.0.1:4321/app/tga-to-avif/
- Competitor name: CloudConvert
- Competitor URL actually used: https://cloudconvert.com/tga-to-avif (dedicated pair page, exists — fetched 2026-12-10). Catalog fallback https://cloudconvert.com/image-converter also fetched (lists TGA among supported inputs).
- Fixture file used: `tests/fixtures/image-tools/red-and-transparent.tga` (4,652 bytes; header `00 00 02 00 … 30 00 18 00 20 20` = uncompressed true-color, 48×24 px, 32-bit; footer ends `TRUEVISION-XFILE.` — 32-bit uncompressed + footer, exercises the alpha/footer edge case from source).
- Access state: guest (no login, no payment). No credentials used.
- Date of audit: 2026-12-10

## Competitor workflow, step by step

Live upload/convert NOT performed — no browser attached in this session (see Blockers). The following is what a guest encounters on the fetched pages (content fetched 2026-12-10).

1. Landing screen (`/tga-to-avif`): headline-style title "TGA to AVIF Converter", short line stating it converts image files online, supports common formats (PNG, JPG, GIF, WEBP, HEIC), with a note that options control resolution, quality and file size. Source→target indicator ("TGA to AVIF"). Central dropzone: "Select your file to convert / or drop your file here" plus a "Select File" button.
2. Configure screen: not reached (requires upload). The landing copy states options exist to control resolution, quality and file size; the per-file options UI (settings control per file, quality/resize fields) appears only after a file is added. Exact option labels/defaults for the TGA→AVIF pair are unverified.
3. Processing screen: not observed. Expected pattern (from catalog structure): per-file progress row, then a conversion step.
4. Result screen: not observed. Expected pattern: result row with download action per file. Filename, format label, size prompts, ZIP-vs-single, share/continue actions — all unverified.
5. Format info cards on the landing page: a "TGA – Truevision Graphics Adapter" card (describes TGA/TARGA as a raster format with uncompressed and compressed variants, 8–32 bit depth, used in game development/graphics, alpha-channel support) with a link to the TGA converter hub; and an "AVIF – AV1 Image File Format" card (describes AVIF as a modern AV1-codec-based format with high compression efficiency for web/mobile) with a link to the AVIF converter hub.
6. Reset/add-more/start-over: not observed (requires upload). Implied by the any-to-any pattern (repeated file add, format pickers) but unverified.

## Control inventory

### CloudConvert `/tga-to-avif` (as observed via fetched page, pre-upload)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Source/target indicator ("TGA to AVIF") | format pickers | TGA → AVIF | Navigates between pair pages (standard CloudConvert pattern; not clicked — no browser). |
| "Select File" / dropzone ("or drop your file here") | file button + drop target | — | Opens file picker (not clicked — no browser). |
| Options (resolution, quality, file size) | per-file settings | — | Stated in copy; actual controls appear post-upload — unverified. |
| Convert / Download | buttons (post-upload) | — | Not reached; unverified. |
| TGA converter / AVIF converter hub links | links | — | Navigate to format hubs. |
| Tools / API / Pricing / Sign in / Sign up | site nav | — | Standard header; pricing/login walls not exercised. |

### Scribbleminds `/app/tga-to-avif/` (from dev-server HTML + source: `image-tool.ts`, `formats.ts`, `conversion-marketing.ts`, `image-codecs.ts`, `definitions/tga-to-avif/`)

| Control | Type | Default / options | Behaviour (source-verified) |
| --- | --- | --- | --- |
| "Choose TGA" + drag-drop zone ("or drag files here") | file button + drop target | Accepts TGA (`.tga`, `.tpic`); 1 file; 16 MB per file | Fires image selection; decodes locally via ImageMagick WASM worker. "Clear selection" / "Upload again" reset controls present. |
| "Convert TGA to AVIF" (run) | submit button | — | No user-adjustable fields: decodes TGA → encodes AVIF at fixed quality 85 (`image-codecs.ts`: `if (to === 'avif') image.quality = 85`). Static single-frame output. |
| Result block ("Your result") | preview + Download link | — | Shows converted AVIF preview with Download + Share actions (standard conversion workspace). Exact result caption/filename not verified live. |
| "Share this result" / private-link dialog | dialog (recipient email + expiry 24h–3mo) | — | Uploads result only on explicit share; guest gate with sign-in prompt (observed in served `/app/` HTML). |
| Workspace rail + Documents/Account | nav | — | Standard `/app/` shell; not pair-specific. |

Validation/limits (source-verified copy): reads uncompressed 24-bit and 32-bit Targa only — RLE-compressed, color-mapped, or 16-bit variants trigger a validation error; 32-bit alpha preserved; max 4,096 px per side, 12.5 MP; output 8-bit sRGB; AVIF lossy, keeps transparency; metadata (GPS/camera/ICC) stripped; EXIF orientation n/a for TGA.

## Download behaviour

- Competitor download: **not observed** (no upload performed; no file converted). Filename/format/size prompts, ZIP-vs-single, share/print/continue, sign-in or credit wall: all unverified. Do not treat any CloudConvert download assumption as a requirement.
- Ours (source + copy): single-file `.avif` download, 8-bit sRGB, lossy AV1-based AVIF at quality 85 with full alpha, original display dimensions, metadata stripped. No ZIP (single image only). Share-private flow exists (one verified recipient email, expiring link) but requires sign-in. Actual download filename and result-caption wording not verified live (no browser).

## Errors and limits

- CloudConvert errors/limits for TGA→AVIF: not exercised. Free-tier/credit walls, daily caps, max file size handling: all unverified.
- Ours (source-verified): 1 file; 16 MB per file; ≤4,096 px per side; ≤12.5 MP; uncompressed 24/32-bit TGA only (RLE / color-mapped / 16-bit → validation error per `conversion-marketing.ts` and workspace limit line); 8-bit sRGB export; processor messages (`invalid`, `dimensions`, `encode`, `timeout`, `worker`) defined in `image-tool.ts`. Live error-string rendering and oversize-file rejection not clicked through (no browser).

## Our current workflow (Scribbleminds today)

1. Public page (`/image-tools/tga-to-avif/`): marketing hero (on-device conversion at original dimensions, AVIF lossy + transparency), "How conversion works" (legacy Targa → modern formats), transparency/color fidelity section, encoding/quality section (AV1, quality 85), private-processing/metadata-removal section, sibling-format links (TGA→JPG/PNG, Crop, Images to PDF), 4-step how-to, 6 FAQs (transparency, RLE/color-mapped support, AVIF vs JPG/WebP, limits, privacy/metadata, free-everywhere), guides. CTA into `/app/tga-to-avif/`.
2. App workspace: empty state (Choose TGA / drag here, format/limit line, "Enable JavaScript" notice) → file select → local decode preview → "Convert TGA to AVIF" → processing → result block with AVIF preview, Download + Share.
3. Reset: "Clear selection" / "Upload again" returns to empty state.

What works well: fully local (no upload), no quality/settings knobs to misconfigure (fixed quality 85 matches the documented AVIF profile), explicit unsupported-variant guidance (RLE/color-mapped/16-bit) in both workspace limits and FAQ, alpha-preservation promise consistent between input note, output note, and FAQ.

## Gap analysis

P0 (missing/broken):
- None blocking for the defined scope — decode→encode flow is implemented per source (`conversionDefinition('tga','avif')` + `imageProcessor({from:'tga',to:'avif'})`). (Live end-to-end click-through NOT verified this session — see Blockers; treat as unverified rather than passing.)

P1 (usability — measured against CloudConvert's options pattern + our own copy promises):
1. No quality control: CloudConvert advertises resolution/quality/file-size options; ours encodes AVIF at fixed quality 85 with no slider. Users with strict byte ceilings must discover Compress Image afterward (FAQ points there only for limits). Consider exposing quality or a target-size path.
2. No dimension/resize option pre-export: oversize TGA files (>4,096 px side / 12.5 MP) can only be rejected; the FAQ says "shrink it first with Resize image" but the workspace offers no inline hand-off.
3. Unsupported-variant dead end: RLE/color-mapped/16-bit TGA files fail validation with no in-workspace next step (e.g. no suggested desktop re-save wording beyond the FAQ).
4. Result preview vs. legacy-viewer caveat: FAQ notes legacy desktop tools/portals may not accept AVIF, but the result block offers no sibling-format shortcut (e.g. "also export PNG/JPG") at the decision moment.
5. Single-file only with no add-more: matches our design, but the empty-state copy could say so explicitly for users coming from CloudConvert batch flows.

P2 (polish):
- Checkerboard transparency preview is available via the shared preview component, but a 32-bit-alpha TGA rendering check was not performed live — recommend visual spot-check with the fixture (red + transparent halves on checkerboard).
- Footer-bearing TGA files (`TRUEVISION-XFILE.`) decode per ImageMagick; no special handling in our code — confirm no console warning surfaces for footer variants.
- No batch/ZIP path (by design); acceptable.
- TGA MIME acceptance (`.tpic` alias) is declared; live picker-filter behaviour unverified.

## Intern implementation spec (original wording — do not copy competitor text)

Work only in the `/app/tga-to-avif/` workspace (plus its limit/hint labels); marketing page already matches. Keep all processing local; keep fixed AVIF quality 85 unless a quality control is explicitly added; keep single-file flow.

1. Keep the upload-first order: empty state (Choose TGA / drag here, "TGA (.tga, .tpic) · 1 file · 16 MB per file") → local preview with checkerboard → Convert → result with Download + Share. Do not add server upload.
2. Preserve the exact validation surface: uncompressed 24/32-bit only; RLE, color-mapped, and 16-bit inputs show the invalid-format message and suggest re-saving as uncompressed true-color TGA. Keep the 4,096 px / 12.5 MP / 16 MB ceilings with the Resize/Compress hand-off hint.
3. Result block: show converted AVIF preview, output dimensions line ("{W} × {H} px, AVIF quality 85"), single Download button (`.avif`), and the existing Share dialog unchanged. Where the source had 32-bit alpha, keep a one-line note: "Transparency from your TGA is preserved."
4. Optional (only if scoped): add an AVIF quality selector (default 85) or a "file too big? try Compress image" link in the result block. Do not change the default encoding without updating the FAQ.
5. Responsive: file zone full-width on narrow viewports; preview `max-height: 420px`, `object-fit: contain` (shared component); Convert button full-width on mobile. Touch drag-and-drop optional.
6. Keyboard/accessibility: file input keyboard-operable; Convert/Download are native buttons; result image gets alt text ("Converted AVIF preview"); announce completion via the existing status element; visible focus rings retained.
7. Edge cases to handle: 32-bit TGA with full/partial alpha (fixture: red-and-transparent.tga — transparent half must stay transparent, no white fill, no black fringe); TGA with `TRUEVISION-XFILE.` footer (fixture has one — must decode silently); 24-bit opaque TGA (exports opaquely); RLE TGA (clean validation error, no partial output); >16 MB / >4,096 px-side / >12.5 MP inputs (limits message, no hang); tiny TGA (e.g. 1×1) converts without crash.
8. Copy (original, short): empty-state hint "Drop a TGA exported from your game, render, or video tool."; unsupported-variant error "This TGA uses compression or a color mode this converter does not read. Re-save it as uncompressed 24- or 32-bit TGA and try again."; result note "Encoded as AVIF (quality 85) at the original dimensions."

Out of scope: batch conversion, ZIP download, adjustable dimensions, server-side processing, new output formats, changing the AVIF default quality.

## Acceptance checklist

- [ ] red-and-transparent.tga (48×24, 32-bit + footer) converts to a single `.avif` download at 48×24 px with the transparent half intact (checkerboard in preview, alpha in output — verify with an alpha-aware viewer).
- [ ] Same fixture: no console errors/warnings from the footer bytes; decode is silent.
- [ ] 24-bit opaque TGA converts opaquely at original dimensions.
- [ ] RLE-compressed TGA shows the unsupported-variant validation error; no partial download.
- [ ] 16-bit or color-mapped TGA shows the validation error (synthesise a tiny fixture if none exists in repo).
- [ ] >16 MB file and >4,096 px-side file rejected with the limits message; no hang.
- [ ] Result shows output dimensions; Download returns one `.avif`; Share dialog unchanged (sign-in gate intact).
- [ ] Output is measurably smaller than a PNG export of the same pixels (spot-check; AVIF lossy expectation) while text/edges stay visually clean.
- [ ] Keyboard-only flow (Tab to Choose → select file → Tab to Convert → Enter → Tab to Download) completes; status announcement fires.
- [ ] 360 px viewport: no horizontal scroll; Convert/Download reachable without zoom.
- [ ] No network upload during convert (devtools: no file bytes leave the tab except explicit Share).

## Evidence and blockers

- Screenshots: **0 taken**. Blocker: no browser is attached to this session (`browser.tabs.open` returned `[browser.not_attached]` — "No browser is attached to this session… Continue without the browser"), so the required live open/upload/click/Download capture on both sites could not run. Screenshot folder `.scratch/workflow-audits/tga-to-avif/` was created but is empty (intended captures: `competitor-landing.png`, `competitor-options.png`, `competitor-result.png`, `ours-landing.png`, `ours-upload.png`, `ours-result.png`).
- Competitor download observed: **no** (no upload/convert performed; no paywall, login wall, or credit wall encountered or tested — the `/tga-to-avif` pair page exists and its pre-upload content was fetched and paraphrased above).
- Edge-case upload (TGA alpha/footer; ICO multi-size/largest): **not performed live** (no browser). Fixture inspected by bytes instead: 4,652-byte 48×24 32-bit uncompressed TGA with `TRUEVISION-XFILE.` footer — matches the supported profile in source (uncompressed 24/32-bit, alpha preserved). ICO multi-size behaviour is out of scope for this pair (no ICO input accepted); noted for the `ico-to-*` audits.
- Dev server reachable: both routes returned HTTP 200 (`/image-tools/tga-to-avif/`, `/app/tga-to-avif/`); workflow details above come from served HTML + engine/definition source (`src/tools/image/image-tool.ts`, `formats.ts`, `conversion-marketing.ts`, `image-codecs.ts`, `src/tools/definitions/tga-to-avif/`), not from live interaction — interaction claims (preview rendering, result caption, download filename) are code-derived and marked for re-verification with a browser.
- Competitor evidence: `/tga-to-avif` pair page + `/image-converter` catalog fetched 2026-12-10. All competitor text above is paraphrased; only short control labels ("Select File", "Select your file to convert") are quoted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
