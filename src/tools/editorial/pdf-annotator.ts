import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Annotate PDF — Highlight, Draw, Notes & Shapes',
      description: 'Highlight passages, draw freehand ink, place sticky notes up to 500 characters, and add shapes on unlocked PDFs, with optional form flattening.',
    },
    marketing: {
      subtitle: 'Add translucent highlights, freehand strokes, text notes, and vector shapes to a PDF, or flatten form fields on export.',
      howToHeading: 'Mark up pages and save',
      howToSteps: [
        'Select Choose PDF to open an unlocked PDF up to 10 MB and 100 pages.',
        'Pick Highlight, Draw, Note, Rectangle, Ellipse, or Arrow, choose a Colour (plus Stroke width or Filled shape), then click or draw on the preview.',
        'Drag marks or use arrow keys and +/− to adjust them, tick Flatten form fields on export if needed, then select Save PDF and Download PDF.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Six markup tools in four colours',
          body: 'Place 45% translucent highlights, smooth ink paths, wrapped 500-character notes, rectangles, ellipses, or arrows in yellow, black, blue, or red.',
        },
        {
          icon: 'layers',
          title: 'Written into PDF page content',
          body: 'Exports marks as vector paths and page text rather than comment popups, so every PDF reader shows them automatically.',
        },
        {
          icon: 'sliders',
          title: 'Optional form flattening on save',
          body: 'Tick Flatten form fields on export to bake standard form entries into the page while keeping up to 200 annotations.',
        },
      ],
      faqsHeading: 'Annotate PDF questions',
      faqs: [
        {
          question: 'Why do annotations appear directly on the page instead of in a comments sidebar?',
          answer: 'Highlights, freehand ink, notes, and shapes are drawn as PDF page content rather than interactive comment annotations. Readers see every mark immediately without opening a comments panel, though reviewers cannot reply to them as comment threads.',
        },
        {
          question: 'Why does a Yellow note still show a dark border and black text?',
          answer: 'Notes always render on a pale yellow background with dark Helvetica text for legibility. Choosing Yellow applies a black border around the note box, while Black, Blue, and Red draw a matching coloured border.',
        },
        {
          question: 'What are the limits for notes, drawings, and total annotations?',
          answer: 'You can open one unlocked PDF up to 10 MB and 100 pages and place up to 200 annotations per export. Each Note holds up to 500 Latin characters, and each freehand stroke keeps up to 2,000 points.',
        },
        {
          question: 'What happens to form fields when Flatten form fields on export is ticked?',
          answer: 'Standard interactive fields are flattened into permanent page graphics alongside your annotations. Signature, hidden, or appearance-less fields stay editable rather than blocking the export.',
        },
      ],
      relatedSlugs: ['edit-pdf', 'fill-pdf-form', 'redact-pdf'],
    },
  },
};

export default editorial;
