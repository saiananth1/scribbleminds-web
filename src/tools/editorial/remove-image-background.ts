import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove Image Background — Transparent PNG',
      description:
        'Sample a corner color, tune Color tolerance (%), and clear connected backdrops to full transparency. Exports a lossless PNG with a checkerboard preview.',
    },
    marketing: {
      subtitle:
        'Pick the corner holding the backdrop, adjust the tolerance until edges look clean, and save a transparent PNG.',
      howToHeading: 'Clear a solid background',
      howToSteps: [
        'Choose one image up to 4 megapixels and 16 MiB.',
        'Pick the Background color sample corner that sits fully inside the backdrop.',
        'Set Color tolerance (%) — 15 is the balanced default — then select Remove image background and download the transparent PNG.',
      ],
      features: [
        {
          icon: 'spark',
          title: 'Corner-sampled flood fill',
          body: 'Reads the pixel at your chosen corner and spreads outward through connected neighbors within tolerance, clearing them to full alpha.',
        },
        {
          icon: 'sliders',
          title: 'Tolerance dial for edges',
          body: 'Stay near 0% to 5% for flat logos, or raise toward 15% to 35% to absorb soft shadows and JPG noise around solid backdrops.',
        },
        {
          icon: 'eye',
          title: 'Checkerboard transparency check',
          body: 'Inspect the cutout against the checkerboard preview before downloading, and confirm enclosed loops like the hole in O stayed opaque.',
        },
      ],
      faqsHeading: 'Remove Image Background questions',
      faqs: [
        {
          question: 'Why did part of my subject disappear?',
          answer:
            'The flood fill clears every connected pixel within tolerance of the corner color, so subject areas matching the backdrop color vanish too. Pick the cleanest corner and lower Color tolerance (%) until only the backdrop clears.',
        },
        {
          question: 'Why do holes inside letters or shapes stay filled?',
          answer:
            'Only pixels connected continuously to the sampled corner clear. Enclosed regions with no path to the corner, such as the inside of an O, keep their original color.',
        },
        {
          question: 'What happens with photos over 4 megapixels?',
          answer:
            'Flood filling past 4 million pixels is refused with a message asking you to resize first. Shrink the photo with Resize image, then remove the background from the smaller copy.',
        },
      ],
      relatedSlugs: ['resize-image', 'crop-image', 'png-to-jpg'],
    },
  },
};

export default editorial;
