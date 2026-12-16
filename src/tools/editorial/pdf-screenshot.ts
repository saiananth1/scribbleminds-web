import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Clip Part of a PDF Page as a PNG',
      description:
        'Turn any page of a PDF into a crisp PNG. Pick the page, tune sharpness with Scale, and frame the part you need for slides or messages.',
    },
    marketing: {
      subtitle:
        'Grab any part of a PDF page as a sharp PNG for slides, messages, and reports, with nothing to install.',
      howToHeading: 'Clip a page region as a PNG',
      howToSteps: [
        'Choose a PDF of up to 100 pages with Choose file(s).',
        'Set Page and Scale, then frame the shot with Offset X, Offset Y, Width, and Height.',
        'Select PDF Screenshot, then download the PNG.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Frame just the part you need',
          body: 'Offset X, Offset Y, Width, and Height isolate one chart or figure, so the PNG holds only what your reader should see.',
        },
        {
          icon: 'eye',
          title: 'Crisp lines for small text',
          body: 'Scale sharpens fine print and thin rules before export, so labels stay legible when the image lands in a slide.',
        },
        {
          icon: 'sliders',
          title: 'Any page, one download',
          body: 'Page picks which sheet to capture, and each run returns a single PNG of just the framed area.',
        },
      ],
      faqsHeading: 'PDF Screenshot questions',
      faqs: [
        {
          question: 'What happens if I enter a page past the end of the document?',
          answer:
            'The tool captures the last page instead. The result names the page it used, so confirm it matches your intent before sharing.',
        },
        {
          question: 'What if my framed region runs past the edge of the page?',
          answer:
            'The region is trimmed to fit inside the page. Adjust the framing boxes so the whole area you want sits inside the sheet.',
        },
        {
          question: 'What does Scale change?',
          answer:
            'Scale runs from 0.5 to 4 and starts at 2. Raise it for fine print, or lower it when you want a lighter file for quick sharing.',
        },
        {
          question: 'Can I still select or search the text in the PNG?',
          answer:
            'No. The PNG is a picture of the page, so its words cannot be selected or searched. Keep the source PDF whenever you need its text.',
        },
      ],
      relatedSlugs: ['pdf-to-png', 'pdf-to-jpg', 'pdf-to-webp'],
    },
  },
};

export default editorial;
