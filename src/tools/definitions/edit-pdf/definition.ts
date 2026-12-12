import { defineTool, type ToolMarketingContent } from '../../types';

export const editPdfLimits = { bytes: 10 * 1024 * 1024, pages: 100, objects: 100 };

export default defineTool({
  slug: 'edit-pdf',
  category: 'pdf',
  workflow: 'custom',
  copy: { en: {
    title: 'Edit PDF',
    description: 'Add text boxes, cover boxes, images, rectangles, and lines to any page of an unlocked PDF in your browser. New content is drawn over the page; download or share the edited copy.',
    seo: {
      title: 'Edit PDF — Add Text, Images, Covers & Shapes',
      description: 'Add text, images, rectangles and lines to an unlocked PDF in your browser. Cover old wording for a visual correction. The PDF keeps the original underneath.',
      heading: 'Add text and images to a PDF',
    },
    searchTerms: ['edit pdf', 'add text to pdf', 'add image to pdf', 'cover text in pdf', 'pdf editor'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'One unlocked PDF up to 10 MB and 100 pages, with up to 100 added items and a saved file up to 80 MB. Added images must be PNG or JPEG up to 5 MB each.',
      'The editor draws new content over the existing page and leaves its layout in place. To reword visible text, cover it with a white cover box and type the replacement on top.',
      'Cover boxes leave the original text in the file. Use Redact PDF to remove sensitive content.',
      'Added text draws a single line up to 200 characters without automatic wrapping, in built-in Latin fonts from 8 to 72 points. Emoji and non-Latin scripts are rejected before saving — split multi-line notes into separate text boxes.',
    ],
    instructions: ['Choose an unlocked PDF up to 10 MB and 100 pages.', 'Pick text, cover, image, rectangle, or line, then select the preview to place it. To correct visible wording, cover it first and add the replacement text on top.', 'Drag or use the arrow keys to move each item, resize it with the handle or +/− keys, then save and download the edited PDF.'],
    marketing: {
      subtitle: 'Add a note, date, logo, or shape to a PDF. For a visual correction, place a cover box over the old wording and add the new wording on top.',
      trustBullets: [
        'One unlocked PDF, up to 10 MB and 100 pages',
        'Up to 100 added items: text, covers, images, rectangles, lines',
        'Editing and download run on your device',
      ],
      example: {
        title: 'Correct a heading with a cover box and new text',
        input: 'report.pdf — page 1 reads “Original report line one”\nCover box placed over that heading\nText box added on top: “Corrected heading”',
        output: 'report-edited.pdf — 2 pages\nVisible page 1: “Corrected heading” over the covered heading\nStill in the file: “Original report line one” (copyable under the cover)',
        note: 'The correction is visual. The original heading is still in the file under the white cover and can be copied — use Redact PDF to remove it permanently.',
      },
      comparison: {
        title: 'Adding something new, or changing what is already there?',
        columns: ['Your job', 'What happens here', 'What to check afterwards'],
        rows: [
          ['Add a note, date, logo or label', 'A new text box, PNG or JPEG image, rectangle or line is drawn on the page.', 'Move and resize it in the preview, then open the downloaded PDF.'],
          ['Correct a word or heading', 'Place a white cover box over the old wording and type the replacement on top.', 'Search or select the area in a viewer — the covered original can still be found.'],
          ['Remove wording so it cannot be recovered', 'Cover boxes do not do this. Use Redact PDF for permanent removal.', 'Keep the original file until you have checked the redacted copy.'],
        ],
      },
      features: [
        {
          icon: 'pen',
          title: 'Place items by tap, click or keyboard',
          body: 'Choose Text box, Cover box, Image, Rectangle or Line, then select the preview to place it — or focus the preview and press Enter for the centre of the page. Drag to move, use the arrow keys for small steps, the resize handle or +/− to resize, and Delete to remove. Text can be up to 200 characters in four Latin fonts at 8–72 pt; images must be PNG or JPEG up to 5 MB each.',
        },
        {
          icon: 'shield',
          title: 'Covered wording can still be copied',
          body: 'A cover box draws a white rectangle over the original text. Viewers can still find or copy that text. Use Redact PDF to remove sensitive wording.',
        },
        {
          icon: 'sliders',
          title: 'Check every placed item before saving',
          body: 'Placed items appear in a list with Select and Delete, and the selected item announces its page and position. Zoom runs from 50% to 500% with Fit width. Unsupported characters, a non-PNG/JPEG image and files over the limits are flagged before export instead of failing silently.',
        },
      ],
      howToHeading: 'Add or correct content on a page',
      howToSteps: [
        'Choose one unlocked PDF up to 10 MB and 100 pages. Encrypted PDFs need an unlocked copy first.',
        'Pick Text box, Cover box, Image, Rectangle or Line. For an image, choose a PNG or JPEG up to 5 MB first; for text, type up to 200 characters.',
        'Select the preview to place the item, or focus it and press Enter. To correct visible wording, place a cover box over it first, then add the replacement text box on top — place the text on an open spot nearby first (clicking the placed cover selects it instead of placing a new item there), then drag or arrow-key it onto the cover.',
        'Drag items to move them, or use the arrow keys, the resize handle and +/−. Check Placed items, select Save PDF, and download the -edited PDF.',
      ],
      artworkVariant: 'pdf-pages',
      faqsHeading: 'Edit PDF',
      faqs: [
        {
          question: 'Can I change the existing text in my PDF directly?',
          answer: 'This tool draws new content over the page and preserves the existing layout. Cover a heading, date, or amount and type the replacement on top for a visual correction.',
        },
        {
          question: 'Does a cover box permanently delete the text underneath?',
          answer: 'The text underneath can still be selected, searched, or copied. Use Redact PDF to remove it from the file.',
        },
        {
          question: 'What can I add, and what are the limits?',
          answer: 'Up to 100 items in total across the document: text boxes (Helvetica, Helvetica bold, Times or Typewriter, 8–72 pt, up to 200 characters on a single line without auto-wrap, Latin letters and common punctuation only — emoji and non-Latin scripts are rejected before saving), PNG or JPEG images up to 5 MB each, rectangles (outline or filled) and horizontal or vertical lines. The PDF itself must be unlocked, up to 10 MB and 100 pages, and the saved file up to 80 MB.',
        },
        {
          question: 'Can I edit a scanned PDF?',
          answer: 'You can add text, an image or a shape over the visible scanned page, because the page is shown as a picture. There is no text layer to reflow or retype in place, so a correction still uses a cover box and new text on top.',
        },
        {
          question: 'Can I fill a form field or add a signature here?',
          answer: 'Use Fill PDF Form for interactive fields and Sign PDF to place a typed or drawn signature. This editor draws text on the page.',
        },
        {
          question: 'Are my files uploaded?',
          answer: 'Editing, saving and downloading happen in your browser, so no file is uploaded unless you choose Share privately for the finished PDF (up to 10 MB, one verified recipient). Encrypted PDFs are not opened here — choose an unlocked copy, unlocking your own file first if you know its password.',
        },
      ],
      relatedSlugs: ['sign-pdf', 'redact-pdf', 'watermark-pdf', 'compress-pdf', 'fill-pdf-form'],
    } satisfies ToolMarketingContent,
  } },
});
