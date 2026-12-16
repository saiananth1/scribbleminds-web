import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add Caption to Image — Top or Bottom Bar',
      description: 'Attach a solid dark caption strip above or below an image without covering your subject. Automatically scales text up to 90 characters to PNG.',
    },
    marketing: {
      subtitle: 'Attach a solid dark caption bar above or below any picture so labels stay clear without overlapping your photo.',
      howToHeading: 'Attach a caption bar to an image',
      howToSteps: [
        'Choose an image file up to 40 megapixels under Choose file(s).',
        'Type your wording in Caption text and choose bottom or top under Position.',
        'Select Add Caption, inspect the preview, and download the captioned PNG.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Outside-the-frame caption strip',
          body: 'Expands canvas height by 14% plus 24 px so the #111827 bar sits completely clear of your original picture.',
        },
        {
          icon: 'pen',
          title: 'Auto-scaled single-line text',
          body: 'Starts at 16 px or 36% of bar height and shrinks long phrases proportionally to keep side padding intact.',
        },
        {
          icon: 'check',
          title: 'Top or bottom placement',
          body: 'Switch Position between bottom and top depending on whether you want a lower photo credit or an upper header.',
        },
      ],
      faqsHeading: 'Add Caption questions',
      faqs: [
        {
          question: 'Does the caption bar overlap the top or bottom of my image?',
          answer: 'No. Add Caption extends the canvas height by round(height × 0.14) + 24 px and paints the #111827 strip completely outside the original pixels.',
        },
        {
          question: 'What is the maximum caption length, and do line breaks wrap?',
          answer: 'Leading and trailing spaces are trimmed, text is truncated after 90 characters, and the wording scales onto a single centred line without wrapping.',
        },
        {
          question: 'Can I customize the bar colour or float text over the photo?',
          answer: 'Add Caption uses fixed white lettering on a dark #111827 bar. To place custom-coloured or outlined text directly over a picture, switch to Add Text To Image.',
        },
      ],
      relatedSlugs: ['add-text-to-image', 'image-border', 'watermark-image'],
    },
  },
};

export default editorial;
