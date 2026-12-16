import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Make a Scanned PDF Searchable with OCR',
      description: 'Recognize printed English on image-only pages of an unlocked PDF up to 10 MB and 10 pages, adding an invisible searchable layer you can select.',
      heading: 'Turn scans into searchable text',
    },
    marketing: {
      subtitle: 'Run on-device recognition over scanned pages without selectable text, then search, select, and copy the added English layer.',
      howToHeading: 'Recognize text and verify it',
      howToSteps: [
        'Choose one unlocked scanned PDF up to 10 MB and 10 pages.',
        'Select Recognize text and wait while on-device recognition reads the pages without selectable text.',
        'Download the copy ending in -searchable.pdf, then search a name and compare dates and numbers against the images.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Invisible layer over the picture',
          body: 'Recognized lines land as invisible text aligned to the scan, so the page picture stays untouched while every line becomes selectable.',
        },
        {
          icon: 'eye',
          title: 'Skips pages already readable',
          body: 'Pages with selectable text pass through unchanged; a fully readable file reports that pages already contain selectable text.',
        },
        {
          icon: 'shield',
          title: 'Clear scans read best',
          body: 'Upright, high-contrast English prints recognize cleanly; faint or skewed pages need a visual check of numbers and names.',
        },
      ],
      faqsHeading: 'Make PDF Searchable questions',
      faqs: [
        {
          question: 'Which languages and layouts does recognition handle?',
          answer: 'Printed English on upright pages. Clear, high-contrast scans give the cleanest lines; handwriting, faint print, and heavy skew misread more often, so verify names and figures against the image.',
        },
        {
          question: 'Why was my file refused as already searchable?',
          answer: 'Every page already carries selectable text, so there is nothing to add. The message reads “The pages already contain selectable text.” — use the file as-is or add labels with Edit PDF.',
        },
        {
          question: 'Why does a long file report no more than 10 pages?',
          answer: 'Recognition is capped at 10 pages per run. Split a longer scan first with Extract PDF Pages, then recognize each part and keep the searchable copies together.',
        },
        {
          question: 'The figures look wrong — what should I check?',
          answer: 'Recognition can misread digits on faint or skewed scans. Search for the value, compare it with the page picture at high zoom, and always keep the original scan for reference.',
        },
      ],
      relatedSlugs: ['pdf-to-text', 'edit-pdf', 'extract-pdf-pages'],
    },
  },
};

export default editorial;
