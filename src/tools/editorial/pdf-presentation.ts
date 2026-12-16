import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Present a PDF Fullscreen Slide by Slide',
      description:
        'Turn any PDF into a fullscreen slideshow in your browser. Move with arrow keys or on-screen buttons and track progress in the slide counter.',
    },
    marketing: {
      subtitle:
        'Show a PDF one slide at a time on any screen, using fullscreen and the keyboard to walk through the pages.',
      howToHeading: 'Present your PDF slide by slide',
      howToSteps: [
        'Choose a PDF with Choose PDF. Files hold up to 500 pages, and the first slide appears with a slide counter.',
        'Select Present Fullscreen, then move with the Right and Left arrow keys or the Previous and Next buttons.',
        'Press Escape to leave fullscreen and return to the page.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'A clean slide view',
          body: 'Each page fills the stage alone with a live counter, so the audience follows one idea at a time.',
        },
        {
          icon: 'arrow',
          title: 'Keyboard-first navigation',
          body: 'Step with arrows or Page keys, jump with Home and End, and exit with Escape.',
        },
        {
          icon: 'layers',
          title: 'Long decks stay in order',
          body: 'Move forward and back without losing your place. The counter always shows the current slide.',
        },
      ],
      faqsHeading: 'PDF Presentation',
      faqs: [
        {
          question: 'Which keys move between slides?',
          answer:
            'Right arrow, Page Down, and Space go forward. Left arrow and Page Up go back. Home jumps to the first slide and End to the last.',
        },
        {
          question: 'What if fullscreen will not start?',
          answer:
            'Fullscreen depends on the browser, so some windows refuse it. Keep presenting in the page and use the Previous and Next buttons instead.',
        },
        {
          question: 'Does presenting change my PDF?',
          answer:
            'No. The tool only displays pages on your device. There is nothing to save and the file stays as it was.',
        },
        {
          question: 'Why is the Previous button greyed out?',
          answer:
            'It stays disabled on the first slide, and Next stays disabled on the last one. The counter confirms where you are.',
        },
      ],
      relatedSlugs: ['merge-pdf', 'extract-pdf-pages', 'compress-pdf'],
    },
  },
};

export default editorial;
