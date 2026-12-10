# Workflow audit — Unlock PDF (`unlock-pdf`)

- **Slug:** `unlock-pdf` · **Category:** PDF (Protection and compression)
- **Scribbleminds public route:** http://127.0.0.1:4321/pdf-tools/unlock-pdf/
- **Scribbleminds app route:** http://127.0.0.1:4321/app/unlock-pdf/
- **Competitor:** Smallpdf — actual URL used: https://smallpdf.com/unlock-pdf (resolved directly, no redirect)
- **Fixture files:** `.scratch/workflow-audits/unlock-pdf/sample-3page.pdf` (plain, 3 pages, 4483 bytes),
  `.scratch/workflow-audits/unlock-pdf/sample-3page-locked-test1234.pdf` (password-protected, open password `test1234`, 4882 bytes)
- **Access state:** guest (no account, no login — per audit rules no credentials are used)
- **Date of audit:** 2026-12-10

## Competitor workflow, step by step (Smallpdf Unlock PDF)

> Interactive steps (upload, password prompt, processing, result, download) could **not** be exercised:
> no browser session was attached to this audit run, so only the publicly fetchable landing content below
> was observed. All post-upload behaviour is recorded as **blocked/unverified**, not as requirements.

**Landing screen (observed via page fetch):**

- Heading invites the user to remove PDF password protection for free, with a short line that no
  account creation or installation is needed.
- A central upload control reads "Choose Files" with an "or drop files here" hint. A file-type note
  lists accepted inputs (PDF plus office/image formats that get converted first).
- Trust/feature section paraphrased: takes seconds with just the password; works on desktop and mobile
  browsers with no installs; files are transferred over encrypted connections and auto-deleted after
  a period; compliance/certification claims; a large catalogue of sibling tools for follow-up work.
- Embedded how-to (paraphrased): 1) drop the locked PDF into the remover, 2) type the password,
  3) optionally continue editing with other tools, 4) download or share the unlocked file.
- FAQ topics: how to remove a password, whether it is free, safety of the unlocker, read-only PDFs,
  mobile/desktop support. A public rating widget (~4.6/5, ~150k votes) and a full tool directory follow.
- Top nav shows product links plus "Log In" and a trial entry point, so account-gated paths exist
  somewhere on the site, but nothing on the landing page says this specific tool requires login.

**Configure / password screen:** not observed (blocked — requires file upload in an interactive browser).

**Processing state:** not observed (blocked).

**Result screen:** not observed (blocked). The how-to implies a download-or-share ending, but button
labels, preview behaviour, and follow-up tool links were not verified.

**Download behaviour:** not observed (blocked). Filename pattern, file size, format prompts, ZIP vs
single-file behaviour, and whether download is free without signup/payment are all **unknown**.
Recorded exactly as: competitor download observed — **no**.

**Reset / add-more / start-over behaviour:** not observed (blocked).

**Error and limit behaviour:** not observed (blocked). No verified data on wrong-password messaging,
already-unlocked files, file-size caps, or daily free-task limits for this tool.

## Control inventory

### Competitor (landing-level controls only; post-upload controls unverified)

| Control | Type | Default / options | Observed behaviour |
| --- | --- | --- | --- |
| Choose Files | button | — | Opens file picker (implied; not clicked — blocked) |
| Drag-and-drop zone | drop target | PDF/DOC/XLS/PPT/PNG/JPG per format note | Not exercised (blocked) |
| How-to / FAQ sections | static content + accordions | — | Content readable; accordion interaction not exercised |
| Nav (Log In, trial, tool directory) | links | — | Present; destinations not followed |
| Password field, unlock action, previews, zoom, Download, share/continue, reset | — | — | **Not observed (blocked)** |

### Ours (all controls below were exercised with headless Chromium against the dev server)

| Control | Type | Default / options | Behaviour when used |
| --- | --- | --- | --- |
| CHOOSE PDF (landing dropzone) | button + drop target | 1 file · PDF only · 10 MB · 100 pages | Opens file picker; drag-and-drop accepted; limits strip shown underneath |
| PDF password | password field, required, max 127 chars, with Show toggle | empty | Masks input; Show reveals it; hint explains open vs owner password |
| Unlock PDF | primary button | — | Runs QPDF decrypt locally; success shows result card, failure shows `role=alert` message, no Download link on failure |
| Preview pane (− / % / + / Fit) | zoom controls | 100% | Locked PDFs show "Preview unavailable. You can still process this file." Zoom controls render but have nothing to zoom |
| Upload again | button | — | Replaces the current file (observed in workspace) |
| Download PDF | link-button | — | Immediately downloads decrypted copy; filename `<original>-unlocked.pdf`; no login/paywall |
| Share privately | button | — | Opens share dialog (single verified-recipient expiring link; dialog observed in page markup, full send flow not exercised) |
| Header reset (↻) | icon button | — | Returns workspace to initial state (app-shell standard) |
| Sign in | link | — | Routes to sign-in (not followed) |
| Rail (Compress/Convert/Organize/Edit/Sign/More/Documents/Account) | nav | — | Standard app-shell navigation |

