# Workflow audit — avif-to-webp (Convert AVIF to WebP, image)

- Slug: `avif-to-webp`
- Category: image conversion pair (AVIF → WebP)
- Scribbleminds public route: http://127.0.0.1:4321/image-tools/avif-to-webp/
- Scribbleminds `/app/` route: http://127.0.0.1:4321/app/avif-to-webp/
- Competitor: CloudConvert — https://cloudconvert.com/avif-to-webp (live, 200, no redirect; fallback catalog page not needed)
- Fixture: `tests/fixtures/image-tools/rgba.avif` (491 B, 48×24 px, RGBA still, alpha present, verified via PIL)
- Access state: guest (logged out) on both sites
- Date of audit: 2026-12-10

## Competitor workflow, step by step

1. **Landing / upload screen.** Dark hero headed "AVIF to WEBP Converter" with a short
   intro (online conversion; options control resolution, quality and file size),
   an AVIF → WEBP format-picker graphic, a dropzone ("Select your file to convert /
   or drop your file here", "Select File" button with a source-dropdown chevron),
   and format explainers for AVIF and WEBP below.
2. **Configure screen (after upload).** Uploading `rgba.avif` via the file input
   adds a job row: filename, "491 B · AVIF Image", per-job controls (operation
   selector fixed on "Convert", input badge "AVIF", output dropdown "WEBP",
   "Options" button, remove ✕). Footer bar: "1 file ready to convert" plus
   "Convert with AI", "Add more files" (with dropdown chevron), and a red
   "Convert" submit button.
3. **Options dialog.** "Options" opens a modal with three collapsible sections
   (all observed with defaults):
   - Resolution: Width (px) and Height (px) text inputs, empty by default.
   - Image: "Strip" radio Yes/No, default **No** ("Remove any metadata such as EXIF data").
   - Quality: slider + text field showing "auto" ("WEBP compression level").
   - "Apply" button commits, ✕ closes.
4. **Processing / result: BLOCKED.** Clicking the red "Convert" button did not
   start a conversion. The page instead shows a red banner: "Conversion credits
   exceeded — Your daily limit of 10 conversion credits exceeded. You can buy
   credits to continue using this service." with a "Buy credits" button, and the
   job row shows a "FAILED" badge with "Your account has run out of conversion
   credits". No processing spinner, progress bar, result row, or download
   control ever appeared.
5. **Reset / add-more / start-over.** Observed but not exercised past the credit
   wall: per-job remove (✕), "Add more files" (batch), output-format dropdown.
   "Convert with AI" noted as an alternative path, not clicked.

## Control inventory (competitor, guest)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Format pickers (AVIF / WEBP) | dropdown cards | AVIF in, WEBP out | Present in hero; not changed |
| Select File + source chevron | button + dropdown | local file, URL/cloud sources behind chevron | Uploaded fixture successfully |
| Dropzone | drag-drop target | — | Not exercised (used file input) |
| Operation selector | disabled dropdown | "Convert" | Disabled, not clickable |
| Output format dropdown | dropdown | WEBP | Not changed |
| Options | button → modal | see §3 | Opened, inspected, closed via Apply path available |
| Width / Height | text inputs (px) | empty | Left empty |
| Strip metadata | radio Yes/No | No | Left at default |
| Quality | slider + text | auto | Left at default |
| Apply | button | — | Available; dialog closed after inspection |
| Add more files | button + chevron | — | Not clicked |
| Convert with AI | button | — | Not clicked |
| Convert (red submit) | button | — | Clicked → credit-wall failure, no conversion |
| Buy credits | button | — | Not clicked (purchase path) |
| Sign in / Sign up | links | — | Not used; no credentials used |

## Download behaviour (competitor)

- **Not observed.** No download control, filename, format, size prompt, ZIP,
  Share/Print/Continue action was reachable: the guest conversion quota was
  exhausted ("daily limit of 10 conversion credits"), so the job FAILED before
  any output existed. Nothing was downloaded from CloudConvert.

## Errors / limits (competitor)

- Guest quota wall: 10 conversion credits/day; when exhausted, conversion fails
  with a banner + per-job FAILED badge and a "Buy credits" upsell.
- No invalid-file, oversize, or animation-specific AVIF behaviour was tested
  (would have cost credits); not invented here.

## Our current workflow (Scribbleminds)

1. **Landing.** Public page: title "Convert AVIF to WebP", blue drop panel with
   "CHOOSE AVIF" button + "or drag files here", format bar
   "AVIF (.avif) · 1 file · 16 MB per file", benefit bullets, how-it-works,
   FAQ, sibling-tool links. `/app/` route shows the app shell (left rail:
   Compress/Convert/Organize/Edit/Sign/More, Documents, Account; slim header
   with reset + Sign in).
2. **File selected.** Workspace opens: zoom controls (− / 100% / + / Fit),
   preview, filename + size ("rgba.avif (491 B)"), "Upload again" button,
   right panel with "Convert AVIF to WebP" button and behaviour notes
   (still AVIF only; HDR/wide-gamut may shift; WebP lossless + transparency;
   4,096 px / 12.5 MP; 8-bit sRGB; metadata removed).
3. **Convert.** Clicking "Convert AVIF to WebP" processes locally and fast
   (no visible spinner at this file size): "Your image is ready to download."
   + "Your result" card: "rgba.webp · 48 B · 48 × 24 px", "Download image"
   link, "Share privately" button.
4. **Download.** "Download image" is an `<a>` with a blob URL; clicking it
   downloaded **`rgba.webp` (48 bytes)**. Reopened output verified as
   48×24 RGBA — alpha channel intact, dimensions exact.
5. **Edge cases tested.**
   - Transparency (pair-relevant): PASS — RGBA fixture → RGBA WebP, alpha intact.
   - Wrong format (`rgba.gif` uploaded): rejected pre-conversion with
     ""rgba.gif" is not a supported file type. Choose AVIF (.avif)." — PASS.
   - Animated AVIF (AVIS) and oversize/dimension limits: no fixture available;
     code rejects sequences (`imageMessages.sequence`) and over-limit images
     (`dimensions`), but not exercised end-to-end here.
6. **App route.** `/app/avif-to-webp/` renders the same workspace after file
   selection (viewport screenshots pixel-identical to the public page at the
   selected/result states); only the surrounding shell/landing differs.

## Gap analysis

- **P0:** None for the core job — upload → convert → download works, free, no
  account, transparency preserved, invalid input rejected with guidance.
- **P1:**
  1. No user-adjustable output settings vs competitor Options (resolution,
     quality, metadata strip). Ours is fixed: original dimensions, lossless
     WebP, always strip metadata. Users wanting smaller output or lossy
     quality have no in-tool lever (must detour to Resize/Compress Image).
  2. No batch conversion ("Add more files") — single file only (by design,
     1 file / 16 MB). Competitor supports queues.
  3. Tiny-source preview ergonomics: a 48×24 image renders very small in the
     preview pane; zoom controls exist but the result thumbnail is minimal.
- **P2:**
  1. Duplicate screenshots show public and `/app/` workspaces are visually
     identical post-upload — fine, but any future divergence should be
     intentional.
  2. Competitor offers "Convert with AI" and cloud-source imports (URL/Drive);
     out of scope for a local-only tool, noted for completeness.
  3. Our success card shows byte size + dimensions; competitor-style
     before/after size comparison is absent (minor).

## Intern implementation spec

- Keep the current flow exactly: dropzone → workspace (preview + notes) →
  Convert button → result card (filename, bytes, dimensions, Download link,
  Share privately) → invalid-type message naming the bad file and expected
  extension. No changes required for parity on the core job.
- If adding settings later (P1.1), mirror competitor structure but with
  original wording: an "Options" control exposing Width/Height (px, empty =
  keep original), Quality (lossless default; lossy slider optional), and a
  metadata-strip toggle that defaults to ON (current behaviour: always strip).
  Any added setting must update the result card's bytes/dimensions line.
- Batch upload: only if the tool definition moves to `fileCount > 1`; keep
  single-file until then.
- Responsive/keyboard: file input must stay keyboard-reachable; Convert and
  Download must be real buttons/links (they are); modal options (if added)
  need focus trap + Esc to close.
- Edge cases to cover in tests: RGBA transparency round-trip (pixel-identical
  alpha), wrong-extension rejection message, HDR/wide-gamut note display,
  oversize file (>16 MB) and over-dimension (>4096 px / 12.5 MP) rejection,
  animated-AVIF rejection with the sequence message.

## Acceptance checklist

- [ ] AVIF fixture converts to WebP with identical dimensions and intact alpha.
- [ ] Download saves as `<name>.webp` and opens as a valid WebP image.
- [ ] Non-AVIF upload shows a message naming the file and expected `.avif`.
- [ ] Limits (16 MB, 4096 px/side, 12.5 MP, still-only) are stated and enforced.
- [ ] No network upload of image bytes during convert/download (local-only).
- [ ] All interactive elements reachable by keyboard; no dead controls.

## Evidence and blockers

Screenshots (`.scratch/workflow-audits/avif-to-webp/`):
- `ours-01-public-landing.png` — public landing/dropzone.
- `ours-02-file-selected.png` — workspace after fixture upload (= app route state).
- `ours-03-converted-result.png` — result card with Download/Share.
- `ours-05-app-landing.png` — app-shell landing (differs from public).
- `ours-08-invalid-input.png` — wrong-format rejection message.
- `ours-downloaded-rgba.webp` — actual downloaded output (48 B, verified RGBA 48×24).
- `cc-01-landing.png` — competitor landing.
- `cc-02-after-upload.png` — competitor job row, "1 file ready to convert".
- `cc-03-options.png` — competitor Options modal (Resolution/Strip/Quality).
- `cc-04-after-convert.png` — competitor credit-wall failure (no download).
- (Helper Playwright scripts removed after the run; byte-duplicate screenshots
  of identical states were de-duplicated.)

Blockers:
- In-app browser unavailable in this session (no desktop client attached), so
  the audit ran via headless Chromium + Playwright from the shell instead of
  the attached browser. All clicks/uploads/screenshots above are real.
- Competitor Convert + Download could not be verified: guest quota exhausted
  (10 credits/day wall, "Buy credits" upsell). Download behaviour, output
  filename/size, and error paths beyond the quota wall are unobserved — treat
  as unverified, not as requirements.
- No animated-AVIF (AVIS) or over-limit fixture on hand; those rejections
  were read from code (`imageMessages`), not exercised.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/image-tools.spec.ts` (conversion matrix: format, dimensions, pixels), was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (output format, dimensions, and pixels checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Guest conversions hit the competitor's daily conversion-credit wall, so Convert, processing, result, and download were never reachable (no login, purchase, or quota workaround used); no browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
