import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JPG to WebP — Smaller Photos for the Web',
      description:
        'Convert JPG photos to lossless WebP for faster pages. Blank quality keeps every pixel, with optional resize and smaller lossy files.',
    },
    marketing: {
      subtitle:
        'Turn JPG photos into compact WebP images for faster pages. Keep the original dimensions or shrink them before saving.',
      howToHeading: 'Convert a JPG photo to WebP',
      howToSteps: [
        'Choose one JPG up to 16 MB, no more than 4,096 px per side.',
        'Leave Width (px) and Height (px) blank to keep the display size, or type smaller values to fit inside. Leave WebP quality blank for lossless output.',
        'Select Convert JPG to WebP, then download the finished WebP image.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Lossless by default',
          body: 'Blank WebP quality stores decoded pixels without another lossy pass, so the download matches the JPG exactly while later edits stay clean.',
        },
        {
          icon: 'sliders',
          title: 'Same size unless you fit smaller',
          body: 'Blank Width (px) and Height (px) keep display size with EXIF orientation applied. Typed values fit the picture proportionally inside smaller bounds.',
        },
        {
          icon: 'rotate',
          title: 'Sideways shots arrive upright',
          body: 'Recorded orientation tags are applied to the pixels before encoding, so a portrait phone photo exports right-side up automatically.',
        },
      ],
      faqsHeading: 'JPG to WebP questions',
      faqs: [
        {
          question: 'Will converting JPG to WebP improve quality?',
          answer:
            'No. The JPG is decoded once and stored losslessly, so the WebP looks exactly like the source, including any compression marks already present. Later edits in another tool start from clean pixels instead of adding fresh damage.',
        },
        {
          question: 'What does the WebP quality field do?',
          answer:
            'Leave it blank for lossless output that preserves every decoded pixel. Type a lower value only when a smaller file matters more than keeping every detail.',
        },
        {
          question: 'Does the WebP gain transparency?',
          answer:
            'No. JPG files carry no alpha channel, so the export is fully opaque. Use Remove image background as a separate step first when a see-through result is needed.',
        },
        {
          question: 'Will the size and orientation stay the same?',
          answer:
            'Display size stays the same when both size fields are blank. Recorded orientation is applied to the pixels, so a photo stored sideways exports upright, while typed values fit the result inside smaller bounds.',
        },
      ],
      relatedSlugs: ['webp-to-jpg', 'jpg-to-png', 'compress-image'],
    },
  },
};

export default editorial;
