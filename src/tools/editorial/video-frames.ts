import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Save Video Frames as PNG Still Images',
      description: 'Grab evenly spaced stills from a playable MP4, WebM, MOV, or MKV. Set how many frames to save and download each one as a separate PNG.',
    },
    marketing: {
      subtitle: 'Upload a video, choose how many stills to pull, and download each evenly spaced moment as a separate PNG image.',
      howToHeading: 'Pull stills out of a video',
      howToSteps: [
        'Choose a video under Choose file(s) — MP4, WebM, MOV, or MKV your browser can play.',
        'Set Count to the number of stills you want from across the clip.',
        'Select Video Frame Extractor, then download each PNG still from the result list.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Even spacing across the whole clip',
          body: 'Stills spread from near the opening to near the ending, so the set covers the setup, the action, and the finish.',
        },
        {
          icon: 'image',
          title: 'Separate PNG downloads',
          body: 'Every grab saves as its own PNG file named after your source clip, ready to paste into slides or storyboards.',
        },
        {
          icon: 'sliders',
          title: 'From a quick overview to a full set',
          body: 'Count accepts up to 12 stills per run, so ask for a few for an overview or a full set for a denser storyboard.',
        },
      ],
      faqsHeading: 'Video Frame Extractor questions',
      faqs: [
        {
          question: 'What happens if I enter a very large Count?',
          answer: 'The tool rounds your entry and caps it at the maximum, so you still get the full set of stills instead of an error.',
        },
        {
          question: 'Do the stills include the very first and last moments?',
          answer: 'Grabs sit slightly inside the opening and closing moments while spanning nearly the whole clip, which avoids blank edge frames.',
        },
        {
          question: 'Why did my sound-only file produce no stills?',
          answer: 'The tool needs a picture track to grab from, so files without video stop before any downloads appear. Open the file in your browser first to confirm it shows a picture.',
        },
        {
          question: 'Can these stills become an animation?',
          answer: 'This tool saves separate stills only, with no motion carried over. Run the same clip through Video to GIF for a looping animation, or assemble the PNGs in GIF Maker Media.',
        },
      ],
      relatedSlugs: ['video-thumbnails', 'video-inspector', 'video-to-gif'],
    },
  },
};

export default editorial;
