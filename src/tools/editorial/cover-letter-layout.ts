import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Cover Letter Formatter — Clean Printable Layout',
      description: 'Arrange your name, UTC date, salutation, paragraphs, and sign-off into a clean plain-text cover letter ready for Print / Save as PDF or .txt download.',
    },
    marketing: {
      subtitle: 'Turn draft paragraphs into a clean, dated cover letter layout you can print to PDF or download as plain text.',
      howToHeading: 'Format and export a cover letter',
      howToSteps: [
        'Type or paste your paragraphs into Letter body and select Format Cover Letter to open the workspace.',
        'Fill in Your name and Recipient or company as the live preview updates.',
        'Review the date and spacing, then select Print / Save as PDF or Download cover-letter.txt.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Consistent nine-part business structure',
          body: 'Places your name, UTC date, Dear greeting, trimmed multi-paragraph body, and Sincerely sign-off in clean plain-text spacing.',
        },
        {
          icon: 'check',
          title: 'Safe defaults for missing fields',
          body: 'Defaults empty recipient lines to Hiring Manager and preserves internal paragraph breaks inside your pasted letter body.',
        },
        {
          icon: 'download',
          title: 'Print to PDF or save .txt',
          body: 'Provides both Print / Save as PDF for formatted applications and a direct cover-letter.txt download for ATS portals.',
        },
      ],
      faqsHeading: 'Cover Letter Formatter questions',
      faqs: [
        {
          question: 'Can I edit or override the automatic date?',
          answer: 'No manual date field is provided. The formatter inserts today’s UTC date (YYYY-MM-DD) automatically, so format and export on the day you send your application—and check the stamped date near midnight UTC.',
        },
        {
          question: 'Why don’t Your name and Recipient or company appear at first?',
          answer: 'Only Letter body shows on the initial screen. Selecting Format Cover Letter opens the two-column workspace where Your name and Recipient or company appear and update the preview as you type.',
        },
        {
          question: 'Does the formatter rewrite wording or check spelling?',
          answer: 'No. It leaves your sentences, punctuation, and internal paragraph breaks untouched—trimming only leading and trailing whitespace around Letter body—with no templates, custom fonts, or margin controls.',
        },
      ],
      relatedSlugs: ['resume-layout', 'keyword-match'],
    },
  },
};

export default editorial;
