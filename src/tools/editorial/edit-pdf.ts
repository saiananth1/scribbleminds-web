import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Edit PDF — Add Text, Images, Covers & Shapes',
      description: 'Add text, images, rectangles and lines to an unlocked PDF in your browser. Cover old wording for a visual correction. The PDF keeps the original underneath.',
      heading: 'Add text and images to a PDF',
    },
    marketing: {
      subtitle: 'Add notes, cover boxes, images, or shapes to an unlocked PDF. New content sits on top of the page.',
      howToHeading: 'Add or cover content on a page',
      howToSteps: [
        'Select Choose PDF to open an unlocked PDF up to 10 MB and 100 pages.',
        'Pick Text box, Cover box, Image, Rectangle, or Line, then click the preview to place it. For an image, select Choose image first.',
        'Drag items or nudge them with the arrow keys, check Placed items, then select Save PDF and choose Download PDF.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Five item types on any page',
          body: 'Place Text boxes, white Cover boxes, PNG or JPEG images, filled or outlined Rectangles, and lines in either direction.',
        },
        {
          icon: 'sliders',
          title: 'Keyboard moves and resize steps',
          body: 'Press Enter on the preview to place the item, nudge it with arrow keys, resize with + or −, or press Delete to remove it.',
        },
        {
          icon: 'shield',
          title: 'Upfront checks before saving',
          body: 'Problems are flagged before saving, so emoji, non-Latin script, and wrong image types never export silently.',
        },
      ],
      faqsHeading: 'Edit PDF questions',
      faqs: [
        {
          question: 'Can I edit existing PDF paragraphs directly so lines reflow?',
          answer: 'No. This tool leaves the layout alone and draws new content on top. To fix a short label, cover the old text with a Cover box and place a Text box on top.',
        },
        {
          question: 'Does a Cover box erase the text underneath from the file?',
          answer: 'No. A Cover box paints a white rectangle over the page, so the original stays searchable underneath. Use Redact PDF when details must be gone for good.',
        },
        {
          question: 'Which fonts, text lengths, and colours are supported?',
          answer: 'Each text box holds one line of up to 200 Latin characters in sizes 8 to 72. Boxes never wrap, so split longer notes across boxes. Choose Helvetica, Helvetica bold, Times, or Typewriter in Ink black, Signing blue, or Signature red.',
        },
        {
          question: 'What are the file, page, image, and item limits?',
          answer: 'Open one unlocked PDF up to 10 MB and 100 pages, and add up to 100 items in total. Each image must be PNG or JPEG up to 5 MB, and the saved file can reach 80 MB.',
        },
        {
          question: 'Can I add labels or stamps onto a scanned PDF?',
          answer: 'Yes. Each scanned page shows as a picture you can place text, images, or shapes on. The scan itself cannot reflow, so corrections still use a cover box with new text on top.',
        },
        {
          question: 'Should I use Edit PDF to fill an interactive form or add a signature?',
          answer: 'Use Fill PDF Form when the PDF already has fillable fields. Use Sign PDF when you need a drawn or typed signature.',
        },
      ],
      relatedSlugs: ['redact-pdf', 'fill-pdf-form', 'sign-pdf'],
    },
  },
};

export default editorial;
