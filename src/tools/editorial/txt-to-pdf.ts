import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TXT to PDF — Plain Text to Letter PDF',
      description: 'Convert a UTF-8 .txt file up to 256 KiB into a searchable US Letter PDF locally. Long lines wrap, tabs widen, and pages break to 50.',
    },
    marketing: {
      subtitle: 'Turn a UTF-8 text file into a searchable PDF with clean wrapping and US Letter pages.',
      howToHeading: 'Convert a TXT file to PDF',
      howToSteps: [
        'Choose one UTF-8 .txt file up to 256 KiB with Choose TXT.',
        'Check the text uses Western European characters and fits 50 pages.',
        'Select Convert TXT to PDF, then download the PDF and check wrapping and page breaks.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Wrapping that respects words',
          body: 'A 200-character line folds at spaces across wrapped runs, tabs widen to four spaces, and blank lines keep paragraphs apart on half-inch margins.',
        },
        {
          icon: 'eye',
          title: 'Real text across up to 50 pages',
          body: 'Meeting-length notes paginate — Note 43 can close page one while Note 44 opens page two. Every line stays selectable and searchable.',
        },
        {
          icon: 'info',
          title: 'Know the refusal lines',
          body: 'Whitespace-only files, emoji, and non-Latin scripts stop with a clear notice, as do documents past 50 pages. Split long logs first.',
        },
      ],
      faqsHeading: 'TXT to PDF questions',
      faqs: [
        {
          question: 'How do tabs, long lines, and blank lines convert?',
          answer: 'Tabs become four spaces, long lines wrap at word breaks — a 200-character harbour line becomes two wrapped runs — and blank lines survive as paragraph gaps.',
        },
        {
          question: 'Where do pages break in long notes?',
          answer: 'US Letter pages fill top to bottom; in meeting-length notes, Note 43 can end page 1 while Notes 44–50 continue on page 2. Files needing more than 50 pages are refused.',
        },
        {
          question: 'What stops a conversion?',
          answer: 'Empty or whitespace-only files, invalid UTF-8 bytes, and characters outside the Western European font such as emoji. Each case shows its own notice and offers no download.',
        },
        {
          question: 'Will the PDF keep my line structure?',
          answer: 'Yes. Windows, Mac, and Unix line endings normalise to the same breaks, and tab-indented lines keep their indent as spaces. Check the first page break before archiving.',
        },
      ],
      relatedSlugs: ['csv-to-pdf', 'html-to-pdf', 'markdown-to-pdf'],
    },
  },
};

export default editorial;
