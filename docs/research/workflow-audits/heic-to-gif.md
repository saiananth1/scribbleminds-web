# Workflow audit: heic-to-gif

- Slug: `heic-to-gif`
- Category: image conversion pair (HEIC -> GIF)
- Our public route: `http://127.0.0.1:4321/image-tools/heic-to-gif/`
- Our app route: `http://127.0.0.1:4321/app/heic-to-gif/`
- Competitor: CloudConvert
- Competitor URL actually used: `https://cloudconvert.com/heic-to-gif` (live, 200, no redirect; generic catalog at `https://cloudconvert.com/image-converter` lists the HEIC entry)
- Fixture: `tests/fixtures/image-tools/still.heic` (514 bytes, ISO Media HEIF/HEVC still photo, no alpha; decodes to 48 x 24)
- Access state: guest (no login) on both sites
- Date of audit: 2026-12-10
- Browser: real headless-Chrome click-through on BOTH sites (Playwright, `run-audit.mjs` + `run-cc.mjs`). Upload + Convert + Download executed on ours (both routes); upload + Options + Convert executed on CloudConvert, where the job was refused by the guest credit quota.

## Competitor workflow, step by step

Observed live (screenshots + DOM). Descriptive copy paraphrased; only short control labels quoted.

1. Landing / converter page (`cc-01-landing.png`): heading "HEIC to GIF Converter", intro line stating online conversion with adjustable settings, input card "HEIC" and output card "GIF" with a swap control between them, and a dropzone panel headed to the effect of "Select your file" with "or drop your file here", a split "Select File" button (chevron for alternate import sources), and format explainer cards below (HEIC: phone-camera still format, roughly half the size of JPG; GIF: 256-color animation format, lossless LZW) each linking to its format hub.
2. Upload screen (`cc-02-after-upload.png`): the dropzone is replaced by a staged file row showing "still.heic", "514 B · HEIC Image", a per-row "Convert" action, an input-format chip "HEIC", an output-format dropdown "GIF", an "Options" button, and a remove X. Sticky bottom bar: status "1 file ready to convert", "Convert with AI", "Add more files" (with chevron), and a large red "Convert" primary button.
3. Configure screen (`cc-03-options.png`): "Options" dialog with two collapsible sections and an "Apply" button plus X close:
   - Resolution: "Width" (px) and "Height" (px) numeric fields, blank by default, hinted as output pixels (leave blank to keep source size).
   - Image: "Strip" Yes/No radio (default No), described as removing metadata such as EXIF data.
   - No GIF-specific controls were offered in this dialog (no palette size, dither, quality, or animation settings — expected, since a still HEIC has no animation).
4. Processing / result state (`cc-05-converting.png`): never reached — clicking the main "Convert" button submitted the job and the row immediately reported FAILED (see limits below). No progress UI, result row, or Download link was rendered.
5. Download behaviour: NOT observed (blocked — see limits). Filename pattern, single-vs-ZIP behaviour, and post-download actions are unverified.
6. Reset / add-more / start-over: "Add more files" control (multi-file batch) and per-row X remove were rendered but not clicked; post-failure reset flow unverified.
7. Errors / limits (exact observed strings): red banner "Conversion credits exceeded" with "Your daily limit of 10 conversion credits exceeded. You can buy credits to continue using this service." and a "Buy credits" button; file row badge "FAILED" with "Your account has run out of conversion credits". Guest quota was already exhausted at audit time (plausibly burned by parallel audits from the same egress IP hitting the same guest pool); no payment or account was created, so conversion and download could not be exercised.

## Competitor control inventory (actually rendered and observed)

- Header nav: Tools menu, API menu, Pricing link, Sign in, Sign up, dark-mode toggle.
- Input format card "HEIC" and output format card "GIF": each opens the format picker (not clicked).
- Swap-direction control between the cards (not clicked).
- Dropzone: "Select File" split button (file picker + source-switcher chevron), "or drop your file here", hidden multi-file input (`input[type=file]` count: 1).
- Staged file row: filename + byte size + detected type ("514 B · HEIC Image"), per-row "Convert" (disabled before staging completes), input chip, output dropdown (GIF), "Options" button, remove X.
- Bottom bar: "1 file ready to convert" status, "Convert with AI", "Add more files" + chevron, red "Convert" primary button (enabled; clicked).
- Options dialog: "Resolution" section (Width px, Height px), "Image" section ("Strip" Yes/No, default No), "Apply" button, X close (Esc also closes).
- Failure display: "Conversion credits exceeded" banner + "Buy credits" button; per-row "FAILED" badge.
- Footer/format links: "HEIC Converter" hub, "GIF Converter" hub, About/Security/Blog/Status/Privacy/Terms/Imprint/Contact.

Post-quota controls (Download, add-more after success, result share actions) were not rendered and are NOT inventoried as observed fact.

## Our current workflow (Scribbleminds today)

Verified live on both routes with real upload, Convert click, and download.

