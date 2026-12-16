import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Video Compress — Shrink Resolution & Bitrate',
      description: 'Reduce video file size on your device by choosing a target width and low, medium, or high bitrate preset during real-time browser re-recording.',
    },
    marketing: {
      subtitle: 'Shrink a video clip by scaling its width proportionally and re-encoding at a low, medium, or high bitrate.',
      howToHeading: 'Compress a video clip in real time',
      howToSteps: [
        'Click Choose file or drop an MP4, WebM, MOV, or MKV clip into the workspace.',
        'Set target Width in pixels (default 854) and pick Quality: low, medium, or high.',
        'Select Video Compress, keep this tab visible while the clip plays, then download the compressed file.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Three fixed bitrate targets',
          body: 'Encodes at roughly 0.6 Mbps for low, 1.5 Mbps for medium, or 5.0 Mbps for high while keeping audio.',
        },
        {
          icon: 'sliders',
          title: 'Proportional width scaling',
          body: 'Scales height automatically from your target width (16 to 3,840 px) and rounds dimensions to even pixels.',
        },
        {
          icon: 'info',
          title: 'Outputs WebM or MP4',
          body: 'Saves a -compress.webm file in Chromium and Firefox, or .mp4 where the browser encoder selects MP4 first.',
        },
      ],
      faqsHeading: 'Video Compress questions',
      faqs: [
        {
          question: 'Why can the high quality preset make an already small video larger?',
          answer: 'The high preset targets 5.0 Mbps, medium targets 1.5 Mbps, and low targets 0.6 Mbps. If your original clip was already encoded below 1.5 Mbps, choose low or a smaller Width so the output actually shrinks.',
        },
        {
          question: 'Why must I keep the browser tab visible while compressing?',
          answer: 'Compression captures a live 30 fps canvas while playing the video at 1× speed. Background tabs throttle frame timers, and each run stops after 120 seconds of playback.',
        },
        {
          question: 'What if my video is longer than two minutes?',
          answer: 'Real-time capture caps at 120 seconds per run. Trim the video into shorter clips first or speed it up before compressing if you need the full footage.',
        },
      ],
      relatedSlugs: ['video-trim', 'video-resize', 'video-converter'],
    },
  },
};

export default editorial;
