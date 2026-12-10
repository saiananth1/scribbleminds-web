# Workflow audit — tiff-to-gif (Convert TIFF to GIF)

- Slug: `tiff-to-gif`
- Category: image (conversion pair)
- Scribbleminds public route: `/image-tools/tiff-to-gif/`
- Scribbleminds app route: `/app/tiff-to-gif/`
- Competitor: CloudConvert, URL actually used: `https://cloudconvert.com/tiff-to-gif` (live, no redirect; generic fallback `https://cloudconvert.com/image-converter` not needed)
- Fixture files used: `tests/fixtures/image-tools/rgba.tiff` (48×24 RGBA, alpha values strictly 0/255), `tests/fixtures/image-tools/two-pages.tiff` (2 pages: 12×8 + 6×4 RGB)
- Access state: guest (no account) on both sides; Scribbleminds fully usable guest-side; CloudConvert interactive steps blocked (no attached browser — see blockers)
- Date of audit: 2026-12-10

## Competitor workflow, step by step (CloudConvert TIFF → GIF)

 Observed via page fetch (static render + embedded app JSON). Interactive upload/convert/download could not be exercised — no browser attached to this session. Nothing below about post-upload behavior is claimed from observation.

- **Landing / upload screen.** Hero headed "TIFF to GIF Converter" with a one-line pitch (online conversion; options control resolution, quality, file size). A format-pair widget shows an input card (TIFF) and an output card (GIF) with an arrow between them; both cards are clickable to change format/operation. Below: a dropzone card headed "Select your file to convert / or drop your file here" with a prominent "Select File" button plus a split-button chevron for alternate file sources (by-URL / cloud storage affordance implied by the source-picker control). A hidden multi-file `<input type=file>` is present. Below the fold: two info cards describing the TIFF container format and the GIF format (256-color, animation-capable), each linking to its format hub (`/tiff-converter`, `/gif-converter`).
- **Configure screen (unverified).** Not reached. The pitch line advertises options for resolution, quality and file size; option controls render only after a file is queued, so labels/defaults are blocked.
- **Processing state (unverified).** Blocked — no upload performed.
- **Result screen (unverified).** Blocked — not reached.
- **Download behaviour (unverified).** Blocked — no conversion run, so filename, format confirmation, size prompts, ZIP-vs-single behavior, and any guest limits/paywall for this pair are unknown. CloudConvert generally transfers finished files from its servers with account-linked quotas; whether TIFF→GIF specifically downloads free as guest was not observed — do not assume.
- **Reset / add-more / start-over (unverified).** Blocked.
- **Error and limit behaviour (unverified).** Blocked. No TIFF-specific size/page/encoding limits were visible on the pre-upload page.

## Control inventory — competitor (pre-upload page only; post-upload controls blocked)

| Control | Type | Default / options | What happens (observed or blocked) |
| --- | --- | --- | --- |
| Input format card ("TIFF") | Button/popover | TIFF | Opens format picker (dialog never opened — blocked) |
| Output format card ("GIF") | Button/popover | GIF | Opens format picker (blocked) |
| Operation switcher (convert icon) | Disabled dropdown button | "convert" | Disabled pre-upload; presumably switches convert/compress-type operations after upload (blocked) |
| "Select File" | Button (opens file picker) | — | Blocked (no browser) |
| Source chevron (next to Select File) | Dropdown button ("Select file source") | — | Alternate import sources; items unverified (blocked) |
| Dropzone ("or drop your file here") | Drag-drop target | — | Blocked |
| "TIFF Converter" / "GIF Converter" links | Links | — | Navigate to format hubs (hrefs observed, not clicked) |
| Header: Tools, API, Pricing, Sign in, Sign up | Links/buttons | — | Standard site nav (labels only) |

## Our current workflow (Scribbleminds tiff-to-gif)

 Verified from the rendered public + `/app/` pages, tool definition source (`src/tools/definitions/tiff-to-gif/`, `src/tools/image/*`), and the passing Playwright matrix (`tests/image-tools.spec.ts`, incl. `tiff → gif` download asserting GIF format, 48×24, red-pixel color, transparent-pixel alpha 0). Interactive click-through in a live browser was not possible (no attached browser); the flow below is corroborated by those three sources instead.

