# Workflow audit — Convert TGA to JPG (`tga-to-jpg`)

- **Slug:** `tga-to-jpg`
- **Category:** Image conversion pair (TGA → JPG)
- **Scribbleminds public route:** `/image-tools/tga-to-jpg/`
- **Scribbleminds `/app/` route:** `/app/tga-to-jpg/`
- **Competitor:** CloudConvert — TGA to JPG
- **Competitor URL actually used:** https://cloudconvert.com/tga-to-jpg (page loads normally, HTTP 200; dedicated TGA→JPG converter, no redirect needed)
- **Fixture:** `tests/fixtures/image-tools/red-and-transparent.tga` (4,652 bytes; header id-length 0, no color map, type 2 = uncompressed true-color, 32-bit, 48×24 px; exact-size match 18 + 0 + 48·24·4 = 4,626 + 26-byte footer = 4,652, so it satisfies the `identifyTga` footer/exact-size check)
- **Access state:** guest for competitor landing content (no login); Scribbleminds dev server local (no account exists in this product)
- **Date of audit:** 2026-12-10
- **Browser availability:** no desktop browser attached to this audit session, so no interactive upload/click/Download walkthrough or screenshots were possible on either site. Our side was audited from the running dev server (HTTP 200 on both routes) plus the conversion source (`image-tool.ts`, `conversion-marketing.ts`, `formats.ts`, `image-codecs.ts`, `process-image.ts`, `BrowserWorkflow.astro`, `tool-workspace.ts`, `browser-workflow.ts`). Competitor internals were audited from the live landing page content (fetched 2026-12-10, markdown + HTML).

## Competitor workflow, step by step (CloudConvert TGA to JPG)

Only the pre-upload landing state was observed (fetched page content). Post-upload steps were **not** observed — no file was uploaded, so configure/processing/result/download claims below are marked blocked.

1. **Landing / upload screen** — Hero headed "TGA to JPG Converter" with a short pitch (converts image files online; options can control resolution, quality, and file size). Two format cards show the direction: input card "TGA", arrow/"to" control, output card "JPG"; both cards are clickable to change format. Drop zone card headed "Select your file to convert" with "or drop your file here" hint, a "Select File" primary button, and a source-selector chevron (alternate upload sources). The file input accepts multiple files. Below the fold: two format-explainer cards (TGA — Truevision adapter, supports uncompressed and compressed images at 8–32 bits per pixel, used in game development/computer graphics, supports alpha; JPG — Joint Photographic Experts Group, lossy compression widely used in web publishing), each linking to its format converter page.
2. **Configure screen** — Not observed hands-on (blocked: no upload performed). The landing copy states that options can control resolution, quality, and file size, implying a per-file options/convert panel after import, but no control labels, defaults, or quality values were captured.
3. **Processing state** — Not observed (blocked).
4. **Result screen** — Not observed (blocked). No evidence on the fetched content about result list layout, per-file status, or continue actions.
5. **Download behaviour** — Not observed (blocked). Filename pattern, format/size prompts, ZIP vs single-file handling, and whether download is free without signup/payment were not verified — never invent this; treat as blocked.
6. **Reset / add-more / start-over** — The file input carries the `multiple` attribute, so multi-file batch import is supported at the markup level. No explicit "add more", "convert more", or "start over" label was observed on the fetched content (blocked).
7. **Errors and limits** — No explicit size/dimension caps, free-tier quotas, or paywall/login triggers are stated on the fetched converter content. Guest conversion quotas and any wall before Convert/Download were **not** tested (blocked).

## Control inventory (competitor — from fetched page content; post-upload controls not hands-on verified)

| Label (paraphrased) | Type | Default / options | What happens | Validation |
| --- | --- | --- | --- | --- |
| Input format card ("TGA") | button/popover | TGA | Opens format picker to change input | — |
| Direction switcher (arrow control) | button | disabled pre-upload | Swaps/converts direction (disabled until a file is present) | Not exercised |
| Output format card ("JPG") | button/popover | JPG | Opens format picker to change output | — |
| Select File | primary button | — | Opens file picker (accepts TGA, multiple) | Not exercised |
| Source selector (chevron beside Select File) | dropdown button | — | Alternate upload sources | Not exercised |
| Drop zone ("drop your file here") | drag-and-drop target | — | Same as Select File | Not exercised |
| Post-upload options (resolution, quality, file size) | implied by page copy | — | Tune output before converting | **Blocked — never rendered in this audit** |
| Convert / Download | implied | — | Run conversion, save output | **Blocked — not observed** |

