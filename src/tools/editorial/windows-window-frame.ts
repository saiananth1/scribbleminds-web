import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Frame Screenshots in a Windows Title Bar',
      description:
        'Wrap one screenshot in a Windows-style window with an optional centered title. Keeps the original picture untouched and saves a polished PNG for docs.',
    },
    marketing: {
      subtitle:
        'Give any screenshot a tidy Windows-style window with an optional title, ready for guides and reports.',
      howToHeading: 'Frame a screenshot as a Windows window',
      howToSteps: [
        'Add one screenshot through Choose file(s) to reveal the Title field.',
        'Type a short Title such as Billing settings, or leave it blank for a plain bar.',
        'Select Windows Window Frame, then save the framed PNG from the result.',
      ],
      features: [
        {
          icon: 'image',
          title: 'Original screenshot stays intact',
          body: 'The picture sits below the title bar without cropping or color shifts, so text stays readable.',
        },
        {
          icon: 'pen',
          title: 'Optional centered title',
          body: 'Leave Title blank for a plain window, or add a short label that appears centered in the bar.',
        },
        {
          icon: 'eye',
          title: 'Familiar window controls',
          body: 'The bar shows simple minimize, maximize, and close marks on the right for an authentic desktop look.',
        },
      ],
      faqsHeading: 'Windows Window Frame questions',
      faqs: [
        {
          question: 'What does the Title field do?',
          answer:
            'Title adds a short centered label inside the window bar. Leave it empty and the bar renders without text.',
        },
        {
          question: 'Does the tool crop or resize my screenshot?',
          answer:
            'No. The full image is kept as supplied and placed beneath the title bar inside a light rounded surround.',
        },
        {
          question: 'What file do I receive after the run?',
          answer:
            'You receive a PNG image of the framed window with a download link in the result panel. Use it directly in guides, tickets, or reports.',
        },
        {
          question: 'When should I pick the macOS frame or laptop mockup instead?',
          answer:
            'Use macOS Window Frame for Apple-style docs and Laptop Mockup for a hardware scene. Keep this tool for Windows help articles and bug reports.',
        },
      ],
      relatedSlugs: ['macos-window-frame', 'laptop-mockup', 'add-caption'],
    },
  },
};

export default editorial;
