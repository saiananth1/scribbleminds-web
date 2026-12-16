import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Meme Generator — Top and Bottom Captions',
      description:
        'Turn any photo into a classic meme with bold top and bottom captions. Each line auto-fits the width and downloads as a PNG.',
    },
    marketing: {
      subtitle:
        'Upload a photo, write Top and Bottom captions, and download a classic bold-caption meme as a PNG.',
      howToHeading: 'Make a meme from a photo',
      howToSteps: [
        'Choose a Base image to load the photo into the meme workspace.',
        'Type the joke under Top caption and Bottom caption, leaving either box empty for a single line.',
        'Select Generate Meme and download the captioned PNG.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Classic bold caption look',
          body: 'White uppercase lettering with a dark outline sits inside the photo, so jokes stay readable over busy backgrounds.',
        },
        {
          icon: 'text',
          title: 'Top line, bottom line, or both',
          body: 'Leave either caption box empty to run a single line, or fill both for the classic setup and punchline.',
        },
        {
          icon: 'image',
          title: 'Photo comes through untouched',
          body: 'Captions draw over the picture without resizing or cropping it, and the result downloads as a PNG.',
        },
      ],
      faqsHeading: 'Meme Generator questions',
      faqs: [
        {
          question: 'How long can each caption be?',
          answer:
            'Each caption accepts 80 characters, and long lines shrink to fit the photo width instead of spilling past the edges.',
        },
        {
          question: 'Can I use only a top line or only a bottom line?',
          answer:
            'Yes. Leave either box empty and only the filled line draws, so a single punchline works on its own.',
        },
        {
          question: 'Why does my caption come out in capitals?',
          answer:
            'The tool uppercases both lines for the classic meme look, so anything you type renders in bold capitals.',
        },
        {
          question: 'Does the meme keep my original photo?',
          answer:
            'Yes. The captions draw over the picture itself and the file downloads as a PNG with nothing cropped or stretched.',
        },
      ],
      relatedSlugs: ['add-text-to-image', 'add-caption', 'watermark-image'],
    },
  },
};

export default editorial;
