import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add Photo Vignette — Darken Corners Softly',
      description:
        'Give portraits and still-life photos a studio finish with a smooth radial vignette. Tune the darkening strength and download a PNG.',
    },
    marketing: {
      subtitle:
        'Add a soft dark frame around any photo to pull attention toward the middle, then download the finished PNG.',
      howToHeading: 'Darken the corners of a photo',
      howToSteps: [
        'Select a photo using Choose photo.',
        'Set Vignette strength low for a gentle edge or higher for deep corners.',
        'Select Apply Vignette, then download the vignetted PNG.',
      ],
      features: [
        {
          icon: 'wand',
          title: 'Middle stays clear, corners fade',
          body: 'Darkening starts partway out and deepens toward the corners, so faces and subjects in the middle keep their original brightness.',
        },
        {
          icon: 'sliders',
          title: 'One strength control',
          body: 'A single Vignette strength setting moves the look from a faint edge to a bold frame without touching color or sharpness.',
        },
        {
          icon: 'image',
          title: 'Full-size PNG output',
          body: 'The finished picture keeps its original size and arrives as a PNG ready to share or print.',
        },
      ],
      faqsHeading: 'Photo Vignette questions',
      faqs: [
        {
          question: 'Will the middle of my photo get darker too?',
          answer:
            'Barely. The darkening is transparent in the middle and grows toward the corners, so the subject at the center keeps its brightness while the edges fade.',
        },
        {
          question: 'Does the vignette change colors or sharpness?',
          answer:
            'No. Only a soft dark overlay is added. Hues, detail, and photo size stay exactly as they were.',
        },
        {
          question: 'What file do I get back?',
          answer:
            'A PNG version of your photo with the vignette baked in, ready to download. The original file on your device is never altered.',
        },
        {
          question: 'Which photos suit a vignette best?',
          answer:
            'Portraits and single-subject shots gain the most, since the darkened corners guide the eye inward. Busy edge-to-edge scenes can feel cramped, so keep the strength low there.',
        },
      ],
      relatedSlugs: ['sepia-filter', 'grayscale-image', 'blur-image'],
    },
  },
};

export default editorial;