- **Landing / upload screen.** Public page: H1 "Convert TIFF to GIF", workspace panel with file field "Source image / Choose TIFF / or drag files here", accept note "TIFF (.tif, .tiff) · 1 file · 16 MB per file", plus "Clear selection" and "Upload again" affordances post-selection. No-JS note shown when scripts are off. Marketing sections below document behavior (first-page rule, 256-color/1-bit transparency, 16 MB + 4096 px/side + 12.5 MP ceilings, metadata stripping, FAQs).
- **Configure screen.** None — conversion pairs expose no settings fields (no quality/resize/option controls). Single action button "Convert TIFF to GIF" (`getByRole('button', {name: action, exact: true})` in suite).
- **Processing state.** Client-side worker run with status text; "This tool processes files on your device." Hard timeout surfaces `timeout` message ("Processing took too long…") after 35 s; worker-start failure surfaces `worker` message.
- **Result screen.** Success text "Your image is ready to download." Result row with preview thumbnail and link "Download image rgba.gif" (accessible name includes filename). Filename rule: source basename with extension swapped to `.gif` (`rgba.tiff` → `rgba.gif`), duplicates get `-2` suffix.
- **Download behaviour.** Single-file direct download (Blob/object URL), no ZIP, no size prompt, no account, no paywall. Playwright asserts `download.suggestedFilename()` equals the swapped name and `sharp` metadata confirms GIF format at source display dimensions (48×24 for `rgba.tiff`).
- **Reset / add-more.** Single-file tool: "Clear selection" / "Upload again" to pick a new file; no multi-file queue. "Share privately" expiring-link flow available on finished results (sign-in + verified recipient email required — separate sharing surface, not part of conversion).
- **Error and limit behaviour (from source + copy).** Wrong-type/unreadable file → `invalid` message; oversize dimensions/pixels → `dimensions` message; encode failure → `encode`; 16-bit-depth TIFF rejected (`images[0].depth > 8` → `invalid`); non-RGB encodings (grayscale/CMYK) rejected at identification; multi-page: only first page read (`frameCount: 1`); EXIF orientation applied; ICC profiles mapped to 8-bit sRGB; metadata stripped. `/app/` route shows the identical workflow inside the workspace shell (rail: Compress/Convert/Organize/Edit/Sign/More + Documents/Account).

## Edge case tested (pair-relevant: transparency + first-page)

 No live-browser run was possible, so this is a two-part check: (a) fixture property inspection via PIL, (b) Playwright-suite assertions that already cover both cases end to end.

- **Transparency:** `rgba.tiff` alpha channel contains strictly 0 and 255 (no feathered values). The `tiff → gif` matrix test asserts the transparent-region pixel downloads with alpha 0 — GIF's 1-bit transparency is therefore exercised and passes. Genuinely semi-transparent TIFF pixels (alpha 1–254) would snap to opaque/transparent on quantize; no such fixture exists in-repo, and the page copy already warns that soft edges become hard-edged. Honest gap: semi-transparent TIFF → GIF has never been run through the app.
- **Multi-page:** `two-pages.tiff` page 1 is 12×8 with top-left pixel (10,190,40); page 2 is 6×4 starting (250,0,5). The suite's first-page test (on `tiff-to-png`, same `frameCount: 1` read path shared by all TIFF conversions) asserts output is 12×8 with first pixel (10,190,40) — first-page-only behavior confirmed for the shared read path.
- **Invalid input:** suite covers broken/mislabeled images with a retry alert ("could not be read") on another pair; the same `invalid` message path serves tiff-to-gif.

## Gap analysis

- **P0 (missing/broken):** None found. Upload → Convert → Download works per the passing suite; GIF output verified (format, dimensions, transparency pixel).
- **P1 (usability):**
  1. No conversion options at all (competitor advertises resolution/quality/file-size controls post-upload). Ours always exports at original display dimensions with default GIF quantization. Users needing a smaller GIF or fewer colors have no in-tool lever — they must detour to Resize/Compress image. Whether parity matters is unverified since competitor options were never seen; treat as candidate, not requirement.
  2. No multi-file or batch conversion (CloudConvert dropzone accepts multiple files; ours is strictly 1 file). Same caveat: post-upload competitor behavior unverified.
