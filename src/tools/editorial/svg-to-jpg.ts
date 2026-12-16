import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SVG to JPG Converter — White Backdrop & Size',
      description: 'Render self-contained SVG vector artwork into baseline JPG on your device. Blend transparency onto white, set JPG quality 1–100, and fit pixel bounds.',
    },
    marketing: {
      subtitle: 'Rasterize a self-contained SVG into a JPG on solid white with adjustable quality and pixel limits.',
      howToHeading: 'Convert an SVG graphic to JPG',
      howToSteps: [
        'Click Choose SVG to select a self-contained .svg file up to 16 MB.',
        'Leave Width (px), Height (px), and JPG quality blank for declared SVG size at 92, or enter custom limits.',
        'Select Convert SVG to JPG, verify the white-background preview, and click Download image.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Composites transparent SVGs onto white',
          body: 'Fills transparent vector canvases and translucent strokes cleanly against solid white before encoding as baseline JPG.',
        },
        {
          icon: 'sliders',
          title: 'Quality control and declared sizing',
          body: 'Uses declared pixel attributes or viewBox dimensions up to 4,096 px, then applies Lanczos scaling and JPG quality 1–100.',
        },
        {
          icon: 'shield',
          title: 'Self-contained offline SVG rasterization',
          body: 'Rejects DOCTYPE declarations and excludes remote images, external fonts, and animation elements for safe local rendering.',
        },
      ],
      faqsHeading: 'SVG to JPG questions',
      faqs: [
        {
          question: 'Why does my transparent SVG end up with a white background?',
          answer: 'JPG has no alpha channel, so transparent regions render as white (#FFFFFF) and half-opaque fills blend over white. Choose SVG to PNG if you need transparency kept intact.',
        },
        {
          question: 'Should I scale a tiny SVG up using Width (px) or inside the SVG file?',
          answer: 'Resize inside the SVG root width and height attributes whenever possible. The converter draws the SVG at its declared size first, then scales the rasterized pixels up or down using Width (px) and Height (px).',
        },
        {
          question: 'Why was my SVG rejected even though it opens in a browser tab?',
          answer: 'Files containing DOCTYPE or ENTITY declarations, invalid XML, non-pixel units like em or cm, or declared dimensions above 4,096 px per side (or 12.5 MP) are blocked before drawing.',
        },
      ],
      relatedSlugs: ['svg-to-png', 'svg-to-webp', 'compress-image'],
    },
  },
};

export default editorial;
