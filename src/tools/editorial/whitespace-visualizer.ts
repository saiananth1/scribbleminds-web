import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'See Hidden Spaces, Tabs and Line Breaks',
      description: 'Paste indented code or copied text to reveal every space, tab, and line break as visible marks. Read the marked copy and spot mixed indentation.',
    },
    marketing: {
      subtitle: 'Paste text with confusing spacing and see every space, tab, and line break drawn as a visible mark.',
      howToHeading: 'Reveal hidden spacing in pasted text',
      howToSteps: [
        'Paste the suspicious text into Input text, including the lines where indentation looks wrong.',
        'Select Whitespace Visualizer to redraw the paste with visible marks.',
        'Read the marked copy and compare space and tab runs where lines misalign, then copy the result.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Every gap drawn as a mark',
          body: 'Spaces become open boxes, tabs become arrows, and each line break gains an end marker while letters stay untouched.',
        },
        {
          icon: 'text',
          title: 'Mixed indentation stands out',
          body: 'Tab-indented lines and space-indented lines look different at once, so a stray indent inside pasted code is easy to find.',
        },
      ],
      faqsHeading: 'Whitespace Visualizer questions',
      faqs: [
        {
          question: 'What do the marks mean?',
          answer: 'An open box stands for one space, an arrow stands for one tab, and a return marker sits where each line ends. Letters and digits never change, so the text stays readable around the marks.',
        },
        {
          question: 'Why do two lines look aligned but show different marks?',
          answer: 'Tabs and spaces can share the same width on screen while meaning different things to editors. The marked copy shows which lines use arrows and which use boxes, so you can make them consistent.',
        },
        {
          question: 'Does the tool change my text?',
          answer: 'No. It returns a marked copy for reading while your paste stays as typed. Copy the marked version for discussion, and keep editing the original.',
        },
        {
          question: 'What happens to blank lines?',
          answer: 'Empty lines pass through with only their end markers, so gaps in the paste stay visible. A line holding spaces shows boxes before its end marker instead of looking empty.',
        },
      ],
      relatedSlugs: ['unicode-inspector', 'trim-whitespace', 'remove-extra-spaces'],
    },
  },
};

export default editorial;
