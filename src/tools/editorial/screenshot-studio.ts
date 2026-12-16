import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Capture Screen Shots as PNG Images',
      description:
        'Grab a browser tab, window, or screen as a still PNG. Preview each shot, then download it or copy it for slides and messages.',
    },
    marketing: {
      subtitle:
        'Capture a tab, window, or screen as a still PNG for slides and messages, then save or copy the shot.',
      howToHeading: 'Capture your screen as a PNG',
      howToSteps: [
        'Select Capture Screen, then pick a tab, window, or screen in the browser prompt.',
        'Review the preview, then select Download PNG to save it or Copy Image to paste it elsewhere.',
        'Select Stop Sharing when you finish.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Tab-only captures stay clean',
          body: 'Share one browser tab to keep other windows and alerts out of the shot.',
        },
        {
          icon: 'copy',
          title: 'Save or paste in one pass',
          body: 'Each capture offers Download PNG and Copy Image, so the shot is ready for slides or chat.',
        },
        {
          icon: 'zap',
          title: 'Fresh frame on demand',
          body: 'Select Capture Screen again for another shot without leaving the page, then stop sharing.',
        },
      ],
      faqsHeading: 'Screenshot Studio questions',
      faqs: [
        {
          question: 'What should I share in the browser prompt?',
          answer:
            'Share a single tab when only one page should appear. Share a window or the full screen when the shot must show several apps side by side.',
        },
        {
          question: 'Why do I see a message instead of a picture?',
          answer:
            'No image appears when the prompt is dismissed or permission is denied. Try Capture Screen again and approve sharing for the source you want.',
        },
        {
          question: 'What if pasting the copied image does not work?',
          answer:
            'Some apps and browsers decline image pastes from the clipboard. Use Download PNG instead, then attach or insert the saved file.',
        },
        {
          question: 'Does a capture include sound or motion?',
          answer:
            'No. Each run saves one still PNG of the current view. Record the screen instead when you need to show movement or narration.',
        },
      ],
      relatedSlugs: ['webcam-photo', 'screen-recorder', 'pdf-screenshot'],
    },
  },
};

export default editorial;
