# Scribbleminds V1 PDF and Image Tools

Status: ready-for-agent

## Problem Statement

People preparing files for forms, applications, and other recipients need to meet requirements such as a specific format, page order, image dimension, or maximum file size. They also need ways to edit documents, make scans searchable, and share a finished file with a particular person. A user should be able to find the right tool directly from search, complete the job on a phone or desktop, and know when their file will leave their device.

## Solution

Scribbleminds V1 is a free web catalog of PDF and image tools. It covers Smallpdf's agreed document workflows and the agreed image editing and conversion tools benchmarked against CloudConvert (format breadth and conversion pairs), iLoveIMG, and ImageResizer (editing suite). Guests can select files, process them, and download results. Tools run on-device wherever practical. A tool that uses server processing discloses the upload before the user starts it. The canonical per-tool source map is [Tool sources and catalog provenance](../../docs/research/tool-sources.md).

Hosted sharing is an explicit action. A signed-in sender chooses a PDF or image, a recipient email address, and an expiration. The link lets only a user signed in with that verified email open the file. Senders can manage and revoke their links in **Shared files**. English tool pages are individually indexable and structured for future translation. The full agreed catalog is the public V1 release scope.

## User Stories

1. As a visitor, I want to browse PDF and image tools by task, so that I can find what I need even when I do not know the tool's name.
2. As a search visitor, I want to land directly on the tool for my task, so that I can start without navigating the catalog.
3. As a guest, I want to use every launch processing tool for free, so that I can finish a one-off task without creating an account.
4. As a mobile user, I want to pick files from my device, adjust options, and save the result, so that I can complete the same workflow from my phone.
5. As a desktop user, I want to select files or drag them into the tool, so that I can start using whichever input method is convenient.
6. As a keyboard user, I want to operate file selection, settings, processing, and download controls, so that I can complete a job without a mouse.
7. As a file owner, I want to see whether a tool works on my device or requires an upload before I start, so that I can make an informed choice.
8. As a tool user, I want to see supported formats and relevant limits before selecting files, so that I can tell whether the tool fits my input.
9. As a tool user, I want meaningful feedback for invalid inputs, processing failures, and completed jobs, so that I know when to correct the input, retry, or download.
10. As an applicant, I want to compress a PDF for a portal's size limit, so that I can submit it with readable content.
11. As a PDF user, I want to open, inspect, and print a PDF, so that I can check it before sending or submitting it.
12. As a PDF user, I want to merge ordered documents into one PDF, so that I can deliver them as a single file.
13. As a PDF user, I want to split a document by page or range, so that I can produce smaller documents.
14. As a PDF user, I want to extract selected pages, so that I can share only the pages someone needs.
15. As a PDF user, I want to delete selected pages, so that I can keep the rest of the document intact.
16. As a PDF user, I want to reorder and rotate selected pages, so that I can correct the document's sequence and orientation.
17. As a PDF user, I want to crop pages, so that I can change the visible page area.
18. As a PDF user, I want to add or edit text and add images or shapes, so that I can correct and update a document.
19. As a reviewer, I want to highlight, draw, and annotate on a PDF, so that I can communicate feedback in context.
20. As a form user, I want to fill in supported PDF form fields, so that I can submit a completed form electronically.
21. As a form user, I want to flatten supported fields and annotations into the document, so that their current appearance travels with the file.
22. As a document owner, I want to add page numbers, so that recipients can reference specific pages.
23. As a document owner, I want to watermark a PDF, so that I can label its source or status.
24. As a document owner, I want to permanently redact selected content, so that recipients cannot recover the removed information from the exported file.
25. As a document owner, I want to password-protect a PDF, so that I can restrict who can open it.
26. As an authorized document user, I want to remove password protection using the applicable password, so that I can work with an unlocked copy.
27. As a signer, I want to add my own signature and download or share the result, so that I can return a signed PDF.
28. As a mobile user, I want to capture or import page images and assemble them into a PDF, so that I can submit a paper document electronically.
29. As a reader, I want to make scanned PDF text searchable and selectable, so that I can find and copy passages.
30. As a PDF user, I want to export pages as JPG or PNG and extract embedded images where supported, so that I can reuse a page or asset.
31. As an image user, I want to combine supported images in order into a PDF, so that I can submit photos as one document.
32. As an Office user, I want to convert Word, Excel, and PowerPoint files to PDF, so that I can share a fixed-layout copy.
33. As a PDF user, I want to export to editable Word, Excel, or PowerPoint, so that I can revise the content in its destination app.
34. As a document user, I want to convert supported Pages, RTF, OpenDocument, and HWP files to PDF, so that recipients can view them without the original app.
35. As a document user, I want to convert TXT, CSV, HTML files, or EPUB to PDF, so that I can print or submit the content in a consistent format.
36. As a document user, I want to convert supported files within a ZIP to PDFs, so that I can process a bundle without extracting each file myself.
37. As a records user, I want to export to a validated PDF/A profile, so that I can check whether the output satisfies my archive's requirements.
38. As a photo user, I want to convert a HEIC photo to JPG, so that I can submit it to a service that accepts JPG.
39. As an image user, I want to convert among supported JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, and SVG format pairs, so that I can choose an output suitable for my destination.
40. As a photographer or designer, I want to open supported camera RAW or PSD inputs and export a common image format, so that I can share an accessible copy.
41. As an applicant, I want to compress an image to a maximum byte size, so that I can meet a form's upload limit.
42. As an image user, I want to resize by dimensions or scale, so that I can fit a required layout.
43. As a batch user, I want to resize multiple images in one operation, so that I can apply consistent settings across a set.
44. As an image user, I want to crop, rotate, or flip an image, so that I can correct its framing and orientation.
45. As an image editor, I want to add text and make basic visual edits, so that I can prepare a finished image.
46. As an image owner, I want to apply a watermark, so that I can identify the source or intended use.
47. As an image owner, I want to blur faces, so that I can reduce how recognizable they are in the exported image.
48. As an image editor, I want to remove a background and export the result with transparency, so that I can place the subject on another background.
49. As an image user, I want to upscale a picture, so that I can export it at larger dimensions.
50. As an image user, I want to know before conversion if transparency, animation, dimensions, or quality will change, so that I can choose a suitable output.
51. As a sender, I want to sign in and share an original PDF or image or an eligible tool result, so that I can share either file without an extra conversion.
52. As a sender, I want to specify the recipient's email when creating a link, so that access is tied to that person's verified email.
53. As a sender, I want to copy a link after creating it, so that I can deliver it through my chosen channel.
54. As a recipient, I want to open the shared file after signing in with the intended email, so that I can get the file sent to me.
55. As a sender, I want a forwarded link to retain its original email restriction, so that receiving the link alone does not grant access.
56. As a sender, I want to choose an expiration of 24, 48, or 72 hours, 7, 14, or 30 days, or 3 months, so that the link lasts as long as my task needs.
57. As a sender, I want to see files I shared and their expiration in **Shared files**, so that I can keep track of access.
58. As a sender, I want to revoke a link immediately, so that the recipient cannot retrieve the file again through that link.
59. As a sender, I want the hosted file deleted automatically at expiration, so that an expired share does not keep my file in storage.
60. As a recipient, I want clear feedback when a link has expired or my account lacks access, so that I know when to contact the sender.
61. As a search visitor, I want a tool page to explain its actual inputs, outputs, and limitations, so that I can tell whether it solves my task.
62. As a site editor, I want to translate tool pages and interface strings under locale-specific URLs later, so that future language launches can use the same catalog.

