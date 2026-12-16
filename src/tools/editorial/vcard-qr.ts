import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'vCard QR Code Generator — Contact Card SVG',
      description: 'Create a vCard 3.0 contact QR code SVG and text payload with name, phone, email, and organization fields up to 180 UTF-8 bytes.',
    },
    marketing: {
      subtitle: 'Turn a name, phone number, email, and organization into a scannable vCard 3.0 QR code and plain-text card.',
      howToHeading: 'Build a scannable contact card',
      howToSteps: [
        'Enter Name on the launch form and select Contact QR Code (vCard) to reveal all contact fields.',
        'Fill in Phone, Email, and Organization as needed; blank fields omit their lines automatically.',
        'Download contact-qr.svg for print or contact-qr.txt to inspect the exact vCard lines.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Compact vCard 3.0 layout',
          body: 'Outputs FN, ORG, TEL;TYPE=CELL, and EMAIL with Unix line breaks and skips any field left empty.',
        },
        {
          icon: 'check',
          title: 'Side-by-side .txt verification',
          body: 'Provides contact-qr.txt containing the exact encoded payload so you can check bytes and formatting before printing.',
        },
      ],
      faqsHeading: 'Contact QR Code questions',
      faqs: [
        {
          question: 'What happens if I leave Name or optional fields blank?',
          answer: 'Leaving Phone, Email, or Organization blank omits those lines completely. Leaving Name empty sets FN:Contact as a minimal four-line vCard at version 4 (33×33 modules).',
        },
        {
          question: 'Why are commas and semicolons not escaped in the vCard output?',
          answer: 'The generator writes Name and Organization verbatim rather than adding backslash escapes, keeping payloads compact and predictable—inspect contact-qr.txt if you use commas in a field.',
        },
        {
          question: 'How long can my contact details be?',
          answer: 'The complete vCard 3.0 payload, including BEGIN:VCARD, VERSION:3.0, property labels, and line breaks, must stay within 180 UTF-8 bytes at ECC level M.',
        },
      ],
      relatedSlugs: ['qr-generator', 'wifi-qr', 'qr-scanner'],
    },
  },
};

export default editorial;
