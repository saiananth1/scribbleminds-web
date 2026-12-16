import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Convert AVIF to GIF — Universal Playback',
      description: 'Turn a still AVIF into a GIF that opens anywhere. Keep the original size or fit it smaller, with crisp flat color on simple art.',
    },
    marketing: {
      subtitle: 'Convert a still AVIF image into a GIF that opens anywhere, keeping the original size or fitting a smaller one first.',
      howToHeading: 'Convert a still AVIF to GIF',
      howToSteps: [
        'Choose one still AVIF image.',
        'Leave Width (px) and Height (px) blank to keep its size, or type values to fit it smaller.',
        'Select Convert AVIF to GIF, then check flat areas and edges before downloading the GIF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Plays anywhere GIFs do',
          body: 'AVIF support varies across apps and forms, while GIF opens almost everywhere for easy sharing and uploads.',
        },
        {
          icon: 'sliders',
          title: 'Optional resize in one pass',
          body: 'Blank size fields keep the display size, and typed values fit the GIF smaller without a second tool.',
        },
        {
          icon: 'eye',
          title: 'Hard edges need a glance',
          body: 'Soft semi-transparent edges turn fully solid or fully clear, so inspect cutouts and logos before publishing.',
        },
      ],
      faqsHeading: 'AVIF to GIF questions',
      faqs: [
        {
          question: 'Do soft shadows and smooth transparent edges stay smooth in GIF?',
          answer: 'No. GIF transparency is all or nothing, so feathered shadows and soft edges turn hard. Solid see-through backgrounds still convert cleanly. For smooth see-through edges, convert to PNG or WebP instead.',
        },
        {
          question: 'Why do photos or gradients show bands after conversion?',
          answer: 'GIF holds a small palette, so smooth skies and skin tones can split into visible bands. Flat logos and cartoons convert cleanly. For gentle shading, convert to PNG or JPG instead.',
        },
        {
          question: 'What happens with an animated AVIF sequence?',
          answer: 'The tool accepts still AVIF images only and refuses animation sequences rather than dropping frames silently. Save one frame as a still AVIF first, then convert that file.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion takes one AVIF up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels in total. Files beyond those ceilings need shrinking first with Resize image or Compress image.',
        },
      ],
      relatedSlugs: ['avif-to-png', 'avif-to-jpg', 'avif-to-webp'],
    },
  },
};

export default editorial;