1. Landing (`/image-tools/heic-to-gif/`, `ours-01-landing.png`): H1 "Convert HEIC to GIF", blue hero dropzone with "CHOOSE HEIC" button + "or drag files here", limits line "HEIC (.heic, .heif) · 1 file · 16 MB per file", trust bullets (browser-local, exact display dimensions in 8-bit sRGB with 256-color palette, 16 MB / 4,096 px / 12.5 MP ceilings), editorial sections (how it works, transparency/color fidelity, encoding/file-size & GIF banding, privacy/metadata removal, companion tools, compatibility), 4-step How-To, 6 FAQs, related-tool links (HEIC to JPG/PNG/WebP, Crop, Images to PDF), standard footer. Share-privately dialog shell present but closed.
2. App (`/app/heic-to-gif/`, `app-01-landing.png`): same workspace in the slim app chrome (left rail, slim header, no editorial sections).
3. Upload: single file only (`minFiles 1, maxFiles 1`, `accept=".heic,.heif,image/heic,image/heif"`), 16 MB per file / 16 MB total. After staging, both routes swap the hero view for the workspace shell: left preview pane (filename + byte size + "Upload again") and right panel with title "Convert HEIC to GIF", blue "Convert HEIC to GIF" button, "1 file selected." status, local-processing note, and the four limitation bullets (`ours-02-uploaded.png`, `ours-05-public-uploaded-full.png`).
4. Configure: no user-facing option fields for this pair (`fields` empty). Fixed behaviour is documented in-page: primary still only, exact display dimensions, 8-bit sRGB, 256-color palette, metadata stripped. No width/height or metadata-strip toggles exist (contrast with competitor Options).
5. Processing: clicking Convert runs the local WASM pipeline; the 514-byte fixture finished in under a second ("STATUS mid-run" already read the success text). 35 s worker timeout with "Processing took too long" message; abort supported.
6. Result (`ours-04-result.png`, `app-03-result.png`): success text "Your image is ready to download.", "Your result" card with "still.gif · 148 B · 48 × 24 px", blue "Download image" button and "Share privately" button. Filename rule (from `process-image.ts`): source basename minus extension + `.gif` (`still.heic` -> `still.gif`), deduplicated with `-2`, `-3` suffixes.
7. Reset: "Upload again" button; no batch add-more (single-file tool). `data-clear` control not rendered in this flow.
8. Download (OBSERVED via click): `download="still.gif"`, `blob:` href; saved 148 bytes, magic `GIF89a`, sharp-verified as `gif` 48 x 24. No prompt, no ZIP, no login/paywall. Zero page errors on either route.
9. Errors / limits (exact strings in `image-tool.ts` + `formats.ts`):
   - Wrong type / unreadable: "This file could not be read as a supported image. Choose a valid file in one of the listed formats."
   - Over dimension/pixel ceiling: "This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation."
   - Sequence brand detected (`hevc/hevs/msf1/avis`-style brands): "Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported."
   - Encode failure: "The requested image could not be encoded. Try a smaller image or another output format."
   - Ceilings: 16 MB, 4,096 px per side, 12.5 MP; still photo only; auxiliary images, HDR gain maps, depth maps, EXIF/GPS dropped.

Edge case probed live (1 pair): mislabeled input — PNG bytes uploaded as `fake.heic` on the app route. The worker's `identify()` returns `png`, which mismatches `task.from === 'heic'`, and the UI shows the exact invalid-format error above with no Download link (`app-02-wrong-format.png`). No fixture was mutated (in-memory buffer only).

## Gap analysis

P0 (missing/broken vs the competitor flow):
- None found in the defined scope: still-HEIC -> still-GIF conversion, limits, error strings, filename rule, and download are all wired and were verified end to end by click.

P1 (usability, vs competitor pattern):
- P1-1 No staged preview for HEIC. After upload the preview pane shows a broken-image glyph (Chrome cannot render HEIC in `<img>`) with only filename + size. Users cannot visually confirm the right photo before converting. Competitor shows at least filename/type/size in the row; neither side previews HEIC pixels, but rendering our own WASM-decoded thumbnail post-staging would be a differentiator.
- P1-2 No output-size control. Competitor offers blank-by-default Width/Height fields to shrink output before export; ours always exports exact display dimensions, forcing a round-trip through Resize Image for portal limits. Same gap as the sibling heic-to-png audit.
- P1-3 Single-file only: competitor dropzone accepts multiple files ("Add more files"); ours caps at 1 file with no batch queue or ZIP download.

P2 (polish):
- P2-1 GIF banding surprise: photographic HEIC content quantizes to 256 colors (visible banding on gradients). The page FAQ covers this, but the result card could carry a one-line hint ("Photo gradients may show banding — try PNG or WebP for smooth tones") with links, pre-empting support confusion.
- P2-2 Competitor's metadata-strip toggle defaults to keep EXIF; ours always strips. Ours is the more private default — keep it, but the contrast is worth one line in the privacy section (already implied by "metadata stripped" bullets; no change needed unless product wants a toggle).
- P2-3 No "convert another" shortcut preserving scroll position; "Upload again" returns to the top dropzone.

