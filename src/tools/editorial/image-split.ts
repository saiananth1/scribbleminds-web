import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Split Image into Grid Tiles — ZIP Download',
      description: 'Slice a panorama or carousel photo into even rows and columns. Pick the grid shape and download every PNG tile together in one ZIP.',
    },
    marketing: {
      subtitle: 'Turn one wide photo into even tiles for carousels and puzzles, then grab every piece together.',
      howToHeading: 'Split a photo into a grid',
      howToSteps: [
        'Add your picture with Choose image.',
        'Set Rows and Columns to shape the grid.',
        'Select Split into ZIP and download the archive from the result card.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Even slices across the grid',
          body: 'Each row and column takes an equal share of the photo, so swipe cards and puzzle pieces line up cleanly.',
        },
        {
          icon: 'scissors',
          title: 'Every tile in a single archive',
          body: 'The full set downloads together in one ZIP. The opening tile also appears as a preview for a quick check.',
        },
      ],
      faqsHeading: 'Split Image questions',
      faqs: [
        {
          question: 'How many tiles will I get?',
          answer: 'The grid decides the count. Two rows with two columns produce four tiles. Each cell becomes one tile.',
        },
        {
          question: 'How large a grid can I choose?',
          answer: 'Each control tops out at six.',
        },
        {
          question: 'What format are the tiles?',
          answer: 'Every tile saves as a PNG inside the ZIP. The opening tile also appears as a preview for a quick check.',
        },
        {
          question: 'What happens when the photo does not split evenly?',
          answer: 'Each tile takes an equal share and any leftover sliver that cannot fill a full tile is left out.',
        },
      ],
      relatedSlugs: ['crop-image', 'image-combine', 'image-border'],
    },
  },
};

export default editorial;
