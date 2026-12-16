import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Bulk Resize Images — Resize Up to 10 Photos',
      description: 'Resize 1 to 10 images in one run using Fit within dimensions, Exact dimensions, or 1%–400% scale, and download individual transparent PNGs.',
    },
    marketing: {
      subtitle: 'Apply one Fit, Exact, or Percentage sizing rule across up to 10 images and download each output as a PNG.',
      howToHeading: 'Resize up to 10 images together',
      howToSteps: [
        'Pick 1 to 10 images under Choose images (up to 16 MiB each and 32 MiB combined).',
        'Set Resize method to Fit within dimensions, Exact dimensions, or Percentage of original, then enter Width (px), Height (px), or Scale (%).',
        'Select Bulk resize images and download each resized PNG individually.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Three batch sizing methods',
          body: 'Fit within dimensions keeps proportions inside a box, Exact dimensions forces fixed pixels, and Percentage scales 1%–400%.',
        },
        {
          icon: 'download',
          title: 'Individual PNG downloads',
          body: 'Exports each image as its own lossless 8-bit sRGB <name>-resize.png file with auto-numbering instead of one ZIP.',
        },
        {
          icon: 'check',
          title: 'Per-file error isolation',
          body: 'If one file in a multi-image batch fails decoding or exceeds 4,096 px, valid files still finish with a warning.',
        },
      ],
      artworkVariant: 'image-edit',
      faqsHeading: 'Bulk resize images questions',
      faqs: [
        {
          question: 'Why do mixed portrait and landscape photos keep different shapes in Fit mode?',
          answer: 'Fit within dimensions scales each file proportionally until both sides fit inside your Width (px) and Height (px) ceiling without cropping. Use Exact dimensions with both sides filled only when fixed pixels matter more than aspect ratio.',
        },
        {
          question: 'Are resized batch images bundled into a ZIP download?',
          answer: 'No. Each output appears as a separate Download image link showing byte size and pixel dimensions, up to a 48 MiB combined batch output ceiling.',
        },
        {
          question: 'What happens if I leave both Width and Height blank in Fit or Exact mode?',
          answer: 'At least one dimension is required for Fit and Exact modes; leaving both blank stops the run with a settings error. Switch to Percentage of original to scale uniformly via Scale (%).',
        },
        {
          question: 'How do I resize more than 10 images or export JPGs in a ZIP?',
          answer: 'Bulk resize images caps at 10 inputs and outputs lossless PNGs. For up to 20 files exported as JPG or WebP inside a ZIP archive, use Batch Compress or Batch Convert.',
        },
      ],
      relatedSlugs: ['resize-image', 'batch-compress', 'image-optimizer'],
    },
  },
};

export default editorial;
