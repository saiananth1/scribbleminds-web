import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Resolution Facts: Megapixels, Ratio, and PPI',
      description: 'Enter width, height, and screen diagonal to read megapixels, simplified ratio, pixel density, and a quality class for any display.',
    },
    marketing: {
      subtitle: 'Type in width, height, and diagonal to see megapixels, shape, sharpness, and quality class for any screen.',
      howToHeading: 'Read any screen resolution',
      howToSteps: [
        'Enter Width, Height, and Diagonal (inches), starting from 1920, 1080, and 24.',
        'Select Resolution Calculator.',
        'Read Megapixels, Aspect ratio, PPI, and Class from the result rows.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Megapixels plus simplified shape',
          body: 'One entry reports total megapixels beside the reduced ratio, so a monitor frame and a phone frame compare directly.',
        },
        {
          icon: 'eye',
          title: 'Density from your own diagonal',
          body: 'Adding the screen size turns the same frame into a sharpness figure, separating a desk monitor from a handheld display.',
        },
        {
          icon: 'info',
          title: 'Quality class for every entry',
          body: 'Each result carries a plain label from SD through Full HD and beyond, placing the numbers on a familiar scale.',
        },
      ],
      faqsHeading: 'Resolution Calculator questions',
      faqs: [
        {
          question: 'What does the PPI figure actually tell me?',
          answer: 'PPI spreads the frame across the diagonal you entered, so the same sides read sharper on a smaller screen. A larger diagonal with identical sides lowers the figure.',
        },
        {
          question: 'What decides the Class label on my result?',
          answer: 'The Class row bands total picture elements into familiar labels such as SD, HD, Full HD, QHD, and 4K UHD or above. It reflects element count alone, never color depth or refresh behavior.',
        },
        {
          question: 'What happens with decimals, blanks, or zero sides?',
          answer: 'Sides round to whole numbers first, and blank or zero sides count as 1. A blank diagonal counts as 0.1, so density still computes.',
        },
        {
          question: 'Can this resize a photo or change a display setting?',
          answer: 'No. It only reports figures from the numbers you type and never alters files. Use Resize Image to scale an actual photo, or Aspect Ratio Calculator to study shapes alone.',
        },
      ],
      relatedSlugs: ['aspect-ratio', 'ratio-calculator', 'resize-image'],
    },
  },
};

export default editorial;
