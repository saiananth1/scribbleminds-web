import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ICO to WebP — Reuse Icons on the Web',
      description:
        'Turn a Windows icon into a lossless WebP for faster pages. Transparency survives, with optional resize and quality settings for modern uploads.',
    },
    marketing: {
      subtitle:
        'Save the largest image inside a Windows icon file as a lossless WebP for pages, previews, and modern uploads.',
      howToHeading: 'Convert an ICO icon to WebP',
      howToSteps: [
        'Choose a Windows ICO file up to 16 MB, or drag it into the area above.',
        'Leave Width (px) and Height (px) blank to keep the entry size, or type smaller values. Leave WebP quality blank for lossless output.',
        'Select Convert ICO to WebP, then download the finished WebP image.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Largest entry becomes the image',
          body: 'Multi-size icon files export only their biggest embedded picture, so detail is preserved without picking entries by hand.',
        },
        {
          icon: 'compress',
          title: 'Lossless WebP for the web',
          body: 'Blank quality encodes without discarding detail, keeping transparency intact in a file suited to pages and previews.',
        },
        {
          icon: 'sliders',
          title: 'Resize before saving',
          body: 'Set a smaller width and height to fit the download to its destination, or leave both blank to keep the original look.',
        },
      ],
      faqsHeading: 'ICO to WebP questions',
      faqs: [
        {
          question: 'Which icon size is exported to WebP?',
          answer:
            'The largest embedded picture wins, regardless of directory order. Smaller entries in the same file are ignored, so the download carries the most detail.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer:
            'Yes. WebP keeps full alpha transparency, so see-through backgrounds and soft icon edges stay intact in the download.',
        },
        {
          question: 'What does the WebP quality field do?',
          answer:
            'Leave it blank for lossless output that preserves every converted pixel. Enter a value only when a smaller file matters more than exact fidelity.',
        },
        {
          question: 'What if an uploader rejects the WebP file?',
          answer:
            'Some older forms accept only classic formats. Convert the same icon straight to PNG or JPG instead of re-encoding the WebP.',
        },
      ],
      relatedSlugs: ['ico-to-png', 'ico-to-jpg', 'compress-image'],
    },
  },
};

export default editorial;