## Intern implementation spec

Build/change only what is listed; no competitor assets or copy.

1. Keep the existing single-file flow unchanged: dropzone -> staged workspace + Clear/"Upload again" -> fixed-option panel -> Convert HEIC to GIF (`data-run`) -> status -> result with Download image + Share privately + Upload again.
2. Preserve exact strings: choose "CHOOSE HEIC" / "Choose HEIC", limits "HEIC (.heic, .heif) · 1 file · 16 MB per file", success "Your image is ready to download.", download "Download image", processing note "This tool processes files on your device.", and the four limitation bullets (still-HEIC primary-only; GIF 256-color/1-bit-transparency note; 4,096 px / 12.5 MP; 8-bit sRGB, metadata removed).
3. Preserve filename rule: `<sanitized-basename>.gif`, duplicates get `-2`, `-3`. Sanitize `/ \x00-x1f` to `_`, fall back to `image.gif`.
4. Preserve validation mapping: unidentified/mismatched bytes -> `invalid`; over 4,096 px/side or 12.5 MP -> `dimensions`; sequence brands -> `sequence`; post-decode encode mismatch -> `encode`; worker boot failure -> `worker`; 35 s stall -> `timeout`.
5. Suggested P1 addition (optional, behind existing patterns): add "Max width / Scale %" fields reusing the resize-field pattern so users can cap GIF bytes before export; default to original dimensions so current behaviour is unchanged. No quality/palette sliders (GIF output has no tunable encoder params in `prepareOutput` — quantization is fixed).
6. Suggested P1 addition (optional, larger): after staging, run the already-decoded WASM bitmap (or a downscaled canvas copy) as the preview `<img>` src so HEIC photos show a real thumbnail instead of the broken-image glyph. Guard with the existing abort/timeout path; on failure keep the current filename-only display (never block Convert on preview).
7. Responsive/keyboard: keep dropzone keyboard-operable (Enter/Space on Choose), keep `aria-live` error region, keep focus on result heading after conversion, keep 48 px Convert target on mobile.
8. Do not add login, paywall, cloud import, or multi-file batch in this task.

## Acceptance checklist

- [ ] Dropping `still.heic` stages one file, enables Convert, shows "1 file selected."
- [ ] Clicking Convert produces `still.gif` (magic `GIF89a`, 48 x 24, 8-bit sRGB, opaque) with success text and a working Download.
- [ ] Oversize file (>16 MB or >4,096 px/side or >12.5 MP) shows the dimensions error, no Download.
- [ ] Non-HEIC file (e.g. PNG bytes named `.heic`) shows the invalid-format error, no Download.
- [ ] Sequence-brand HEIC shows the still-only (`sequence`) error.
- [ ] Output filename sanitization and `-2` dedup work as specified.
- [ ] Share privately remains optional and never blocks Download.
- [ ] Page works keyboard-only and at 360 px width with no clipped controls.

## Evidence and blockers

- Evidence saved under `.scratch/workflow-audits/heic-to-gif/`:
  - `ours-01-landing.png` — public hero (dropzone, limits, trust bullets).
  - `ours-02-uploaded.png` / `ours-05-public-uploaded-full.png` — public workspace after staging (viewport + full page).
  - `ours-03-processing.png` — post-click state (conversion already complete; instant for this fixture).
  - `ours-04-result.png` — public result card (`still.gif · 148 B · 48 × 24 px`, Download + Share privately).
  - `app-01-landing.png`, `app-02-wrong-format.png` (mislabeled-file error), `app-03-result.png`.
  - `ours-download-still.gif` — actual download (148 bytes, `GIF89a`, sharp: gif 48x24).
  - `cc-01-landing.png`, `cc-02-after-upload.png` (staged row), `cc-03-options.png` (Resolution + Strip dialog), `cc-04-before-convert.png`, `cc-05-converting.png` (credit-quota failure state).
  - `ours-public-html.html` (281 KB), `ours-app-html.html` (158 KB), `competitor-landing-html.html` (60 KB).
  - `run-audit.mjs`, `run-cc.mjs` — the exact scripts used (re-runnable).
- Our download observed: YES (clicked on public route; `still.gif`, 148 B, verified GIF89a/48x24). Repo Playwright matrix (`tests/image-tools.spec.ts`, heic row) independently asserts heic->gif format, 48x24 dimensions, and red-pixel content.
- Competitor download observed: NO (blocked — guest "daily limit of 10 conversion credits exceeded … buy credits"; exact wording captured in screenshot + section above. No login, quota purchase, or credentials used).
- Other blockers: competitor post-quota flow (processing UI, result row, Download, filename, add-more-after-success) could not be verified and must not be treated as requirements. `cc-03-after-convert.png` is a no-op duplicate (click landed on the disabled per-row Convert) and carries no signal.
- No source files edited; only this audit file and the `.scratch` evidence folder were written.
- Competitor text policy: page copy is paraphrased throughout; only short control labels ("Select File", "Convert", "Options", "Apply", "Buy credits", "FAILED") are quoted verbatim.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used). The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
