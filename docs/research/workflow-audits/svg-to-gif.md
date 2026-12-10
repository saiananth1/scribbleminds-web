# Workflow audit — svg-to-gif (Convert SVG to GIF, image)

- Slug: `svg-to-gif`
- Category: image conversion pair (SVG → GIF; SVG inputs rasterize locally, GIF output is a 256-color still)
- Scribbleminds public route: `/image-tools/svg-to-gif/`
- Scribbleminds app route: `/app/svg-to-gif/`
- Competitor: CloudConvert — URL actually used: `https://cloudconvert.com/svg-to-gif` (HTTP 200 via fetch; dedicated SVG→GIF converter page). Fallback catalog `https://cloudconvert.com/image-converter` (HTTP 200) confirms the image-converter family.
- Fixture used: `tests/fixtures/image-tools/local.svg` (182 bytes, self-contained red rect + remote `<image href="https://files.invalid/asset.png">` probe; copied to `.scratch/workflow-audits/svg-to-gif/input-local.svg`)
- Access state: guest (no login, no payment; no credentials used or recorded)
- Date of audit: 2026-12-10
- Method note: no attached in-app browser was available in this session (`browser.tabs.open` → `[browser.not_attached]`), so no live upload, click-through, conversion run, Download click, or screenshots were possible. Competitor steps come from fetched static page content (landing copy, format blurbs, catalog listing); interactive workspace/download behaviour is marked unverified. Our-app steps come from dev-server HTML (both routes HTTP 200 via curl), source code (`src/tools/definitions/svg-to-gif/`, `src/tools/image/image-tool.ts`, `src/tools/image/process-image.ts`, `src/tools/image/formats.ts`, `src/tools/image/conversion-marketing.ts`, `src/components/BrowserWorkflow.astro`), and static analysis of the fixture against the SVG rasterizer.

## Competitor workflow, step by step (CloudConvert SVG to GIF)

Observed from fetched static pages only. Short labels quoted; descriptive copy paraphrased.

1. **Landing / upload screen.** Heading "SVG to GIF Converter". Intro blurb paraphrased: the service converts and rasterizes vector files online, naming SVG, PDF, EPS among supported inputs, with options to control resolution, quality, and file size. Direction selector shows "SVG … to … GIF". Primary control "Select File" plus "or drop your file here" / "Select your file to convert". No SVG→GIF-specific limits, prices, or option values are stated on the static landing.
2. **Configure screen.** Not observed interactively. Landing copy advertises "options to control resolution, quality and file size" — exact controls (width/height, density, quality slider, etc.), defaults, and ranges are unverified. Format blurbs on the page (paraphrased): SVG is described as a scalable XML vector format supporting animation with vector/raster/text content and lossless data compression, editable in drawing software and text editors (links to "SVG Converter"); GIF is described as a 256-color format supporting still and animated images with lossless LZW compression, suited to small low-color web graphics and text (links to "GIF Converter").
3. **Processing state.** Not observed. No spinner/progress labels captured from static copy.
4. **Result screen.** Not observed interactively. No result actions captured.
5. **Download behaviour.** NOT observed (blocked — see below). Advertised vs actual filename, format/extension, size prompts, ZIP-vs-single behaviour, and any Share/Continue actions are unverified.
6. **Reset / add-more / start-over.** Not observed. Static copy names no reset/add-more controls.
7. **Errors and limits.** Not observed interactively. No per-file size, dimension, page/frame, or free-tier quota numbers captured from the fetched SVG→GIF copy. Company footer links observed: About, Security, Blog, Status, Privacy, Terms, Imprint, Contact; auth links "Sign in" / "Sign up" and "Pricing" exist site-wide but no gate was exercised.

## Competitor control inventory

Static-page evidence only; "unverified" means named in copy but not clicked.

| Control | Type | Default / options | What it does (observed vs unverified) |
|---|---|---|---|
| Direction indicator "SVG … to … GIF" | Display | Fixed pair | Communicates conversion direction (observed). |
| "Select File" | Button (landing) | — | Opens file picker (unverified — not clicked). |
| Drop zone ("or drop your file here") | Drop target | — | Accepts dropped files (unverified). |
| Resolution / quality / file-size options | Config controls (per intro blurb) | Unknown | Adjust output raster/encoding (unverified — referenced only in prose). |
| "SVG Converter" / "GIF Converter" links | Cross-links | — | Navigate to family converters (observed as links). |
| "Sign in" / "Sign up" / "Pricing" | Site nav | — | Auth/billing paths (observed as links; never exercised). |

## Our current workflow, step by step

