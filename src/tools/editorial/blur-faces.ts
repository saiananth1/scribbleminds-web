import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Blur Faces in Photos — Manual Boxes, PNG Export',
      description:
        'Cover up to three faces with manual percentage boxes and 1–100% Gaussian blur. Exports an 8-bit sRGB PNG with camera metadata stripped.',
    },
    marketing: {
      subtitle:
        'Position up to three percentage boxes over faces, set blur strength, and download one PNG.',
      howToHeading: 'Blur faces in a photo',
      howToSteps: [
        'Choose one image up to 16 MiB and inspect the upright Original image preview.',
        'Set Area width (%) and Area height (%), then click the preview or edit Left edge (%) and Top edge (%) to center the first box.',
        'Tick Include second area or Include third area for extra faces, set Blur strength (%), then select Blur faces and download the PNG.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Manual boxes, no face detection',
          body: 'You place every box by hand, so angled profiles, bystanders, badges, and license plates blur even when detectors would miss them.',
        },
        {
          icon: 'sliders',
          title: 'Strength scales with box size',
          body: 'Blur strength (%) runs 1 to 100 with 75 as the default, and the sigma radius grows with the smaller box side.',
        },
        {
          icon: 'shield',
          title: 'Metadata stripped on export',
          body: 'Exports convert to 8-bit sRGB and remove embedded camera and GPS tags while keeping the original dimensions.',
        },
      ],
      faqsHeading: 'Blur Faces questions',
      faqs: [
        {
          question: 'How do I center a blur box exactly over a face?',
          answer:
            'Set Area width (%) and Area height (%) to match the face, then click directly on the face in the Original image preview. The box recenters on your click while keeping left plus width and top plus height within 100%.',
        },
        {
          question: 'What does Blur strength (%) change?',
          answer:
            'Strength sets the Gaussian sigma as a fraction of the smaller box side, from a light 1% haze to heavy 100% smoothing. Blur softens rather than blacks out pixels, so inspect the downloaded PNG at full size and raise the value if features stay recognizable.',
        },
        {
          question: 'Why was my run refused with an area message?',
          answer:
            'Left edge (%) plus Area width (%) and Top edge (%) plus Area height (%) must each stay within 100. Lower an offset or shrink the box, since the tool rejects any rectangle that would extend past the image edge.',
        },
      ],
      relatedSlugs: ['crop-image', 'watermark-image', 'compress-image'],
    },
  },
};

export default editorial;