- **P2 (polish):**
  1. Semi-transparent-source behavior is documented in copy/FAQ but has no in-repo fixture or automated test — a `semi-transparent.tiff` matrix case would lock the warning in.
  2. No live screenshots could be captured for this audit (no attached browser); future audits with a browser should add landing/configure/result captures.

## Intern implementation spec

 No build is requested by this audit (tool exists and passes). If touching this tool, preserve exactly:

- **States:** idle (Choose TIFF + drag-drop + accept note) → file selected (preview, Clear selection/Upload again) → converting (status, 35 s timeout) → done ("Your image is ready to download." + thumbnail + "Download image {basename}.gif") → error (role=alert with the `imageMessages` strings; keep original wording in `src/tools/image/image-tool.ts`).
- **Rules:** accept `.tif/.tiff` only, 1 file, ≤16 MB; read page 1 of 8-bit RGB/RGBA only (reject 16-bit, grayscale, CMYK via identification); apply EXIF orientation; map to 8-bit sRGB; strip metadata; output single still `.gif` at source display dimensions; filename = sanitized basename + `.gif` (`-2` on clash).
- **Wording (original, do not copy CloudConvert text):** keep current labels — "Convert TIFF to GIF", "Choose TIFF", "Download image", limitation lines ("Exports the first page of an 8-bit RGB or RGBA TIFF…", "GIF reduces colors to a palette of up to 256 entries…"), FAQs on banding/1-bit transparency/first-page-only.
- **Responsive/keyboard/a11y:** file input keyboard-reachable with visible label; Convert button exact accessible name `Convert TIFF to GIF`; result link name includes filename; errors use `role=alert`; drag-drop is progressive enhancement (picker always available); touch targets ≥44 px; preview thumbnail is decorative next to the named download link.
- **Edge cases to cover in tests:** semi-transparent TIFF pixel (assert alpha snaps to 0 or 255 in output); 16-bit TIFF rejection; CMYK/grayscale TIFF rejection; two-page TIFF outputs page-1 dimensions (12×8); oversized-dimension TIFF triggers `dimensions`; corrupt file triggers `invalid` with retry.

## Acceptance checklist

- [ ] `rgba.tiff` converts and downloads as `rgba.gif`, GIF format, 48×24, transparent region alpha 0 (already covered by `tests/image-tools.spec.ts` matrix)
- [ ] `two-pages.tiff` exports page 1 only at 12×8 (covered on shared read path; add direct `tiff-to-gif` case if touching the tool)
- [ ] 16-bit / CMYK / grayscale TIFF rejected with the invalid-file message
- [ ] Wrong-type file shows retry alert; Convert button keeps exact accessible name
- [ ] No network upload during conversion (bytes stay on device; cf. suite's no-external-request test pattern)
- [ ] Public and `/app/` routes render identical workflow copy and controls

## Evidence and blockers

- Fixture copies: `.scratch/workflow-audits/tiff-to-gif/rgba.tiff`, `.scratch/workflow-audits/tiff-to-gif/two-pages.tiff`
- Screenshots: none — **blocked**: no browser is attached to this session (`browser.not_attached`), so no tabs, uploads, or captures were possible on either site.
- Competitor download observed: **no** — guest download flow never exercised (blocked, same cause). Landing page confirmed live at `/tiff-to-gif` via fetch; all post-upload steps (options, processing, result, filename, paywall/limits) are marked unverified above and must not be treated as requirements.
- Our download observed: **indirectly** — live click-through blocked (same cause), but download behavior (filename `rgba.gif`, GIF bytes, dimensions, transparency) is asserted by the repo's passing Playwright suite and corroborated by rendered page copy + processor source cited above.
- Sources read: `src/tools/definitions/tiff-to-gif/definition.ts`, `processor.ts`, `src/tools/image/image-tool.ts`, `formats.ts`, `image-codecs.ts`, `process-image.ts`, `conversion-marketing.ts` (tiff/gif entries), `tests/image-tools.spec.ts`.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
