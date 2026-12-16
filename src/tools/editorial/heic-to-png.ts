import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HEIC to PNG Converter — Lossless iPhone Export',
      description: 'Save iPhone HEIC photos as lossless 8-bit sRGB PNG on your device. Apply camera rotation upright, remove GPS tags, and fit optional pixel bounds.',
    },
    marketing: {
      subtitle: 'Save a still iPhone HEIC photo as a lossless PNG for editing, screenshots, or PNG-only forms.',
      howToHeading: 'Convert an iPhone HEIC photo to PNG',
      howToSteps: [
        'Click Choose HEIC to load a still .heic or .heif photo up to 16 MB.',
        'Leave Width (px) and Height (px) blank for full size, or set bounds to scale down proportionally.',
        'Select Convert HEIC to PNG and click Download image after the PNG finishes building.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Lossless pixel storage for editing',
          body: 'Writes decoded 8-bit sRGB pixels without JPEG compression artifacts, keeping colors stable across repeated editor saves.',
        },
        {
          icon: 'rotate',
          title: 'Upright orientation with stripped metadata',
          body: 'Applies rotation tags before removing EXIF GPS data, camera details, and embedded ICC color profiles.',
        },
        {
          icon: 'sliders',
          title: 'Proportional width and height bounds',
          body: 'Enter Width (px) or Height (px) to shrink large phone shots cleanly before saving the final PNG.',
        },
      ],
      faqsHeading: 'HEIC to PNG questions',
      faqs: [
        {
          question: 'Why does a 1 MB HEIC photo grow to nearly 7 MB as a PNG?',
          answer: 'HEIC packs 12 million camera pixels using modern HEVC compression, whereas PNG stores the full RGB bitmap losslessly. Use HEIC to JPG instead unless a workflow specifically requires lossless PNG.',
        },
        {
          question: 'Does converting HEIC to PNG create a transparent background?',
          answer: 'No. Primary iPhone HEIC photos are opaque, so the resulting PNG has an opaque background too. Run Remove Image Background on the exported PNG if you need a cutout.',
        },
        {
          question: 'What happens to Live Photos, portrait depth maps, or burst sequences?',
          answer: 'Only the primary still frame converts; depth maps and Apple HDR gain maps are discarded. Sequence brands such as hevc or avis trigger a still-image validation error.',
        },
      ],
      relatedSlugs: ['heic-to-jpg', 'remove-image-background', 'resize-image'],
    },
  },
};

export default editorial;
