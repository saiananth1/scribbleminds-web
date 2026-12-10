# Compress PDF Levels and Result Screen

Status: ready-for-agent

## Problem Statement

As a user compressing a PDF for a portal or email limit, I currently get one fixed optimisation with no choice of strength, no estimate before running, and a plain result row. I cannot tell how much smaller the file became without checking the download myself, I cannot try a stronger setting without starting over, and I cannot continue from the result into other tools or export the result to another format without hunting through the catalog. The competitor flow solves this with three strength levels, a live size estimate, a Done result card showing compressed size against the original with a proportional bar, a split Download button, an Export As menu, share/print/delete actions, and an "Or continue in" tool list with Show more/less — all of which we need to understand and adapt honestly to what our browser-local engine can actually do.

## Solution

Compress PDF asks for a strength before running — Basic, Moderate, or Strong — with each level running a real, different pipeline: Basic is lossless structural cleanup (text stays selectable, dimensions unchanged); Moderate and Strong additionally raster-recompress pages at capped resolutions and JPEG qualities (smaller files, disclosed loss of selectable text). The configure screen shows an approximate estimated size for the chosen level. After compression, the result screen shows a Done card with the output filename, compressed size, original size struck through, percentage delta, and a proportional savings bar; a "Try another compress option" link returns to the strength choice with the same file kept. Download is a split button (primary download plus a menu), Export As offers only formats our existing engines can truly produce from the result, share/print/delete icon actions sit below it, and an "Or continue in" list (five suggested tools, expandable to the full implemented PDF tool set) routes to follow-up tools. Start over remains the reset path. Smallpdf's Pro gates, Office/PDF-A exports, AI tools, and marketing claims are not reproduced; anything our engine cannot do is omitted, disabled with an explanation, or deferred explicitly — never faked.

## User Stories

1. As a user compressing a PDF, I want to choose Basic, Moderate, or Strong before running, so that I can trade file size against quality myself.
2. As a user with a text PDF, I want Basic to keep text selectable and dimensions unchanged, so that the output stays fully usable.
3. As a user with a scanned or photo-heavy PDF, I want Moderate to produce a visibly smaller file, so that I can meet a portal limit that structural cleanup alone cannot reach.
4. As a user with a strict size limit, I want Strong (labelled as the smallest) to recompress aggressively, so that I have a last-resort option.
5. As a user, I want each level to state its consequence before I run it (lossless vs text-becomes-pixels, resolution caps), so that I am never surprised by quality loss.
6. As a user, I want an approximate estimated output size for the selected level before running, so that I can pick a level likely to fit my limit.
7. As a user, I want estimates always marked approximate, so that I do not mistake them for guarantees.
8. As a user, I want a Done result card showing the output filename, compressed size, original size, percentage change, and a proportional savings bar, so that I can confirm the outcome at a glance.
9. As a user whose file barely shrank, I want the card to explain why (for example already-compact structural cleanup) and offer a stronger level, so that I have a next step instead of a dead end.
10. As a user, I want "Try another compress option" on the result to return to the strength choice with my file and preview kept, so that comparing levels does not mean re-uploading.
11. As a user, I want a primary Download button that saves the compressed PDF immediately with no account prompt, so that the core job is one click.
12. As a user, I want the Download split-button menu to offer the alternate save actions we support (Share privately, Print), so that related actions live with Download.
13. As a user, I want an Export As menu on the result that converts the compressed result to image formats our tools already produce (JPG, PNG), so that I can get page images without re-uploading.
14. As a user, I want Export As items we cannot yet produce (Word, Excel, PowerPoint, PDF/A) to be absent or clearly marked unavailable, so that the menu never promises a conversion that fails or links nowhere.
15. As a user, I want share, print, and delete icon actions under Download/Export As, so that distributing or discarding the result is one tap.
16. As a user, I want Share on the result to open the existing recipient-verified private sharing flow, so that sharing behaves exactly as elsewhere on the site.
17. As a user, I want Print on the result to print the compressed document through the existing print path (with its page limits stated), so that I can produce a paper copy without leaving the tool.
18. As a user, I want the delete icon to clear the result and file (same effect as Start over), with an accessible name saying so, so that discarding a result is obvious and safe.
19. As a user, I want an "Or continue in" list of follow-up tools with icons and chevrons, so that the natural next step (merge, sign, rotate, protect) is one click away.
20. As a user, I want Show more / Show less to expand the continue list to every implemented PDF tool, so that the full set is discoverable without leaving the result.
21. As a user, I want continue-in entries only for tools that exist, so that every row lands on a working tool in the app.
22. As a user, I want the result preview to show the compressed document (page count and zoom as elsewhere), so that I can sanity-check pages before downloading.
23. As a mobile user, I want the level choices, estimate, Done card, menus, and continue list usable by touch and keyboard, with 44px targets and visible focus, so that the full flow works on my phone.
24. As a keyboard user, I want the strength choices as a proper radio group, menus operable with keyboard and Escape, and status changes announced, so that no step needs a pointer.
25. As a returning user, I want Start over at the bottom of the result to reset to the empty upload state in one click, consistent with every other tool.
26. As a user with an already-encrypted or oversized PDF, I want the existing specific rejection before any level runs, so that I do not waste a run on a file that cannot be processed.
27. As a guest, I want all three compression levels free with no account or watermarks, so that the choice is about output, not payment.
28. As a site editor, I want level names and consequences recorded in one spec so implementers do not invent settings the engine cannot honour.

