import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ICO to PNG — Save Icons as PNG Images',
      description: 'Save the largest image inside a Windows icon file as a PNG. Leave size blank or fit smaller, with see-through backgrounds kept intact.',
    },
    marketing: {
      subtitle: 'Save the largest picture inside a Windows icon file as a PNG for favicons, previews, and graphics needing clean transparency.',
      howToHeading: 'Save a Windows icon as PNG',
      howToSteps: [
        'Choose one ICO icon file up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the original look, or set them to fit the artwork smaller.',
        'Select Convert ICO to PNG, then check see-through areas before downloading the PNG.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Largest picture wins',
          body: 'Icon files can hold several sizes of one design. Export takes the biggest one, so detail stays sharp without picking.',
        },
        {
          icon: 'eye',
          title: 'See-through stays smooth',
          body: 'Rounded corners and soft edges keep their gentle transparency in the PNG. Check the preview where the graphic meets its background.',
        },
        {
          icon: 'sliders',
          title: 'Fit smaller in one pass',
          body: 'Leave both size fields blank to keep the original look. Or set a width and height to fit the artwork smaller before saving.',
        },
      ],
      faqsHeading: 'ICO to PNG questions',
      faqs: [
        {
          question: 'Which picture inside the icon becomes the PNG?',
          answer: 'The largest picture wins. An icon file holding several sizes of one design exports that single picture as a still PNG, so smaller copies are left out.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer: 'Yes. PNG keeps full transparency, so see-through backgrounds and softly feathered edges stay smooth. For uploads that forbid transparency, convert the same icon to JPG instead.',
        },
        {
          question: 'What do blank Width and Height do?',
          answer: 'Blank fields keep the look of the largest picture inside the icon. Typed values fit the artwork smaller before export.',
        },
        {
          question: 'Why would I pick PNG over GIF for an icon?',
          answer: 'PNG suits shaded artwork and soft see-through edges that need smooth blending. GIF suits flat logos on pages that only accept it.',
        },
      ],
      relatedSlugs: ['ico-to-jpg', 'ico-to-webp', 'resize-image'],
    },
  },
};

export default editorial;
