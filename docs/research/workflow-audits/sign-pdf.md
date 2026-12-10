# Workflow audit — sign-pdf (Sign PDF, PDF)

- Slug: `sign-pdf`
- Category: PDF — stamps, forms, redaction, signing (source: Smallpdf Sign studio)
- Scribbleminds public route: `/pdf-tools/sign-pdf/`
- Scribbleminds app route: `/app/sign-pdf/`
- Competitor: Smallpdf — actual URL used: `https://smallpdf.com/sign-pdf`
  (HTTP 200, no redirect; guest session, no login). Workspace observed at
  `https://smallpdf.com/sign-pdf#r=sign`.
- Fixture: `.scratch/workflow-audits/sign-pdf/input.pdf` — 3 labelled pages
  generated with pdf-lib (1902 bytes): cover / body / signature page.
- Access state: guest on both sites. No accounts created, no credentials used.
- Date of audit: 2026-12-10. Browser: headless Chromium via local Playwright
  (the harness in-app browser was not attached to this session; all steps were
  driven in real Chromium against the live dev server at `127.0.0.1:4321` and
  the live Smallpdf site).

## Competitor workflow, step by step

Landing (`/sign-pdf`, screenshot `10-competitor-landing.png`):

1. Top nav (tools, pricing, login, trial promo) and a hero panel headed
   "eSign PDF for Free" with a large "CHOOSE FILES" button plus "or drop files
   here". Supporting text says no account or install is needed and files can be
   PDFs, office documents, or images (converted automatically).
2. Below: a promo for the vendor's dedicated multi-party signing product, three
   feature panels (speed, encryption/auto-deletion, multi-format input), a
   4-step "how to" strip (import → add signature/initials/text/dates → finish
   → download/share), a six-card capability grid, an FAQ accordion, article
   cards, ratings, and the standard tool-index footer.

Upload (screenshot `11-competitor-after-upload.png`):

3. Supplying `input.pdf` through the file picker immediately opens the signing
   studio at `#r=sign` and shows a modal, "Choose who's signing", with two
   cards: "Sign myself" (create a signature and sign a document) and "Get
   signatures from others" (redirects to the vendor's separate signing
   product).
4. Clicking "Sign myself" opens a second modal, "Choose sealing type":
   "Sign without a seal" (plain signing) vs "Sign with digital seal"
   (verifiable signatures plus a completion certificate/audit trail, labelled
   as a premium trial feature). Screenshot `13-competitor-sign-myself.png`.
5. Choosing "Sign without a seal" lands in the studio: left tool rail, file
   chip (`input.pdf` + "Save to Smallpdf"), top toolbar, page-thumbnail strip,
   central page view, bottom page/zoom bar. No login or paywall interrupted any
   of these steps as a guest.

Workspace (screenshots `18-competitor-create-sig.png`,
`24-competitor-signatures-menu.png`, `29-competitor-sig-created.png`):

6. Toolbar left to right: hand (pan), select arrow, "Signatures" dropdown,
   "Add signees" (leads to the external signing product — clicking it showed a
   "you'll be redirected" notice), calendar (date field), "T" (text field),
   checkmark dropdown, undo, redo. Top right: "Share", "Download" (plus a
   dropdown chevron, not clicked), "Get Pro", "Log In", search icon.
7. Left thumbnail strip: one card per page with number, plus per-card
   duplicate / rotate / delete icons, and "+" add-page buttons between cards.
   Bottom bar: previous/next page, "1 / 3" indicator, zoom out, "134%",
   zoom in.
8. "Signatures" dropdown has two groups: "Signatures → New signature" and
   "Initials → New initials". "New signature" opens a "Create signature"
   dialog with three tabs — Draw / Type / Upload — colour dots
   (black/blue/red), a font-style dropdown (Type mode), a "Draw here" /
   "Type here" pad, undo/redo arrows (Draw), "Clear", "Cancel", and "Create"
   (disabled until there is content). Screenshot `28-competitor-typed-name.png`
   shows "Alex Rivera" typed in a script font with "Clear" and an enabled
   "Create" button.
