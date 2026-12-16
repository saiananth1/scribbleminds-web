import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Combine Icons Into One Sprite Sheet PNG',
      description:
        'Pack icons or animation frames into one PNG sheet with matching CSS classes and a JSON frame map. Set the column count to shape the grid.',
    },
    marketing: {
      subtitle:
        'Turn scattered icons or frames into one tidy sheet with CSS classes and a frame map, ready for a site or game.',
      howToHeading: 'Pack icons into a sprite sheet',
      howToSteps: [
        'Choose two or more icons or frames under Choose file(s), listed in the order they should appear on the sheet.',
        'Set Columns to shape the grid, leaving it at 0 for a single tall column of frames.',
        'Select Sprite Sheet Generator, then download the combined PNG and copy the CSS from the result.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'One sheet from many pictures',
          body: 'Uploads share a grid sized to the largest picture, so smaller icons keep their size with breathing room around them.',
        },
        {
          icon: 'file-text',
          title: 'CSS classes in upload order',
          body: 'Each frame gets a named class in the order you added the files, ready to paste into a stylesheet.',
        },
        {
          icon: 'layers',
          title: 'JSON map of every frame',
          body: 'A frame list records each picture and its place on the sheet, so scripts can slice frames without guesswork.',
        },
      ],
      faqsHeading: 'Sprite Sheet Generator questions',
      faqs: [
        {
          question: 'What happens if I leave Columns at 0?',
          answer:
            'The sheet packs every picture into one column. Raise Columns when you want the icons spread across a row instead.',
        },
        {
          question: 'Do my pictures need to match in size?',
          answer:
            'No. Every cell matches the largest upload, and smaller pictures keep their own size with empty space around them.',
        },
        {
          question: 'How do I use the CSS output?',
          answer:
            'Each class points at one frame in upload order. Add the matching class to an element and the sheet shows that icon.',
        },
        {
          question: 'What does the JSON output describe?',
          answer:
            'It lists every frame in upload order with its place on the sheet. Game code can read it to slice frames without manual measuring.',
        },
      ],
      relatedSlugs: ['contact-sheet', 'gif-frames', 'app-icon-generator'],
    },
  },
};

export default editorial;
