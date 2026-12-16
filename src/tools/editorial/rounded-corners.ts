import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Round Image Corners — Transparent PNG Curves',
      description: 'Soften sharp corners on photos and screenshots with an adjustable curve. Corners turn transparent and the finished picture downloads as PNG.',
    },
    marketing: {
      subtitle: 'Soften sharp photo and screenshot corners into smooth transparent curves that sit cleanly on any background.',
      howToHeading: 'Round the corners of an image',
      howToSteps: [
        'Open a photo or screenshot under Choose image to load it into the rounding workspace.',
        'Set Corner radius (px): a gentle curve suits slides, while a deeper curve suits avatars and badges.',
        'Select Round Corners and download the PNG with see-through corners.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Same size, softer outline',
          body: 'The picture keeps its full frame and only the corner areas turn transparent, so nothing is cropped away.',
        },
        {
          icon: 'sliders',
          title: 'One slider from sharp to fully round',
          body: 'Drag Corner radius from sharp corners up to the roundest curve the picture allows, previewing each change.',
        },
        {
          icon: 'eye',
          title: 'Transparent corners blend anywhere',
          body: 'Exported PNG corners stay see-through, so the image sits cleanly on slides, cards, or profile headers.',
        },
      ],
      faqsHeading: 'Round Image Corners questions',
      faqs: [
        {
          question: 'What happens at the smallest or largest radius?',
          answer: 'The smallest setting leaves corners sharp, so the picture looks unchanged. Pushing the control to its peak rounds as far as the picture allows, and anything beyond behaves the same as the peak.',
        },
        {
          question: 'Does rounding shrink or crop my picture?',
          answer: 'No. The frame keeps its original shape and size, and only the corner areas turn transparent. Detail along the straight edges stays fully visible.',
        },
        {
          question: 'Why does the download come back as PNG?',
          answer: 'The rounded areas need true transparency, so the tool exports a PNG that keeps the corners see-through. Drop the result onto slides, cards, or profile headers and the background shows through the curves.',
        },
        {
          question: 'When should I use Circle Crop instead?',
          answer: 'Choose Circle Crop when you want a fully round avatar instead of a rectangle with softened corners. Rounded corners keep the whole picture, while the circle keeps only the middle.',
        },
      ],
      relatedSlugs: ['circle-crop', 'image-border', 'crop-image'],
    },
  },
};

export default editorial;
