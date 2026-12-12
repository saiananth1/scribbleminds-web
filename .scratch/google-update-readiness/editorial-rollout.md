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
| HEIC to JPG | [Improve HEIC to JPG](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Ad7700238-9be9-49f9-b8f5-636faf20fc9b) | Assigned to Muse Ember 1.1 Free |
| Crop PDF Pages | [Improve Crop PDF Pages](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A97cc62db-62b8-4200-a3a2-3f5edbd4fdcb) | Integrated |
| PDF to JPG | [Improve PDF to JPG](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A9f259add-694a-455a-b187-c247b8bcb758) | Integrated |
| Edit PDF | [Improve Edit PDF](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Ab4b915c7-ab81-42a1-8244-d289cad96219) | Integrated |
| Resize Image | [Improve Resize Image](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A47c37cab-5a91-4866-bd6b-9a356e12893d) | Integrated |
| CSV to JSON | [Improve CSV to JSON](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Acbfca776-fdab-41fa-a74b-e19e0eaf8aaf) | Assigned to Muse Ember 1.1 Free |
| Extract Images from PDF | [Improve Extract Images from PDF](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Ab1819b84-1c1c-4b6d-b094-c3bed09ce6b3) | Integrated |
| Redact PDF | [Improve Redact PDF](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Af2674cfa-b5dd-4fae-a811-9b5440f6e30b) | Assigned to Muse Ember 1.1 Free |
| PDF to PNG | [Improve PDF to PNG](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Aeb2c2411-2d5b-4372-a1ca-00744d32668b) | Assigned to Muse Ember 1.1 Free |
| Compress Image | [Improve Compress Image](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3Aa2cc3be0-efd8-4865-887f-fcee11f8799d) | Assigned to Muse Ember 1.1 Free |
| Rotate PDF Pages | [Improve Rotate PDF Pages](t3-thread://v2/d5a79ec9-76b4-4b3a-b4e4-c1e71c112b4b/thread:delegated-task:command%3Amcp%3Aecba6d21-0fad-4097-83de-5a8a48edc736%3Adelegate-task%3A2d505143-281f-4a74-970e-74472d3369d6) | Assigned to Muse Ember 1.1 Free |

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
