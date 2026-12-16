import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Cover Letter Formatter — Dated Plain-Text Letter',
      description: 'Format a clean nine-line plain-text cover letter with automatic UTC date, proper greeting, and fixed-name cover-letter.txt download.',
    },
    marketing: {
      subtitle: 'Enter your name, recipient, and letter body to assemble a dated nine-line letter ready for printing or download.',
      howToHeading: 'Format a dated plain-text cover letter',
      howToSteps: [
        'Type the letter in Letter body; Your name and Recipient or company appear after the workspace opens.',
        'Select Format Cover Letter to assemble the nine-line letter with the automatic UTC date.',
        'Check the preview and date line, then Print / Save as PDF or download cover-letter.txt.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Nine-line letter with auto date',
          body: 'Stacks name, current UTC date, greeting, trimmed body, and sign-off into nine lines with blank separators for printing.',
        },
        {
          icon: 'pen',
          title: 'Smart fallbacks keep drafts valid',
          body: 'An empty recipient becomes Hiring Manager and an empty body inserts a starter sentence, so blank runs still preview complete.',
        },
        {
          icon: 'download',
          title: 'Print-ready export every run',
          body: 'Downloads the exact preview text as cover-letter.txt and offers Print / Save as PDF, with no templates to configure.',
        },
      ],
      faqsHeading: 'Cover Letter Formatter questions',
      faqs: [
        {
          question: 'What does the finished letter look like?',
          answer: 'Nine lines: your name, the UTC date as YYYY-MM-DD, a blank line, Dear plus recipient, a blank line, the trimmed body, a blank line, Sincerely, and your name again. The Jordan Patel example builds 273 bytes dated 2026-05-20.',
        },
        {
          question: 'Does it trim my name or recipient spacing?',
          answer: 'No. Only the body is trimmed at its ends while internal paragraph breaks stay; name and recipient keep every space, so a one-space recipient renders as Dear followed by two spaces and a comma.',
        },
        {
          question: 'Is there a spellcheck or template picker?',
          answer: 'No. There are no templates, fonts, margins, spellcheck, or rewriting passes, and blank fields still build a letter. Re-run on sending day so the automatic UTC date stays current.',
        },
      ],
      relatedSlugs: ['resume-layout', 'keyword-match'],
    },
  },
};

export default editorial;
