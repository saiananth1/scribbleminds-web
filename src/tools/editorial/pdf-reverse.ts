import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Reverse PDF Page Order — Flip a PDF',
      description: 'Flip a multi-page PDF so pages run from last to first. Choose an unlocked PDF, select Reverse Pages, and download the reversed copy.',
    },
    marketing: {
      subtitle: 'Turn a back-to-front scan into reading order in one click. The last page becomes page one.',
      howToHeading: 'Reverse the page order',
      howToSteps: [
        'Select Choose PDF to open an unlocked PDF.',
        'Select Reverse Pages to flip the order from last to first.',
        'Download the reversed copy and check that the first page reads correctly.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Last page becomes page one',
          body: 'Every page index is mirrored, so a four-page scan opens on what used to be the final page.',
        },
        {
          icon: 'file-text',
          title: 'Text and layout stay intact',
          body: 'Pages are copied into a new file in reverse, keeping selectable text and page sizes as they were.',
        },
        {
          icon: 'shield',
          title: 'Locked files are refused up front',
          body: 'A password-protected PDF reports it cannot be read as an unlocked file, so unlock it first and retry.',
        },
      ],
      faqsHeading: 'Reverse PDF Page Order questions',
      faqs: [
        {
          question: 'What happens to a single-page PDF?',
          answer: 'Reversing one page returns the same page, and the download still carries a -reversed.pdf name. The tool is meant for multi-page files.',
        },
        {
          question: 'Do bookmarks or form fields survive reversing?',
          answer: 'Pages are copied into a new PDF in reverse order. Keep the original for bookmarks, interactive form entries, and certificate signatures, and check the reversed copy before sharing.',
        },
        {
          question: 'Can I reverse only some pages?',
          answer: 'No. Reversing flips the whole document at once. To arrange individual pages, use Reorder PDF Pages; to keep one slice of a file, use Extract PDF Pages.',
        },
        {
          question: 'What if my file will not open?',
          answer: 'The workspace reports that the file cannot be read as an unlocked PDF when the document is encrypted or unreadable. Unlock it first, then reverse the unlocked copy.',
        },
      ],
      relatedSlugs: ['organize-pdf', 'extract-pdf-pages', 'merge-pdf'],
    },
  },
};

export default editorial;
