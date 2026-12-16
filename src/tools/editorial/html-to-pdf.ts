import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HTML to PDF — Save Page Text as PDF',
      description: 'Convert a saved .html file up to 256 KiB into a searchable Letter PDF locally. The title leads, body text follows, scripts stay out.',
    },
    marketing: {
      subtitle: 'Save the title and readable body text of an HTML file as a searchable PDF.',
      howToHeading: 'Convert an HTML file to PDF',
      howToSteps: [
        'Choose one saved UTF-8 .html or .htm file up to 256 KiB with Choose HTML.',
        'Check the page holds readable Western European text within 50 pages.',
        'Select Convert HTML to PDF, then download the PDF and test text selection.',
      ],
      features: [
        {
          icon: 'globe',
          title: 'Title first, then clean body text',
          body: 'The document title opens page one, followed by visible body copy with scripts, styles, and remote images removed. Extra blank lines collapse.',
        },
        {
          icon: 'shield',
          title: 'Nothing remote ever loads',
          body: 'Parsing drops stylesheets, scripts, and trackers without fetching them, so saved receipts and articles convert fast with zero network requests.',
        },
        {
          icon: 'eye',
          title: 'Searchable text, not a screenshot',
          body: 'Words arrive as selectable Helvetica on US Letter pages. Open the result and drag across a sentence to confirm the text layer before archiving.',
        },
      ],
      faqsHeading: 'HTML to PDF questions',
      faqs: [
        {
          question: 'Why is the PDF plainer than the web page?',
          answer: 'The tool keeps the readable title and body text only. CSS layouts, JavaScript, and remote images never load, so Meeting Notes, Hello, and the Café summary survive while style rules and scripts do not.',
        },
        {
          question: 'What files and sizes convert?',
          answer: 'One non-empty UTF-8 .html or .htm file up to 256 KiB per run, formatted onto US Letter portrait pages up to 50. Larger exports split into smaller files first.',
        },
        {
          question: 'Which characters survive conversion?',
          answer: 'Western European Latin text, including accents like é, converts cleanly. Emoji and non-Latin scripts stop the whole file with a notice naming the unsupported font.',
        },
        {
          question: 'How are headings and whitespace handled?',
          answer: 'Block elements break into their own lines, trailing spaces are tidied, and runs of three or more blank lines collapse. Long lines wrap at word boundaries to stay inside the margins.',
        },
      ],
      relatedSlugs: ['txt-to-pdf', 'markdown-to-pdf', 'merge-pdf'],
    },
  },
};

export default editorial;