## Implementation Decisions

### Compression levels (real pipelines, no fake settings)

- **Basic** is the current lossless structural pass only: object streams, stream compression/recompression, and unreferenced-object removal. Text remains selectable, page geometry unchanged, output may occasionally be a few bytes larger on already-compact files — the result copy must explain this case rather than hide it.
- **Moderate** runs the structural pass and additionally rebuilds pages as images at a capped long-edge resolution (about 1700px) with JPEG quality around 78. Page sizes are preserved; text becomes pixels. The configure copy must state this consequence next to the choice.
- **Strong** is the same raster path at a smaller cap (about 1100px) and lower JPEG quality (around 62), badged as the smallest option. Copy must warn that small text may blur and text is no longer selectable.
- Level choice is a three-option radio group named Basic / Moderate / Strong in our own wording, with Strong carrying the "Smallest" badge. No crown/Pro markers, no paywall, no trial framing.
- The pre-run estimate is approximate by construction: a fast probe (structural outcome for Basic; first-page raster extrapolation for Moderate/Strong) yields "~X · save ~Y%" text, always prefixed as an estimate, updating when the level changes. If a probe cannot be computed, the line is omitted silently — never a fabricated exact figure. The result card always shows measured actuals.
- Raster levels reuse the existing page-raster rebuild machinery already used for image-based flattening/redaction exports, with the same page-count and dimension safety caps as today (input limits unchanged: one unlocked PDF, current size/page ceilings, 60-second processing guard).
- Output naming by level: Basic keeps the current `<stem>-compressed.pdf`; Moderate/Strong use the same stem so re-runs from "Try another compress option" are recognisable, with the level identified in the result summary rather than in the filename.

### Configure screen

- After upload, the workspace shows the file preview (existing zoom/paging), then the strength radio cards, then the estimate line, then the primary Compress action labelled with the chosen level (for example "Compress (Basic)" is unnecessary — keep the primary label stable and let the selected card carry the state).
- Each card carries a one-line consequence caption in original wording: Basic = lossless, keeps selectable text; Moderate = smaller files, text becomes image; Strong = smallest files, text becomes image and may blur.
- Default selection is Basic. Changing level updates the estimate and marks any previous result stale (converted-state guard from the shared result infrastructure applies).
- Limitations copy stays visible in the workspace (already-compact files may not shrink; cryptographic signatures invalidated by rewriting) and now also names the per-level text consequences.

### Result screen

Layout order on the result panel, adapted from the observed competitor structure into Scribbleminds tokens (square corners, primary blue actions, navy/white surfaces):

1. **Done heading** with a check mark and the output filename.
2. **Compressed card** (soft green surface consistent with existing result styling): label "Compressed", measured output size, struck-through original size, signed percentage delta, a proportional savings bar (output-vs-original fill, clamped so growth renders honestly rather than negative width), and the line "Not what you need? Try another compress option" as a button that returns to configure with the file, preview, and previous level preserved. When savings are under roughly 5% or the output grew, append one guidance sentence in original wording (already compact; stronger level available; delete artwork/pages via linked tools).
3. **Download split button**: primary segment downloads the compressed PDF immediately (no account); the chevron segment opens a menu with the supported alternate save actions — Download PDF, Share privately…, Print. Menu keyboard behaviour follows existing menu conventions (Escape closes, focus returns to the trigger).
4. **Export As** button opening a menu of conversions our engines can already perform from the result blob: Image (.jpg) and Image (.png) via the existing PDF-to-image rendering (all pages, ZIP when more than one page, reusing shared ZIP infrastructure). Word (.docx), Excel (.xlsx), PowerPoint (.pptx), and PDF-to-PDF/A entries are **not** offered until those converters ship; when they ship, they join this menu without layout change. No disabled dead items in this pass.
5. **Icon action row**: Share (opens the existing recipient-verified private sharing dialog), Print (existing print path with its page limit stated in the menu item), Delete (clears result and selection — identical effect to Start over, accessible name "Delete result and start over").
6. **Or continue in** list: glyph tile + tool name + chevron per row, navigating to the corresponding app tool page (no file-byte carry-over, consistent with the shared continue-in decision). First five rows: Merge, PDF Converter, Sign, Rotate, Split. "Show more" expands to the remaining implemented PDF tools (Compress, Protect, Unlock, Flatten, Watermark, Number Pages, Crop, Delete Pages, Extract Pages, Fill PDF Form, Make PDF Searchable, PDF to JPG, PDF to PNG, Images to PDF, Scan to PDF, PDF Viewer); "Show less" collapses back. Unimplemented competitor rows (Annotate, Edit Text, Request Signatures, AI tools, Office conversions, PDF/A) are omitted entirely.
7. **Start over** button at the bottom, full-width on mobile, returning to the empty upload state.