## Our current workflow, step by step (Scribbleminds today)

Verified: both routes return HTTP 200 from the dev server; workspace behaviour below is traced through `BrowserWorkflow.astro` + `tool-workspace.ts` + `browser-workflow.ts` + image engine source (not hands-on clicked — no browser attached).

1. **Landing / upload screen (`/app/tga-to-jpg/`)** — Drop zone with "Choose TGA" button and "or drag files here" hint; formats note "TGA (.tga, .tpic) · 1 file · 16 MB per file". File input accepts `.tga, .tpic, image/x-tga`, single-file only. Public page adds the marketing subtitle (browser-local, original dimensions, transparent regions composited on white), trust bullets, six feature blocks, 4-step how-to, six FAQs, related-tool links, and guides.
2. **Upload validation** — Single-file cap (1 file, 16 MB max) enforced by the generic workflow; wrong-type picks rejected with the invalid-file message ("This file could not be read as a supported image…"). TGA sniffing (`identifyTga`): files ≥30 bytes with the `TRUEVISION-XFILE.` footer pass immediately; otherwise header must be uncompressed true-color (type 2, no color map), 24/32-bit, dimensions 1–4096 px per side, and byte length must equal the exact pixel-data size (optionally + 26 footer bytes). RLE-compressed, color-mapped, or 16-bit TGA fails detection → invalid-file error. Fixture `red-and-transparent.tga` passes (type 2, 32-bit, exact 4,626 + 26 footer). Dimension caps: 4,096 px/side, 12.5 MP.
3. **Configure / workspace screen** — Generic converter workspace (`data-generic-workspace`): preview stage with zoom toolbar (zoom out/in 50–200%, Fit, live % readout, file count), file meta line ("name (size)"), "Upload again" button, panel headed "Convert TGA to JPG" with the Convert action button, status line (`role="status"`), error summary, results section, and the local-processing note plus limitations list (uncompressed 24/32-bit note, JPG-white-flatten note, 4,096 px/12.5 MP note, 8-bit sRGB/metadata-stripped note). No quality/resize settings — conversion pairs expose no fields.
4. **Processing state** — Submit runs the Magick-WASM worker (`imageProcessor({ from: 'tga', to: 'jpg' })`): `ping` + `read`, dimension check, EXIF-orient/ICC→sRGB/strip/depth-8 normalization, then encode JPG at quality 92 with alpha removed against white (`backgroundColor White + alpha Remove`). Abort via page navigation; 35 s worker timeout surfaces the timeout message.
5. **Result screen** — Status "Your image is ready to download." Results list row: thumbnail (`result-image`), "<stem>.jpg · <size>", "Download image" link (blob URL + `download` attribute; original stem preserved, extension swapped to `.jpg`), and a Share button when the result is share-eligible (opens the private expiring-link dialog locked to one verified email).
6. **Reset / add-more / start-over** — No add-more (single file; "Upload again" reopens the picker to replace the file). "Clear selection" empties files/pages/results with an announcement; app-shell reset button aborts and clears, returning focus to "Choose TGA".
7. **Errors and limits** — Inline per-group errors for wrong-type/multi/oversize/empty picks; processing failures surface invalid/dimensions/encode/timeout/worker messages. Hard caps: 1 file, 16 MB in, 4,096 px/side, 12.5 MP, still-image only (TGA has no animation path). RLE/color-mapped/16-bit TGA rejected with the invalid-file message (marketing + FAQ explain the restriction and point at TGA→PNG/WebP for alpha).
8. **Edge case (TGA alpha + footer, static trace only — no live run):** 32-bit alpha is preserved at decode (`Alpha in 32-bit files is preserved`) and then reliably flattened onto white at JPG encode (`MagickColors.White` + `AlphaAction.Remove`, quality 92), so the fixture's transparent regions must export as white, not black/haloed. Footer-bearing files pass `identifyTga` via the magic-footer branch regardless of exact-size arithmetic. Both behaviours are code-traced, not executed — needs a one-click browser confirmation.