## Implementation Decisions

### Product and catalog

- Use Scribbleminds as the working brand. Keep the interface clean, mobile-friendly, and focused on selecting a file, setting options, and getting a result.
- The PDF catalog includes viewing and printing, compression, merging, splitting, rotating, organizing, extracting, deleting, cropping, editing, annotation, filling forms, flattening, numbering, watermarking, redacting, protecting, unlocking with the applicable password, personal signing, scanning, and searchable OCR.
- PDF conversion includes supported images to PDF; PDF to JPG and PNG; Word, Excel, and PowerPoint in both directions; Pages, TXT, RTF, ODT, ODP, ODS, HWP, HTML files, EPUB, and CSV to PDF; supported ZIP contents to PDFs; and PDF to a declared, validated PDF/A profile. A general converter can route to the same processing operations as format-specific pages. State the source extensions, output type, and document limits each operation supports. [Smallpdf catalog](https://smallpdf.com/pdf-tools)
- The image catalog includes conversion, compression to a target size, resize including bulk resize, crop, rotate, flip, watermark, basic photo editing, face blur, background removal, and upscale. Cover supported JPG, PNG, WebP, AVIF, HEIC, GIF, TIFF, SVG, BMP, ICO, and TGA pairs. Include PSD and camera RAW as inputs where their variants are verified. Publish the supported directions per pair. [CloudConvert image converter](https://cloudconvert.com/image-converter) · [iLoveIMG catalog](https://www.iloveimg.com/) · [ImageResizer bulk tools](https://imageresizer.com/bulk-resize)
- Keep `docs/research/tool-sources.md` as the canonical map from every published tool (27 PDF, 85 image at the time of writing) to its catalog source: Smallpdf for PDF tools and app-shell patterns, CloudConvert for image conversion breadth, and iLoveIMG/ImageResizer as secondary editing benchmarks. Reference catalogs establish scope and workflow patterns only; code, copy, icons, and engines must remain original, and audited-but-unverified tools or formats must not be documented as published.
- Make the actual output verifiable. For example, a successful target-size result must be at or under the stated ceiling. Searchable OCR must provide selectable text in a PDF. Redaction must remove the marked information from the exported file. Editable Office exports must contain editable document elements. Disclose quality or feature loss before running the operation.

### Processing and publication

- Separate the public tool page from how it processes files. Use the browser by default. There is no automatic upload when a browser operation fails. For a server-backed operation, tell the user before upload and enforce file, job, and spending limits and automatic cleanup of temporary files.
- Treat PDF to editable Office as the first server candidate. Verify browser engines for Office to PDF and PDF/A using representative documents and phones. Test Pages, HWP, and other unusual formats individually. Also test on-device OCR, redaction, background removal, and upscaling for accuracy, memory, and supported formats before setting each tool's limits. Engine choice and file limits depend on these results.
- Give each published tool or useful conversion pair a dedicated, pre-rendered English page. Provide specific search metadata, clear input and output guidance, and how-to or FAQ content where it helps. Publish a conversion-pair page once the tool works end to end and the page explains material details specific to that conversion. Use truthful structured data where relevant. Support guides tied to real user tasks, including portal file-size and format requirements.
- Keep English at the default URL. Localize strings, tool metadata, instructions, and errors when other languages are added. Give translated pages their own language-prefixed URLs and language annotations at publication.
- Build and test in whatever order is practical. Public V1 includes the full agreed catalog. Each published tool needs a verified result, clear supported inputs and limits, and a tested path from file selection to download on supported desktop and mobile browsers.
- Target a Hostinger shared-hosting Web App using Astro and Node.js 24. Pre-render the public catalog and tool pages. Use Astro server routes for accounts, sharing, and approved server-backed processing. Keep secrets and private persistent data outside the public files and versioned build output. [Hostinger Node.js web apps](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
- Design server processing around Hostinger's 120-second request limit. Use managed conversion jobs where needed and a scheduled cleanup command for expired files and abandoned processing jobs. Access checks enforce expiry even between cleanup runs. [Hostinger Node.js limits](https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/) · [Hostinger cron jobs](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/)

### Hosted sharing and accounts

- Keep tool execution open to guests. Require an account for creating or opening a hosted share. Allow a signed-in sender to share an original PDF or image or a PDF or image result from a tool. Upload happens after the sender explicitly chooses hosted sharing.
- Associate each link with its sender, one recipient email address, the file, and an expiration. The server authorizes viewing and downloading against the authenticated account's verified email, the link's expiration, and its revocation state. Keep stored files private so a raw storage URL cannot bypass the same access rule. Keep share URLs out of search and public site navigation.
- Offer expiration choices of 24, 48, and 72 hours; 7, 14, and 30 days; and 3 months. Show the resulting expiry to the sender. A link stops granting access at expiry, and file deletion runs automatically. Apply the expiry rule even if cleanup is delayed. Retrying cleanup must be safe.
- In **Shared files**, the sender sees their shares and the expiration of each. Revocation prevents subsequent access immediately. The creation flow gives the sender a link to copy. Authentication, storage, and deletion providers are implementation choices.

## Testing Decisions

- Use one primary test seam at the public website. Drive the workflow as a guest, sender, or recipient and assert visible outcomes, downloaded artifacts, and server authorization behavior. Tests should survive changes to components, worker libraries, storage providers, or internal APIs.
- Run the browser workflow for each published tool or conversion direction with representative fixtures. Verify artifacts with independent readers or validators where relevant. Include page order and orientation, actual media type and dimensions, the byte ceiling, selectable OCR text, absence of redacted content, actual password protection, PDF/A conformance, and editable Office elements. Use fixtures for photos, scans, transparency, animated input, and documents with tables, charts, fonts, or mixed page content. Check failure and retry behavior and run the user workflows on supported desktop and mobile browsers.
- Verify that local tools send no file bytes or derived content off-device during processing, and that server-backed tools and hosted sharing begin only after the user chooses the disclosed upload. Cover server validation, failed jobs, and temporary-file cleanup.
- In the sharing workflow, exercise a fresh guest session, the sender, the matching verified recipient, and a different verified account. Verify logged-out, wrong-account, forwarded-link, and direct download requests cannot retrieve the file. Exercise sender-only management, immediate revocation, all expiration presets, and automatic deletion. Use controlled server time to check boundaries and month transitions. Use a focused storage integration test for deletion if the public seam cannot establish that the underlying file is gone.
- Check rendered pages for dedicated titles and metadata, navigable tool links, supported-format guidance, indexable working tools, and exclusion of private share links. Test keyboard interaction for the common input-to-download flow.
- The current checkout has no file-tool code or tests to reuse. The existing feasibility note identifies candidate engines. It does not establish output quality or browser performance.

## Out of Scope

- PDF chat, summarization, translation, and quiz generation.
- Video, audio, 3D, calculators, standalone generators, and general-purpose utilities beyond the agreed PDF and image catalog.
- Hosted signature requests, multi-party signature tracking, and a signing audit trail. V1 supports adding your own signature and sharing the result.
- Other launch languages, native mobile or desktop apps, Premium checkout and subscriptions, and live ad placements.
- A public file gallery, anonymous share access, and search indexing of shared files.

## Further Notes

- The named competitor products define functional coverage. Scribbleminds will use its own interface and copy.
- The [Scribbleminds design system](../../DESIGN.md) defines the visual tokens, responsive layouts, controls, and user-facing states for V1. UI UX Pro Max is available for design and review during implementation.
- The benchmarks and processing feasibility note support planning. The remaining evidence comes from running candidate engines with realistic files on desktop and mobile and verifying the actual outputs.
- This spec covers the file tools product. Astro and Hostinger shared hosting are settled. Email, storage, and conversion providers remain implementation decisions.
