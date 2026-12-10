# Workflow audit — bmp-to-jpg (Convert BMP to JPG, image)

- Slug: `bmp-to-jpg`
- Category: image conversion pair (BMP → JPG)
- Scribbleminds public route: `/image-tools/bmp-to-jpg/`
- Scribbleminds app route: `/app/bmp-to-jpg/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/bmp-to-jpg` (fetched 2026-12-10; page resolved HTTP 200 via fetch reader; dedicated BMP→JPG pair page exists, no redirect needed)
- Fixture used: `tests/fixtures/image-tools/red-and-transparent.bmp` (verified: `file` reports PC bitmap Windows 3.x, 48×24×24-bit, 3,510 bytes; header parse: `BM` magic, 24 bpp, BI_RGB uncompressed, 48×24 — opaque, no alpha channel despite the filename)
- Access state: guest (no login, no account, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`browser.tabs.open` → `browser.not_attached`), so competitor click-through/upload/Download could not be performed. Competitor steps below come from the fetched static page content (landing copy, listed controls, published format notes); interactive workspace/download behaviour is marked unverified. Our-app steps were verified live with Playwright against the running dev server (`http://127.0.0.1:4321`, desktop-chromium + mobile-webkit), including a real upload→convert→download run and a wrong-format edge case, plus screenshots captured via Playwright.

## Competitor workflow, step by step (CloudConvert BMP to JPG)

Observed from the fetched static page only. Short labels quoted; descriptive copy paraphrased.

1. **Landing / upload screen.** Heading "BMP to JPG Converter". Intro copy (paraphrased): converts image files online, supports many formats including PNG, JPG, GIF, WebP and HEIC, and offers options to control resolution, quality and file size. Prominent "Select your file to convert" heading with "or drop your file here." guidance and a "Select File" button. A format-pair selector shows BMP → JPG tiles. Short format blurbs follow: BMP described (paraphrased) as a Windows bitmap format that stores pixel data device-independently via a file header, supporting color and grayscale models with a color table; JPG described (paraphrased) as a lossy format with roughly 10:1–20:1 compression that shrinks files while keeping visual quality, widely used in web publishing. Links to a BMP converter hub and a JPG converter hub.
2. **Configure screen.** Not observed interactively. The landing copy advertises conversion options controlling image resolution, quality and file size, but no option labels, defaults, or ranges were captured (JS app shell; fetch reader sees only static content).
3. **Processing state.** Not observed. No spinner/progress labels captured.
4. **Result screen.** Not observed. No result actions, preview, or filenames captured.
5. **Download behaviour.** NOT observed (blocked — see below). Filename, format, size prompts, ZIP-vs-single behaviour, and any free-tier gating are unknown. No Download/Convert button was clicked and no file was uploaded.
6. **Reset / add-more / start-over.** Not observed.
7. **Errors and limits.** Not observed. No per-file size caps, dimension caps, or quota/paywall text were captured from the fetched copy.

## Competitor control inventory

Everything below is static-page evidence only; "unverified" means the control is named in page copy/structure but was not clicked.

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| "Select your file to convert" + "or drop your file here." | Drop zone prompt | — | Communicates upload entry points (observed in copy). |
| "Select File" | Button (landing) | Plus a file-source selector chevron (per generic converter widget structure) | Opens file picker / alternate sources (unverified — not clicked). |
| Format-pair tiles "BMP → JPG" | Format selectors | Input BMP, output JPG | Choose conversion direction/formats (observed as selected pair; switching unverified). |
| Format blurb links ("BMP Converter", "JPG Converter") | Cross-links | `/bmp-converter`, `/jpg-converter` | Navigate to format hubs (observed as links; targets not visited). |
| Resolution / quality / file-size options | Configure controls (per landing copy) | Unknown defaults/ranges | Tune output (unverified — labels and behaviour unknown). |
| Convert / Download | Primary + result actions | — | Run conversion, save output (unverified — not reached). |

## Our current workflow, step by step

Verified live via Playwright against the dev server (both routes HTTP 200) plus source reads (`src/tools/definitions/bmp-to-jpg/`, `src/tools/image/image-tool.ts`, `image-codecs.ts`, `formats.ts`, `conversion-marketing.ts`).

