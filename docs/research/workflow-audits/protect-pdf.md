# Workflow audit — protect-pdf (Password Protect PDF, PDF)

- Slug: `protect-pdf`
- Category: PDF — Protection and compression
- Scribbleminds public route: `http://127.0.0.1:4321/pdf-tools/protect-pdf/`
- Scribbleminds app route: `http://127.0.0.1:4321/app/protect-pdf/`
- Competitor: Smallpdf — URL actually used: `https://smallpdf.com/protect-pdf` (loaded directly, no redirect)
- Fixture: `.scratch/sample-2page.pdf` (2.2 KB, 2 labelled text pages)
- Throwaway test password used in audit: `Audit-Test-42!` (invented for this audit; not a real credential)
- Access state: guest (logged out) on both sites; no paywall or login wall hit
- Date of audit: 2026-12-10
- Method note: the in-app T3 browser was not attached to this subagent session, so all
  steps were performed in a real Chromium driven by Playwright (desktop 1366×900 plus one
  390×844 mobile pass). Every claim below was observed in a live browser; screenshots are
  under `.scratch/workflow-audits/protect-pdf/`.

## Competitor workflow, step by step

### 1. Landing / upload screen (`/protect-pdf`)

- Heading along the lines of "Password Protect PDF" with a large file-drop panel:
  "Choose Files" button plus "or drop files here".
- Beneath: a "Select files" line saying it accepts PDF, image, Word, Excel and
  PowerPoint files. The file input's `accept` attribute is broad (images, office
  formats, txt/html/csv, zip/epub, pdf).
- Trust bullets beside the uploader (paraphrased): AES 128-bit encryption, files
  removed after about an hour, TLS-secured transfer, no account needed.
- Numbered how-to (paraphrased): drop in a file → type and confirm a strong
  password → press Protect → optionally edit further → download the locked file.
- FAQ and blog-article sections below the fold.

### 2. Configure screen (after uploading `sample-2page.pdf`)

- URL becomes `https://smallpdf.com/protect-pdf#r=protect`.
- File chip shows `sample-2page.pdf (2 kB)` with an "Add more files" control.
- Password panel headed "Add a password" with two password fields:
  "Type password" (placeholder conveying "set your password") and
  "Repeat password" (placeholder conveying "confirm your password").
- Note line stating 128-bit AES encryption protection.
- Primary button: "Protect".
- Validation observed: typing different values in the two fields shows an inline
  mismatch message ("These passwords don't match.") — see `comp-04-mismatch.png`.

### 3. Processing state

- Brief transitional state captured in `comp-05-processing.png` before the result URL
  (`#r=result&t=…&i=protect`) resolves.

### 4. Result screen

- Status "Done", editable filename `sample-2page-protected` + `.pdf`, metadata line
  "3 kB - 2 pages", and a "Loading preview..." slot.
- Primary actions: "Download" button and "Export As" button.
- "Export As" opens a conversion menu: Compress (.pdf), Word (.docx), Excel (.xlsx),
  PowerPoint (.pptx), Image (.jpg), PDF to PDF/A — see `comp-07-export-as.png`.
- Tip box suggesting further security tools (paraphrased: file is now protected;
  suggests redaction and watermarking tools).
- "Continue in" row: Annotate, Unlock, Sign, "Show more". (Clicking "Show more" in
  this probe produced no visible change within ~1 s; recorded as-is.)
- "Start over" and "Add more files" controls. (Clicking "Start over" in this probe
  produced no visible reset within ~2.5 s; the result stayed on screen. Recorded
  as-is — may need a longer wait or a confirm step.)
- Top tool nav: Compress, Convert, Organize, Edit, Sign, AI PDF, More, Documents,
  Account; plus "Get Pro" and "Log In" links.

### 5. Download behaviour

- Clicking "Download" as a guest downloaded immediately with no login, paywall, or
  extra prompt: filename `sample-2page-protected.pdf`, 3,398 bytes.
