import { defineTool } from '../../types';
import type { ToolMarketingContent } from '../../types';

export const redactionLimits = { bytes: 10 * 1024 * 1024, pages: 30, regions: 100 };

export default defineTool({
  slug: 'redact-pdf',
  category: 'pdf',
  workflow: 'custom',
  copy: { en: {
    title: 'Redact PDF',
    description: 'Mark private information on each page and export a PDF that contains only the visible, redacted page images.',
    seo: {
      title: 'Redact PDF — Permanently Remove Text, Not Just Cover It',
      description: 'Black out names, account numbers, and signatures so the text is gone from the file — not hidden under a box. Every page is rebuilt as an image on your device.',
      heading: 'Redact PDF',
    },
    searchTerms: ['redact pdf', 'black out pdf', 'remove sensitive information', 'hide private text'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'Choose an unlocked PDF up to 10 MB and 30 pages, with up to 100 redaction areas in total.',
      'Every exported page is an image at up to 144 dpi (2× render, capped at 4,000 pixels on the longest edge and 16 megapixels per page — US Letter becomes 1,224 × 1,584 px). Original metadata, bookmarks, attachments, comments, selectable text, links, form controls, and signatures are discarded.',
      'The download keeps your original filename with “-redacted” added (report.pdf becomes report-redacted.pdf). Rename it if the original name is itself sensitive.',
      'Review all pages in the downloaded copy before sharing it. Keep the original for editing.',
    ],
    instructions: ['Choose a PDF.', 'Draw boxes or enter coordinates for each area you want to redact.', 'Download the redacted copy and review every page.'],
    marketing: {
      subtitle: 'Draw a box over a name or number and export a copy where that text is no longer in the file at all — not hidden underneath.',
      trustBullets: [
        'One unlocked PDF up to 10 MB and 30 pages · up to 100 areas',
        'Marked text is removed from the file — it cannot be searched, selected, or copied back',
        'Redaction and download run on your device',
      ],
      example: {
        title: 'One box copied to all three pages',
        input: 'contract.pdf — 3 pages\nArea on page 1: Left 10%, Top 15%, Width 50%, Height 12%\nThen “Same box on every page”',
        output: 'contract-redacted.pdf — 3 pages\n“3 pages, 3 areas blacked out”\nText extracted from the download: empty on every page',
        note: 'The ready message reports the page and area counts, and the words under the boxes cannot be selected or searched in the downloaded file. The repository fixture in tests/redact-review.spec.ts verifies the exported text is empty.',
      },
      comparison: {
        title: 'Covered or removed — check the downloaded file',
        columns: ['', 'Black box drawn over text', 'Redact PDF here'],
        rows: [
          ['What the file contains', 'The original text stays in the file underneath the rectangle.', 'Only a picture of each page, with the marked areas blacked out.'],
          ['Search and copy', 'The hidden words can still be found by search and copied out.', 'Nothing under a box can be searched, selected, or copied.'],
          ['Rest of the page', 'Text, links, and form fields stay usable.', 'Every page becomes an image, so no text in the copy is selectable.'],
          ['Use it when', 'The page only needs to look different.', 'A name, number, or signature must not reach the recipient.'],
        ],
      },
      features: [
        {
          icon: 'shield',
          title: 'Removed, not covered',
          body: 'Apply redactions rebuilds the document from page images at up to 144 dpi with your areas burned in black. Because the new file never contains the original text layer, metadata, bookmarks, attachments, comments, links, form fields, or signatures, there is nothing under a box to recover by copying, searching, or reopening the file. The trade-off is real: every page becomes a picture, so no text in the copy is selectable — keep the original for editing.',
          links: [{ label: 'Edit PDF', href: '/pdf-tools/edit-pdf/' }],
        },
        {
          icon: 'layers',
          title: 'Draw, type coordinates, then review every mark',
          body: 'Drag a box over the preview — zoom runs from 50% to 500%, with Fit width to return to a whole page — or type Left, Top, Width, and Height percentages from the top-left corner. “Same box on every page” copies one area to all pages and checks the 100-area limit before adding anything. Review all marks lists each area (“Page 2 — left 10%, top 15%, 50% wide, 12% tall”), jumps to it on the page, and lets you remove mistakes before applying.',
        },
        {
          icon: 'info',
          title: 'Limits and what to check before sending',
          body: 'One unlocked PDF up to 10 MB and 30 pages, up to 100 areas, each at least 0.1% of the page — and at least one area is required. After downloading <name>-redacted.pdf, reopen it: search (Ctrl/Cmd+F) for the names and numbers you removed, try to select text, and scan every page at high zoom, including headers, footers, stamps, signatures, and form fields. Rename the file if the original name is sensitive; applying is final for that copy, so keep the untouched original.',
        },
      ],
      howToHeading: 'Redact a PDF and verify the copy',
      howToSteps: [
        'Choose one unlocked PDF up to 10 MB and 30 pages. Draw a box over each name, number, signature, or image to remove — or type Left, Top, Width, and Height percentages from the top-left corner instead.',
        'Use “Same box on every page” for a detail repeated in headers or footers, then open Review all marks and jump to each area to confirm its page and position.',
        'Select Apply redactions and read the ready message — it reports the exact page and area counts, such as “3 pages, 3 areas blacked out”. Download the <name>-redacted.pdf copy.',
        'Reopen the download and check it before sending: search for the removed words, try selecting text, and look at every page, header, footer, stamp, and form field at high zoom.',
      ],
      artworkVariant: 'pdf-pages',
      faqsHeading: 'Redact PDF',
      faqs: [
        {
          question: 'What is the difference between covering text and redacting it?',
          answer: 'A black rectangle drawn over text in an editor only hides it visually: the words stay in the file underneath and can still be searched, copied, or revealed. Redaction here rebuilds every page as an image with your areas blacked out, so the marked text is not in the exported file at all. Use a cover shape for looks; use redaction when the recipient must not be able to recover the words.',
        },
        {
          question: 'Does redaction also remove metadata, comments, and attachments?',
          answer: 'Yes — more than the marked areas. The exported PDF is built new from page images, so document metadata, bookmarks, attachments, comments, links, form fields, and signatures from the original do not carry over. Nothing in the copy is clickable, fillable, or searchable. Check the file properties and every page of the download before you send it.',
        },
        {
          question: 'Will text outside the boxes stay selectable in the redacted copy?',
          answer: 'No. Every page — including pages with no marks — is exported as an image at up to 144 dpi, so no text anywhere in the copy can be selected, searched, or copied. Keep the original PDF for editing or for its text layer; send only the redacted copy.',
        },
        {
          question: 'Can a redaction be undone, or the text recovered from the copy?',
          answer: 'No. The areas are burned into the page images when you apply redactions, and the ready message warns you to check every page before sharing. Keep the untouched original if you may need it again. The download also keeps your original filename with “-redacted” added, so rename the copy if the original name itself reveals sensitive information.',
        },
        {
          question: 'What are the limits, and can it find every copy of a name for me?',
          answer: 'One unlocked PDF up to 10 MB and 30 pages, with up to 100 redaction areas in total; each area must cover at least 0.1% of the page, and at least one area is required. There is no text search: boxes are drawn or typed by position, so a name in a different position on each page needs its own box. “Same box on every page” helps when the position repeats (for example in a header), and Review all marks jumps to each area so you can check none were missed. Text inside scanned images must also be boxed by eye.',
        },
        {
          question: 'Is my PDF uploaded while I redact it?',
          answer: 'No. Opening the PDF, drawing areas, applying redactions, and downloading all run in your browser tab. A file is uploaded only if you choose Share privately on the finished redacted copy (up to the 10 MB share limit), which sends that copy — not your original — to host a link for the one verified recipient you name.',
        },
      ],
      relatedSlugs: ['edit-pdf', 'crop-pdf-pages', 'unlock-pdf', 'pdf-to-jpg', 'compress-pdf'],
    } satisfies ToolMarketingContent,
  } },
});
