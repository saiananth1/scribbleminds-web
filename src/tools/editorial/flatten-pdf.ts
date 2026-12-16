import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Flatten PDF — Lock Form Entries in Place',
      description: 'Lock filled PDF answers into uneditable text, or save a picture-only copy of each page. Keeps page size and runs in your browser.',
    },
    marketing: {
      subtitle: 'Lock filled answers into the page so they stay readable and cannot be changed, or save a fixed picture copy.',
      howToHeading: 'Flatten a filled form',
      howToSteps: [
        'Select Choose PDF to open one unlocked PDF up to 10 MB and 30 pages.',
        'Keep Make form entries permanent to keep text searchable, or switch to Render pages as images for a fixed picture copy.',
        'Select Flatten PDF, then download the finished copy and check the answers look right.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Answers become uneditable text',
          body: 'Filled answers turn into ordinary page text. They stay readable and searchable, but nobody can click into them or clear them.',
        },
        {
          icon: 'lock',
          title: 'Picture copy freezes the look',
          body: 'Image mode saves each page as a picture. You keep the layout, but lose selectable text, clickable links, and fillable fields.',
        },
        {
          icon: 'convert',
          title: 'Finished file keeps its shape',
          body: 'Page size and page count stay the same. The download is a separate file, so your fillable original stays untouched.',
        },
      ],
      faqsHeading: 'Flatten PDF questions',
      faqs: [
        {
          question: 'What if my PDF has no fillable fields?',
          answer: 'Use the picture option instead. Form mode needs a filled form to lock in. The picture option works on any unlocked PDF.',
        },
        {
          question: 'Do links still work after flattening?',
          answer: 'Yes, in form mode. Help links stay clickable while answers lock in place. The picture option removes links because each page becomes an image.',
        },
        {
          question: 'Why was my signed or special form refused?',
          answer: 'Some forms cannot lock in place, such as ones with signature boxes or hidden controls. Use the picture option for those files instead.',
        },
        {
          question: 'Should I keep the original after flattening?',
          answer: 'Yes. Flattening cannot be undone, and saving can break existing digital signatures. Keep the fillable original in case answers change.',
        },
      ],
      relatedSlugs: ['fill-pdf-form', 'sign-pdf', 'compress-pdf'],
    },
  },
};

export default editorial;
