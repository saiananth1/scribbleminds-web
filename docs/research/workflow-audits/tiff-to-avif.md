# Workflow audit: tiff-to-avif (Convert TIFF to AVIF)

- Slug: `tiff-to-avif`
- Category: image conversion pair (TIFF → AVIF)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/tiff-to-avif/ (HTTP 200, verified)
- Scribbleminds app route: http://127.0.0.1:4321/app/tiff-to-avif/ (HTTP 200, verified)
- Competitor: CloudConvert, landing actually used: https://cloudconvert.com/tiff-to-avif (HTTP 200, live; no redirect). Catalog fallback https://cloudconvert.com/image-converter also live and lists TIF/TIFF as a supported input.
- Fixture: `tests/fixtures/image-tools/rgba.tiff` (4,762 bytes; 48×24 RGB per `file`, transparency fixture per name) and `tests/fixtures/image-tools/two-pages.tiff` (656 bytes; 12×8, multi-page fixture) for the first-page edge case.
- Access state: guest (no credentials used or recorded).
- Date of audit: 2026-12-10.
- Method note: no interactive browser was attached to this audit session, so no file was uploaded to either site and no screenshots could be captured. Competitor landing and both Scribbleminds routes were fetched over HTTP and the Scribbleminds conversion engine was read in source. Every step that requires clicking/uploading is marked BLOCKED rather than described.

## Competitor workflow, step by step

### 1. Landing / upload screen (observed via fetched page)
- Page title/heading: "TIFF to AVIF Converter" with a one-line intro stating files convert online and that options can control resolution, quality, and file size (paraphrased).
- A format-pair selector shows TIFF → AVIF.
- A drop zone reads "Select your file to convert or drop your file here" with a "Select File" button.
- Below the converter sit two format explainer cards: a TIFF card (container format, lossy and lossless variants, layer support, header carries image info) linking to a "TIFF Converter" hub page, and an AVIF card (modern format based on the AV1 codec, high compression efficiency, aimed at web/mobile for faster loads and less bandwidth) linking to an "AVIF Converter" hub page.
- Standard site chrome: logo, Tools/API/Pricing links, Sign in / Sign up, footer (About, Security, Blog, Status, Privacy, Terms, Imprint, Contact).

### 2. Configure screen (BLOCKED — not observed)
- Not reached: selecting a file launches a JS-driven file row with a settings (wrench) panel and a Convert action, but this requires an interactive browser session. Not described beyond the landing page's own statement that options exist for resolution, quality, and file size.

### 3. Processing state (BLOCKED — not observed)
- Not reached. No claim made about progress UI, queueing, or conversion minutes.

### 4. Result screen (BLOCKED — not observed)
- Not reached. No claim made about preview, file list, or post-convert actions.

### 5. Download behaviour (BLOCKED — not observed)
- Competitor download was **not** observed. Filename, format, size prompts, ZIP-vs-single, and any sign-up/paywall gating are all unverified. No wall is asserted to exist.

### 6. Reset / add-more / start-over (BLOCKED — not observed)

### 7. Error and limit behaviour (partially observed)
- The landing page states no numeric file-size, pixel, or page limits in its static copy. All limit/error behaviour past upload is unverified.

## Control inventory

### Competitor (landing page only; post-upload controls unverified)
| Control | Type | Default / options | Behaviour when used |
| --- | --- | --- | --- |
| TIFF → AVIF format selectors | format pickers | TIFF to AVIF | Change conversion direction (leads to sibling pair pages); not clicked (blocked) |
| Select File button + drop zone | file input + drag target | — | Opens file picker / accepts drop; not exercised (blocked) |
| TIFF Converter link | link | — | Opens TIFF hub page; not followed |
| AVIF Converter link | link | — | Opens AVIF hub page; not followed |
| Sign in / Sign up | links | — | Auth flow; not exercised, no credentials used |
| Convert/options/download/result controls | unknown | unknown | BLOCKED — require interactive upload |