## Gap analysis

### P0 (missing / broken)

1. **No interactive verification in this audit** — upload of `red-and-transparent.tga`, workspace preview render, Convert run, white-flatten check, and Download/Share were traced in code but never executed (no browser attached). A hands-on pass is required before treating any step above as verified. (Process gap, not a product gap.)
2. **TGA preview likely shows placeholder or broken image** — `renderFilePreview` paints `image/*` files via `<img>` on an object URL, but browsers cannot decode TGA natively; depending on OS file-type sniffing the preview may fall through to the "Ready to process" placeholder or a broken `<img>`. Competitor presumably renders a server-side thumbnail. Confirm hands-on; if broken, route TGA (and other non-renderable inputs) to the placeholder path with accurate alt text.

### P1 (usability)

1. **No output quality control vs competitor's quality/size options** — CloudConvert's page copy promises resolution/quality/file-size options; ours encodes JPG at fixed quality 92 with no settings UI (all conversion pairs share this). Users needing a smaller JPG must discover Compress Image afterward (marketing does link it). Consider an optional quality selector later — but keep the default one-click path.
2. **RLE/compressed TGA rejected while competitor claims compressed-TGA support** — CloudConvert's format blurb says TGA supports uncompressed *and* compressed images; ours accepts uncompressed 24/32-bit true-color only. Users exporting RLE TGA from game/video pipelines hit the invalid-file error. Mitigation exists (FAQ + how-to explain the restriction), but a decode upgrade would close the functional gap.
3. **16-bit and color-mapped TGA rejected** — same class as (2); competitor blurb implies 8–32-bit depth support. At minimum the invalid-file error for TGA could name the unsupported variant ("RLE-compressed / color-mapped / 16-bit TGA isn't supported — re-save as uncompressed 24/32-bit true-color") instead of the generic message.

### P2 (polish)

