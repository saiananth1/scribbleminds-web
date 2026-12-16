import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Rotate Video 90° or 180° — Fix Sideways Clips',
      description: 'Turn a sideways MP4, WebM, MOV, or MKV a quarter or half turn and keep its sound, saving an upright copy right in your browser.',
    },
    marketing: {
      subtitle: 'Turn a sideways clip a quarter or half turn and save an upright copy that keeps the original sound.',
      howToHeading: 'Turn a sideways clip upright',
      howToSteps: [
        'Choose a video under Choose file(s) — MP4, WebM, MOV, or MKV your browser can play.',
        'Set Degrees to 90 for a sideways clip, 270 to turn the other way, or 180 for an upside-down shot.',
        'Select Video Rotate, keep the tab visible while it plays through, then download the upright copy.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Quarter and half turns',
          body: 'Set 90 to stand a sideways clip up, 270 to lean it the other way, or 180 to correct an upside-down shot.',
        },
        {
          icon: 'crop',
          title: 'Full frame kept intact',
          body: 'Quarter turns swap the frame between upright and sideways so the whole picture fits with nothing cut away.',
        },
        {
          icon: 'zap',
          title: 'Sound stays aligned',
          body: 'Picture and sound capture together while the clip plays once in the tab, so speech and music stay in step.',
        },
      ],
      faqsHeading: 'Video Rotate questions',
      faqs: [
        {
          question: 'What happens if I enter a Degrees value outside 90, 180, or 270?',
          answer: 'The tool rounds your entry and only keeps quarter or half turns, falling back to a quarter turn for anything else. Enter 90, 180, or 270 directly for a predictable result.',
        },
        {
          question: 'How long does rotating a clip take?',
          answer: 'About as long as the clip itself, up to 120 seconds per run, because the tool plays the video once in your tab to capture the turn. Keep the tab visible until the download appears.',
        },
        {
          question: 'Will the upright copy stay in my original format?',
          answer: 'Rotation saves a fresh recording rather than editing the original bytes, so the download arrives as WebM even when the source was MOV or MP4. Picture and sound carry over apart from the turn.',
        },
        {
          question: 'Can this tool mirror a selfie video?',
          answer: 'No. It only turns the frame by quarter or half turns, so a mirrored selfie stays mirrored after rotation. Use it for orientation only.',
        },
      ],
      relatedSlugs: ['video-trim', 'video-crop', 'video-converter'],
    },
  },
};

export default editorial;
