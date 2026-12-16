import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Strip EXIF Metadata from Photos Safely',
      description:
        'Remove hidden camera and location tags from photos by re-encoding pixels. Keep the original format or export JPEG, PNG, or WebP.',
    },
    marketing: {
      subtitle:
        'Choose a photo, pick an output format, and download a clean copy with camera and location tags removed.',
      howToHeading: 'Strip metadata from a photo',
      howToSteps: [
        'Select a photo with Choose a photo to clean.',
        'Leave Output format on Keep original, or pick JPEG, PNG, or WebP.',
        'Select Strip Metadata, then download the cleaned copy.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Camera and location tags dropped',
          body: 'Re-encoding keeps only the pixels, so camera and location tags never reach the downloaded copy.',
        },
        {
          icon: 'convert',
          title: 'Keep original or switch format',
          body: 'Leave Output format on Keep original, or export JPEG, PNG, or WebP when the destination needs a specific type.',
        },
        {
          icon: 'info',
          title: 'JPEG exports flatten transparency',
          body: 'JPEG has no transparency, so see-through areas arrive on a white background. PNG and WebP suit graphics better.',
        },
      ],
      faqsHeading: 'Strip Image Metadata questions',
      faqs: [
        {
          question: 'Will the cleaned photo look different?',
          answer:
            'No. The picture itself is redrawn unchanged, so it looks the same. Only the hidden tags are left behind.',
        },
        {
          question: 'Which output format should I pick?',
          answer:
            'Leave Output format on Keep original to stay close to the source. Pick JPEG for everyday photo sharing, PNG when edges must stay crisp, and WebP when the destination accepts it.',
        },
        {
          question: 'What happens to transparency in a JPEG export?',
          answer:
            'JPEG cannot hold transparency, so see-through areas are placed on white. Keep PNG or WebP output for logos and overlays.',
        },
        {
          question: 'How do I confirm the tags are gone?',
          answer:
            'Open the cleaned copy in EXIF and Metadata Viewer and compare its segment report with the original. The camera and location entries no longer appear.',
        },
      ],
      relatedSlugs: ['exif-inspector', 'image-optimizer', 'blur-image'],
    },
  },
};

export default editorial;