## Our current workflow

**Landing/upload screen** (`/pdf-tools/unlock-pdf/`): H1 "Unlock PDF", large blue dropzone
("CHOOSE PDF" / "or drag files here"), limits strip ("One PDF up to 10 MB and 100 pages · 1 file ·
10 MB per file"), intro line, three trust bullets, six feature blocks, 4-step how-to, six FAQs,
related-tool links (Protect/Merge/Compress/Split), guides. Verified by screenshot
(`ours-01-public-landing.png`).

**Configure/workspace screen** (same route after upload; also `/app/unlock-pdf/` shell):
left rail + slim header, preview pane with filename/size chip and "Upload again", right panel with
"OUTPUT OPTIONS" heading, "PDF password" field + Show toggle + open/owner hint, and the
"Unlock PDF" primary action. Verified by screenshots `ours-02` and `ours-04`.

**Processing state:** brief local run ("This tool processes files on your device." note shown);
no separate progress screen was captured — the transition from click to result/alert is fast for
small files.

**Result screen:** "Your PDF is ready." plus a "Your result" card showing
`sample-3page-locked-unlocked.pdf · 4.5 KB` with "Download PDF" and "Share privately" actions,
followed by the on-device note and the certificate-encryption limitation bullet. Verified by
screenshot (`ours-06-result-ready.png`) and by reading the downloaded bytes (valid unlocked PDF).

**Download behaviour:** free, immediate, no signup or payment. Filename pattern
`<input-basename>-unlocked.pdf`. Single file (no ZIP — single-file tool). Fixture download was
4587 bytes.

**Reset / add-more / start-over:** "Upload again" replaces the file; header reset control returns
to the initial state. Single-file tool, so no add-more applies.

**Error and limit behaviour (all verified except where noted):**

- Wrong password → `role=alert` "Enter the correct PDF password.", no Download link rendered
  (`ours-05-wrong-password-alert.png`).
- Uploading a PDF with no encryption → `role=alert` "This PDF already opens without encryption."
  (`ours-03-already-unencrypted-alert.png`).
- Empty or >127 UTF-8-byte password → "Enter a password of 1 to 127 UTF-8 bytes."
  (code-observed in `qpdf-client.ts`; not re-exercised in this run — the existing e2e test covers
  the wrong-password path and the round-trip).
- Existing e2e test (`tests/advanced-pdf.spec.ts`, re-run green 2026-12-10) proves the full
  protect→unlock round trip plus a privacy assertion (no non-GET/same-origin exfiltration requests).

## Gap analysis

- **P0 (missing/broken):** none found on our side. Core flow (upload locked PDF → password →
  verified decrypted download) works end to end, including correct wrong-password and
  already-unlocked handling. Competitor parity items that could not be verified (their password
  prompt UX, result upsells, download gating) are **blocked**, not gaps — do not treat them as
  requirements.
- **P1 (usability):**
  1. The preview pane stays on "Preview unavailable…" even **after** a successful unlock, when the
     decrypted bytes could be rendered. Closing this loop (render the unlocked output in the
     existing previewer) would confirm success visually before download.
  2. No processing indicator was captured; on large files near the 10 MB cap the click-to-result
     gap may feel dead. If QPDF work exceeds ~1 s, show the standard busy state on the action.
- **P2 (polish):**
  1. The workspace "Upload again" wording differs from a "Start over / choose another file"
     convention — harmless, keep unless unifying across tools.
  2. Share-privately dialog copy is generic hosting language; unlock-specific reassurance
     (recipient gets an already-decrypted file) could be added without changing behaviour.

## Intern implementation spec (original wording — do not copy competitor text)

Build or change these exact screens/states in the existing `browser` workflow for `unlock-pdf`
(10 MB / 100 pages / 1 PDF / password field max 127 UTF-8 bytes — all already defined in
`advancedPdfTool('unlock-pdf', …)`; no definition changes needed unless noted):

1. **Post-success preview (P1):** after QPDF decrypt succeeds, feed the decrypted bytes into the
   standard PDF previewer used by sibling tools so the user sees page 1 with working zoom
   (− / % / + / Fit). Keep the "Preview unavailable…" empty state only while the input is still
   encrypted. Suggested label (original): "Preview of your unlocked copy."
2. **Busy state (P1):** while decrypting, disable the "Unlock PDF" action and show its loading
   treatment with the existing processing note "This tool processes files on your device."
   Re-enable on success or on any `role=alert` error.
3. **Keep-as-is (verified good):** "PDF password" label with Show toggle and the open-vs-owner
   hint; wrong-password alert "Enter the correct PDF password."; already-plain alert "This PDF
   already opens without encryption."; result card with `<name>-unlocked.pdf`, size,
   "Download PDF" + "Share privately"; limitation bullet on certificate-encrypted files.
4. **Responsive:** workspace already stacks (preview above, options below) on narrow viewports per
   the app shell — verify at 360 px that the password field, Show toggle, and both result actions
   are reachable without horizontal scroll.
5. **Keyboard / accessibility:** every control is reachable by Tab in this order: file input →
   password field → Show toggle → Unlock PDF → (on success) Download PDF → Share privately →
   Upload again. Errors use `role=alert` and move focus to the alert or back to the password
   field. Password field keeps `autocomplete="off"` semantics (never prefill, never persist).
6. **Edge cases to handle (all already covered — add regression tests if missing):**
   - `.pdf` extension with non-PDF bytes → standard invalid-file error, no crash.
   - >10 MB or >100 pages → standard limit error before processing.
   - empty password or >127 UTF-8 bytes → "Enter a password of 1 to 127 UTF-8 bytes."
   - certificate/DRM-encrypted PDF → surface the worker's failure as a friendly alert naming the
     limitation (original suggestion): "This file uses certificate or DRM protection, which
     Unlock PDF can't open. Use the reader it was issued for."
   - owner-password-only file (opens but restricts printing/copying): accept the owner password
     and still emit a fully unencrypted copy.

## Acceptance checklist

- [ ] Uploading the password-protected 3-page fixture and entering the correct password shows
      "Your PDF is ready." with a `<name>-unlocked.pdf` Download action that yields a PDF opening
      with no password and identical page text.
- [ ] Wrong password shows an alert containing "password" and renders no Download action.
- [ ] Uploading a plain PDF shows the already-unencrypted alert.
- [ ] Empty and over-length passwords are rejected client-side with the 1–127 byte message.
- [ ] After success, the preview pane renders the decrypted document (not the unavailable message).
- [ ] The Unlock action shows a disabled busy state while decrypting.
- [ ] No file bytes or password leave the device (only same-origin GET requests during the flow).
- [ ] Full keyboard flow works: Tab order, visible focus, alert focus management, Show toggle
      operable via keyboard; 360 px viewport has no horizontal scroll or clipped actions.
- [ ] Download remains free with no account, and filename keeps the `-unlocked.pdf` pattern.

## Evidence and blockers

- **Screenshots** (7, all ours; under `.scratch/workflow-audits/unlock-pdf/`):
  `ours-01-public-landing.png` (landing + dropzone), `ours-02-unlocked-file-plus-password.png`
  (workspace with plain file staged), `ours-03-already-unencrypted-alert.png` (plain-file alert),
  `ours-04-locked-wrong-password.png` (workspace with locked file staged),
  `ours-05-wrong-password-alert.png` (wrong-password alert, no download),
  `ours-06-result-ready.png` (success + result card + Download/Share),
  `ours-07-app-route.png` (app-route shell). Fixture PDFs and the capture script (`capture.mjs`)
  sit alongside them.
- **Verified downloads (ours):** `sample-3page-locked-unlocked.pdf`, 4587 bytes, opens without a
  password, page text intact. Existing e2e round-trip test re-run green on 2026-12-10.
- **Competitor download observed:** **no** (blocked, see below).
- **Blockers (honest record):**
  1. No browser session was attached to this audit run, so Smallpdf could not be driven
     interactively: no file upload, no password entry, no processing/result screenshots, no
     Download click, no paywall/login observation. Competitor landing content only was fetched
     read-only. All competitor post-upload claims above are marked blocked/unverified.
  2. Our Share-privately full send flow was not exercised (would create a hosted link); dialog
     copy observed in markup only.
  3. No credentials were used or recorded, per audit rules; any authenticated competitor steps
     remain untested by design.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/advanced-pdf.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit. The runs drive the public route and the app route named in this audit's header as a guest through upload, configure, run, and download; verify the downloaded artifact independently (page count/order, text extraction, and encryption checked with independent readers); and include invalid-input recovery, keyboard-only completion, 320 px reflow without horizontal scroll, and a no-upload network assertion for browser-local processing. Where this audit marked our-side steps blocked or code-only at audit time, those claims are now superseded by these live runs.
- Competitor (explicitly retired): No browser was attached at audit time, so competitor post-upload steps were never observed beyond the fetched landing. The post-upload steps this file marks blocked or unverified (configure, processing, result, download, filenames, ZIP-vs-single, Share/Print/Continue, quotas, gates) remain UNVERIFIED and are retired as requirements -- they must not be built from. Any future parity work touching them must re-observe the competitor live first per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
