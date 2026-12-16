import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Video Converter — Export Clips to WebM or MP4',
      description: 'Re-encode browser-playable MP4, WebM, MOV, or MKV clips to WebM or MP4 on your device in real time up to 120 seconds while keeping audio.',
    },
    marketing: {
      subtitle: 'Convert a playable video file to WebM or MP4 at its original resolution using your browser’s built-in media recorder.',
      howToHeading: 'Convert a video to WebM or MP4',
      howToSteps: [
        'Choose an MP4, WebM, MOV, or MKV video with Choose file.',
        'Select Format: webm (VP9/VP8 + Opus) or mp4, depending on what your browser encodes.',
        'Press Video Converter, keep the tab open during 1× playback, and download the -converter file.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Preserves full canvas dimensions',
          body: 'Keeps the input video’s width and height (even-rounded) at roughly 2.5 Mbps without cropping or scaling down.',
        },
        {
          icon: 'sliders',
          title: 'WebM or MP4 target choice',
          body: 'Tries VP9 or VP8 Opus for WebM or native MP4 recording when supported by your browser’s MediaRecorder.',
        },
        {
          icon: 'info',
          title: 'Carries audio when accessible',
          body: 'Captures the video’s audio track alongside the 30 fps canvas stream while playing through the clip.',
        },
      ],
      faqsHeading: 'Video Converter questions',
      faqs: [
        {
          question: 'Does choosing MP4 always encode an H.264 MP4 stream?',
          answer: 'Only when your browser’s MediaRecorder supports video/mp4. If it does not, the converter falls back to recording a WebM stream instead, so check playback in your target app or inspect the file in Media Info.',
        },
        {
          question: 'Why did my MOV or MKV file fail to convert?',
          answer: 'Your browser must be able to decode the video and audio codecs inside the container before recording starts. Files using HEVC or AC-3 audio may fail in browsers lacking those decoders.',
        },
        {
          question: 'Is conversion faster than real time?',
          answer: 'No. It plays the video at 1× speed and records the canvas in real time up to 120 seconds per run. Keep the tab active so frames are not dropped.',
        },
      ],
      relatedSlugs: ['video-compress', 'extract-audio', 'video-trim'],
    },
  },
};

export default editorial;
