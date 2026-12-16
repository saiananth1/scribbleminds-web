import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Generate Random Hex Colors for Design',
      description: 'Draw fresh batches of random uppercase hex swatches for mockups and palettes. Set Color count, select Generate Colors, then copy the list.',
    },
    marketing: {
      subtitle: 'Set how many swatches you need and draw a fresh batch of random hex colors to spark mockups, themes, and gradient ideas.',
      howToHeading: 'Draw a batch of random colors',
      howToSteps: [
        'Enter how many swatches to draw in Color count, from 1 to 24.',
        'Select Generate Colors to draw a fresh set of uppercase hex codes.',
        'Read the batch summary above the list, then copy the codes into your design tool.',
      ],
      features: [
        {
          icon: 'wand',
          title: 'Fresh batch every run',
          body: 'Each run draws new random codes, so repeat Generate Colors until a swatch sparks an idea worth keeping.',
        },
        {
          icon: 'copy',
          title: 'Uppercase hex list output',
          body: 'Results arrive as one uppercase code per line, ready to paste into design tools and stylesheets.',
        },
        {
          icon: 'grid',
          title: 'Batch sizes for quick exploration',
          body: 'Draw a single surprise swatch or a full set at once to compare options side by side.',
        },
      ],
      faqsHeading: 'Random color questions',
      faqs: [
        {
          question: 'What does each result look like?',
          answer: 'Each line holds one uppercase code starting with #. A summary line above the list names the batch size.',
        },
        {
          question: 'Will I get the same colors twice?',
          answer: 'Almost certainly not. Every run draws fresh random values, so selecting Generate Colors again replaces the list with a new batch.',
        },
        {
          question: 'Can I control the shade or theme?',
          answer: 'No. The tool draws fully random codes with no inputs for hue or lightness. Paste a favorite into Palette Generator when you want a coordinated ramp.',
        },
        {
          question: 'What happens with an empty or out-of-range count?',
          answer: 'Empty input falls back to the starting batch size. Entries past either end snap to the nearest allowed value before the draw.',
        },
      ],
      relatedSlugs: ['random-number', 'color-converter', 'palette-generator'],
    },
  },
};

export default editorial;
