import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ICO to PNG Converter — Extract Largest Icon',
      description: 'Extract the largest image from a Windows .ico file into a transparent PNG on your device. Supports PNG and BMP icon entries with optional resizing.',
    },
    marketing: {
      subtitle: 'Pull the highest-resolution icon from a Windows ICO bundle as a transparent PNG for web or design use.',
      howToHeading: 'Extract a transparent PNG from an ICO',
      howToSteps: [
        'Click Choose ICO to load a Windows .ico file up to 16 MB.',
        'Leave Width (px) and Height (px) blank for the largest icon size, or enter custom bounds.',
        'Select Convert ICO to PNG, verify the icon preview, and click Download image.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Picks the largest icon automatically',
          body: 'Scans every ICO directory entry by pixel area, including 256 px entries stored as 0, regardless of listing order.',
        },
        {
          icon: 'layers',
          title: 'Supports PNG and BMP icon entries',
          body: 'Decodes both modern PNG-compressed icons and classic 32-bit DIB bitmap icons while preserving smooth alpha transparency.',
        },
        {
          icon: 'sliders',
          title: 'Resize icon output proportionally',
          body: 'Scales the extracted icon inside optional Width (px) and Height (px) limits without flattening transparent edges.',
        },
      ],
      faqsHeading: 'ICO to PNG questions',
      faqs: [
        {
          question: 'Which size is exported if my ICO contains 16×16, 32×32, and 48×48 icons?',
          answer: 'The converter scans the directory header and automatically exports the entry with the largest pixel area — 48 × 48 in that bundle — regardless of which entry appears first. On ties, the first matching entry wins.',
        },
        {
          question: 'Can I extract a Windows mouse cursor (.cur) file?',
          answer: 'No. Only standard icon containers (type 1) are accepted; cursor files (type 2) are rejected even if renamed to .ico.',
        },
        {
          question: 'How do I turn the extracted PNG back into a favicon or multi-size icon?',
          answer: 'Once you edit or export the PNG, you can bundle standard icon dimensions again with Image to ICO or generate full platform sets with App Icon Generator.',
        },
      ],
      relatedSlugs: ['ico-to-jpg', 'image-to-ico', 'app-icon-generator'],
    },
  },
};

export default editorial;