Verified via dev-server HTML + source (no live run).

1. **Landing (public `/image-tools/svg-to-gif/`).** Hero workspace: "Convert SVG to GIF", "Source image" group, "Choose SVG" button, "or drag files here", limits line "SVG (.svg) · 1 file · 16 MB per file". Below: original marketing sections (how conversion works; transparency/color/pixel fidelity — GIF 256-color palette + 1-bit transparency; encoding/file-size/quality; private on-device processing + metadata removal; companion tools with links to SVG→PNG, SVG→WebP, Upscale Image, Images to PDF; cross-device note + Shared files), 4-step how-to (choose/drag SVG ≤ 16 MB / 4,096 px per side / 12.5 MP; review format notes; click Convert; download `.gif` or Share privately), 6 FAQs (1-bit transparency hard edges; dimension choice + fonts/animation exclusion; gradient banding; size/dimension/frame limits; local-only + EXIF stripping; free on all platforms), guides + related tools. `<noscript>` note present. App route (`/app/svg-to-gif/`) renders the same workspace inside the app shell (rail: Compress, Convert, Organize, Edit, Sign, More, Documents, Account) without the marketing sections.
2. **Upload.** "Choose SVG" opens a single-file picker (`accept=".svg,image/svg+xml"`); drag-and-drop onto the zone is equivalent (`BrowserWorkflow.astro` generic `chooseFiles` path). Single file, 16 MB max (`maxInputBytes` in `formats.ts`). Wrong-type/empty/oversize files surface the generic tool error path ("This file could not be read as a supported image…" etc. from `imageMessages`). Post-upload (per `BrowserWorkflow.astro` generic workspace): preview stage + meta line, "Upload again" button, settings area (no conversion-specific fields for this pair — raster size follows the SVG itself), and the "Convert SVG to GIF" submit button (disabled until a valid file is queued).
3. **Configure / options.** None for this pair: no width/height, palette, dithering, background, or quality controls exist. Output size is dictated by the SVG's declared `width`/`height` (or `viewBox` fallback); colour behaviour is fixed (256-color GIF, 1-bit transparency, 8-bit sRGB, metadata stripped). This matches the `conversionDefinition('svg','gif')` construction: `inputs: ['svg']`, no `fields`.
4. **Processing.** Clicking "Convert SVG to GIF" runs `imageProcessor({from:'svg',to:'gif'})`: (a) `rasterizeSvg()` parses XML, rejects `<!DOCTYPE`/`<!ENTITY`, requires a real SVG root, derives integer px size from `width`/`height` attributes (plain number or `px`; `%` falls back to the matching `viewBox` entry), enforces 4,096 px per side / 12.5 MP, pins width/height, strips `animate/animateMotion/animateTransform/set` elements, rasterizes via `<img>` + canvas (scripts and external document requests disabled in image context), and hands a PNG File to the WASM worker as `{...task, from:'png'}`; (b) worker encodes GIF with a ≤256-color palette. Busy state uses the generic status region ("Processing…" pattern) with controls disabled; 35 s worker timeout; abort supported.
5. **Result.** Generic results section: "Your image is ready to download." + a `Download image` row with filename `<base>.gif` (base = sanitized input stem, `image.gif` fallback; duplicate-safe) and human-readable size, plus preview thumbnail and dimensions. "Share privately" path available per how-to (expiring recipient-verified link). No save-to-cloud, no continue-in-another-tool actions.
6. **Reset / start-over.** Generic "Clear selection" ("Clear") empties files/results/errors; "Upload again" re-opens the picker. Any file-list change clears stale results. No one-click "convert again with same file" beyond re-pressing Convert.
7. **Errors and limits (exact strings from `imageMessages`).** Invalid: "This file could not be read as a supported image. Choose a valid file in one of the listed formats." Dimensions: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation." Encode: "The requested image could not be encoded. Try a smaller image or another output format." Timeout: "Processing took too long on this device. Try a smaller image or fewer frames." Worker: "The image processor could not start. Reload the page or try a current browser." Stated limits: `.svg` only, 1 file, 16 MB/file, ≤ 4,096 px per side, ≤ 12.5 MP, self-contained SVG (external stylesheets/fonts/remote images/scripts/SMIL/DOCTYPE-entities excluded), static single-frame output, 8-bit sRGB, metadata removed. All processing local (browser DOM rasterization + WASM).
8. **Edge case exercised (static, single pair as instructed).** Fixture `local.svg` = viewBox-only sizing (`viewBox="0 0 48 24"`, no width/height) + remote `<image href="https://files.invalid/asset.png">`. Traced against `rasterizeSvg`: `%`-or-missing size rule → width/height fall back to viewBox entries → 48×24 px (within limits); `<!DOCTYPE` check passes (no doctype); root parses as SVG; no animation elements to strip; serialization keeps the `<image>` tag but the `<img>`-context raster blocks the `https://files.invalid` fetch, so the remote tile renders as nothing and only the 24×24 red `<rect>` paints on the left half. Expected live result (unverified — no browser run): a 48×24 static `.gif` showing a red square on transparent/blank remainder. This confirms the documented "no external network calls / remote images omitted" behaviour for exactly the fixture's probe. No live conversion, download, or screenshot was executed for it.

