import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Strip PDF Metadata for Clean Sharing',
      description:
        'Clear title, author, creator, producer, subject and keywords from any PDF in one pass, keeping pages and text intact for a safer file to share.',
    },
    marketing: {
      subtitle:
        'Remove hidden author and software details from a PDF while keeping every page and word exactly as it was.',
      howToHeading: 'Scrub a PDF clean before sharing',
      howToSteps: [
        'Select Choose PDF and pick one PDF from your device.',
        'Select Scrub Metadata to clear title, author, creator, producer, subject and keywords in one pass.',
        'Download the copy ending in -clean.pdf, then check its properties before sending it on.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Clears six identifying fields',
          body: 'Title, author, subject, keywords, creator and producer are emptied in one pass, so shared copies carry no editor or author traces.',
        },
        {
          icon: 'eye',
          title: 'Pages stay exactly the same',
          body: 'Text, layout and page count carry over unchanged, so the cleaned file reads exactly like the original.',
        },
        {
          icon: 'search',
          title: 'Result confirms the scrub',
          body: 'A result line names the cleared fields with the page count, so you know the pass ran before you download.',
        },
      ],
      faqsHeading: 'Strip PDF Metadata questions',
      faqs: [
        {
          question: 'What exactly does the scrub remove?',
          answer:
            'It empties the title, author, subject, keywords, creator and producer fields stored in the file. Everything on the pages stays put, so the document reads exactly as before.',
        },
        {
          question: 'Will the cleaned file look any different?',
          answer:
            'No. Words, images, layout and page order carry over unchanged, and only the hidden properties are cleared. The download is a separate copy, so your original stays as it was.',
        },
        {
          question: 'How can I check the scrub worked?',
          answer:
            'Reopen the cleaned copy and read its document properties: title and author now show as blank or unset. The result line also names the cleared fields with the page count before you download.',
        },
        {
          question: 'Does it remove passwords or text from the pages?',
          answer:
            'No. Only the six property fields are cleared, while words, images and any password prompt stay exactly as they were. To burn visible names out of the pages themselves, use Redact PDF instead.',
        },
      ],
      relatedSlugs: ['pdf-inspector', 'redact-pdf', 'pdf-to-text'],
    },
  },
};

export default editorial;
