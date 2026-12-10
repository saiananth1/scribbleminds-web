import { defineTool, type ToolMarketingContent } from '../../types';

export const editPdfLimits = { bytes: 10 * 1024 * 1024, pages: 100, objects: 100 };

export default defineTool({
  slug: 'edit-pdf',
  category: 'pdf',
  workflow: 'custom',
  copy: { en: {
    title: 'Edit PDF',
    description: 'Add text boxes, cover boxes, images, rectangles, and lines to any page of a PDF in your browser. Download or share the edited copy.',
    searchTerms: ['edit pdf', 'add text to pdf', 'insert image pdf', 'edit pdf text', 'pdf editor'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'One unlocked PDF up to 10 MB and 100 pages, with up to 100 added items. Added images must be PNG or JPEG up to 5 MB each.',
      'New content is drawn over the page: original text is not reflowed and cannot be changed in place. To reword visible text, cover it with a white cover box and type the replacement on top.',
      'Cover boxes hide text visually; they do not delete it from the file. Use Redact PDF to remove sensitive content permanently.',
      'Added text uses built-in Latin fonts up to 72 points. Some characters outside Latin text and common punctuation are unavailable.',
    ],
    instructions: ['Choose an unlocked PDF.', 'Pick text, cover, image, rectangle, or line, then select the preview to place it.', 'Drag or use the keyboard to move and resize each item, then save and download the edited PDF.'],
    marketing: {
      subtitle: 'Correct and update a PDF in your browser: type new wording over a cover box, drop in a logo or photo, and mark up pages with rectangles and lines — processed on your device with zero uploads.',
      trustBullets: [
        'Browser-local editing — working files stay off external servers',
        'Click to place, drag or nudge with arrow keys, resize with a handle or the plus and minus keys',
        'Free across Windows, Mac, Linux, iOS, and Android with no account',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Text Boxes, Covers, Images & Shapes',
          body: 'Add a text box in four built-in fonts and three ink colours, hide old wording behind a white cover box, insert a PNG or JPEG image, or draw rectangles and horizontal or vertical lines on any page.',
        },
        {
          icon: 'shield',
          title: 'Honest Editing Limits Up Front',
          body: 'Catalog text is drawn over the page rather than reflowed: the workspace says so before you place anything. Cover boxes hide text visually but do not delete it — permanent removal stays with Redact PDF.',
        },
        {
          icon: 'devices',
          title: 'Works on Phones, Tablets & Computers',
          body: 'Place items with a tap or click, drag them into position, or operate everything from the keyboard. The preview zooms from 50% to 500% with a fit-width control so small text stays legible.',
        },
        {
          icon: 'layers',
          title: 'Part of a Complete Document Toolkit',
          body: 'Need signatures, page numbers, or a smaller file after editing? Continue directly to the sibling tools.',
          links: [
            { label: 'Sign PDF', href: '/pdf-tools/sign-pdf/' },
            { label: 'Redact PDF', href: '/pdf-tools/redact-pdf/' },
            { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
            { label: 'Watermark PDF', href: '/pdf-tools/watermark-pdf/' },
          ],
        },
        {
          icon: 'sliders',
          title: 'Placement Preview, Live List & Checks',
          body: 'Every item floats over the live page preview and appears in a labelled list with delete controls. Latin-only text, image type, and page-range problems are flagged before export so nothing fails silently.',
        },
        {
          icon: 'share',
          title: 'Download or Share the Edited PDF Privately',
          body: 'Save the edited PDF straight to your device, or click Share privately to create an expiring link restricted to one verified recipient email address.',
          links: [{ label: 'Shared files', href: '/shared-files/' }],
        },
      ],
      howToHeading: 'How to Edit a PDF Online for Free',
      howToSteps: [
        'Choose or drag an unlocked PDF (up to 10 MB and 100 pages) into the drop zone.',
        'Pick a text box, cover box, image, rectangle, or line, then select the page preview to place it.',
        'Drag items to move them, pull the resize handle or use the arrow and plus/minus keys, and type your wording.',
        'Select Save PDF, then download your edited copy or send it through a recipient-only private link.',
      ],
      artworkVariant: 'pdf-pages',
      faqsHeading: 'Edit PDF FAQs',
      faqs: [
        {
          question: 'Can I change the existing text in my PDF directly?',
          answer: 'Scribbleminds draws new content over the page rather than reflowing the original text. To reword visible text, place a white cover box over the old wording and type the replacement on top. The edited page looks corrected, but the original glyphs stay in the file.',
        },
        {
          question: 'Do cover boxes permanently delete the text underneath?',
          answer: 'No. Cover boxes hide text visually only — the underlying text remains in the file and could still be copied. Use Redact PDF when sensitive content must be removed for good.',
        },
        {
          question: 'Which text and image formats can I add?',
          answer: 'Added text uses built-in Latin fonts (Helvetica, Helvetica bold, Times, or Typewriter) from 8 to 72 points. Added images must be PNG or JPEG files up to 5 MB each. You can place up to 100 items per document.',
        },
        {
          question: 'Are my files uploaded to Scribbleminds?',
          answer: 'No. Editing happens completely inside your browser tab, so file contents never travel over the network unless you later opt to use Share privately.',
        },
        {
          question: 'Is Edit PDF free without signing up?',
          answer: 'Yes. Guest users can edit eligible PDFs in their browser for free with no account, watermark, or document limit.',
        },
      ],
      relatedSlugs: ['sign-pdf', 'redact-pdf', 'watermark-pdf', 'compress-pdf', 'fill-pdf-form'],
    } satisfies ToolMarketingContent,
  } },
});