1. **Landing (`/image-tools/bmp-to-jpg/`).** H1 "Convert BMP to JPG". Hero drop zone (blue panel, image icon) with "Source image" label, "CHOOSE BMP" button and "or drag files here". Limits line: "BMP (.bmp) · 1 file · 16 MB per file". Below: subtitle, three trust bullets (browser-local; exact dimensions with white-backdrop compositing; `.bmp` up to 16 MB / 4,096 px / 12.5 MP), six marketing feature blocks, 4-step how-to, 6 FAQs, sibling/related tool links. Screenshot `01-landing.png`.
2. **Upload.** Clicking "CHOOSE BMP" opens a single-file picker (`accept=".bmp,image/bmp,image/x-bmp"`); drag-and-drop works the same. Pick-time validation rejects wrong types inline in a status node: `"scene.png" is not a supported file type. Choose BMP (.bmp).` (verified live with a PNG upload — message appears, no alert role, no download offered). After a valid pick the file chip shows (e.g. `red-and-transparent.bmp (3.4 KB)`) with an image preview (zoom − / % / + / Fit controls) and an "Upload again" button. Screenshot `02-uploaded.png`.
3. **Configure.** There are no user-facing options — no quality, resolution, or background-color controls. Behaviour is fixed and stated up front in the limitations list: "Reads uncompressed or run-length encoded 24-bit and 32-bit BMP bitmaps. Alpha in 32-bit BMPs is preserved." / "JPG is lossy. Transparent pixels are composited on white." The primary button reads "Convert BMP to JPG".
4. **Processing.** Clicking the button runs the local Magick-WASM pipeline: `identify()` requires `BM` magic + length > 54; `readImages` decodes via Bmp codec (single frame), enforces ≤ 4,096 px per side and ≤ 12.5 MP (`dimensions` error otherwise), normalizes to 8-bit sRGB, strips metadata; `prepareOutput` sets white background, removes alpha, quality 92. Status announces progress; controls are busy-disabled during the run.
5. **Result.** Status "Your image is ready to download." plus a "Your result" card: `red-and-transparent.jpg · 321 B · 48 × 24 px` with "Download image" and "Share privately" buttons (verified live — output downloaded as genuine JPEG, `sharp` metadata `format: jpeg`, 48×24, red pixel intact). Download filename = source basename + `.jpg`. "Share privately" opens the expiring recipient-verified link dialog. Screenshot `03-result.png`. The `/app/` shell (left rail, reset button, Sign in) frames the same workspace.
6. **Reset / start-over.** "Upload again" replaces the file; changing the selection clears the prior result. Header reset control restores the empty state.
7. **Errors and limits (exact strings).** Wrong type at pick time: `"<name>" is not a supported file type. Choose BMP (.bmp).` Worker failures use shared strings: `This file could not be read as a supported image…` (invalid), `This image exceeds the dimension or frame limits…` (dimensions), `The requested image could not be encoded…` (encode), `Processing took too long…` (timeout), `The image processor could not start…` (worker). Stated limits: 1 file, 16 MB max, 4,096 px per side, 12.5 MP, 24/32-bit uncompressed-or-RLE BMP. All processing is local; metadata (GPS, camera serials, ICC) is stripped. No login, watermark, or paywall anywhere.

## Gap analysis

P0 (missing/broken vs the competitor flow):
- None found that breaks the core job: upload → convert → download works end to end, verified on desktop and mobile engines.

P1 (usability):
- P1-1 No output controls vs competitor's advertised resolution/quality/file-size options. Ours is fixed at quality-92 JPEG, original dimensions. A quality selector (and/or a target-size path via the existing Compress tool) is the largest functional gap; at minimum the page should keep pointing quality-sensitive users to Compress Image (partially done via feature links).
- P1-2 No multi-file or batch conversion. Ours accepts exactly 1 file; whether the competitor pair page allows queues is unverified, so treat batch support as a possible (not confirmed) gap — do not build on this audit alone.

P2 (polish):
- P2-1 Fixed white-matte background with no color choice. Competitor option details are unverified, so this is a polish note only: a matte-color picker would help logo-on-transparent BMP workflows, but white is the documented, tested default.
- P2-2 The 24-bit fixture named "red-and-transparent" is opaque, so the white-compositing path had no live transparent-BMP exercise in this audit (the shared Playwright matrix asserts white-composite only for alpha-marked fixtures; BMP is marked non-alpha). A 32-bit transparent BMP fixture would pin the matte behaviour.

## Intern implementation spec

Implement in this order; each item is self-contained. Do not copy competitor text, artwork, or layout — all wording below is original and ready to use.

1. **Quality selector (P1-1, optional feature).**
   - Where: `src/tools/definitions/bmp-to-jpg/` (new `fields` entry via `imageDefinition`) + `prepareOutput` in `image-codecs.ts` (already accepts a `quality` param; JPG path uses `quality ?? 92`).
   - What: add a "Quality" slider/segmented control, default 92, range 50–100, labelled with the existing original copy style, e.g. helper text "Higher keeps photographic detail; lower shrinks the file." Wire the value into the existing `quality` argument of `encode()`; no engine changes needed.
   - States: changing quality after a result clears the result (follow the existing `afterChange` pattern) and re-enables "Convert BMP to JPG".
   - Edge cases: quality extremes still produce a valid JPEG (`verifyOutput` asserts `identify(bytes) === 'jpg'`); keep filename `<base>.jpg` regardless of quality.
   - A11y: native `<input type="range">` with visible value, keyboard-operable, announced via the existing status region.

