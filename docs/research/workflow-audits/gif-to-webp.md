# Workflow audit — Convert GIF to WEBP (`gif-to-webp`)

- **Slug:** `gif-to-webp`
- **Category:** Image conversion pair (GIF → WEBP)
- **Scribbleminds public route:** `/image-tools/gif-to-webp/`
- **Scribbleminds `/app/` route:** `/app/gif-to-webp/`
- **Competitor:** CloudConvert — GIF to WEBP
- **Competitor URL actually used:** https://cloudconvert.com/gif-to-webp (loads HTTP 200, dedicated pair page; no redirect to `/image-converter` needed)
- **Fixture:** `tests/fixtures/image-tools/rgba.gif` (155 bytes; `GIF89a` magic; 48×24 px; palette mode `P`; transparency index 1 — verified locally with PIL); animation note via `tests/fixtures/image-tools/motion.gif` (397 bytes; 48×24; 3 frames; animated, loop 2, 70 ms/frame — verified locally with PIL)
- **Access state:** guest fetch for competitor landing content (no login, no upload session); Scribbleminds local dev server (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus tool source (`src/tools/definitions/gif-to-webp/`, `src/tools/image/image-tool.ts`, `formats.ts`, `process-image.ts`, `image-codecs.ts`, `conversion-marketing.ts`). Competitor workspace internals were audited from live landing content fetched 2026-12-10.

## Competitor workflow, step by step (CloudConvert GIF to WEBP)

Landing-content observations only (paraphrased, short labels). No file was uploaded; Convert/Download were not clicked.

1. **Landing / upload screen** — Heading "GIF to WEBP Converter". Pitch line: online image conversion supporting many formats (PNG, JPG, GIF, WEBP, HEIC named); options can control resolution, quality, and file size. Format pickers show "GIF" → "WEBP". Upload block: "Select your file to convert" plus "or drop your file here" with a "Select File" button. Below, short format blurbs: GIF described as an animated-capable format with a 256-color palette and lossless compression using an LZW-style algorithm, frequently used in web publishing and able to hold text and small animations; WebP described as a Google format with lossy and lossless compression. Links to generic GIF and WEBP converter hubs.
2. **Configure screen** — Not observed hands-on. Landing copy implies per-job options (resolution, quality, file size), but no option names, defaults, or ranges were visible in the fetched content. Treated as blocked.
3. **Processing state** — Not observed (blocked: no upload session).
4. **Result screen** — Not observed (blocked: no upload session).
5. **Download behaviour** — Not observed. Filename pattern, size prompt, ZIP-vs-single, share/print/continue actions all unverified. Whether the free download requires signup/payment was not tested — recorded as blocked, not as free.
6. **Reset / add-more / start-over** — Not observed in fetched content.
7. **Errors and limits** — No explicit size/dimension/count caps, quota, or paywall text present in the fetched landing content. Guest quotas or conversion-credit walls after Convert were not tested (blocked).

## Control inventory (competitor — from fetched landing content only; workspace controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| GIF (source picker) | format dropdown | GIF fixed on this pair page | Selects input format | Not observed |
| WEBP (target picker) | format dropdown | WEBP fixed on this pair page | Selects output format | Not observed |
| Select File | button | — | Opens file picker | Not observed |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Not observed |
| Options (resolution / quality / file size) | implied settings | Implied by pitch line only | Adjust output per pitch copy | Not observed — names/defaults unknown |
| Convert | button (implied by converter pattern) | — | Starts server conversion | Not observed |
| Download | button (implied) | — | Saves result | Not observed |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server (public ~279 KB, app ~157 KB HTML); behaviour below traced through `conversionDefinition('gif','webp')`, `imageProcessor({from:'gif',to:'webp'})`, `image-codecs.ts`, and `conversion-marketing.ts` (not hands-on clicked — no browser attached).

1. **Landing / upload screen (`/app/gif-to-webp/`)** — Title "Convert GIF to WebP". File input: "Choose GIF" button + "or drag files here" hint; formats note "GIF (.gif) · 1 file · 16 MB per file". Accepts `.gif`, `image/gif`; single-file only. Behaviour notes shown before upload: still and animated GIF supported; frame timing and looping carry over (GIF timing rounded to nearest centisecond, min 1 cs); animations up to 48 frames and 12 M pixels across full-size frames; caps "up to 16 MB, 4,096 px per side and 12.5 MP"; WebP output keeps transparency with lossless compression. No quality/resolution/size options — conversion pairs expose no settings fields.
2. **Upload validation** — Wrong-type files hit the `invalid` message: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Oversize-dimension files hit `dimensions`: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." GIF detection sniffs `GIF87a`/`GIF89a` magic (`image-codecs.ts` `identify`).
3. **Configure screen** — None by design. Instructions are: choose file → click Convert → download. No knobs for quality, dimensions, or file size (WebP always encodes lossless method 3 with quality 100 when no quality field exists; see step 5).
4. **Processing state** — Standard browser-tool flow (`BrowserWorkflow.astro` + `converter-workspace`): "This tool processes files on your device." Job runs in a module Web Worker (`image-worker.ts`) with a 35 s timeout (`timeout` message); worker-start failure shows `worker` message. Abort via reset/pagehide terminates the worker. `data-run` submit stays disabled until a valid file is staged; `data-choose` disabled until JS ready.
5. **Result screen** — Success line "Your image is ready to download." Encoding path: `readImages` coalesces multi-frame GIFs (`images.coalesce()` when >1 frame), normalizes to 8-bit sRGB, strips metadata; `convert(images,'webp')` writes animated WebP when >1 frame (loop + per-frame delays carried over within the 48-frame / 12 M-pixel ceiling) or single-frame lossless WebP otherwise. GIF binary transparency resolves to full 8-bit WebP alpha via coalescing. Output filename follows the shared pair rule `<stem>.webp` (base sanitized, `-2` dedup suffix on collisions) per `process-image.ts`.
6. **Download behaviour** — "Download image" link (blob URL + `download` attribute); when eligible, a "Share privately" dialog hosts the file behind an expiring link locked to one verified recipient email. No ZIP (single-file tool), no print action.
7. **Reset / add-more / start-over** — Single-file tool: re-choosing/dragging replaces the file; `Clear selection` / `Upload again` / app-shell reset clears results. No multi-file add-more by design.
8. **Errors and limits** — Caps: 1 file, 16 MB in (`maxInputBytes`), 4,096 px per side, 12.5 MP (`maxDimension`/`maxPixels`), ≤48 frames and ≤12 M animation pixels (`maxFrames`/`maxAnimationPixels`). Still + animated GIF accepted (unlike PNG input which rejects sequences). Encode failure → `encode` message; timeout → `timeout` message.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification possible in this audit** — upload, Convert click, animated-WebP result render, Download filename/bytes, and Share dialog were traced in source but never executed. A hands-on browser session is required before treating any step above as verified. (Process gap, not a product gap.)
2. **No quality/size controls vs competitor promise** — competitor pitch explicitly offers resolution/quality/file-size options; ours is fixed lossless WebP (method 3) with no settings UI. Users wanting a smaller lossy WebP or an exact byte ceiling must leave for Compress/Resize. If scope stays one-click lossless-with-animation, this is by design — but it is the largest functional gap vs the competitor.

### P1 (usability)

1. **No still-vs-animated cue pre-Convert** — the same static notes cover both, but a still GIF exports one frame while an animated GIF exports multi-frame WebP. A post-decode line ("3 frames detected — animation and loop count will be kept." vs "Still GIF — single-frame WebP.") would prevent surprise outputs.
2. **No lossy-size path advertised in the workspace** — the marketing body links Compress/Resize, but the post-result panel should surface them contextually (e.g. under Downloads: "File too big? Compress image · Resize image") since lossless animated WebP can still be large.
3. **Fixed output filename with no rename** — always `<stem>.webp`; repeated conversions of same-named sources rely on browser dedup naming.

### P2 (polish)

1. **Sibling-pair discovery is marketing-section only** — GIF→PNG/JPG/AVIF links live below the fold; a compact "Also convert to: PNG · JPG · AVIF" row near the Convert button would match the any-to-any expectation the competitor catalog sets.
2. **No frame/dimension readout pre-download** — result carries `{width, height}` internally; surfacing "48 × 24 px · 3 frames · lossless WebP" beside the download confirms the motion-preservation claim.

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose GIF" + "or drag files here" + "GIF (.gif) · 1 file · 16 MB per file" + behaviour notes. **Do now:** no change.
2. **File loaded (pre-Convert)** — keep file chip + "Convert GIF to WebP" primary button. **Do now:** add a read-only motion line under the chip derived from decode: "Still GIF detected — exports a single-frame WebP." vs "{n} frames detected — animation, timing, and loop count will be kept (up to 48 frames)." (copy from the existing animation rule; no new decode path).
3. **Processing** — keep "This tool processes files on your device." + disabled controls + `aria-busy` + existing timeout/worker error messages. **Do now:** no change.
4. **Result** — keep "Your image is ready to download." + "Download image" + conditional "Share privately". **Do now:** append a meta line "<W> × <H> px · {n} frame(s) · lossless WebP · <bytes>" beside the download, and a helper row under Downloads: "Need it smaller? Compress image · Resize image" (plain links to the two app routes).
5. **Error states** — keep all current messages verbatim (`invalid`, `dimensions`, `encode`, `timeout`, `worker`). **Do now:** no change.
6. **Reset** — keep replace-by-rechoose + `Clear selection` / `Upload again` + shell reset. **Do now:** no change.

### Copy (original wording — do not copy competitor text)

- Still line: "Still GIF detected — exports a single-frame WebP."
- Animated line: "{n} frames detected — animation, timing, and loop count will be kept (up to 48 frames)."
- Result meta: "{width} × {height} px · {frames} frame(s) · lossless WebP · {size}".
- Helper row: "Need it smaller? Compress image · Resize image".
- No new marketing claims; keep the existing "lossless WebP (method 3)" wording.

### Responsive

- ≤640 px: file chip stacks above the Convert button; motion/meta/helper lines wrap to two lines; no horizontal overflow at 360 px; touch targets ≥44 px (already true — verify only).

### Keyboard / accessibility

- Convert button keeps focus-visible ring; status/error live regions unchanged (`role="status"`, `role="alert"`).
- New motion/meta/helper lines are plain text (no focus stops); helper links are normal keyboard-reachable links.
- `aria-busy` during processing unchanged.

### Edge cases

- Still transparent GIF (fixture `rgba.gif`: 48×24, transparency index 1): accepted; still line shown; WebP exports 48×24 single frame with transparency preserved as full alpha.
- Animated GIF (note `motion.gif`: 48×24, 3 frames, loop 2): accepted; animated line shown; WebP exports animated with loop + per-frame delays (rounded to nearest cs, min 1 cs).
- >48 frames or >12 M animation pixels: rejected with `dimensions` message; no partial result left behind.
- Oversize (>16 MB, >4,096 px/side, >12.5 MP): rejected with `invalid`/`dimensions` respectively before any encode.
- Non-GIF (e.g. PNG renamed to .gif): rejected with `invalid` (magic sniff `GIF87a`/`GIF89a` fails).
- Re-convert after result: allowed; new result replaces the old Downloads row; filename dedup (`-2`) on collision.

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/rgba.gif`, Convert downloads a 48×24 single-frame `.webp` with the still line shown and transparency intact.
- [ ] Upload `tests/fixtures/image-tools/motion.gif`, Convert downloads an animated `.webp` (3 frames, loop + timing carried over) with the animated line shown.
- [ ] Renamed non-GIF file shows the `invalid` message; no result row appears.
- [ ] Over-frame (>48) or oversize-dimension GIF shows the `dimensions` message.
- [ ] Result row shows "{width} × {height} px · {frames} frame(s) · lossless WebP · {size}" and the "Compress image · Resize image" helper links work.
- [ ] Share privately flow (when eligible) still opens the expiring-link dialog.
- [ ] 360 px viewport: no horizontal overflow; touch targets ≥44 px.
- [ ] Keyboard-only run (choose → Convert → download) completes with accurate status announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive captures (landing, upload, configure, processing, result) could not be taken for either site. Screenshot folder `.scratch/workflow-audits/gif-to-webp/` was created and is empty.
- **Competitor download observed: no.** Convert/Download, option defaults, filename pattern, ZIP-vs-single, quotas, and any signup/paywall were not exercised — recorded as blocked, not as requirements. The generic `/image-converter` catalog was also fetched to confirm the GIF converter hub exists.
- **Our download observed: no (hands-on).** `<stem>.webp` lossless-method-3 output with animation carry-over is verified in source (`image-codecs.ts` `readImages`/`convert`/`prepareOutput`, `process-image.ts` filename rule) and both routes serve HTTP 200, but no file was uploaded or downloaded in a live browser.
- **Pair edge case (source-verified, hands-on blocked):** fixtures parse as valid inputs — `rgba.gif` is `GIF89a` 48×24 still with transparency index 1 (matches the still + alpha-preserved path); `motion.gif` is 48×24 3-frame animated with loop 2 (matches the ≤48-frame animated carry-over path). Hands-on confirmation (upload each fixture, check still/animated line, open downloaded WebP frame count and transparency) is deferred to a browser-attached session.
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, walk every control, capture Download filename/size, record any login/paywall) from a browser-attached session, save captures to `.scratch/workflow-audits/gif-to-webp/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