- Saved as `.scratch/workflow-audits/protect-pdf/comp-downloaded-sample-2page-protected.pdf`.
- Verified with pypdf: file is encrypted, refuses access without a password, and
  decrypts with `Audit-Test-42!` (reported as owner-password type), 2 pages intact.
- Competitor download observed free without signup: **yes**.

### 6. Errors / limits (competitor)

- Password-mismatch inline error: observed (see above).
- Free-task quota, file-size caps, and already-encrypted-input behaviour: **not probed**
  (one free task completed without hitting any gate; listed under blockers).

## Control inventory (competitor)

| Control | Type | Default / options | Behaviour observed |
| --- | --- | --- | --- |
| Choose Files | button → file picker | accepts pdf/images/office/txt/html/csv/zip/epub | opens picker; sample uploaded fine |
| Drop zone | drag target | same formats | not drag-tested (upload via picker covered it) |
| Add more files | button | — | present on config and result screens; not clicked |
| Type password | password field | empty | accepts input |
| Repeat password | password field | empty | mismatch shows inline error |
| Protect | primary button | — | runs protection, navigates to result |
| Download | button | — | immediate guest download, `*-protected.pdf` |
| Export As | button → menu | Compress/Word/Excel/PowerPoint/Image/PDF-A | menu opens; no export executed |
| Filename | editable text | `sample-2page-protected` + `.pdf` | observed; not edited |
| Continue in: Annotate / Unlock / Sign / Show more | buttons/links | — | observed; Show more click showed no visible change in probe |
| Start over | button | — | click showed no visible reset in ~2.5 s probe |
| Get Pro / Log In | links | — | observed only, never used |

## Our current workflow

### Public page (`/pdf-tools/protect-pdf/`)

1. Landing: "Password Protect PDF" heading, "Choose PDF" button plus "or drag files
   here" drop zone, limits line "One PDF up to 10 MB and 100 pages. · 1 file ·
   10 MB per file". How-to in 4 steps, feature cards, FAQs, guides, related tools.
2. After uploading `sample-2page.pdf`: document preview with zoom-out, percentage,
   zoom-in, and Fit controls (100% → 125% verified), "2 pages" indicator,
   per-page labels ("Page 1 of 2", "Page 2 of 2"), filename + size
   ("sample-2page.pdf (2.2 KB)"), "Upload again" button.
3. Form section: "OUTPUT OPTIONS", "Open password" password field
   (`#field-password`, `required`, `maxlength="127"`,
   `aria-describedby="field-password-hint field-password-error"`), "Show" toggle
   button (`aria-pressed`, label "Reveal characters"; toggles to "Hide" and flips
   input to `type="text"` — verified), hint "Save this password somewhere safe.
   You will need it to open the exported copy.", and "Protect PDF" submit button.
   Helper line: "This tool processes files on your device." plus a note to choose
   an unlocked PDF and that exporting rewrites the file and can invalidate
   existing certificate signatures.
4. Empty submit: native "Please fill out this field." plus "Check the highlighted
   fields." — see `ours-03-empty-password-validation.png`.
5. With password + "Protect PDF": result panel "Your PDF is ready." / "Your result"
   `sample-2page-protected.pdf · 3 KB`, "Download PDF" link and "Share privately"
   button. Download verified: `sample-2page-protected.pdf`, 3,108 bytes, genuinely
   AES-encrypted (pypdf: no access without password; decrypts with the test
   password; 2 pages, text intact).
6. **Single password field only — no confirmation field** (unlike the competitor's
   type-and-repeat pair with mismatch validation).

### App page (`/app/protect-pdf/`)

- Same workspace (preview, zoom, password field, toggle, Protect, result, download,
  share) without the marketing sections. Screenshots `ours-app-01/02`.

### Errors / limits (ours, all observed)

- Non-PDF upload (`sample.txt`): `"sample.txt" is not a supported file type. Choose
  One PDF up to 10 MB and 100 pages..` (note the double period) — upload rejected,
  landing preserved. See `ours-10-nonpdf-upload.png`.