## Gap analysis

P0 (missing/broken vs the competitor flow):
- P0-1 Output pixel size is not user-controllable. CloudConvert advertises resolution/quality/file-size options; we rasterize strictly at declared/viewBox size with no width/height/scale input. Oversized-but-valid SVGs can only fail the 4,096 px / 12.5 MP gate — there is no downscale path in-tool (user must hand-edit the SVG or leave for Upscale/Resize, which operate post-raster). If scope stays fixed-size, the hero should state "output size = SVG declared size" up front (partially covered in step-2 notes/FAQ, not in the limits line).
- P0-2 No animated-SVG handling choice. We always strip animation and export the first/static frame; GIF is itself an animation-capable format and the competitor's SVG blurb mentions animation support. Users expecting an animated GIF from an animated SVG silently get a still. Either document the still-only outcome at pick time or reject animated SVGs with guidance — currently it is FAQ-only.

P1 (usability):
- P1-1 No pre-convert size preview. Because output dimensions equal the SVG's declared size, show the detected raster size (e.g. "Detected 48 × 24 px — this will be the GIF size") right after upload instead of surprising users at result time. The data is already computed in `rasterizeSvg`; only the surfacing is missing.
- P1-2 Transparency/quality consequences are post-hoc. The 1-bit-transparency snap and 256-color banding are explained in marketing/FAQ but not in the workspace panel next to Convert; a one-line panel note ("GIF keeps ≤256 colors; soft edges become hard-edged") would set expectations where the click happens.
- P1-3 Result is a dead end for follow-up work. No continue links (Resize for portal dimensions, Upscale up to 4×, sibling formats) on the result row — they exist only in marketing sections below the fold. Add "Next steps" links carrying context, mirroring the site's own companion-tool guidance.

P2 (polish):
- P2-1 Filename always mirrors input stem (`<base>.gif`); repeated converts overwrite in Downloads. Low-risk rename affordance would help.
- P2-2 `%`-sized SVGs without a viewBox fail with the generic invalid-file error, which does not explain the actual cause (no resolvable pixel size). A specific message ("SVG needs explicit pixel width/height or a viewBox") would shorten debugging.
- P2-3 GIF output has no dithering/palette control; flat graphics are fine but gradients band. Documented in FAQ; a quality note in the panel (P1-2) covers this without new controls.

## Intern implementation spec

Implement in this order; all wording is original — do not copy competitor text, artwork, or layout.

1. **Detected-size line after upload (P1-1).**
   - Where: generic image workspace path feeding this tool (`src/tools/tool-workspace.ts` or the SVG branch surfacing `rasterizeSvg` dimensions; if generic, gate on `task.from === 'svg'`).
   - What: after successful parse and before Convert, render "Detected raster size: W × H px — your GIF will be this size." Original wording; reuse `fileSize`/dimension formatting already used in result meta.
   - States: while parsing, "Reading SVG size…"; unparseable → existing invalid-file error (no new strings); oversized → existing dimensions error.
   - Edge cases: viewBox-only (fixture pattern), `%` sizes, missing viewBox + missing px size (invalid path), >4,096 px / >12.5 MP (dimensions error before Convert is enabled).
   - A11y: announce via the existing `data-status` live region only; no new live regions.
2. **In-panel expectation note (P1-2, docs-only change).**
   - Where: `conversionDefinition('svg','gif')` limitations in `src/tools/image/image-tool.ts` + SVG `pixelAndColorBehavior` in `conversion-marketing.ts` (already the source of the panel note).
   - What: ensure the workspace panel shows verbatim: "GIF keeps up to 256 colors with fully transparent or fully opaque pixels only — soft shadows and smooth edges become hard-edged. Output size equals the SVG's declared size." Keep FAQ/marketing wording consistent but do not duplicate the whole FAQ in the panel.
