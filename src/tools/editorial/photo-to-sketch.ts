import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Turn a Photo into a Pencil Sketch PNG',
      description: 'Upload a portrait or pet photo and receive a pencil-style sketch with soft shading. No settings to learn — one photo in, one drawing ready to print.',
    },
    marketing: {
      subtitle: 'Turn a favorite photo into a soft pencil-style sketch you can print, frame, or share as a gift.',
      howToHeading: 'Turn a photo into a sketch',
      howToSteps: [
        'Choose a photo under Choose file(s) to load it into the sketch workspace.',
        'Confirm the preview shows the right picture. This tool has no settings, so there is nothing else to adjust.',
        'Select Photo To Sketch and download the pencil-style drawing when it appears.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Soft pencil-style shading',
          body: 'Faces, pets, and street scenes come out with gentle gray tones and clear outlines that read like a hand-drawn study.',
        },
        {
          icon: 'image',
          title: 'One photo in, one drawing out',
          body: 'The tool renders a single picture per run and keeps its overall shape, so portraits stay recognisable in the sketch.',
        },
        {
          icon: 'wand',
          title: 'No settings to learn',
          body: 'There is nothing to tune before running, which keeps the workflow short when a gift or card needs a sketch fast.',
        },
      ],
      faqsHeading: 'Photo To Sketch questions',
      faqs: [
        {
          question: 'Will my sketch stay in color?',
          answer: 'No. Every run returns a grayscale drawing, so colors become soft gray shading with darker lines where edges were strong. Bright photos keep faces and shapes easiest to recognise.',
        },
        {
          question: 'What kind of photo gives the cleanest sketch?',
          answer: 'Clear, well-lit subjects with plain backdrops sketch best. Dark or cluttered shots turn shadows into broad shading with less line detail.',
        },
        {
          question: 'Can I sketch several photos at once?',
          answer: 'The tool renders one photo per run. Load the next photo and select Photo To Sketch again for each additional drawing.',
        },
      ],
      relatedSlugs: ['edge-detection', 'emboss-image', 'image-effects'],
    },
  },
};

export default editorial;