### Ours (from live page copy + tool definition source; clicks BLOCKED)
| Control | Type | Default / options | Behaviour when used (source-derived, click unverified) |
| --- | --- | --- | --- |
| Source image file field ("Choose TIF", drag files here) | file input, 1 file, `.tif/.tiff`, 16 MB max | empty | Accepts one TIFF; drag-drop supported |
| Clear selection | button | — | Clears the chosen file |
| Upload again | button | — | Re-opens picker to replace the file |
| Convert TIFF to AVIF | primary action button | — | Runs local browser conversion, then reveals result |
| Download image (result) | download button | filename `<source-basename>.avif` (deduped with `-2`, `-3` suffixes per `process-image.ts`) | Saves the AVIF to the device |
| Share privately | dialog flow (sign-in check, recipient email, expiry 24h–3mo, copy link) | — | Hosts the result for one verified email; only path where bytes leave the device |
| Supported files and limits disclosure | disclosure | — | Repeats accept list and caps |
| Settings fields (quality, resize, etc.) | none | n/a | This pair exposes no settings; fixed pipeline (see below) |

## Our current workflow

Public page and app page render the same `BrowserWorkflow` conversion pattern:

1. **Upload:** choose or drag one `.tif`/`.tiff` (≤ 16 MB). Workspace notes: "This tool processes files on your device."
2. **Configure:** no settings step — fixed pipeline: read page 1 of an 8-bit RGB/RGBA TIFF, apply EXIF orientation, convert to 8-bit sRGB, encode AVIF with lossy AV1 compression at quality 85 (`image-codecs.ts`: `if (to === 'avif') image.quality = 85`), static single frame, alpha preserved.
3. **Processing:** in-tab WebAssembly worker with a 35 s timeout; status region announces progress (exact strings unverified without a browser).
4. **Result:** image preview plus "Your image is ready to download." + Download image button (`<basename>.avif`), optional Share-privately dialog, workspace rail (Compress/Convert/Organize/Edit/Sign/More, Documents, Account) for continue flows.
5. **Limits surfaced pre-convert:** first-page-of-8-bit-RGB/RGBA note; "AVIF uses lossy compression and keeps transparency."; 4,096 px per side / 12.5 MP cap; 8-bit sRGB export with metadata stripped; animated input exports its first displayed frame (`conversionDefinition`); multi-page stacks export page 1 only; 16-bit, grayscale, or CMYK TIFFs are rejected with guidance to convert to 8-bit RGB first (FAQ + marketing copy).
6. **Errors (source-defined strings, live trigger unverified):** unreadable file → invalid-file message; over-limit image → dimension message; encode failure → encode message; worker failure → reload/current-browser message; over-time → smaller-image message.

### Edge case (pair-relevant): transparency + multi-page (code-derived, live run BLOCKED)
- Transparency: `rgba.tiff` fixture exists for this; AVIF output path keeps alpha (marketing `hasAlpha: true`, fixed quality-85 encode with transparency). Live pixel check not performed.
- Multi-page: `two-pages.tiff` exists; engine exports the first page only and the UI states this up front. Live run not performed.

## Gap analysis

P0 (missing/broken):
- P0-1 (verification debt, not a shipped defect): no live end-to-end run of `rgba.tiff` → `.avif` was possible in this session (no browser). Before building on this audit, re-verify: upload fixture, click Convert, click Download, confirm filename/format/alpha. Treat all source-derived behaviours above as code-read, not click-verified.

P1 (usability / parity):
- P1-1: No output options. The competitor's own landing copy promises options controlling resolution, quality, and file size; ours encodes AVIF at a fixed quality 85 with no quality/resize control on this pair. Users with portal byte ceilings must detour to Compress/Resize image. (Sized as P1, not P0, because fixed-quality output is a deliberate local-first simplification and the page already cross-links those tools.)
- P1-2: Format-support messaging asymmetry. Our page is explicit that 16-bit, grayscale, and CMYK TIFFs are rejected — good. But rejection happens only after upload + Convert; there is no pre-upload hint naming those encodings, so scanner-TIFF users (a core TIFF audience) may do a wasted round trip. Surface the 8-bit RGB/RGBA requirement in the upload-zone hint text.

P2 (polish):
- P2-1: Competitor pairs each direction with short format explainer cards and hub links (TIFF/AVIF converters); ours instead shows guides + sibling tools (TIFF→PNG/JPG/WebP, Crop, Images to PDF). No change required — noted only so implementers do not copy competitor explainer copy.
- P2-2: Confirm AVIF-acceptance caveat stays visible near Download (current FAQ notes legacy tools/portals may not accept AVIF). Keep as-is; do not soften.

