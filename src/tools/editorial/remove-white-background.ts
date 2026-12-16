import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove White Background — Transparent PNG',
      description:
        'Turn white backdrops transparent with an adjustable Tolerance control that also clears enclosed centers. Exports a transparent PNG for new backgrounds.',
    },
    marketing: {
      subtitle:
        'Upload a logo or scan on a white backdrop, tune Tolerance until edges look clean, and download a transparent PNG.',
      howToHeading: 'Turn a white backdrop transparent',
      howToSteps: [
        'Add one image through Choose file(s).',
        'Set Tolerance to widen or narrow the range of near-white tones that turn transparent.',
        'Select Remove White Background and download the transparent PNG.',
      ],
      features: [
        {
          icon: 'spark',
          title: 'Whole-image white clearing',
          body: 'Every near-white tone turns transparent at once, including enclosed centers inside letters and shapes.',
        },
        {
          icon: 'sliders',
          title: 'Tolerance dial for edges',
          body: 'Raise Tolerance to absorb off-white shading around scans, or lower it to protect pale greys inside the artwork.',
        },
        {
          icon: 'eye',
          title: 'Transparent PNG result',
          body: 'The result keeps full color everywhere else and downloads as a PNG with transparency ready to layer.',
        },
      ],
      faqsHeading: 'Remove White Background questions',
      faqs: [
        {
          question: 'Why did pale grey parts of my drawing turn transparent too?',
          answer:
            'The tool clears every near-white tone across the whole image, not just the backdrop. Lower Tolerance and run again so only the brightest tones clear.',
        },
        {
          question: 'Why do faint off-white patches remain around the edges?',
          answer:
            'Shaded or shadowed parts of the backdrop can sit outside the cleared range. Raise Tolerance slightly until the border clears, then check pale areas of the subject.',
        },
        {
          question: 'When should I use Signature Extractor instead?',
          answer:
            'Choose Signature Extractor for handwriting on paper, since it keeps dark ink strokes and drops the sheet. Use this tool for logos and graphics on clean white backdrops.',
        },
      ],
      relatedSlugs: ['signature-extractor', 'green-screen-remover', 'image-convert'],
    },
  },
};

export default editorial;
