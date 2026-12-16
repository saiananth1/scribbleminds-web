import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Audio to WAV Converter — 16-Bit PCM Export',
      description: 'Decode MP3, M4A, Ogg, FLAC, or WebM files on your device and export uncompressed 16-bit PCM WAV with original channels and Hz rate.',
    },
    marketing: {
      subtitle: 'Turn a browser-playable audio or video file into an uncompressed 16-bit WAV download without changing channels or Hz rate.',
      howToHeading: 'Convert audio or video to WAV',
      howToSteps: [
        'Select Choose file or drop a playable track into Choose audio or video file (up to 50 MB).',
        'Click Convert to WAV to decode the track and write a 16-bit PCM WAV header.',
        'Play the preview and download the .wav file named after your source clip.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Keeps channels and decoded Hz rate',
          body: 'Writes mono as mono and stereo as stereo at the browser’s decoded Hz rate instead of forcing a downmix or rate change.',
        },
        {
          icon: 'file-text',
          title: 'Reads video containers too',
          body: 'Accepts browser-playable video files alongside audio tracks, decoding their soundtrack directly into a standard 16-bit PCM WAV file.',
        },
        {
          icon: 'info',
          title: 'Guards the 100 MB WAV ceiling',
          body: 'Checks the uncompressed output byte size before encoding so oversized recordings fail clearly instead of exhausting browser tab memory.',
        },
      ],
      faqsHeading: 'Audio to WAV Converter questions',
      faqs: [
        {
          question: 'Why is the exported WAV file much larger than my MP3 or M4A?',
          answer: 'Uncompressed 16-bit PCM stores every audio frame without perceptual compression. At 44,100 Hz in stereo, one minute takes about 10.6 MB, and exports stop at the 100 MB WAV ceiling.',
        },
        {
          question: 'Can I choose 24-bit WAV or change the output Hz rate?',
          answer: 'No. This converter always encodes 16-bit PCM WAV using the channel count and Hz rate returned by your browser’s Web Audio decoder.',
        },
        {
          question: 'What happens if my browser cannot decode the input codec?',
          answer: 'Conversion stops with “Could not decode audio in this browser.” Audio codecs inside some MKV, MOV, or niche files depend on your OS and browser support.',
        },
      ],
      relatedSlugs: ['extract-audio', 'audio-trim', 'stereo-to-mono'],
    },
  },
};

export default editorial;