## Intern implementation spec

No rebuild is specified — this pair already ships the standard conversion workflow. Work is verification + two small improvements:

1. **Re-verify end to end (closes P0-1):** upload `tests/fixtures/image-tools/rgba.tiff`, Convert, Download; assert output opens as AVIF at 48×24 with alpha intact and filename `rgba.avif`. Upload `tests/fixtures/image-tools/two-pages.tiff`; assert output is the 12×8 first page only. Upload a 16-bit or CMYK TIFF; assert the rejection message names the 8-bit RGB requirement.
2. **Pre-upload encoding hint (closes P1-2):** in the upload-zone hint, append original wording such as "8-bit RGB or RGBA TIFF, first page used." Keep to one short sentence; reuse existing vocabulary ("first page", "8-bit RGB or RGBA") — do not copy competitor text.
3. **Do not add** quality/resolution settings to this pair as part of this audit (P1-1 is recorded parity context; adding settings changes the fixed pipeline and needs its own spec). Keep cross-links to Compress image / Resize image.
4. **Screens/states to keep:** upload → (no settings) → processing status → result with preview + Download image + Share privately; error strings from `imageMessages` (invalid, dimensions, encode, timeout, worker); limitations list; how-to steps; FAQs.
5. **Responsive/keyboard/accessibility:** standard `BrowserWorkflow` shell — file input reachable by keyboard, visible focus, status/error regions announced (role=status/alert), touch targets ≥ 44 px, works at 360 px width and on iOS/Android browsers. No pair-specific a11y exception.
6. **Edge cases to handle (already in engine; keep covered by tests):** transparency preserved pixel-for-pixel at original dimensions; multi-page → page 1 only with the note visible; 16-bit-depth TIFF rejected; grayscale/CMYK rejected with 8-bit-RGB guidance; EXIF orientation applied; metadata (GPS/camera/ICC) stripped; >16 MB, >4,096 px/side, or >12.5 MP inputs rejected before encode; filename collisions deduped (`name-2.avif`).

## Acceptance checklist

- [ ] `rgba.tiff` converts and downloads as `rgba.avif`, opens as AVIF at source dimensions with transparency intact.
- [ ] `two-pages.tiff` exports the first page only (12×8 still), with the first-page note visible before Convert.
- [ ] A 16-bit (or grayscale/CMYK) TIFF is rejected with a message directing the user to 8-bit RGB.
- [ ] An invalid (non-image) file shows the invalid-file message; no download appears.
- [ ] An over-limit file (>16 MB or >4,096 px/side or >12.5 MP) is rejected with the dimension/limit message.
- [ ] Output is a static single-frame AVIF; no animation controls appear for this pair.
- [ ] Upload hint names the 8-bit RGB/RGBA requirement (P1-2 fix) without competitor-derived wording.
- [ ] Download works keyboard-only; status and error messages are announced to assistive tech.
- [ ] Share-privately flow remains the only network upload path; conversion itself stays fully local.
- [ ] No competitor marketing copy, artwork, or assets appear anywhere in the tool UI or copy.

## Evidence and blockers

- Evidence saved (fetch-captured, not screenshots):
  - `.scratch/workflow-audits/tiff-to-avif/competitor-landing.html` — CloudConvert TIFF→AVIF landing HTML.
  - `.scratch/workflow-audits/tiff-to-avif/ours-public.html` — our public page HTML (HTTP 200).
  - `.scratch/workflow-audits/tiff-to-avif/ours-app.html` — our app page HTML (HTTP 200).
- Screenshots: **none taken** — BLOCKED: no browser attached to this audit session (`browser.not_attached`; `tabs.list` confirmed `connected:false`), so upload/convert/download/record could not be exercised on either site.
- Competitor download observed: **no** (blocked; no upload performed, no paywall or login wall asserted).
- Other blockers: competitor configure/processing/result/reset/error flows all unverified (require JS upload session); our Convert/Download clicks, status strings, and `rgba.tiff`/`two-pages.tiff` live runs unverified (require browser) — code and page copy reviewed instead. No credentials used; no authenticated steps attempted.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
