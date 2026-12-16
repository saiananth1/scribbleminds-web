import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Annotate PDF — Highlight, Notes & Shapes',
      description: 'Mark up an unlocked PDF up to 10 MB and 100 pages with highlights, ink strokes, sticky notes, and shapes, then save one annotated copy.',
      heading: 'Mark up a PDF with notes and shapes',
    },
    marketing: {
      subtitle: 'Highlight passages, sketch ink strokes, stick a note anywhere, or point with rectangles, ellipses, and arrows on any unlocked PDF.',
      howToHeading: 'Mark up a PDF page',
      howToSteps: [
        'Select Choose PDF to open one unlocked PDF up to 10 MB and 100 pages.',
        'Pick Highlight, Draw, Note, Rectangle, Ellipse, or Arrow, set Colour and Stroke width, then click the preview to place it or drag to sketch.',
        'Drag marks to move them, nudge with arrow keys, scale with the handle or +/− keys, then select Save PDF and Download PDF.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Six mark types, one export',
          body: 'Place translucent highlights, freehand ink in four colours, 500-character notes, plus rectangles, ellipses, and arrows, up to 200 marks per file.',
        },
        {
          icon: 'sliders',
          title: 'Nudge, resize, and list',
          body: 'Drag any mark, nudge it with arrow keys, scale with the handle or +/− keys, and find each entry in the labelled Placed annotations list.',
        },
        {
          icon: 'shield',
          title: 'Flatten fields on export',
          body: 'Tick Flatten form fields on export to bake standard form entries into the page alongside your marks before downloading.',
        },
      ],
      faqsHeading: 'Annotate PDF questions',
      faqs: [
        {
          question: 'Why does Save PDF report that no marks exist?',
          answer: 'The export needs at least one highlight, drawing, note, or shape. Place a mark on the preview first: the message reads “Add at least one highlight, drawing, note, or shape before saving.”',
        },
        {
          question: 'Why does a note refuse to place on the page?',
          answer: 'Note mode places nothing until the Note text box holds wording. Type the note first — up to 500 characters — then click the preview where it should sit.',
        },
        {
          question: 'Can reviewers reply to my notes in their reader?',
          answer: 'No. Every mark is drawn into the page itself, so readers see highlights, ink, notes, and shapes without a comments panel, but they cannot reply to them as ordinary PDF comments.',
        },
        {
          question: 'What does the flatten checkbox do to form fields?',
          answer: 'It bakes completed standard form entries into the page permanently alongside your marks. Signature, hidden, or appearance-less fields stay interactive rather than blocking the export.',
        },
      ],
      relatedSlugs: ['edit-pdf', 'sign-pdf', 'flatten-pdf'],
    },
  },
};

export default editorial;
