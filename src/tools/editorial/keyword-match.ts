import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Match Résumé Keywords to Job Postings',
      description: 'Paste résumé text and posting keywords to see matched and missing terms with a match-rate summary, checked locally in your browser.',
    },
    marketing: {
      subtitle: 'Paste your résumé and posting keywords to spot which terms match and which skills to add.',
      howToHeading: 'Check your résumé against posting keywords',
      howToSteps: [
        'Paste your work history into Résumé text, then list each posting term in Target job keywords separated by commas or line breaks.',
        'Select Check Keyword Match to compare every keyword against the résumé text.',
        'Read the matched and missing rows, then add honest missing terms to your résumé wording.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Case-insensitive substring check',
          body: 'Each keyword is compared without regard to capitals, so a posting term still counts when your résumé capitalises it differently.',
        },
        {
          icon: 'check',
          title: 'Matched and missing rows',
          body: 'Results split the list into found and absent terms with a match-rate summary, so you know exactly which skills to strengthen.',
        },
        {
          icon: 'sliders',
          title: 'Comma or line-break entry',
          body: 'Type terms separated by commas or line breaks; repeats and blank entries collapse into one clean list before checking.',
        },
      ],
      faqsHeading: 'Résumé Job Keyword Matcher questions',
      faqs: [
        {
          question: 'Why is a keyword missing when my résumé uses a similar word?',
          answer: 'Matching looks for each keyword as written, ignoring capitals only. When your résumé says client reports and the posting says stakeholder reports, add the posting phrase beside your own wording where it stays honest.',
        },
        {
          question: 'Do repeats or blank lines change the result?',
          answer: 'No. Repeated terms and empty entries collapse into one list before checking, so pasting a keyword twice never inflates the match. Split terms with commas or line breaks and leave the tidying to the tool.',
        },
        {
          question: 'What does the match-rate summary tell me?',
          answer: 'The summary counts how many posting terms appear in your résumé and splits them into matched and missing rows. Treat the missing row as a shortlist: add terms you can honestly evidence and leave the rest out.',
        },
      ],
      relatedSlugs: ['resume-layout', 'cover-letter-layout'],
    },
  },
};

export default editorial;