1. **Result filename is fixed-pattern** — always `<stem>.jpg` with dedup suffix; no rename option. Fine for single-file flow, noted for consistency.
2. **No transparent-background color choice** — flatten is always white (#FFFFFF), correctly documented. A background-color picker (white/black/custom) would help users compositing for dark contexts, but adds settings UI to a deliberately settings-free pair.
3. **Single-file only while competitor accepts batches** — competitor's picker is `multiple`; ours caps at 1 file. Consistent with all Scribbleminds conversion pairs (by design — TGA game-asset batches are a plausible future batch story, not a requirement).

## Intern implementation spec (original wording, buildable without re-reading CloudConvert)

> Scope guard: implement only items marked **Do now** unless a follow-up ticket says otherwise. Everything runs locally in the browser; no uploads, no accounts.

### Screens and states

1. **Empty state (no file)** — keep current hero: "Choose TGA" + "or drag files here" + "TGA (.tga, .tpic) · 1 file · 16 MB per file". **Do now:** no change.
2. **File selected (pre-convert)** — generic workspace appears: preview stage + zoom toolbar (50–200%, Fit), meta "name (size)", "Upload again", panel "Convert TGA to JPG" with Convert button, status line, limitations list. **Do now:** no layout change; verify what a real `.tga` shows in the preview stage (placeholder vs broken `<img>`, see item 4).
3. **Processing** — Convert → status shows the processing message, controls disabled, then "Your image is ready to download." **Do now:** no change.
4. **TGA preview fallback — Do now:** in the preview painter, treat TGA (and any input the browser cannot render via `<img>`) as non-renderable: show the file-name placeholder card ("Ready to process on this device.") with `alt`/caption text instead of a broken image element. Detect via a small allow-list of natively renderable mime types (jpg/png/gif/webp/avif/svg/bmp/ico) rather than `type.startsWith('image/')`. Keep zoom toolbar visible but disabled in placeholder state (already the pattern for unknown files).
5. **Result** — keep "Download image" (`<stem>.jpg`) + conditional Share exactly as today. **Do now:** no change.
6. **Error states** — keep all current messages verbatim. **Do now:** add one TGA-specific invalid message used when sniffing/decoder rejects a TGA-shaped file: "This TGA uses RLE compression, a color map, or 16-bit color, which isn't supported. Re-save it as uncompressed 24-bit or 32-bit true-color TGA and try again." Trigger: file extension/mime is TGA-like but `identify` returns undefined or the Magick read throws `invalid`. All other inputs keep the generic message.
7. **Reset** — keep "Upload again", "Clear selection", and app-shell reset exactly as today. **Do now:** no change.

### Copy (original wording — do not copy competitor text)

- Preview placeholder caption: keep "Ready to process on this device."
- New TGA error: "This TGA uses RLE compression, a color map, or 16-bit color, which isn't supported. Re-save it as uncompressed 24-bit or 32-bit true-color TGA and try again."
- All other strings unchanged.

### Responsive

- ≤640 px: keep current stacking (preview above panel); Convert button full-width ≥48 px touch target (already); no horizontal overflow at 360 px.
- Preview thumbnail caps at existing max-height; no change.

### Keyboard / accessibility

- "Choose TGA" keeps `aria-describedby` hint+error wiring; Convert is the form submit (Enter works); status uses `role="status"`, errors use `role="alert"`; error summary takes focus on failure (already).
- Placeholder change must keep an accessible name for the preview region (file name + "Ready to process on this device.").
- Zoom buttons keep labels/aria-live % readout; disabled state uses `disabled` (already).

### Edge cases

- Fixture `red-and-transparent.tga` (48×24, 32-bit + footer): decodes, transparent pixels flatten to white, downloads as `red-and-transparent.jpg`.
- RLE-compressed TGA → new targeted error (item 6), no partial result left behind.
- Color-mapped / 16-bit TGA → same targeted error.
- Footer-less uncompressed 24/32-bit TGA with exact byte size → accepted (header branch of `identifyTga`).
- Oversize (>16 MB), over-dimension (>4,096 px side or >12.5 MP) → existing size/dimension errors, unchanged.
- Re-convert after "Upload again" replaces result; stale Downloads cleared (already via workspace reset path).

## Acceptance checklist

- [ ] Upload `tests/fixtures/image-tools/red-and-transparent.tga`, Convert downloads `red-and-transparent.jpg` (48×24, opaque, transparent areas white).
- [ ] Pre-convert preview shows the file-name placeholder card, not a broken image; zoom controls disabled-gracefully.
- [ ] RLE-compressed TGA fixture shows the new targeted error, no result row.
- [ ] Color-mapped or 16-bit TGA shows the same targeted error.
- [ ] Oversize/over-dimension TGA shows existing size/dimension errors.
- [ ] "Upload again" replaces the file and clears stale results; "Clear selection" returns to the empty state with focus on "Choose TGA".
- [ ] Download + conditional Share both work; Share dialog copy unchanged.
- [ ] 360 px viewport: no horizontal overflow; Convert ≥44 px touch target.
- [ ] Keyboard-only full run (choose → Convert → download) completes with accurate status announcements.

## Evidence and blockers

- **Screenshots taken: 0.** No desktop browser is attached to this audit session (`browser.not_attached`), so interactive screenshots (landing, upload, workspace, processing, result) could not be captured for either site. Screenshot folder `.scratch/workflow-audits/tga-to-jpg/` was created and is empty.
- **Competitor download observed: no.** Configure/processing/result/download steps for CloudConvert are unverified — the landing page (format cards, drop zone, format blurbs) was fetched and is quoted above in paraphrase; guest quotas, paywalls, exact download filename, and post-upload options are blocked, not requirements.
- **Our download observed: no (hands-on).** "Convert TGA to JPG" → `<stem>.jpg` output is verified in source (`imageProcessor` filename rule, `prepareOutput` white-flatten + quality 92, `showResults` "Download image" link) and both routes serve HTTP 200, but no file was uploaded or downloaded in a live browser.
- **Fixture:** `tests/fixtures/image-tools/red-and-transparent.tga` (4,652 bytes, 48×24, 32-bit uncompressed + `TRUEVISION-XFILE.` footer) — satisfies the TGA alpha + footer edge case at the byte level (header/identify arithmetic verified with Python); the live flatten-to-white behaviour still needs a browser run.
- **Follow-up to unblock:** re-run the interactive portion (upload fixture to both sites, Convert on ours, options/Convert/Download capture on CloudConvert with filename + size, wall/price-note check) from a browser-attached session, save captures to `.scratch/workflow-audits/tga-to-jpg/`, and amend this file's blocked claims.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
