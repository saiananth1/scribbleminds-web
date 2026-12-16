import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Watermark Image — Stamp Text or PNG Logo',
      description: 'Stamp text or a logo image onto JPG, PNG, WebP, AVIF, or HEIC photos with custom placement, size, and 10%–100% opacity, then export a lossless PNG.',
    },
    marketing: {
      subtitle: 'Stamp a custom text label or corner logo onto an image with adjustable size and 10% to 100% opacity.',
      howToHeading: 'Stamp a text or logo watermark',
      howToSteps: [
        'Choose a Source image up to 16 MiB, plus a Logo image if stamping a graphic.',
        'Pick Text or Logo image under Watermark type and set placement, size, and Watermark opacity (%).',
        'Select Watermark image, check the preview, and download the flattened PNG.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Contrasting text strokes',
          body: 'Stamps up to 100 characters in bold white or black ink with a contrasting border and 4% edge margins.',
        },
        {
          icon: 'layers',
          title: 'Corner logos with alpha blending',
          body: 'Scales a second image between 5% and 50% of image width and multiplies its alpha by your opacity setting.',
        },
        {
          icon: 'shield',
          title: 'Auto-oriented and metadata-free',
          body: 'Applies EXIF orientation before stamping, keeps transparent backgrounds, and strips camera and GPS tags from the PNG.',
        },
      ],
      artworkVariant: 'image-edit',
      faqsHeading: 'Watermark Image questions',
      faqs: [
        {
          question: 'How are Text size (%) and Logo size (%) calculated?',
          answer: 'Text size (%) sets font height as 3%–40% of the shorter image edge, while Logo size (%) scales your logo relative to 5%–50% of total image width.',
        },
        {
          question: 'What happens to long watermark text or animated images?',
          answer: 'Text is capped at 100 characters and compresses horizontally if wider than the 4% margins. Animated GIF and WebP files export their first displayed frame.',
        },
        {
          question: 'What file limits apply to the source and logo images?',
          answer: 'Each file can be up to 16 MiB (32 MiB combined), 4,096 pixels per side, and 12.5 megapixels. APNG and AVIF or HEIC sequences are rejected rather than truncated.',
        },
        {
          question: 'Can I stamp diagonal watermarks or watermark a multi-page PDF?',
          answer: 'Image watermarking anchors text to Top, Center, or Bottom and logos to the four corners. To place diagonal text across every document page, use Watermark PDF.',
        },
      ],
      relatedSlugs: ['add-text-to-image', 'image-filters', 'watermark-pdf'],
    },
  },
};

export default editorial;
