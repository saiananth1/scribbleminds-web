import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Optimize SVG Markup or Make a Data URI',
      description: 'Paste icon markup to trim comments and extra spacing, wrap it as a ready CSS background, or list the shapes inside before reuse.',
    },
    marketing: {
      subtitle: 'Paste exported icon markup to slim it down, turn it into a stylesheet-ready background, or see which shapes it holds.',
      howToHeading: 'Tidy, encode, or inspect pasted markup',
      howToSteps: [
        'Paste exported artwork into Input text.',
        'Set Mode to optimize, data-uri, or inspect depending on the job.',
        'Select SVG Viewer, read the summary line, then copy the result or keep the download.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Lighter markup without redraws',
          body: 'Removes comments and loose spacing between tags, then reports the shorter result with a ready download.',
        },
        {
          icon: 'convert',
          title: 'A background rule you can paste',
          body: 'Builds URL-encoded and base64 forms of the markup inside a small stylesheet block for icons.',
        },
        {
          icon: 'eye',
          title: 'A quick census of the shapes',
          body: 'Lists how many paths, circles, rectangles, groups, and text nodes the markup holds, plus its stored size line.',
        },
      ],
      faqsHeading: 'SVG Viewer questions',
      faqs: [
        {
          question: 'What does the optimize mode change?',
          answer: 'It drops comments and collapses loose spacing between tags, leaving shapes and attributes untouched. The summary line shows the before and after lengths so the saving is visible.',
        },
        {
          question: 'When should I pick data-uri instead of optimize?',
          answer: 'Pick data-uri when the icon will live inside a stylesheet rather than as its own file. The output wraps both encoded forms in a small rule block you can paste directly.',
        },
        {
          question: 'What does the inspect mode tell me?',
          answer: 'It counts shape elements such as paths, circles, rectangles, groups, and text nodes in the pasted markup. It also notes the declared viewBox entry and whether sizing attributes are present.',
        },
        {
          question: 'Why did nothing happen after I ran it?',
          answer: 'The tool needs pasted markup before it can work, so an empty box produces a reminder instead of output. Paste the artwork and run it again.',
        },
      ],
      relatedSlugs: ['svg-inspector', 'css-button-generator', 'css-noise-generator'],
    },
  },
};

export default editorial;
