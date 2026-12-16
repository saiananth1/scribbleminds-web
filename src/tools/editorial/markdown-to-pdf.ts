import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Markdown to PDF — Notes to A4 Pages',
      description: 'Paste Markdown into the Markdown source box and export a clean A4 PDF locally. Headings, bullets, and wrapped paragraphs stay selectable.',
    },
    marketing: {
      subtitle: 'Paste notes with headings, bullets, and paragraphs into Markdown source, then export a clean A4 PDF.',
      howToHeading: 'Export Markdown notes as a PDF',
      howToSteps: [
        'Paste or type Markdown into Markdown source.',
        'Select Export PDF and read the Rendered page(s) summary line.',
        'Download markdown.pdf and check headings, bullets, and page breaks.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Headings, bullets, and code carry over',
          body: 'Levels 1–3 render at 20, 16, and 13 pt; dash lists gain bullets; fenced blocks stay literal on the 595 × 842 pt sheet.',
        },
        {
          icon: 'eye',
          title: 'Selectable text with tidy wraps',
          body: 'Long paragraphs wrap at word boundaries and flow onto new pages. Open the PDF and search a phrase to confirm the text layer.',
        },
        {
          icon: 'info',
          title: 'Characters outside ASCII become spaces',
          body: 'Anything outside basic ASCII is drawn as a space, so Café arrives as Caf. Keep the Markdown source for the true spelling.',
        },
      ],
      faqsHeading: 'Markdown to PDF questions',
      faqs: [
        {
          question: 'How do headings, lists, and bold convert?',
          answer: 'Lines starting with #, ##, and ### become 20, 16, and 13 pt bold lines; dash, star, and plus items gain bullets at a deeper indent. Bold markers are stripped in paragraphs but kept literally inside headings.',
        },
        {
          question: 'Where do long documents break pages?',
          answer: 'Text flows onto new 595 × 842 pt pages automatically — in testing, Note 44 closed page 1 and Note 45 opened page 2. Open the PDF and check the break before sharing.',
        },
        {
          question: 'Why do emoji and accented letters vanish?',
          answer: 'Every line is sanitised to basic ASCII before drawing, so Café becomes Caf and emoji become spaces. The PDF stays searchable, but keep the Markdown file as the source of truth for exact spelling.',
        },
        {
          question: 'What if Export PDF refuses my input?',
          answer: 'Whitespace-only input is refused with Enter Markdown text to convert to PDF. Paste real content — anything from a single line to multi-page notes — and the summary confirms the rendered page count.',
        },
      ],
      relatedSlugs: ['txt-to-pdf', 'html-to-pdf', 'word-to-pdf'],
    },
  },
};

export default editorial;
