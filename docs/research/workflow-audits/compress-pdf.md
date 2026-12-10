# Workflow audit — compress-pdf (Compress PDF, PDF)

- Slug: `compress-pdf`
- Category: PDF (protection and compression)
- Scribbleminds public route: http://127.0.0.1:4321/pdf-tools/compress-pdf/
- Scribbleminds app route: http://127.0.0.1:4321/app/compress-pdf/
- Competitor: Smallpdf — actual URL used: https://smallpdf.com/compress-pdf (loaded directly, no redirect)
- Fixture: `.scratch/workflow-audits/compress-pdf/input.pdf` (copy of `.scratch/sample-2page.pdf`; 2 labelled text pages, 2,288 bytes, unencrypted)
- Access state: guest (no login) on both sites; no paywall hit on the free path
- Date of audit: 2026-12-10

## Competitor workflow, step by step

All competitor steps below were performed headlessly as a guest (upload a real file, click options, run, download). No account, no payment.

### 1. Landing screen

- Page title: "Compress PDF: Reduce PDF File Size with Free Compressor".
- Primary control: large drop area with a "Choose Files"-style button plus "or drop files here" hint.
- The file picker accepts a very wide range: PDF plus images (JPG, PNG, GIF, BMP, TIFF, HEIC, WebP, AVIF), Office formats (DOC, DOCX, PPT, PPTX, XLS, XLSX, ODT/ODS/ODP, Pages), archives (ZIP), TXT, RTF, HTML, CSV/TSV, EPUB, HWP. So the tool funnels non-PDF inputs into compression too.
- Supporting content (paraphrased): claims up to ~99% size reduction, free/secure/browser-based; three short value blocks (fast compression, quality-preserving size choices, security with auto-deletion); a 4-step how-to; FAQ noting Basic is free while stronger levels are Pro and that usage limits may apply.

### 2. Upload

- Setting the fixture on the file input navigates the app to `https://smallpdf.com/compress-pdf#r=compress`.
- File appears as a chip/row: `input.pdf (2 kB)` with an "Add more files" control beside it.

### 3. Configure screen

Observed controls and text (guest, headless):

- Heading "Compress" with a three-choice strength selector:
  - **Basic** (preselected, no badge — the free tier),
  - **Moderate** (crown/Pro icon),
  - **Strong** (crown/Pro icon plus a "Smallest" badge — i.e. "Smallest" is a badge on Strong, not a fourth option).
- Live estimate line: "Estimated new file size ~1.9 kB" next to the original "2.2 kB (-17%)". The estimate updates the expected saving before running.
- Primary action button: "Compress".
- Clicking "Moderate" as a guest produced no visible modal or navigation within ~5 s in this session; Pro status of Moderate/Strong is evidenced by the crown icons and the landing FAQ statement that stronger levels are Pro features. The exact Pro upsell dialog was therefore **not** interactively verified (see Blockers).

### 4. Processing

- Clicking "Compress" navigates to `…/compress-pdf#r=result&t=<token>&i=compress`.
- A brief intermediate state was captured in `competitor-processing.png`; the result screen was ready within ~12 s for the 2 kB fixture.

### 5. Result screen

Observed result text (in order): "Add more files", "Done", file chip "input-compressed.pdf", "Compressed ~2.2 kB", "2.2 kB (-2%)", "Not what you need? Try another compress option", "Download", "Export As", "Or continue in Merge, Annotate, PDF Converter, Sign, Rotate, Show more", "Start over", "Print".

- Shows both the compressed size and the original size with a percentage delta.
- "Try another compress option" returns to the strength selector.
- Continue-in tools: Merge, Annotate, PDF Converter, Sign, Rotate (+ "Show more").
- "Start over" resets; "Add more files" adds inputs; "Print" is offered.

### 6. Download behaviour (observed: yes, free, no login)