3. **Result continue links (P1-3).**
   - Where: `showResults` equivalent in the image workspace (`src/tools/tool-workspace.ts`), gated to conversion pairs or at least this slug.
   - What: under the Download row, render "Next steps:" + links "Resize image", "Upscale image", "SVG to PNG", "SVG to WebP" pointing at the matching route base (public vs `/app/`). Original lead-in: "Need exact portal dimensions or smoother transparency? Resize, upscale, or re-export the graphic next." Links are plain navigation (no blob handoff — note in code comments).
4. **Animated-SVG surfacing (P0-2, messaging only).**
   - Where: SVG input note (`inputNotes.svg`) + FAQ already stating static output.
   - What: if the parsed SVG contains `animate/animateMotion/animateTransform/set` (already detected for stripping), surface a non-blocking warning via the existing `onWarning` path: "This SVG contains animation — only a still frame is exported." Do not change encode behaviour in this pass.
5. **Responsive / keyboard / a11y (verify, mostly inherited from the generic workspace).**
   - Verify: Choose → file list → Convert → Download is fully keyboard-operable at 360 px; focus moves to status/result heading after Convert; thumbnails `alt=""` decorative with filename caption carrying meaning; status/error regions keep `role="status"`/`role="alert"`; touch targets ≥ 44 px.
6. **Edge cases to cover in tests.**
   - `local.svg` (viewBox-only + remote image): converts to a 48×24 static `.gif`; no network request to `files.invalid` (assert via request watching); red rect present.
   - SVG with `<!DOCTYPE`/`<!ENTITY`: exact invalid-file error, no download row.
   - `%`-sized SVG without viewBox: invalid-file error (later: specific message per P2-2).
   - Animated SVG (`<animate>`): still-frame GIF + animation warning.
   - Oversized SVG (>4,096 px side or >12.5 MP): exact dimensions error.
   - Repeat convert of same stem twice: filenames deduplicate (`name.gif`, `name-2.gif` pattern per processor).

## Acceptance checklist

- [ ] Choosing `local.svg` and clicking "Convert SVG to GIF" downloads `<base>.gif` (48×24 still) with zero requests to external hosts.
- [ ] Detected-size line shows "W × H px" before Convert (item 1); oversized SVGs show the exact dimensions error.
- [ ] Panel note states the 256-color / 1-bit-transparency / declared-size behaviour (item 2).
- [ ] Result row shows Download + size + dimensions; "Next steps" links navigate to the correct route base (item 3).
- [ ] Animated SVG exports a still frame and shows the animation warning (item 4).
- [ ] `<!DOCTYPE`/`<!ENTITY` SVG shows the exact invalid-file error; no download appears.
- [ ] Keyboard-only run (Tab → Choose → Convert → Download) works at 360 px; status/result announcements fire.
- [ ] No file bytes leave the device during conversion (only Share flow may hit network).

## Evidence and blockers

- Screenshots: **0 taken.** No attached browser (`browser.tabs.open` → `[browser.not_attached]`), so landing/upload/options/processing/result screens could not be captured. No PNG screenshots exist under `.scratch/workflow-audits/svg-to-gif/` by design of this blocked session. Do not treat this audit as visually verified.
- Saved evidence instead: `.scratch/workflow-audits/svg-to-gif/ours-public-html.html` (279,402 B, HTTP 200), `ours-app-html.html` (156,673 B, HTTP 200), `competitor-landing-html.html` (50,319 B, HTTP 200, `cloudconvert.com/svg-to-gif`), `competitor-catalog-html.html` (67,230 B, HTTP 200, `image-converter`), `input-local.svg` (fixture copy, 182 B).
- Competitor download: **NOT observed.** No file was uploaded to CloudConvert and no Convert/Download action was executed; filename, format, size prompts, ZIP behaviour, login/paywall prompts, and actual option controls are unknown. Option claims above come from one static landing sentence and are paraphrased.
- Blockers: (1) in-app browser unavailable — full click-through (upload, options, Convert, Download) blocked on both sites; (2) CloudConvert workspace is a JS app unreachable to the fetch reader — post-upload controls, processing UI, quotas, and paywalls unverified; never logged in, never paid, no credentials involved.
- Our-app evidence instead: dev-server HTTP 200 on both routes; source read (`definition.ts`, `processor.ts`, `image-tool.ts`, `process-image.ts` incl. `rasterizeSvg`, `formats.ts`, `conversion-marketing.ts`, `BrowserWorkflow.astro`); static trace of `local.svg` through the rasterizer (viewBox fallback → 48×24; remote `<image>` unrunnable in `<img>` context; animation-strip loop no-op on this fixture).
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Select File", "SVG to GIF Converter", "Sign in", "Sign up") are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
