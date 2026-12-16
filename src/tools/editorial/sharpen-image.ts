import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Sharpen a Photo — Crisper Edges as PNG',
      description:
        'Sharpen a soft photo with an adjustable Amount control. Edges and small text turn crisp while framing and color stay untouched. Downloads as a PNG.',
    },
    marketing: {
      subtitle:
        'Bring soft edges and fine text back into focus with one Amount control, then download the same-size PNG.',
      howToHeading: 'Sharpen a soft photo',
      howToSteps: [
        'Add your photo under Choose file(s) to load it into the workspace.',
        'Set Amount low for a gentle crisp or higher for firmer edge definition.',
        'Select Sharpen Image and download the sharpened PNG.',
      ],
      features: [
        {
          icon: 'wand',
          title: 'One Amount control',
          body: 'A single Amount setting moves the finish from a gentle crisp to a firm edge lift, with no other dials to learn.',
        },
        {
          icon: 'eye',
          title: 'Edges lift, layout stays put',
          body: 'Only edge contrast changes. Framing, colors, and transparency stay exactly as they were.',
        },
        {
          icon: 'shield',
          title: 'Oversize photos stopped early',
          body: 'Pictures past the 40-megapixel canvas cap are refused with a clear message instead of a broken download.',
        },
      ],
      faqsHeading: 'Sharpen Image questions',
      faqs: [
        {
          question: 'Will sharpening fix a badly blurred photo?',
          answer:
            'It helps mild softness, such as slightly missed focus or gentle scan blur. Heavy blur stays blurry, since the tool sharpens edges already present rather than rebuilding lost detail.',
        },
        {
          question: 'What does a high Amount do to smooth areas?',
          answer:
            'Strong settings can roughen smooth skies and skin and ring bright edges. Start low and raise Amount one step at a time until text and edges read clearly.',
        },
        {
          question: 'Does sharpening change the file type or layout?',
          answer:
            'No. You receive a PNG with the same framing and colors as the source. The original file on your device is never altered.',
        },
        {
          question: 'Can I sharpen the same photo twice?',
          answer:
            'You can, by running the downloaded PNG through the tool again. A second pass adds more edge bite, so compare each result against the original before running it again.',
        },
      ],
      relatedSlugs: ['blur-image', 'gamma-correction', 'image-optimizer'],
    },
  },
};

export default editorial;