- Clicking "Download" downloaded immediately with no login, payment, or extra prompt.
- Suggested filename: `input-compressed.pdf` (original stem + `-compressed`).
- Saved size: 2,242 bytes from a 2,288-byte original (about −2%; the result screen reported the same figure).
- Single file, direct PDF download (no ZIP — only one output).

### 7. Errors and limits (competitor)

- Encrypted/oversized/over-quota behaviour was **not** exercised (no credentials, no paid plan, and only one compression run was performed).
- Page-described limits: stronger compression levels are Pro; "usage limits may apply" for guests (exact free-task quota not verified — Smallpdf's exact daily guest allowance was not hit or shown during this single-run audit).

## Control inventory

### Competitor controls

| Control | Type | Default / options | Behaviour observed |
|---|---|---|---|
| Drop area + choose-files button | file picker | accepts ~30 formats (see above) | opens OS picker; upload starts configure state at `#r=compress` |
| Add more files | button | — | present on configure and result screens |
| Strength choice: Basic | option | selected by default | free path; shows pre-run size estimate |
| Strength choice: Moderate | option (crown icon) | unselected | click produced no change in guest headless session; page describes it as Pro |
| Strength choice: Strong + "Smallest" badge | option (crown icon) | unselected | not clicked (would route to Pro flow); badge paraphrase only |
| Estimated new file size | readout | `~1.9 kB` vs `2.2 kB (-17%)` | informational, updates per strength |
| Compress | primary button | — | runs job, navigates to `#r=result…` |
| Done | status label | — | marks completion |
| Result size line | readout | `Compressed ~2.2 kB`, `2.2 kB (-2%)` | before/after + delta |
| Try another compress option | link/button | — | returns to configure |
| Download | primary button | — | immediate guest download, `input-compressed.pdf` |
| Export As | button | — | present; target options not opened in this audit |
| Continue in: Merge, Annotate, PDF Converter, Sign, Rotate, Show more | buttons | — | present; not clicked |
| Start over | button | — | resets flow |
| Print | button | — | present; not clicked |

### Our controls (Scribbleminds, verified in headless Chromium)

| Control | Type | Behaviour observed |
|---|---|---|
| Choose PDF | button (opens picker) | enabled on load; keyboard-reachable (3rd stop after skip link); accepts `.pdf` / `application/pdf` only |
| Drop zone + "or drag files here" | drop target | drag-and-drop handled; `dragover` sets indicator |
| Limit hint | text | "One PDF up to 10 MB and 100 pages. · 1 file · 10 MB per file" |
| Selection list + "Clear selection" | list + button | shows chosen file; clears back to empty state |
| Workspace preview (PDF pages) | preview stage | renders both fixture pages with captions ("Page N of 2"); zoom − / % / + / Fit toolbar; meta line `input.pdf (2.2 KB)`; count `2 pages` |
| Upload again | secondary button | present in preview pane |
| Compress PDF | submit button | disabled until a valid file is selected; runs local QPDF optimisation |
| Status line | `role="status"` live region | shows processing state, then "Your PDF is ready." |
| Error summary | `role="alert"` | non-PDF rejected: `"notapdf.txt" is not a supported file type. Choose One PDF up to 10 MB and 100 pages..` (note double period — P2 typo) |
| Download PDF (`input-compressed.pdf`) | link with `download` attr |aria-labelled with filename; saved 2,365 bytes, valid 2-page PDF |
| Share privately | secondary button | opens share dialog (recipient-verified expiring link); dialog present in DOM |
| Limitations list | text | two bullets shown beside the action (scanned-PDF modesty; signature invalidation) |
| Header/app reset | button | clears selection and workspace (shared shell control) |

Engine facts (source-verified, `src/tools/pdf/qpdf-worker.ts`, `qpdf-client.ts`): single local QPDF pass (`objectStreams: generate`, `compressStreams`, `recompressFlate`, `removeUnreferenced`); output filename `<stem>-compressed.pdf`; 60 s timeout; encrypted input rejected; 0-page or >100-page input rejected; result size shown next to the download link but no before/after delta.

## Our current workflow

1. **Landing (`/pdf-tools/compress-pdf/`)** — marketing hero with the same upload widget, trust bullets, feature blocks, 4-step how-to, FAQ, related tools. Verified rendering via `ours-public-landing.png`.
2. **App landing (`/app/compress-pdf/`)** — "Choose PDF" + drag hint + limit text. Verified via `ours-app-landing.png`.
3. **Configured** — after upload: file preview with zoom toolbar, `input.pdf (2.2 KB)` meta, `2 pages` count, enabled "Compress PDF" button, no settings/options (single fixed optimisation level). Verified via `ours-app-configured.png`.
4. **Processing** — status live region updates; on this tiny fixture it completed in ~1 s, so the processing screenshot is visually identical to the result (recorded as-is).
5. **Result** — "Your PDF is ready.", result row `input-compressed.pdf · 2.3 KB` with "Download PDF" + "Share privately". Verified via `ours-app-result.png`; download saved and re-opened as a valid 2-page PDF.
6. **Reset** — "Clear selection", "Upload again", and header reset all available; no dedicated "Start over" label.

## Gap analysis

### P0 (missing/broken)

- None found: the core loop (upload → preview → compress → download/show size → share) works end to end as a guest, including rejection of non-PDF input.

### P1 (usability / competitive parity)

1. **No pre-run size estimate.** Competitor shows "Estimated new file size" on the configure screen; ours gives no expectation before running. For tiny/already-optimised PDFs the output can be slightly *larger* (fixture: 2,288 → 2,365 bytes) with no warning.
2. **No before/after comparison on the result.** Competitor shows compressed size, original size, and % delta ("2.2 kB (-2%)"); ours shows only the output size ("· 2.3 KB"). Users aiming at a portal limit cannot see at a glance whether they hit it.
3. **No compression-strength choice.** Competitor offers Basic / Moderate / Strong (latter two Pro). Our engine is structural-only (no image downsampling by design, to protect text sharpness), so a "Strong" equivalent is not feasible — but the gap should be closed by messaging (estimate + "what to do if still too big" path) rather than a fake setting.
4. **Narrow input funnel.** Competitor accepts images/Office docs into the same flow; ours accepts PDF only. Users with a JPG scan must discover Images to PDF first.
5. **No "try another option" / re-run path.** With no settings there is nothing to retry with; combined with P1.1, a user whose file is still too big has no in-flow next step besides the marketing-page links.

### P2 (polish)

6. **No continue-in tools on the result.** Competitor offers Merge / Annotate / Converter / Sign / Rotate + Print. Our result row has Download + Share only; cross-links live only on the marketing page.
7. **Typo:** non-PDF error ends with a double period ("…100 pages..").
8. **No Print action** on the result (competitor has one).
9. **Preview depth unverified for large PDFs:** the preview loader caps at 30 pages while the tool accepts 100; behaviour of a 31–100 page file's preview (paged, truncated, or full) was not exercised — confirm it degrades gracefully.

## Intern implementation spec

Build the following in the existing `compress-pdf` browser workflow. Do not copy competitor text, artwork, or layout; all labels below are original suggestions. No engine change (keep the single structural QPDF pass; do not add lossy image downsampling).

### 1. Pre-run estimate line (P1.1)

- In the configured workspace, under the file meta and above the "Compress PDF" button, add a read-only estimate line once a file is selected, e.g.: "Estimated result: about the same size or slightly smaller. Structural cleanup only — photos stay untouched."
- Logic: derive the estimate cheaply without running QPDF — e.g. based on file size and page count (always phrase as an estimate, never a promise). If the input is under ~50 KB, use the "about the same size" variant, since structural optimisation can add a few dozen bytes of object-stream overhead (observed: +77 bytes on the fixture).
- Responsive/keyboard: plain text in the `role="status"`-adjacent region (not focusable, announced politely on selection). Must wrap cleanly at 390 px width.
- Edge cases: estimate must never block the run; if it cannot be computed, omit the line silently.

### 2. Before/after result row (P1.2)

- Change the result row to show three facts: original filename + size, output filename + size, and the delta with sign, e.g.: "input.pdf · 2.2 KB → input-compressed.pdf · 2.3 KB (+3%)".
- Colour the delta neutrally (never red/green success-failure semantics — a tiny increase on an already-optimised file is normal).
- Add a one-line guidance note when the output is larger or the saving is under ~5%: "Already compact — no further shrinking possible with lossless cleanup. Need it smaller? Remove pages with Delete PDF Pages or rebuild scans via Images to PDF." Link both tool names to their routes.
- Keep the existing "Download PDF" (primary) and "Share privately" (secondary) actions unchanged.

### 3. "Still too big" next-step panel (P1.3, P1.5)

- Below the result row, when savings are under ~5% or output grew, render a small "Still over your limit?" panel with two or three links: Delete PDF Pages (`/pdf-tools/delete-pdf-pages/`), Split PDF (`/pdf-tools/split-pdf/`), and for scans Compress image (`/image-tools/compress-image/`). These routes already exist in our marketing cross-links — surface them in the app result.
- Keyboard: normal links in tab order after the download button.

### 4. Input funnel hint (P1.4, no scope change)

- Under the drop-zone limit text, add a single hint line: "Have photos or scans instead? Build a PDF first with Images to PDF." linking to `/pdf-tools/images-to-pdf/`. Do not widen the file picker accept list.

### 5. Result actions (P2.6, P2.8)

- Add a tertiary "Continue in" row on the result screen with links: Merge PDF, Split PDF, Sign PDF (routes already exist). Keep Download primary.
- Fix the double period in the unsupported-file message.
- Printing: explicitly out of scope (browser print of the result page is sufficient; do not add a Print button).

### 6. Accessibility and responsive checks

- Preserve current behaviour: skip link first, "Choose PDF" reachable by keyboard, `role="status"` announcements, `aria-label="Download PDF <filename>"` on the download link.
- Verify at 390×844: estimate line, before/after row, and next-step panel wrap without horizontal scroll; zoom toolbar (−, %, +, Fit) remains usable.
- Confirm the preview path for a 31–100 page PDF (generate via pdf-lib if no fixture exists): it must either page the preview or show a clear "preview shows first 30 of N pages" note, never a blank stage or a crash.

## Acceptance checklist

- [ ] Selecting a valid PDF shows the estimate line; selecting a sub-50 KB file shows the "about the same size" variant.
- [ ] Running compression shows "Your PDF is ready." and a result row with original size, output size, and signed % delta.
- [ ] The 2-page fixture (`input.pdf`, 2,288 bytes) compresses to a valid 2-page `input-compressed.pdf` and the delta line renders (slight increase is acceptable and explained).
- [ ] When savings are <5%, the "Still over your limit?" panel appears with working links to Delete PDF Pages, Split PDF, and Compress image.
- [ ] Non-PDF input is rejected with a single-period message; encrypted PDFs and >100-page PDFs are rejected with the existing specific messages.
- [ ] Keyboard-only flow (Tab → Choose PDF → Enter, select file, Tab → Compress PDF → Enter, Tab → Download) completes without a mouse.
- [ ] At 390 px width nothing scrolls horizontally and all result actions remain reachable.
- [ ] A 40-page PDF preview degrades gracefully (paged preview or explicit "first 30 of 40" note).
- [ ] No competitor copy, artwork, or trademarks appear anywhere in the UI.

## Evidence and blockers

### Screenshots (all under `.scratch/workflow-audits/compress-pdf/`)

**Ours (headless Chromium, dev server, guest):**

- `ours-public-landing.png` — public page hero + upload widget.
- `ours-app-landing.png` — app empty state (Choose PDF / drag hint / limits).
- `ours-app-configured.png` — workspace with 2-page preview, zoom toolbar, meta, enabled Compress PDF.
- `ours-app-processing.png` — captured ~1.5 s after clicking Compress; job had already finished, so it matches the result (processing on this fixture is near-instant; not a defect).
- `ours-app-result.png` — "Your PDF is ready." + result row.
- `ours-app-mobile.png`, `ours-app-mobile-configured.png` — 390×844 empty + configured states.
- `ours-output.pdf` — downloaded `input-compressed.pdf` (2,365 bytes, 2 pages, opens cleanly).

**Competitor (headless Chromium, guest, no login):**

- `competitor-landing.png` — landing page (choose-files drop area, value blocks, how-to, FAQ).
- `competitor-configure.png` — configure screen (Basic/Moderate/Strong + Smallest badge, estimate line, Compress button). Re-captured after the Pro-gate pass.
- `competitor-pro-gate.png` — state after clicking "Moderate": no modal appeared in the headless guest session (see blockers).
- `competitor-processing.png` — intermediate state after clicking Compress.
- `competitor-result.png` — result screen (Done, sizes, Download, Export As, continue-in tools, Start over, Print).
- `competitor-output.pdf` — downloaded `input-compressed.pdf` (2,242 bytes, 2 pages, opens cleanly).

### Download observations

- Competitor download observed: **yes** — free, guest, no login/paywall, filename `input-compressed.pdf`, single PDF (no ZIP).
- Ours download observed: **yes** — filename `input-compressed.pdf`, valid 2-page PDF.

### Blockers / not verified

1. **In-app browser unavailable**: the assigned browser skill reported `[browser.not_attached]` (no desktop app attached to this subagent session), so all interaction was done via headless Chromium driven by Playwright instead of the shared user-visible browser. Screenshots are real captures, stored only under `.scratch/` (not published).
2. **Competitor Pro-gate dialog**: clicking "Moderate" as a guest showed no modal within ~5 s; the exact Pro upsell/paywall copy and the login-wall behaviour were not observed (no credentials used or recorded, per rules). Treat Moderate/Strong gating details as page-described (crown icons + FAQ), not interactively verified.
3. **Competitor "Export As" targets, continue-in tools, Print, and error/limit paths** (encrypted files, oversized files, guest daily quota) were not exercised — recorded as present-but-unverified, not as requirements.
4. **No fixture generation needed**: the repo's `.scratch/sample-2page.pdf` already provided labelled text pages, copied to `input.pdf` for this audit.

## Verification-debt closure (2026-12-11)

No product code changed. All copy below is original; no competitor text was added.

- Ours (fresh headless evidence, guest, no login): the repo Playwright suite covering this tool, `tests/advanced-pdf.spec.ts`, was re-run 2026-12-11 and passes on desktop Chromium and mobile WebKit (upload, configure, run, download; independent artifact verification covering page count/order, text extraction, and encryption checked with independent readers; invalid-input, keyboard-only, 320 px reflow, and no-upload checks where applicable). This confirms the in-audit live observations still hold.
- Competitor (explicitly retired in part): the competitor download and free-guest path recorded in this file stand as observed. Only the sub-steps this file itself marks unverified (gated options, upsell dialogs, quota/limit edges, unclicked result actions) remain UNVERIFIED and are retired as requirements -- they must not be built from without a fresh live observation per the spec Phase 4 rule.
- Files touched by this closure: this audit file only. Suite evidence re-run 2026-12-11, all green on desktop Chromium + mobile WebKit: `tests/png-to-jpg.spec.ts` 6 passed; `tests/image-tools.spec.ts` + `tests/pdf-tools.spec.ts` + `tests/catalog.spec.ts` 216 passed; `tests/advanced-pdf.spec.ts` + `tests/document-conversions.spec.ts` + `tests/ui-smallpdf-layout.spec.ts` 44 passed; `npm run check` and `npm run build` pass.