9. After "Create", the dialog closes and the fresh signature floats at the
   cursor with a small floating toolbar (colour, size/opacity "100"), ready to
   be clicked onto any position on any page. The signature can therefore be
   placed, sized, and repositioned by the user before finishing.

Download / result:

10. With no signature placed (or an empty placement attempt), "Download"
    immediately downloaded the file as `input.pdf` (2852–2854 bytes across
    runs) — byte-checked to be the unsigned original, not an error page.
11. A free signed-file download was NOT observed: in headless automation the
    click-to-place step never landed the signature on the page (the floating
    signature intercepted pointer events on the pager controls), so every
    captured download was the untouched document. No login wall, paywall, or
    usage-limit prompt appeared during upload, creation, or download — the
    blocker was automation precision, not access. The paid/trial surfaces seen
    were: digital seal, multi-party requests (external product), "Get Pro".

Reset / add-more:

12. The studio supports adding more files ("Add PDF, image, Word, Excel, and
    PowerPoint files"), per-page duplicate/rotate/delete from the thumbnail
    strip, undo/redo, and "Save to Smallpdf" (account). A start-over affordance
    is the header reset control; not exhaustively clicked.

Errors / limits (competitor):

13. Accepted formats advertised: PDF, DOC, XLS, PPT, PNG, JPG. Files are
    described as encrypted in transit and auto-deleted after one hour unless
    saved to an account. No file-size error was triggered with the 2 KB
    fixture; oversize/encrypted-file behaviour was not tested (deliberately,
    to avoid uploading hostile files).

## Control inventory

### Competitor (Smallpdf sign studio, guest)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| CHOOSE FILES | button | — | opens file picker; upload goes straight to studio |
| Drop zone text | label | "or drop files here" | drag-and-drop affordance |
| Sign myself | button (modal) | — | continues to sealing-type modal |
| Get signatures from others | button (modal) | — | notice of redirect to external signing product |
| Sign without a seal | button (modal) | — | enters plain signing studio |
| Sign with digital seal | button (modal) | premium trial | upsell; not clicked |
| Hand / select | toggle buttons | select active | pan vs select cursor mode |
| Signatures dropdown | menu | New signature / New initials | opens creation dialog |
| Add signees | button | — | redirect notice to external product |
| Calendar | button | — | date field tool (not placed in audit) |
| T | button | — | text field tool (not placed in audit) |
| Checkmark dropdown | menu | — | preset mark tool (not opened) |
| Undo / redo | buttons | disabled until edits | disabled in fresh state |
| Share | button | — | not clicked (likely account/cloud) |
| Download + chevron | button + menu | — | button downloads immediately; chevron menu not opened |
| Per-page duplicate/rotate/delete | icon buttons | on each thumbnail | not clicked |
| Add page (+) | button | between thumbnails | not clicked |
| Prev / next page | buttons | — | navigated 1→3 (second click needed force option; floating signature overlay intercepted pointer) |
| Zoom out / % / in | buttons + label | 134% default in session | label observed; clicks not tested |
| Create signature tabs | tabs | Draw / Type / Upload | Draw default; Type tested |
| Colour dots | radio-like | black/blue/red, black default | observed; selection not tested |
| Font-style dropdown | dropdown | script style default | observed; options not opened |
| Type pad | custom pad ("Type here") | empty | accepted "Alex Rivera", rendered script preview |
| Clear | link/button | disabled when empty | enabled after typing (screenshot 28) |
| Cancel / Create | buttons | Create disabled until content | Create closed dialog, signature followed cursor |

### Scribbleminds (public + app, observed)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Choose PDF | button + drop zone | — | opens picker; drag-and-drop stated |
| Limits line | text | "One PDF up to 10 MB and 100 pages. · 1 file · 10 MB per file" | static |
| Reset tool | icon button (header) | — | present; not clicked |
| Zoom − / % / + / Fit | buttons + label | 100% default | present with preview; clicks not tested |
| Page labels | text | "Page 1 of 3" etc, "3 pages" | preview renders all pages |
| File chip | text | `input.pdf (1.9 KB)` | shown after upload |
| Upload again | button | — | present; not clicked (reset path) |
| Clear selection | button (hidden until file) | — | in DOM, hidden pre-upload |
| Full name | text input, required, maxlength 80 | empty, hint "This name appears as your signature on the last page." | accepted "Alex Rivera" |
| Sign PDF | submit button | — | runs tool; empty submit triggers native "Please fill out this field." + "Check the highlighted fields." (screenshot `02b`) |
| Result heading | text | "Your PDF is ready." / "Your result" | shown post-run with `input-signed.pdf · 2.3 KB` |
| Download PDF | anchor with download attr | — | downloaded `input-signed.pdf`, 2395 bytes |
| Share privately | button → dialog | recipient email + "Link expires after" (24h/48h/72h/7d/14d/30d/3mo, 24h default) + "Upload and create link" + copy-link field | dialog controls present in DOM; submission not tested (would upload) |
| Privacy/limitation notes | text | on-device note + 2 bullets | static |

## Download behaviour

- Ours: anchor download, filename `<stem>-signed.pdf` (`input-signed.pdf`),
  2395 bytes for the fixture (input 1902 bytes). Byte-level check (deflate
  streams decoded): 3 pages preserved; new content stream on the last page
  only — horizontal rule from (36,64) to (201.3,64), "Alex Rivera" in oblique
  28 pt at (40,70), "Signed by Alex Rivera on 2026-12-10" in 9 pt at (40,48).
- Competitor: `input.pdf`, ~2.8 KB, verified unsigned (only fixture text in
  content streams). Signed download not observed — see blockers. No format,
  name, or folder prompts in either case (direct browser download).

## Errors / limits (ours)

- Observed in browser: empty name blocks with native required-bubble plus
  inline "Check the highlighted fields." message.
- Code-level (in `src/tools/pdf/sign-pdf.ts`, not browser-tested): names over
  80 chars, control characters, or glyphs missing from the signature font are
  rejected with inline messages; encrypted/locked PDFs must go through Unlock
  first; empty PDFs rejected. Oversize (>10 MB / >100 pages) and locked-file
  paths were not exercised in this audit.

## Our current workflow

1. Landing (`01-ours-landing.png`): blue drop zone ("Choose PDF / or drag
   files here"), limits line, marketing sections (features, 4-step how-to,
   FAQs, guides, related tools), footer.
2. Upload (`02-ours-uploaded.png`): same-page workspace — left preview
   (zoom, page count, per-page labels), file chip, "Upload again"; right
   panel with "Full name" field + hint and "Sign PDF" button. App route
   (`04-ours-app.png`) shows the same workspace without marketing sections.
3. Validation (`02b-ours-validation-empty-name.png`): empty submit is blocked
   with a native bubble and an inline highlighted-fields message.
4. Result (`03-ours-result.png`): "Your PDF is ready." + result card with
   filename/size, "Download PDF", "Share privately". `03b` confirms identical
   state post-download (no auto-reset, no new-upload prompt).
5. No placement step, no signature preview before download, no style/colour
   choice, no initials/date/text extras, no per-page management, no undo —
   signing is one-shot with fixed position (bottom-left of last page).

## Gap analysis

P0 (missing / risky):

- P0-1 Fixed signature position. The stamp always lands bottom-left of the
  last page and can cover body text, footers, or existing signature lines.
  Competitor lets the user click-to-place, move, and size on any page.
- P0-2 No pre-download confirmation. The preview keeps showing the original
  pages; the user cannot see the signature until after downloading. A signed
  last-page preview (or placement overlay) is needed before export.
- P0-3 Typed-only, single style. No draw or upload-image signature, no
  initials, no colour choice. Competitor offers Draw/Type/Upload plus
  initials; draw is the expected core for a "sign" tool.

P1 (usability):

- P1-1 No reposition/resize/undo after running — a misplaced stamp means
  re-upload and re-run (and the re-run stamps again, not replaces).
- P1-2 No extra fields: date stamp format is fixed `Signed by X on
  YYYY-MM-DD`; no standalone date/text/checkbox tools as competitor has.
- P1-3 Bottom pager/zoom overlap: the workspace has two zoom control rows and
  the result card pushes actions below the fold on short viewports; the pager
  in the preview strip is cramped on mobile widths (unmeasured, visual).
- P1-4 Validation is native-only for empty; length/glyph errors surface only
  at run time — live character feedback (counter, allowed-set hint) would
  match the "upfront checks" copy.

P2 (polish / out-of-scope notes):

- P2-1 No cloud save / share-link-to-cloud targets (competitor: Drive,
  Dropbox, OneDrive, account save). Ours has private-link sharing instead —
  keep, do not copy cloud targets.
- P2-2 No completion certificate / audit trail / digital seal — correctly out
  of scope for a local-first tool; keep the "not a certified digital
  signature" disclosure prominent (already present).
- P2-3 Latin-only glyph coverage and fixed date format are fine but should be
  stated on the field hint, not only in FAQs.

## Intern implementation spec

Build a placement-first signing flow on the existing local pipeline. All copy
below is original — do not reuse competitor text or artwork.

Screens/states (keep current routes; no new pages):

1. Upload (unchanged): drop zone, limits line, file chip. Keep 10 MB /
   100-page / single-file rules and the locked-file message pointing at
   Unlock PDF.
2. Configure (extend right panel):
   - "Signature text" field (rename from "Full name"; keep required, maxlength
     80, same validation). Add live `0/80` counter and hint: "Latin letters,
     numbers, and common punctuation. This is a visible typed mark, not a
     certified digital signature."
   - Style row: three script-style radio options (e.g. "Classic italic",
     "Handwritten", "Bold mark") + colour dots (black/blue/red). Default:
     first style, black. These map to embedded fonts already available; no new
     dependencies.
   - "Place on" row: page selector (default: last page; options: each page
     number, or "choose on preview") + position preset (bottom-left default,
     plus bottom-right and custom-click). Keep default behaviour identical to
     today so existing tests pass.
3. Placement preview (new, left panel overlay): render the last (or selected)
   page with a draggable signature chip showing the typed text in the chosen
   style/colour at the chosen position; chip is keyboard-movable (arrow keys,
   4 px steps, Shift = 20 px) and clamped inside the visible page box. The
   chip must never be committable outside page bounds.
4. Processing: keep synchronous local run; disable the action button with a
   "Signing…" state and honour the existing abort path.
5. Result (extend): result card keeps filename/size + "Download PDF" +
   "Share privately", and adds a signed-page thumbnail preview with the stamp
   visible, plus "Adjust & re-sign" (returns to configure with values kept;
   re-run replaces the previous result, never double-stamps) and "Start over"
   (clears file + field, returns to upload).
6. Share dialog: unchanged behaviour; only ensure it is reachable by keyboard
   and closes returning focus to "Share privately".

Responsive:

- ≥1024 px: preview left, panel right (as today).
- <1024 px: panel stacks above a sticky action bar ("Sign PDF" always
  visible); placement chip remains draggable via touch and arrow keys;
  thumbnail strip scrolls horizontally; zoom controls collapse to − / % / +.

Keyboard / accessibility:

- Full name/style/colour/page/position controls are native inputs with
  associated labels; arrow-key movement on the chip announces the new
  position via a polite live region ("Signature at bottom right, page 3").
- Dialogs (share, and any placement help) trap focus, close on Esc, and return
  focus to their trigger. All icon buttons (zoom, pager, reset) have
  accessible names. Colour dots expose their names ("Ink black" etc.).
- Error messages use `aria-describedby` on the field and a summary region;
  the native required bubble may stay as progressive enhancement.

Edge cases:

- Locked/encrypted PDF → blocking message naming Unlock PDF (no silent
  failure). 0-page or unparseable file → "Choose a PDF with at least one
  page." Over-limit file (size/pages) → existing limit message before any
  processing.
- Name with >80 chars: prevent typing + counter; control/non-Latin glyphs:
  inline message naming the problem before run (keep current server-side
  checks as backstop).
- Single-page PDFs: page selector collapses to "Page 1 (only page)".
  Rotated/cropped pages: stamp inside the visible box (reuse `visibleBox`).
  Tiny pages: auto-scale text down as today; if the scaled size would drop
  below 8 pt, block with "Name too long for this page — shorten it or pick
  another page."
- Re-sign after adjust: regenerate from the original upload bytes, never from
  an already-stamped file.
- Share privately on a signed file uploads only after explicit user action;
  keep the existing recipient/expiry flow untouched.

## Acceptance checklist

- [ ] Uploading the 3-page fixture shows preview, page count, and file chip.
- [ ] Empty signature text blocks with an inline message; over-80 input is
      impossible via counter; non-Latin input shows an inline message pre-run.
- [ ] Default run (no changes) reproduces today's output byte-semantically:
      last-page rule + italic name + `Signed by <name> on <YYYY-MM-DD>`.
- [ ] Page selector places the stamp on the chosen page; other pages are
      byte-identical to the upload (decode streams to verify).
- [ ] Placement chip cannot be dragged outside the visible page box; arrow-key
      moves update the live region.
- [ ] Result shows a signed-page thumbnail; "Adjust & re-sign" replaces the
      result (no double stamp); "Start over" clears everything.
- [ ] Download filename is `<stem>-signed.pdf`; file opens with correct page
      count in a reader.
- [ ] Keyboard-only path (upload via picker → field → style → place →
      sign → download) works; focus returns correctly from dialogs.
- [ ] Locked PDF, 0-page PDF, and >10 MB file each show the correct blocking
      message.
- [ ] No network upload occurs during signing (share dialog still explicit).

## Evidence and blockers

Screenshots (`.scratch/workflow-audits/sign-pdf/`):

- Ours: `01-ours-landing.png` (public landing), `02-ours-uploaded.png`
  (workspace + name field), `02b-ours-validation-empty-name.png`,
  `03-ours-result.png` (result card + download/share),
  `03b-ours-after-download.png`, `04-ours-app.png` (app route upload state).
- Competitor: `10-competitor-landing.png`, `11-competitor-after-upload.png`
  ("Choose who's signing"), `13-competitor-sign-myself.png` (sealing-type
  modal), `18-competitor-create-sig.png` (Draw tab),
  `24-competitor-signatures-menu.png` (New signature / New initials),
  `26-competitor-new-signature.png` (Draw dialog),
  `27-competitor-type-mode.png` (Type tab), `28-competitor-typed-name.png`
  (typed "Alex Rivera" + enabled Create),
  `29-competitor-sig-created.png` (floating signature + toolbar),
  `21-competitor-placed.png`, `31-competitor-placed.png`,
  `35-competitor-placed2.png` (studio states), `30-competitor-page3.png`.
- Data: `input.pdf` (fixture), `ours-downloaded-input-signed.pdf` (signed
  output, verified stamped), `competitor-downloaded-input.pdf`,
  `competitor-signed-input.pdf`, `competitor-signed2-input.pdf` (all verified
  unsigned originals), `controls-before.json`,
  `controls-after-upload.json`, `competitor-workspace-controls.json`,
  `competitor-create-controls.json`, `ours-run-log.txt`,
  `competitor-run-log*.txt`.

Blockers / honest limits:

- Competitor free signed download: NOT observed. Signature creation was fully
  verified (typed name rendered, Create enabled, signature followed cursor),
  but headless click-to-place never landed it on the page, so every captured
  competitor download was the unsigned original. No login wall or paywall
  blocked the flow; paid surfaces (digital seal, multi-party requests) were
  simply not entered. Treat signed-download specifics as unverified.
- The harness in-app browser was unavailable (no desktop app attached), so
  all browsing was done with local headless Chromium + the dev server; every
  claim above comes from observed DOM/text/screenshots or byte-decoded PDF
  streams — nothing is invented.
- Not tested: competitor Upload-tab signature, initials flow, Share/cloud
  save, account features, oversize/encrypted uploads, Download chevron menu;
  ours: Share-privately submission (would upload), locked/oversize files,
  mobile widths (reasoned, not measured).

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/advanced-pdf.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): Click-to-place never landed the signature in headless automation, so every captured competitor download was the unsigned original; no login wall or paywall was encountered and paid surfaces were not entered. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
