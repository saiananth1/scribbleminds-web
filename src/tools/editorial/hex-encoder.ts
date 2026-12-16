import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Text to Hex Encoder — UTF-8 Byte Converter',
      description: 'Turn plain text into space-separated lowercase hex bytes from UTF-8, ready to paste into debuggers, packet tools, and firmware editors.',
    },
    marketing: {
      subtitle: 'Paste plain text to get each UTF-8 byte as lowercase hex, spaced for easy reading and copying.',
      howToHeading: 'Encode text to hex bytes',
      howToSteps: [
        'Paste or type your text into Plain text.',
        'Select Encode Hex to convert each UTF-8 byte to lowercase hex.',
        'Copy the spaced byte sequence with Copy output.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'One byte per pair, spaced out',
          body: 'Each UTF-8 byte appears as two lowercase hex digits with single spaces, so pairs stay easy to scan and compare.',
        },
        {
          icon: 'globe',
          title: 'Accents and emoji encode fully',
          body: 'Characters outside basic ASCII become multi-byte sequences automatically, so nothing is skipped or replaced with placeholders.',
        },
        {
          icon: 'convert',
          title: 'Pairs with the hex decoder',
          body: 'The spaced output pastes straight into Hex to Text Decoder, which reads the same byte layout back into readable text.',
        },
      ],
      faqsHeading: 'Hex Encoder questions',
      faqs: [
        {
          question: 'Why does one letter sometimes become several hex pairs?',
          answer: 'Characters outside basic ASCII need multiple UTF-8 bytes. Each of those bytes gets its own hex pair, so an accented letter or emoji produces a longer sequence than a plain letter.',
        },
        {
          question: 'How do I turn the hex back into text?',
          answer: 'Paste the spaced sequence into Hex to Text Decoder and select Decode Hex. It reads the same byte layout this tool writes.',
        },
        {
          question: 'Do line breaks and spaces appear in the output?',
          answer: 'Yes. Spaces and line breaks are characters too, so each one becomes its own hex pair inside the output sequence.',
        },
        {
          question: 'Why is the output lowercase?',
          answer: 'Each byte is formatted as two lowercase digits for consistency. If your destination needs uppercase, change the case after copying; the byte values stay identical.',
        },
      ],
      relatedSlugs: ['hex-decoder', 'binary-converter', 'base64-codec'],
    },
  },
};

export default editorial;
