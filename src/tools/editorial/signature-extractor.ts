import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Signature Extractor — Transparent PNG Maker',
      description:
        'Lift a signature off a paper photo into a transparent PNG for documents and forms. Tune Threshold for faint or heavy ink, place it anywhere.',
    },
    marketing: {
      subtitle:
        'Turn a photo of your ink signature on plain paper into a clean transparent PNG you can drop onto contracts and letters.',
      howToHeading: 'Lift your signature off the page',
      howToSteps: [
        'Add a photo of your signature on plain paper with Choose file(s), then set Threshold to match your ink.',
        'Leave Threshold near its starting value for normal pen ink, raising it only when faint strokes disappear.',
        'Select Signature Extractor and place the transparent PNG over contracts, letters, or forms.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Ink stays, paper goes',
          body: 'Dark strokes turn fully opaque while the light paper background fades to transparency, so the signature sits cleanly on any document.',
        },
        {
          icon: 'sliders',
          title: 'One Threshold control',
          body: 'A single slider decides which marks count as ink. Raise it to rescue faint pen lines or lower it to drop shadows and paper tint.',
        },
        {
          icon: 'signature',
          title: 'Ready to reuse anywhere',
          body: 'Each run returns a transparent PNG that layers over contracts and letters without a white box around the strokes.',
        },
      ],
      faqsHeading: 'Signature Extractor questions',
      faqs: [
        {
          question: 'What kind of photo works best?',
          answer:
            'Sign with dark ink on plain unlined paper and photograph it straight on in even light. Ruled lines and shadows also darken, so they may survive as faint marks.',
        },
        {
          question: 'What does raising Threshold do?',
          answer:
            'A higher setting treats lighter marks as ink, which rescues faint strokes but can also keep paper tint. A lower setting keeps only the darkest lines for a cleaner result.',
        },
        {
          question: 'Why does my signature look thin or broken?',
          answer:
            'Light or fine pen strokes sit close to the paper tone and may fade at the starting setting. Raise Threshold a little and run again until the strokes look whole.',
        },
        {
          question: 'Can I use the result on a colored document?',
          answer:
            'Yes. The pale background becomes transparency, so the document underneath shows through around your strokes. Very dark strokes export as solid black and stay readable on light backgrounds.',
        },
      ],
      relatedSlugs: ['remove-white-background', 'green-screen-remover', 'photo-to-sketch'],
    },
  },
};

export default editorial;
