import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Read QR Codes from Photos or Camera',
      description:
        'Decode a QR code from a saved picture or a live camera scan, read the link or message in Decoded text, then copy it with one click.',
    },
    marketing: {
      subtitle:
        'Point your camera at a code or decode a saved picture, then read and copy the hidden link or message.',
      howToHeading: 'Read a QR code in seconds',
      howToSteps: [
        'Choose Decode QR image and pick a saved picture, or select Start Camera Scan and allow camera access.',
        'Hold the code inside the video frame, or wait for the picture decode to fill Decoded text.',
        'Read the Decoded text, then select Copy Result to reuse the link or message.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Two ways to read a code',
          body: 'Decode a saved picture or scan live with the camera. A successful camera read stops the preview by itself.',
        },
        {
          icon: 'search',
          title: 'Result stays readable first',
          body: 'Decoded text shows the full link or message before you copy it, so you can check where it leads.',
        },
        {
          icon: 'info',
          title: 'Clear outcome for unreadable codes',
          body: 'A picture with no readable code reports that nothing was found, so you can retry with a sharper capture.',
        },
      ],
      faqsHeading: 'QR Scanner questions',
      faqs: [
        {
          question: 'What should I do when a picture decode finds nothing?',
          answer:
            'Use a sharper straight-on capture with the whole code visible in good light. Glare, blur, and cropped corners are the usual reasons a picture will not read.',
        },
        {
          question: 'What happens after a camera scan succeeds?',
          answer:
            'The preview stops by itself and the decoded value fills Decoded text with a short status line. Select Start Camera Scan again when you need to read another code.',
        },
        {
          question: 'Can I check a link before opening it?',
          answer:
            'Yes. Decoded text shows the full address before you act on it, so read it first and only open it when you trust the destination.',
        },
        {
          question: 'Which browsers can run the scanner?',
          answer:
            'The scanner needs a browser with built-in QR reading support. Others show a message that reading is unavailable on this browser.',
        },
      ],
      relatedSlugs: ['qr-generator', 'wifi-qr', 'vcard-qr'],
    },
  },
};

export default editorial;