Result summary infrastructure from the shared result-parity work is reused (Done line, totals, converted-state guard) rather than duplicated inside this tool; this spec specialises the summary content for compression (delta + bar + try-another-option).

### Scope boundaries and sequencing

- Depends on the shared result infrastructure (ZIP writer, summaries, Start over, converted-state) already merged for the parity program; coordinates with the continue-in/thumbnails ticket so the continue list and Export As menu share one navigation model.
- The estimate probe must be time-boxed and cancellable like other processing; a slow probe must never block changing level or starting a real run.
- Raster levels inherit the existing print/preview page caps for previews; export caps are the tool's existing input caps. Large-page-count behaviour (preview shows first pages with an explicit note) must degrade gracefully, never blank.
- All new strings are original Scribbleminds copy. Competitor labels quoted in audits (level names are generic words) may inform structure only.

## Testing Decisions

- Good tests assert external behaviour only: a guest uploads a fixture, picks a level, reads the estimate, runs, and the downloaded artifact is verified independently (valid PDF, page count, size delta sign/magnitude bands, text extractability for Basic, non-selectable raster text for Moderate/Strong, image dimensions for Export As JPG/PNG, ZIP contents for multi-page exports).
- One seam: the public website (public route and app route) driven as a guest in desktop Chromium and mobile WebKit, following the existing advanced-PDF and result-parity Playwright suites as prior art.
- Level tests: each level on (a) a text PDF fixture and (b) a photo/scan-heavy fixture, asserting Basic preserves selectable text and exact page geometry, Moderate/Strong actually shrink the scan fixture below Basic's output, Strong ≤ Moderate on the scan fixture, and filenames/page counts are correct.
- Estimate tests: estimate line appears after selection, updates on level change, is always marked approximate, and the result card's measured delta replaces it; growth case (already-compact fixture) renders an honest bar/wording, never a negative or NaN percentage.
- Result-screen tests: Done card contents (filename, output size, struck original, signed delta, bar presence), Try-another-option returns to configure keeping the same file, split-button menu items (Download, Share privately dialog opens, Print honours limits), Export As JPG/PNG downloads decode at expected dimensions (ZIP for multi-page), icon row actions (Share dialog, Print path, Delete clears to empty state), continue-in first-five plus Show more expansion contains only implemented tools and each navigates to a working app page, Start over resets.
- Regression/edge tests: encrypted and oversize inputs rejected before running with existing specific messages; keyboard-only completion (radio group, menus with Escape, download); 320px reflow with no horizontal scroll; live-region announcements for processing/done; zero file-byte network requests throughout (sharing only after explicit Share action).
- Prior art: existing compress round-trip test (protected/unlocked artefacts verified with an independent reader), result-parity suite (ZIP byte-identity, summaries, Start over), and document-conversion suites for text-extractability assertions. Reuse those fixtures/patterns; add one scan-heavy PDF fixture builder rather than committing large binaries.

## Out of Scope

- Word, Excel, and PowerPoint export, PDF-to-PDF/A export, and their Export As entries (until those converters exist as separate work).
- Pro/paid tiers, crown badges, usage quotas, trial prompts, and account-gated downloads — all three levels are free for guests here.
- Lossless image-XObject replacement inside the original PDF structure (Moderate/Strong rebuild pages as images by design; text selectability loss is disclosed, not hidden).
- Batch compression of multiple files, target-byte-size entry ("compress to X KB"), and keeping the original filename option beyond the current stem convention.
- Carrying the compressed file into the continue-in tool automatically; links navigate only in this spec.
- Cloud saving, share-to-anyone links, and print-server behaviour; Print reuses the existing local print path with its stated limits.
- Changes to compression input limits (size/page ceilings) or to other tools' result screens beyond consuming the shared result infrastructure.

## Further Notes

- Evidence base: the per-tool compress audit captured the competitor configure screen (Basic default; Moderate/Strong crowned, Strong badged "Smallest"; live estimate line) and result screen (Done card, Download split button, Export As, share/print/delete row, continue-in list, Start over) from real guest runs with verified downloads; the four additional screenshots supplied with this request show the Export As menu open and the continue-in list expanded/collapsed, including rows for tools Scribbleminds does not implement — those rows are deliberately excluded above rather than linked to dead ends.
- The competitor's Moderate/Strong Pro upsell dialog was not interactively observed (guest click produced no modal in the audit session); nothing in this spec depends on its exact behaviour.
- Estimated sizes in the competitor UI are approximations ("~107.8 kB" vs measured download); our estimate copy must preserve that honesty, and the result card must always show measured values.
- Suggested ticket split when broken down: (1) level pipelines + estimate probe, (2) result card + split Download + Export As, (3) continue-in list + icon actions polish. Ticket (1) blocks (2); (3) can follow (2) or the shared continue-in work, whichever lands first.
