import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Inspect PDF Color Spaces — RGB, CMYK, Gray',
      description: 'See which image color spaces a PDF uses — DeviceRGB, DeviceCMYK, gray and ICC profiles — with occurrence counts for every space found.',
    },
    marketing: {
      subtitle: 'Upload a PDF and see which image color spaces it uses, with a count for each space, plus the annotation types inside.',
      howToHeading: 'Inspect the color spaces in a PDF',
      howToSteps: [
        'Select Choose file or drop one PDF onto the workspace.',
        'Select PDF Color Space to list its image color spaces.',
        'Read the Color space and Occurrences table, then the summary line with the total found.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Screen versus print color at a glance',
          body: 'DeviceRGB rows point to screen color while DeviceCMYK rows point to print color, so a mixed table explains shifting hues.',
        },
        {
          icon: 'sliders',
          title: 'One row per space, with counts',
          body: 'Each detected space gets its own row with an occurrence count, ordered so the most frequent space appears first.',
        },
        {
          icon: 'info',
          title: 'Honest empty result',
          body: 'A file with no detectable spaces reports that plainly instead of guessing, so a blank table never masquerades as good news.',
        },
      ],
      faqsHeading: 'PDF Color Space questions',
      faqs: [
        {
          question: 'What do DeviceRGB, DeviceCMYK and DeviceGray mean?',
          answer: 'DeviceRGB describes color for screens, DeviceCMYK describes color for printing, and DeviceGray describes neutral shades from black to white. A single PDF can mix all three when photos, logos and scanned pages come from different sources.',
        },
        {
          question: 'What does the occurrence count beside each space mean?',
          answer: 'It counts how many times that color space is declared inside the file. Higher counts mark the spaces the document relies on most.',
        },
        {
          question: 'Why does my file report no color spaces?',
          answer: 'Some PDFs draw pages with text and vector shapes only, so no image color space is declared. The result says so plainly, and the file needs no fix.',
        },
        {
          question: 'Does the tool change my PDF?',
          answer: 'No. It only reads the file and lists what it finds. Nothing is converted, edited or saved.',
        },
      ],
      relatedSlugs: ['pdf-fonts', 'pdf-structure', 'pdf-size-analyzer'],
    },
  },
};

export default editorial;
