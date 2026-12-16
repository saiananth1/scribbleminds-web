import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Make Dots, Grids & Waves Pattern PNGs',
      description: 'Create tiling-ready dots, grids, stripes, waves, and checks with custom colors and spacing, then download a crisp PNG for banners and slides.',
    },
    marketing: {
      subtitle: 'Build seamless dots, grids, stripes, waves, and checks in brand colors for banners, slides, and page backgrounds.',
      howToHeading: 'Build a seamless pattern image',
      howToSteps: [
        'Choose a motif under Pattern — Dots is selected at first — then set Color and Background color to the brand pair.',
        'Tune density with Scale and set the finished size with Width and Height.',
        'Select Pattern Generator and download the PNG from the result card.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Five coded motifs',
          body: 'Dots, grid lines, diagonal stripes, waves, and checks each tile evenly across the sheet with no seams to patch.',
        },
        {
          icon: 'sliders',
          title: 'Spacing control that reshapes motifs',
          body: 'One Scale control widens gaps and thickens marks together, so airy and dense versions stay balanced.',
        },
        {
          icon: 'pen',
          title: 'Brand-color pairs on demand',
          body: 'Set any motif color over any backdrop color, from quiet tone-on-tone to bold contrast for headers.',
        },
      ],
      faqsHeading: 'Pattern Generator questions',
      faqs: [
        {
          question: 'What does Scale actually change?',
          answer: 'Scale sets how far apart motifs sit and how heavy each mark looks. A low setting gives a tight field of small marks. A high setting gives an open field of bold marks.',
        },
        {
          question: 'Which motif suits text placed on top?',
          answer: 'Dots and Grid leave calm gaps that keep headings readable. Stripes and Waves carry more movement, so reserve them for borders or empty areas. Checks fill the most ink, so pair them with a soft color pair.',
        },
        {
          question: 'What file do I get back?',
          answer: 'Each run renders one PNG image at the requested Width and Height. The pattern fills the whole sheet edge to edge. Download the file from the result card.',
        },
        {
          question: 'Can I recreate the same design later?',
          answer: 'Yes. Note the motif name plus the two colors and the Scale choice. Entering the same combination again renders the same layout.',
        },
      ],
      relatedSlugs: ['background-generator', 'mesh-gradient-generator', 'css-pattern-generator'],
    },
  },
};

export default editorial;
