import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Mute Video — Remove Audio Track From Video',
      description: 'Create a silent copy of any MP4, WebM, MOV, or MKV clip on your device by re-recording only the video stream without an audio track.',
    },
    marketing: {
      subtitle: 'Strip the soundtrack completely by re-recording your video frames at 1× speed with no audio track attached.',
      howToHeading: 'Remove sound from a video',
      howToSteps: [
        'Click Choose file or drop an MP4, WebM, MOV, or MKV clip into the drop zone.',
        'Select Mute Video and leave the tab visible while the video plays at 1× speed.',
        'Preview the silent output in the player and download the -mute-video file.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Strips the audio track completely',
          body: 'Records only the 30 fps canvas video stream so the file contains zero audio tracks rather than muted audio.',
        },
        {
          icon: 'eye',
          title: 'Keeps source pixel dimensions',
          body: 'Preserves your video’s width and height (rounded to even integers) at roughly 2.5 Mbps without resizing or cropping.',
        },
        {
          icon: 'info',
          title: 'Single-step silent copy',
          body: 'Needs no sliders or codec choices and confirms removal in the status line before saving -mute-video.webm or .mp4.',
        },
      ],
      faqsHeading: 'Mute Video questions',
      faqs: [
        {
          question: 'Does Mute Video keep a silent audio track or delete the audio stream completely?',
          answer: 'It deletes the audio stream completely. Only the canvas video stream is passed to MediaRecorder, so inspecting the output shows no audio track at all.',
        },
        {
          question: 'How long does muting take, and what is the maximum clip length?',
          answer: 'Muting re-records at 1× playback speed, so a 40-second clip takes roughly 40 seconds. Each run caps at 120 seconds; trim longer videos first before muting.',
        },
        {
          question: 'Can I save the removed audio before muting the video?',
          answer: 'Mute Video discards the audio without saving it. Run the original video through Extract Audio first if you want a separate copy of the soundtrack.',
        },
      ],
      relatedSlugs: ['extract-audio', 'video-trim', 'video-compress'],
    },
  },
};

export default editorial;
