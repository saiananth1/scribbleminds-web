# Tool-page editorial rollout

The catalog audit found 612 registered tools across 13 categories. The build with no Office provider returned 609 public tool pages eligible for indexing. Each had one H1, a distinct title and description, a canonical URL, and tool markup. All 612 app tool routes carried `noindex`. The count measures technical coverage. Page-specific research and editorial acceptance are tracked below.

The shared fallback previously showed the same private-sharing feature on 490 of 600 prerendered tool pages. It now presents the tool's declared processing behavior, limits, and instructions. Tool-specific FAQs and examples come from editorial entries. Desktop Chromium and mobile WebKit passed the metadata, FAQ parity, and workbench guidance checks.

## Assignment and acceptance

One agent owns one tool. The first wave used Gemini 4 Hydrogen on Antigravity. The current wave uses Muse Ember 1.1 Free on OpenCode Go. Use independent tool files or `src/tools/editorial/<slug>.ts` for tools defined in shared registries.

- Record the Google queries, observed results, and the pages opened. Keep a short note on what the results leave unanswered. Search observations are time- and locale-dependent.
- Verify formats, defaults, output and error behavior against the real tool. Use a reproducible input and output for the example. State when uploads, authentication, a provider, or guest limits apply.
- Write an original title, meta description, and one clear H1. Choose the page structure to fit the job. Include visible FAQs only when they answer practical questions, and keep the FAQ data aligned with those answers.
- Verify the public and app routes, desktop and narrow-screen flow, and a representative output. Record the checks, evidence, and commit before integrating the tool.
- Keep pages that lack functioning server requirements out of the sitemap. Use the [Google Search guidance](../../docs/research/google-updates.md#search-appearance-and-tool-pages) when evaluating structured data and search eligibility.

## First assignments

| Tool | Agent thread | Status |
| --- | --- | --- |
| Merge PDFs | [Improve Merge PDFs](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Aed759aec-7fa3-445d-ba8f-fa2e77808311) | Integrated |
| Compress PDF | [Improve Compress PDF](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Aa507c447-a38d-4944-9c85-8e221766c854) | Integrated |
| PNG to JPG | [Improve PNG to JPG](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A584a8451-379c-4b1b-94fa-1459d86b4f74) | Integrated |
| Split PDF | [Improve Split PDF](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Ae4145e98-379f-4fe0-9c90-c854ea77be1d) | Integrated |
| JSON Formatter | [Improve JSON Formatter](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Adeb501ba-a464-4541-a3ee-1a70e2694dae) | Integrated |
| Word Counter | [Improve Word Counter](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A7e534078-673a-4024-9cde-1b9111e7f417) | Integrated |
| HEIC to JPG | [Improve HEIC to JPG](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Ad7700238-9be9-49f9-b8f5-636faf20fc9b) | Integrated |
| Crop PDF Pages | [Improve Crop PDF Pages](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A97cc62db-62b8-4200-a3a2-3f5edbd4fdcb) | Integrated |
| PDF to JPG | [Improve PDF to JPG](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A9f259add-694a-455a-b187-c247b8bcb758) | Integrated |
| Edit PDF | [Improve Edit PDF](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Ab4b915c7-ab81-42a1-8244-d289cad96219) | Integrated |
| Resize Image | [Improve Resize Image](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A47c37cab-5a91-4866-bd6b-9a356e12893d) | Integrated |
| CSV to JSON | [Improve CSV to JSON](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Acbfca776-fdab-41fa-a74b-e19e0eaf8aaf) | Integrated |
| Extract Images from PDF | [Improve Extract Images from PDF](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Ab1819b84-1c1c-4b6d-b094-c3bed09ce6b3) | Integrated |
| Redact PDF | [Improve Redact PDF](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Af2674cfa-b5dd-4fae-a811-9b5440f6e30b) | Integrated |
| PDF to PNG | [Improve PDF to PNG](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Aeb2c2411-2d5b-4372-a1ca-00744d32668b) | Integrated |
| Compress Image | [Improve Compress Image](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Aa2cc3be0-efd8-4865-887f-fcee11f8799d) | Integrated |
| Rotate PDF Pages | [Improve Rotate PDF Pages](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A2d505143-281f-4a74-970e-74472d3369d6) | Integrated |

### Word Counter

Research compared searches for a word counter, character counts with spaces, and rules for hyphens and emoji. The editorial change explains the actual whitespace and UTF-16 rules using a live example that returns 12 words, 80 characters with whitespace, and 68 without it. The published guidance focuses on the tool's behavior and leaves destination-specific limits to the destination. [WordCounter](https://wordcounter.net/character-count) · [WordCount methodology](https://wordcount.com/methodology) · [Google’s guidance on title links](https://developers.google.com/search/docs/appearance/title-link)

### Merge PDFs

English Google-grounded searches on December 12, 2026 included `merge pdf online free` and `merge pdf files locally in browser without uploading`. The reviewed pages leave different gaps around file limits and the order of pages in the download. Our landing page shows the input limits, a three-page example with a cover sheet moved first, and what to check before submitting the merged file. [Smallpdf](https://smallpdf.com/merge-pdf) · [iLovePDF](https://www.ilovepdf.com/merge_pdf) · [PDF24](https://tools.pdf24.org/en/merge-pdf) · [Local merge reference](https://jojonki.github.io/pdf-merge/)

### Compress PDF

English Google-grounded searches on December 12, 2026 included `compress PDF online` and `compress PDF to specific KB size choose compression level`. The reviewed pages often give generic quality labels or exact-size goals. Our comparison gives each level's actual effect on selectable text, scan resolution, and final file size. The page tells users to check the finished size for portal limits and inspect small print before submitting. [Smallpdf](https://smallpdf.com/compress-pdf) · [PDF24](https://tools.pdf24.org/en/compress-pdf) · [Sejda](https://www.sejda.com/compress-pdf) · [11zon](https://bigpdf.11zon.com/en/compress-pdf/compress-pdf-to-chosen-size.php)

The integration build passed type checks and 84 Playwright tests across Chromium and mobile WebKit. The tests covered the downloaded page order, selectable text in Basic mode, scan sizes at all three levels, FAQ markup, and 320 px layout.


### PNG to JPG

English Google searches on December 12, 2026 included `convert PNG to JPG` and `PNG transparency alpha channel vs JPEG file size MDN W3C`. The landing page shows what white compositing does to transparent edges, why some small graphics get larger, and how a 48 × 24 input fits into a 24 × 24 limit as a 24 × 12 JPG. An animated PNG receives a still-frame recovery message. [iLoveIMG](https://www.iloveimg.com/convert-to-jpg/png-to-jpg) · [CloudConvert](https://cloudconvert.com/png-to-jpg) · [W3C PNG specification](https://www.w3.org/TR/png/) · [MDN image format guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types)

### Split PDF

English Google searches on December 12, 2026 included `split PDF` and queries for splitting by range and page interval. The landing page compares the three modes and visual breaks. A 12-page example shows how commas keep pages together and semicolons make separate files. The example uses the same filename and page groups verified in the browser. [iLovePDF](https://www.ilovepdf.com/split_pdf) · [Smallpdf](https://smallpdf.com/split-pdf) · [Sejda](https://www.sejda.com/split-pdf)

### JSON Formatter

Google-grounded searches covered formatting, validation, syntax errors, and the JSON specification. The tool page demonstrates sorting and indentation with a runnable sample, explains preview and export behavior, and documents how duplicate keys and large integer IDs are handled. [JSON Formatter research and verification](../../docs/research/workflow-audits/json-formatter.md)

### Antigravity availability

Both connected accounts reported an individual quota limit on December 12, 2026. The catalog exposed Gemini 4 Hydrogen on each account. The interrupted assignments were restarted on Muse Ember 1.1 Free through OpenCode Go.

The PNG to JPG, Split PDF, and JSON Formatter integration passed the production build and type checks. Playwright passed 82 tests across Chromium and mobile WebKit. Two desktop-only tests were skipped on mobile.

### PDF to JPG

The agent searched for PDF page rendering versus embedded image extraction and how 2× rendering relates to 144 dpi. Its search adapter did not identify a Google backend. The integration review opened PDF24, Smallpdf, and Google Search Central. The page now helps users choose between a whole-page JPG and extracting a supported embedded JPEG. It explains the 30-page export limit, gives a range example that preserves original page numbers, and reflects the renderer’s 4,000 px and 16 MP caps. The same cap is corrected in the PDF to PNG copy. [PDF24 feature comparison](https://help.pdf24.org/en/images-and-pdf-which-feature/) · [Smallpdf PDF to JPG](https://smallpdf.com/pdf-to-jpg) · [Google’s guidance on title links](https://developers.google.com/search/docs/appearance/title-link)

The production build and type checks passed. All 76 Playwright tests passed across Chromium and mobile WebKit. Browser fixtures produced a 1,190 × 1,684 px page and a 4,000 × 3,000 px page in both formats. The JPG range-only download matched its ZIP entry byte for byte.

### Crop PDF Pages

The agent searched for cropping PDFs, trimming margins, and what a CropBox hides. Its adapter did not identify a Google backend. A direct Google request returned a consent page. The integration review opened Adobe’s crop documentation. The landing page now explains the shared trim percentages, the edge guide, and why text can still be recovered from the cropped output. A two-page fixture independently verifies that trimming 20% from the first page changes its visible height from 360 pt to 288 pt and keeps the second page full size. [Adobe Acrobat crop documentation](https://helpx.adobe.com/acrobat/desktop/edit-documents/organize-pages/crop-pages.html)

### Edit PDF

Searches covered adding a text box, correcting existing wording, and the difference between covering text and redacting it. The page explains what the editor can add, where those items appear in the PDF, and the types and sizes it accepts. The test reads the saved file and finds both the new and covered headings. [PDF24 editing and redaction guide](https://help.pdf24.org/en/edit-pdf-with-pdf24/) · [Smallpdf text box guide](https://smallpdf.com/blog/add-text-box-to-pdf)

### Resize Image

An OpenSEO US English Google result search returned pages for `resize image to specific dimensions pixels online`. The next two Google queries reached the credit limit. The agent used web search for aspect ratio and fit-versus-fill results. The published example shows a 120 × 80 px image fitting within 60 × 60 px as a 60 × 40 px PNG. The page explains when Exact changes proportions, when a crop should come first, and how Percentage can enlarge the result. [ResizePixel image resizer](https://www.resizepixel.com/resize-image/) · [MDN on sizing and cropping behavior](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/object-fit)

The integration passed the production build, type checks, and 90 tests across desktop Chromium and mobile WebKit. The browser tests verified crop and cover recovery, PNG dimensions and transparency, mobile layout, and consistent page metadata.

### Extract Images from PDF

Queries covered extracting embedded images versus rendering the whole page, preserving original JPEG bytes, and support for DeviceRGB and DeviceGray resources. The agent’s adapter did not identify a Google backend, and the direct request to Google returned an access page. The integration review also opened PDF24’s extraction guide and Search Central’s snippet documentation. The landing explains why a visible graphic may be skipped and shows a two-page report with one shared JPEG and unsupported PNG artwork. [PDF24 extraction guide](https://help.pdf24.org/en/extract-images-from-pdf-guide/) · [Google’s snippet guidance](https://developers.google.com/search/docs/appearance/snippet)

The production build, type checks, and 54 browser tests passed. The report fixture exported one byte-identical JPEG, and the text-only fixture displayed guidance for saving whole pages.

### PDF to PNG

The landing now compares whole-page PNG rendering with PDF to JPG and embedded-image extraction, explains the opaque white background, and gives a two-sheet range example (pages 4 and 7) whose filenames keep the original sheet numbers. The size answer still comes from the shared `pageImageSize` text (2× scale, about 144 dpi, 4,000 px per side, 16 MP per page), and the JPG comparison states the fixed quality 92 used by `export-pages`. Integration re-verified the filename pattern (`<stem>-page-<number>.png`) in `src/tools/pdf/export-pages.ts` and re-ran the PDF, result-parity, image, layout, and catalog suites (277 passed; one mobile-webkit service-worker race flaked and passed isolated).

### Compress Image

The agent's measured pass is recorded in [its workflow audit](../../docs/research/workflow-audits/compress-image.md): a 100,000-byte ceiling on an 800 × 600 PNG produced a 99,361-byte JPG at unchanged dimensions, unreachable ceilings fail without a download, and JPG fills transparency white while WebP keeps it. The landing carries that measured example, a JPG/WebP destination comparison, a bytes-not-KB field hint, and FAQs quoting the encoder's real recovery messages. Integration confirmed the verbatim error strings in `src/tools/image/image-tool.ts` and the suites above.

### Rotate PDF Pages

The landing now states that no pages are checked when a file opens, that each turn adds 90° to the rotation already stored on the page (wrapping at 360°), and that saving writes the rotation into the file rather than re-rendering content. A three-page worked example (0°, 0°→90°, 90°→270°) and a permanent-rotation versus reader-view comparison replace the generic feature list. Integration verified the per-page Rotate right control, the `Save rotations` action label, and the stored-rotation handling in `src/tools/pdf/workspace.ts`, plus the existing rotate operation test (stored rotations `[0, 90, 0]`).

### HEIC to JPG

Two drafts were merged: the in-definition draft's structure (HEIC-original versus JPG-copy comparison, form-rejection FAQ) with the editorial draft's measured fixture evidence, re-verified live during integration. The `phone-size.heic` fixture (4032 × 3024, 1,033,000 bytes) converts to a 1,548,491-byte JPG at the default quality 92, 551,943 bytes at quality 75, and 413,959 bytes at Width 2016 (2016 × 1512), with EXIF and ICC absent from every output — all three numbers are now on the page and pinned by `tests/heic-editorial.spec.ts`. Limits (16 MiB, 4,096 px per side, 12.5 MP) and the sequence-brand rejection were confirmed in `src/tools/image/formats.ts` and `src/tools/image/image-codecs.ts`; the no-thumbnail-preview FAQ was confirmed in Chromium, where a HEIC selection shows the neutral file card while conversion still succeeds.

### CSV to JSON

The editorial draft was verified claim-by-claim against `src/tools/suite/data-suite.ts` before integration: delimiter auto-detect counts raw characters in the first line only (quotes included), type inference converts only exact lowercase `true`/`false` and finite numbers shorter than 16 characters (leading-zero digit strings such as `00123` stay text), empty cells become `""`, duplicate headers keep the last column, and blank rows are filtered out. The worked example (quoted comma in a name, `00123` kept as text, `98` as a number, empty score as `""`) is replayed through the real controls in `tests/csv-to-json-editorial.spec.ts`, including the inference-off variant and the `Parsed 2 record(s) using "," delimiter.` status line.

### Redact PDF

Written during integration from live search results (PDF24's redact-and-check guide and Adobe's sanitize documentation) and verified against `src/tools/pdf/redact-workspace.ts` and `src/tools/pdf/page-preview.ts`. The page leads with the covered-versus-removed distinction the research shows users miss — a rectangle over text leaves the words in the file — and states this tool's stronger behaviour plainly: every page is rebuilt as an image at up to 144 dpi, so metadata, bookmarks, attachments, comments, links, form fields, and signatures are discarded and no text anywhere in the copy is selectable. The worked example replays the repository fixture (one coordinate box, “Same box on every page”, “3 pages, 3 areas blacked out”) in `tests/redact-editorial.spec.ts`, including the empty extracted-text assertion and the `<name>-redacted.pdf` filename; the pre-existing verification test was scoped to the status element because the example now quotes the same ready message.

### Systemic de-templatisation, featured homepage, and duplication guardrail

Beyond the 17 bespoke pages, the shared generators were de-templatised using a measurement of the production build (600 tool landings): the processing-note trust bullet repeated on 483 pages, four conversion feature titles and the generic privacy/limits FAQ answers repeated on 72 pages, and the limits/FAQ section headings were identical site-wide. Fixes: per-category processing notes in the workbench registry; pair-aware feature titles, trust bullets, and FAQ answers in the image conversion generator; a `limitationsHeading` that defaults to “Limits for <tool>” in the layout so every limits section is titled for its own tool; and the FAQ heading now uses each page's own `faqsHeading`. The homepage no longer server-renders all 612 cards (657 KB): it renders a curated 24-tool featured grid (286 KB including the compact search index), and search renders capped client-side results with lazy icons and Enter-to-open on the top match. `npm run check:duplication` (`scripts/check-content-duplication.mjs`) now guards the built output: feature headings ≤25 pages, FAQ questions/answers ≤5 pages, trust bullets ≤200 pages, every landing needs an uncommon heading, and the homepage stays ≤300 KB / ≤30 cards. Verification: type check clean; catalog, layout, jellykit-parity, workbench, PNG-to-JPG suites and all 142 image conversion pairs passed on desktop Chromium and mobile WebKit.

### Unlock PDF

Wave 2. The landing previously carried generic platform/share feature blocks; it now leads with the open-versus-owner password distinction, a wrong-password worked example (replayed in `tests/unlock-editorial.spec.ts` against a locally protected `Montréal-étoile` file: wrong password downloads nothing with the verbatim “Enter the correct PDF password.” alert, the right password produces `statement-unlocked.pdf` whose text reads without any password, and an already-open file gets “This PDF already opens without encryption.”), the 1–127 UTF-8-byte password limit, and honest no-recovery copy for forgotten passwords. Error strings and the owner/user matching were verified in `src/tools/pdf/qpdf-worker.ts`.

### JPG to PNG

Wave 2. Bespoke editorial for the `jpg-to-png` pair (previously the shared conversion generator), built around the honest headline users miss: PNG conversion preserves the decoded JPG losslessly but cannot restore discarded detail, usually makes photo files larger, and never creates transparency. A deterministic seeded fixture replays exactly in `tests/jpg-to-png-editorial.spec.ts`: a 398,234-byte stored-800×600 JPG with EXIF orientation 6 becomes a 600×800, 1,425,625-byte PNG with no alpha and no EXIF, and 582,280 bytes at Width 400 (400×533). The flat-fixture counter-example (721-byte JPG → 142-byte PNG) is stated on the page so the size claim stays truthful in both directions.

### Images to PDF

Wave 2. The landing now states the measured page-size behaviour competitors bury: the default is Fit each image (not A4), which scales each image proportionally into a 612 × 792 pt Letter frame and sizes the page to it (repo fixtures measured during integration: 120 × 80 px → 612 × 408 pt, 48 × 24 px → 612 × 306 pt), while A4/US Letter fix the sheet (842 × 595 pt measured in A4 landscape) with an 18 pt inset. Also documented from `src/tools/pdf/image-pdf.ts` and `workspace.ts`: BMP/GIF/WebP/HEIC/TIFF are converted to JPEG on-device first (animated inputs export their opening frame), pages are quality-92 JPEG on white, images above 2,400 px/5 MP are scaled down and badged “Scaled for PDF”, and order/rotation use the thumbnail list controls. `tests/images-to-pdf-editorial.spec.ts` replays both paper modes against the downloaded PDF page sizes.

Cross-check (late Redact delegate commit `d5780f7`): independently verified caps (31-page and >10 MB rejection, 100-area limit, burned-in boxes, metadata not carried over) match the integrated copy. Grafted its export-geometry facts into the limits text (2× render capped at 4,000 px / 16 MP; US Letter → 1,224 × 1,584 px, from `raster-pdf.ts` defaults). The cross-check also exposed that editorial marketing without its own `limitations` array rendered no limits section; `UtilityLayout` now falls back to the tool's declared limitations for every page, and the HEIC/Redact landing tests scope their H1 assertions to level 1 (the new “Limits for …” H2 contains the tool name). All editorial suites re-passed after the change.

Cross-check (late Crop delegate commit `fbf4a21`): its researched facts (CropBox hiding vs deletion, rotation-aware percentages, 5% minimum kept area, guide visibility conditions, keyboard nudging) match the integrated Crop copy; kept the integrated version (crop-vs-redact comparison and recoverable-text example were stronger) and grafted its one gap — a “why doesn’t the dashed crop guide appear?” FAQ, verified against the unified guide rule and hint strings in `workspace.ts` and replayed in `tests/crop-pdf-pages-editorial.spec.ts` (hint before checking the page, mask after). The delegate also reported public-route UX observations (crop-handle clipping by `.pdf-sheet` overflow at 320 px, Reset crop / scope radios rendered only in app mode, marketing stack above the panel on the public route); left unchanged here — they need a dedicated workspace ticket, not an editorial graft.

Cross-check (late PDF to JPG delegate commit `4c43238`): kept the integrated copy (page-image vs embedded-photo comparison, dynamic `pageImageSize` text, slides worked example) after verifying its stale-cap fix was already superseded by the integrated 4,000 px / 16 MP correction. Grafted its two verified details: US Letter exports at 1,224 × 1,584 px (feature text) and the ZIP bundle appears only from two pages upward (example note; the `lastArtifacts.length > 1` gate in `workspace.ts`), replayed in `tests/pdf-to-jpg-editorial.spec.ts` (single-page export: one JPG at Letter dimensions, ZIP row hidden). Its “previews do not render for 31–100 page PDFs” claim was not grafted — no such cap exists in current workspace/preview code.

Cross-check (second CSV delegate commit `d6978cc`): kept the integrated editorial and title/H1; grafted its verified additions — a settings comparison table (header/inference combinations), the standalone-0/0.5 clarification, and the preview-truncation limitation (600 lines / 120,000 characters in `workbench-client.ts`, with copy/download always complete). The replay test now also covers per-cell inference (`00123` text vs `0`/`0.5` numbers) alongside the existing example and inference-off cases.

Cross-checks (late Edit PDF delegate `ff90f7b`, second PDF to JPG delegate `d08985c`): kept both integrated versions. Grafted verified specifics — Edit PDF: saved-file 80 MB cap (via `addResult`), single-line 200-character text with Latin-1 rejection of emoji/non-Latin scripts (font `encodeText` validation in `edit-content.ts`); PDF to JPG: a PDF to PNG comparison row and the range rule that repeated pages export once in entered order (`Set` in `page-ranges.ts`). Landing assertions added to `tests/edit-pdf.spec.ts` and `tests/pdf-to-jpg-editorial.spec.ts`; all 22 affected tests pass on both browsers.

Cross-check (third Crop delegate commit `a116b0a`, which kept the integrated title): its synthetic CropBox verification (600 × 800 pt page, margins 10/5/15/5 → CropBox [30, 120, 570, 720], MediaBox retained, reset reveals hidden text) matches the integrated example’s claims and existing `pdf-tools` crop tests. Grafted two verified details: pointer drags land on the nearest 0.1% (`clamp` in `crop-handles.ts` rounds to one decimal), and the deletion FAQ now points whole-page removal to Delete PDF Pages. Assertions added to `tests/crop-pdf-pages-editorial.spec.ts`.

Cross-checks (second Edit PDF delegate `533a337`, Resize Image delegate `ce03c63`): kept both integrated versions and titles; grafted verified specifics — Edit PDF placement nuance (clicking a placed chip selects it instead of placing, `event.target !== overlay` guard in `edit-workspace.ts`; place text on an open spot or via Enter, then drag/arrow onto the cover), and Resize formats/rejections (9-format trust bullet from `basicInputs`; APNG/AVIF/HEIC sequence rejection from the `acTL`/brand checks in `image-codecs.ts`, plus SVG/PSD/CR2/DNG/ICO exclusions). Landing assertions pinned in `tests/edit-pdf.spec.ts` and `tests/resize-image-editorial.spec.ts`; all 22 affected tests pass.
