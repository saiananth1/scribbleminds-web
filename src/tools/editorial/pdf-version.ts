import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: "Check a PDF's Version and Key Flags",
      description:
        'Drop in a PDF to read its header version, encryption flag, linearized status, page count and document titles in one on-screen table.',
      heading: 'Check the version and flags inside a PDF',
    },
    marketing: {
      subtitle:
        "See a PDF's format version, encryption state, fast web view flag and basic document details in one quick read-only check.",
      howToHeading: 'Check the version inside a PDF',
      howToSteps: [
        'Add one PDF through Choose file(s).',
        'Check the file name appears, then select PDF Version to build the results table.',
        'Read the version, encryption, and fast web view rows in the table.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Version plus document details',
          body: 'One table shows the header version, page count, title, producer and file size together.',
        },
        {
          icon: 'lock',
          title: 'Encryption flag at a glance',
          body: 'The Encrypted row reports yes or no, so you know before sharing whether the file restricts opening.',
        },
        {
          icon: 'zap',
          title: 'Fast web view signal',
          body: 'The linearized row tells you if the file was arranged to show early pages sooner during loading.',
        },
      ],
      faqsHeading: 'PDF Version questions',
      faqs: [
        {
          question: 'What does the version row tell me?',
          answer:
            'It repeats the version number the file declares in its header. Higher numbers usually come from newer writers. The number itself does not edit or convert anything.',
        },
        {
          question: 'What does the linearized row mean?',
          answer:
            'It shows whether the fast web view marker was found in the file. A yes means the writer arranged it for early page display. An absent marker simply means that arrangement was not used.',
        },
        {
          question: 'What does a missing end marker mean?',
          answer:
            'The check looks for the closing marker near the end of the file. A missing result suggests the download stopped early. Fetch the file again before trusting the remaining rows.',
        },
        {
          question: 'Why do Title or Producer show as unset?',
          answer:
            'Those rows repeat the document details stored inside the file. Many writers leave those entries blank. An unset value means there was nothing stored to display.',
        },
      ],
      relatedSlugs: ['pdf-structure', 'pdf-page-counter', 'pdf-fonts'],
    },
  },
};

export default editorial;