2. **Transparent-BMP coverage (P2-2, test only).**
   - Where: `tests/image-tools.spec.ts` scenario matrix + `tests/fixtures/image-tools/`.
   - What: add a 32-bit 48×24 BMP fixture with a transparent right half; assert `bmp → jpg` exports white `[255,255,255,255]` at the probed pixel (mirror the existing `alpha` branch: `if (target === 'jpg') expect(…).toEqual([255, 255, 255, 255])`) and `bmp → png` keeps alpha 0. Mark the bmp scenario entry alpha `true` only if the new fixture replaces the current one — prefer adding a separate test to avoid disturbing the matrix.

3. **Wrong-file message check (already implemented — lock in).**
   - Where: existing pick-time validation; add a regression test asserting `"<name>" is not a supported file type. Choose BMP (.bmp).` appears and no Download link is offered (this audit verified it manually; codify it).

4. **Responsive / keyboard / a11y (verify).**
   - Verify: drop zone reachable and operable at 360 px width; "CHOOSE BMP" is a real button (keyboard-focusable); preview zoom controls labelled; status/error nodes use `role="status"`/`role="alert"` appropriately; result filename caption is plain text (decorative preview `alt=""`).

## Acceptance checklist

- [ ] Choosing `red-and-transparent.bmp` and clicking "Convert BMP to JPG" downloads `red-and-transparent.jpg`, a valid JPEG at 48×24 with the red region intact.
- [ ] "Convert BMP to JPG" is disabled until a valid file is queued; wrong-type picks show `"<name>" is not a supported file type. Choose BMP (.bmp).` with no download offered.
- [ ] A 32-bit transparent BMP exports JPG with transparent areas composited to solid white (no dark halos); PNG/WebP siblings of the same file keep alpha.
- [ ] Files over 16 MB or dimensions over 4,096 px / 12.5 MP are rejected with the exact dimension-limit message.
- [ ] Result card shows `<base>.jpg` with human-readable size and `W × H px`; "Download image" and "Share privately" both work; no upload/login/paywall is required.
- [ ] If the quality selector is built: default 92, range 50–100, changing it clears the stale result, and output stays valid JPEG at all settings.
- [ ] No file bytes leave the device during conversion (only an explicit Share action hits the network).

## Evidence and blockers

- Screenshots (Playwright, desktop-chromium, `http://127.0.0.1:4321/image-tools/bmp-to-jpg/`): `.scratch/workflow-audits/bmp-to-jpg/01-landing.png` (hero drop zone, limits line, trust bullets), `02-uploaded.png` (file chip + preview), `03-result.png` (result card `red-and-transparent.jpg · 321 B · 48 × 24 px`, Download/Share buttons, limitations list).
- Our download: OBSERVED. `red-and-transparent.bmp` (3,510 B) → `red-and-transparent.jpg` (321 B), JPEG verified via `sharp` (`format: jpeg`, 48×24, red-dominant pixel), in the repo matrix test `bmp to jpg downloads the expected format, dimensions and color` — 2 passed (desktop-chromium, mobile-webkit).
- Edge case tested on ours: uploading `scene.png` (PNG) to bmp-to-jpg shows `“scene.png” is not a supported file type. Choose BMP (.bmp).` and offers no download (verified live; temporary probe spec, since removed).
- Competitor download: NOT observed. No file was uploaded to CloudConvert and no Convert/Download action was executed (in-app browser unavailable in this session: `browser.tabs.open` → `browser.not_attached`; the pair page is a JS app unreachable to the fetch reader). Option labels/defaults, processing UI, result actions, filename behaviour, and any login/paywall prompts are unknown.
- Blockers: (1) no attached browser tab — full competitor click-through blocked on both sites; (2) CloudConvert interactive workspace is a JS app — post-upload controls, quotas, and paywalls unverified; never logged in, never paid, no credentials involved.
- Our-app evidence instead: dev-server HTTP 200 on both routes; source files read (`definition.ts`, `processor.ts`, `image-tool.ts`, `image-codecs.ts` incl. `identify`/`readImages`/`prepareOutput`/`verifyOutput`, `formats.ts` limits, `conversion-marketing.ts` BMP/JPG profiles); Playwright specs `tests/image-tools.spec.ts` (bmp matrix row) and ad-hoc wrong-format + screenshot probes (temporary, removed after run).
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Select File", "Select your file to convert", "BMP to JPG Converter") are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
