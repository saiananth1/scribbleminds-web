import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Crop PDF Pages — Trim Margins on Selected Pages',
      description: 'Trim the top, bottom, or sides of selected PDF pages by percentage. See the new page area before exporting. The saved PDF keeps the hidden content.',
    },
    marketing: {
      subtitle: 'Trim scan borders or page margins. The same percentages apply to every checked page.',
      howToHeading: 'Trim margins on selected pages',
      howToSteps: [
        'Select Choose PDF and pick one unlocked file. Tick the pages to trim, or use Select all.',
        'Preview a ticked page. Type the Top, Right, Bottom and Left margins, or drag the dashed guide.',
        'Select Crop selected pages and download the file. Open it and check the visible area before sharing.',
      ],
      artworkVariant: 'pdf-pages',
      features: [
        {
          icon: 'crop',
          title: 'Type margins or drag the guide',
          body: 'Enter a margin for each edge, or drag the dashed frame. The preview shows the kept area before you export.',
        },
        {
          icon: 'layers',
          title: 'One trim for every ticked page',
          body: 'The same margins shape each ticked page, including rotated pages. Unticked pages stay full size.',
        },
        {
          icon: 'sliders',
          title: 'Margin rules checked upfront',
          body: 'Each margin runs 0 to 95 percent. Opposite sides must leave some page visible, and one margin must be set.',
        },
      ],
      faqsHeading: 'Crop PDF Pages',
      faqs: [
        {
          question: 'Why is the dashed guide missing?',
          answer: 'Tick the page you are viewing and set a margin above zero. The guide only previews ticked pages with valid margins.',
        },
        {
          question: 'Does cropping delete the hidden edges?',
          answer: 'No. Cropping only narrows the visible frame. The outside content stays in the file and can return if the frame is reset. Use Redact PDF to remove private content for good.',
        },
        {
          question: 'Can I crop pages by different amounts?',
          answer: 'Each run uses the same margins on every ticked page. Run the tool again on a smaller set for a different trim.',
        },
        {
          question: 'Will my file get much smaller?',
          answer: 'Usually not. Hidden content stays in the file, so use Compress PDF when you need a smaller file.',
        },
      ],
      relatedSlugs: ['rotate-pdf-pages', 'redact-pdf', 'delete-pdf-pages'],
    },
  },
};

export default editorial;
