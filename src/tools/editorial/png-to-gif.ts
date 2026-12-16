import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PNG to GIF Converter — Small Shareable GIFs',
      description: 'Convert a still PNG to GIF in your browser. Keep full size or shrink first, with flat art staying crisp and transparency reduced to hard edges.',
    },
    marketing: {
      subtitle: 'Turn a still PNG into a GIF that opens anywhere, keeping full size or fitting a smaller one for flat logos and simple art.',
      howToHeading: 'Turn a PNG into a GIF',
      howToSteps: [
        'Choose one still PNG image.',
        'Leave Width (px) and Height (px) blank to keep its size, or type values to fit it smaller.',
        'Select Convert PNG to GIF, then check flat areas and edges before downloading the GIF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Made for GIF-only destinations',
          body: 'Sticker slots and strict upload forms sometimes accept GIF only. The download is a still GIF that opens wherever GIFs play.',
        },
        {
          icon: 'layers',
          title: 'Flat art stays crisp',
          body: 'Simple logos and icons map cleanly onto the small GIF palette, keeping solid fills and sharp borders in the download.',
        },
        {
          icon: 'eye',
          title: 'Hard edges need a glance',
          body: 'Soft semi-transparent edges turn fully solid or fully clear, so inspect cutouts and logos before publishing.',
        },
      ],
      faqsHeading: 'PNG to GIF questions',
      faqs: [
        {
          question: 'Do soft shadows and smooth transparent edges stay smooth in GIF?',
          answer: 'No. GIF transparency is all or nothing, so feathered shadows and soft edges turn hard. Solid see-through backgrounds still convert cleanly. For smooth see-through edges, keep the PNG or convert to WebP instead.',
        },
        {
          question: 'Why do photos or gradients show bands after conversion?',
          answer: 'GIF holds a small palette, so smooth skies and skin tones can split into visible bands. Flat logos and cartoons convert cleanly. For gentle shading, keep the PNG or convert to JPG instead.',
        },
        {
          question: 'What happens with an animated PNG sequence?',
          answer: 'The tool accepts still PNG images only and refuses animation sequences rather than dropping frames silently. Save one frame as a still PNG first, then convert that file.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion takes one PNG up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels in total. Files beyond those ceilings need shrinking first with Resize image or Compress image.',
        },
      ],
      relatedSlugs: ['png-to-jpg', 'png-to-webp', 'png-to-avif'],
    },
  },
};

export default editorial;
