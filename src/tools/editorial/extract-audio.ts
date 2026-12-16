import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Extract Audio — Pull Soundtrack From Video',
      description: 'Save the audio track from a browser-playable video as WebM or M4A in real time up to 120 seconds, or convert audio files under 50 MB to WAV.',
    },
    marketing: {
      subtitle: 'Pull the soundtrack out of a playable video file or convert an audio file to WAV directly on your device.',
      howToHeading: 'Extract sound from a video or audio file',
      howToSteps: [
        'Click Choose file or drop a video (MP4, WebM, MOV, MKV) or audio file into the drop zone.',
        'Select Extract Audio — there are no trim, fade, or format options to configure.',
        'Wait for audio decoding or 1× video playback to finish, then download the exported audio file.',
      ],
      features: [
        {
          icon: 'download',
          title: 'Two automatic extraction paths',
          body: 'Decodes audio-typed files straight to 16-bit WAV, while video files capture their audio track during playback.',
        },
        {
          icon: 'info',
          title: 'Checks for silent video tracks',
          body: 'Detects when a video carries no accessible audio track in your browser and stops cleanly without an empty download.',
        },
        {
          icon: 'eye',
          title: 'Inline playback before saving',
          body: 'Plays the extracted WAV, WebM, or M4A soundtrack right in the output panel so you can verify it first.',
        },
      ],
      faqsHeading: 'Extract Audio questions',
      faqs: [
        {
          question: 'Why did a video export as .webm or .m4a instead of .wav?',
          answer: 'Only files declared as audio/* decode directly to 16-bit WAV (up to 50 MB). Video files capture their live audio stream through MediaRecorder, saving -audio.webm in Chromium/Firefox or -audio.m4a in Safari.',
        },
        {
          question: 'Why does video extraction stop at 120 seconds or fail on some videos?',
          answer: 'Video audio capture plays from 0 s in real time up to a 120-second ceiling. Silent videos or browsers whose MediaRecorder rejects the captured video audio codec stop with an error instead of writing silence.',
        },
        {
          question: 'How can I trim, fade, or convert the extracted track to WAV?',
          answer: 'Run the downloaded -audio.webm or -audio.m4a file through Audio to WAV Converter for 16-bit WAV, Audio Trimmer to cut sections, or Audio Fade to smooth ends.',
        },
      ],
      relatedSlugs: ['audio-converter', 'mute-video', 'audio-trim'],
    },
  },
};

export default editorial;