- Encrypted-PDF upload: preview slot shows "Preview unavailable. You can still
  process this file." — the file stays selected and Protect remains available.
  Re-protecting an already-encrypted file was **not** executed (unknown whether the
  engine errors at export). See `ours-09-encrypted-upload.png`.
- 10 MB / 100-page limits, over-long passwords (>127 bytes), and signed-PDF input:
  not probed (listed under blockers).

### Other behaviours (ours)

- "Upload again" click leaves the current file selected (opens the file picker;
  state retained). No dedicated post-result "protect another file" reset exists.
- "Share privately" opens a dialog ("Close", "Check sign-in", "Upload and create
  link", "Copy link") — observed in control dump; full share flow not exercised.
- Mobile 390×844: landing and full protect→result flow render and work; result panel
  appears below the workspace. See `ours-13/14-mobile`.

## Gap analysis

### P0 (missing / risky)

1. **No confirm-password field.** A typo in the single password field silently locks
   the user out of their own file with no recovery (our own copy says passwords
   can't be recovered). The competitor requires typing the password twice with an
   inline mismatch error. This is a data-loss risk, not polish.

### P1 (usability)

2. **No password-strength guidance.** We state max length (127) but give no hint about
   what makes a password strong; the competitor recommends a complex,
   non-dictionary password of 7+ characters.
3. **Result screen is a dead end for follow-up work.** The competitor offers
   "Continue in" (annotate/unlock/sign) and related security tools; our result has
   Download + Share only (related-tool links exist on the landing page but not at
   the result). A user who mistyped nothing but wants to compress or unlock the
   result must navigate away manually.
4. **Result metadata is thin.** We show `name · size`; the competitor shows
   `name, size - page count`. Page count confirms nothing was dropped.
5. **No explicit post-result reset.** After success there is only "Upload again"
   (which keeps picker semantics and the old preview); no "Protect another file /
   Start over" that clears password + result state.
6. **Encrypted-input path is ambiguous.** "You can still process this file" invites
   the user to re-protect an encrypted PDF, but the outcome of doing so is unknown
   (untested) — either it fails opaquely at export or it double-encrypts. One of
   those needs a clear message.

### P2 (polish)

7. Double period in the unsupported-type message ("…100 pages..").
8. "Upload again" label is ambiguous (it opens the picker rather than resetting);
   keep the behaviour, clarify the label or add a true reset.
9. Competitor shows a result preview slot; ours keeps the pre-protection preview,
   which is fine, but the result panel could restate page count (covered by P1-4).

## Intern implementation spec

Build or change exactly the following; everything else stays as-is. All user-facing
wording below is original — do not copy competitor text.

1. **Confirm-password field (P0).**
   - Add a second password field labelled "Confirm password" directly under
     "Open password", same styling, `required`, `maxlength="127"`,
     `autocomplete="off"`, with its own Show/Hide toggle or one shared toggle that
     flips both (shared toggle preferred; keep `aria-pressed` in sync and label it
     "Show passwords" when shared).
   - Client-side validation: on submit (and live on input once both fields are
     non-empty), if values differ, show an inline error under the confirm field:
     "Passwords do not match. Re-enter the same password in both fields." Block
     protection until they match. Keep the existing empty-field message.
   - Clear the mismatch error as soon as the fields match again.
2. **Password-strength hint (P1).**
   - Under the password hint add one line: "Use at least 8 characters with a mix of
     letters, numbers, and symbols. Longer passwords are harder to guess."
   - Optional: a lightweight non-blocking strength meter (Weak/Fair/Strong) computed
     locally from length + character variety. Never transmit or store the password;
     keep the existing on-device copy.
3. **Result metadata + continue actions (P1).**
   - Change the result line to `sample-2page-protected.pdf · 3 KB · 2 pages`
     (name, size, page count of the exported file).
   - Under Download/Share add a "Next steps" row linking to Unlock PDF, Compress
     PDF, and Sign PDF (existing routes), e.g. "Need changes? Unlock PDF ·
     Compress PDF · Sign PDF".
4. **Post-result reset (P1).**
   - Add a "Protect another file" button in the result panel that clears the file,
     both password fields, preview, and result state, returning focus to the
     "Choose PDF" control. Keep "Upload again" as the mid-flow file swap.
5. **Encrypted-input guard (P1).**
   - First verify what the engine does when protecting an already-encrypted PDF.
     Then either (a) block with a clear message — "This PDF is already
     password-protected. Unlock it first, then protect it with a new password."
     with a link to Unlock PDF — or (b) support it and say so. Remove or reword
     "You can still process this file" so it never promises an outcome that fails.
6. **Copy fix (P2).** Remove the double period in the unsupported-type message.
- **Responsive:** the confirm field, strength hint, metadata line, and new buttons
  must stack cleanly at 390 px width (verified layout already stacks; keep the
  result panel below the workspace, no horizontal scroll).
- **Keyboard / accessibility:** both password fields reachable by Tab in logical
  order; mismatch error announced via `aria-describedby`/`aria-live="polite"`;
  toggles expose `aria-pressed`; "Protect another file" moves focus to file select;
  all new controls reachable and operable without a pointer; visible focus rings.
- **Edge cases to handle and test:** mismatched passwords; empty confirm; 127-byte
  limit with multi-byte (accented/non-ASCII) characters — count bytes, not chars;
  encrypted input; signed input (existing warning copy stays); 10 MB / 100-page
  files rejected with the current limit message; non-PDF input (fix double period);
  protecting twice in a row without reload (state must reset fully).

## Acceptance checklist

- [ ] Two password fields; mismatched values block protection with the specified
      inline message; matching values protect successfully.
- [ ] Show/Hide toggle(s) flip both fields; `aria-pressed` stays correct.
- [ ] Downloaded file opens with the chosen password and not without it (verify
      with pypdf or a reader on a throwaway password).
- [ ] Result line shows filename, size, and page count of the exported file.
- [ ] "Next steps" links route to Unlock, Compress, and Sign tools.
- [ ] "Protect another file" clears file, passwords, preview, and result; focus
      moves to file select.
- [ ] Encrypted input shows a definitive message (block + Unlock link, or supported
      and explained) — no ambiguous "still process" promise.
- [ ] Unsupported-type message has no double period.
- [ ] Full flow works keyboard-only with announced errors; no new a11y violations.
- [ ] 390 px mobile pass: no overlap, no horizontal scroll, result reachable.

## Evidence and blockers

- Screenshots (`.scratch/workflow-audits/protect-pdf/`), 24 ours + 8 competitor:
  ours landing, after-upload, empty-password validation, password filled, password
  visible, processing, result, after-download, encrypted upload, non-PDF upload,
  zoomed, upload-again, mobile landing, mobile result, app landing, app after-upload;
  competitor landing, after-upload/config, password filled, mismatch, processing,
  result, export-as menu, start-over attempt.
- Downloaded files: `ours-downloaded-sample-2page-protected.pdf` (3,108 bytes,
  verified encrypted, password works) and
  `comp-downloaded-sample-2page-protected.pdf` (3,398 bytes, verified encrypted,
  password works).
- Competitor download observed free without signup: **yes**.
- Blockers / unverified (do not treat as requirements):
  - In-app T3 browser was not attached to this session; Chromium was driven via
    Playwright instead. All observations are from a real browser; element refs and
    pixel screenshots are saved above.
  - Competitor "Show more" and "Start over" clicks showed no visible change in the
    probe windows — behaviour recorded as observed, not assumed.
  - Competitor free-task quota/paywall, size caps, Export As executions, and
    account-gated features were not probed (no login created, per rules).
  - Our 10 MB / 100-page limits, >127-byte passwords, signed-PDF input, and
    re-protecting an encrypted PDF were not executed — edge outcomes unknown.
  - No credentials used, no accounts created, no real user data involved.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/advanced-pdf.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
