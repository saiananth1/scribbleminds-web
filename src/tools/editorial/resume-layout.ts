import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Printable Résumé Formatter — Clean ATS Layout',
      description: 'Format name, contact line, and experience into a clean plain-text résumé with an uppercase header, ready to print or save as PDF.',
    },
    marketing: {
      subtitle: 'Type your name, contact line, and work history to build a plain-text résumé with a clear header for printing or saving.',
      howToHeading: 'Format a plain-text résumé for printing',
      howToSteps: [
        'Type your name in Full name, reach details in Contact line, and roles plus schooling in Experience, skills & education.',
        'Select Format Résumé to stack the uppercase name, contact line, divider, and trimmed sections into one document.',
        'Review the preview, then use Print / Save as PDF or download the text file.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Uppercase header with divider',
          body: 'Places the name in capitals above the contact line with a divider, then the trimmed sections exactly as typed.',
        },
        {
          icon: 'pen',
          title: 'Starter outline for blank runs',
          body: 'An empty work history inserts a starter outline with experience and education headings, so blank runs still preview complete.',
        },
        {
          icon: 'download',
          title: 'Print-ready export every run',
          body: 'Every run offers Print / Save as PDF plus a matching text download, with no templates or styling choices to manage.',
        },
      ],
      faqsHeading: 'Printable Résumé Formatter questions',
      faqs: [
        {
          question: 'What does the finished résumé look like?',
          answer: 'The name appears in capitals above the contact line, followed by a divider row and a blank line, then the trimmed sections exactly as typed. An empty work history inserts a starter outline with experience and education headings, so blank runs still preview a complete page.',
        },
        {
          question: 'Does it change my wording or line breaks?',
          answer: 'Only the ends of the sections are trimmed. Inner line breaks and wording stay exactly as typed, while the name is shown in capitals and the contact line keeps its spacing.',
        },
        {
          question: 'Can I choose fonts or templates?',
          answer: 'No. The output is plain text with one fixed order and no font, margin, or template choices. Edit the three fields and run again, then print or save the result when the preview reads cleanly.',
        },
      ],
      relatedSlugs: ['cover-letter-layout', 'keyword-match'],
    },
  },
};

export default editorial;
