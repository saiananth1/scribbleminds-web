import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Contact QR Code — vCard for Phones',
      description: 'Build a vCard 3.0 QR from name, phone, email, and organization with blank-field omission, plus SVG and payload-text downloads.',
    },
    marketing: {
      subtitle: 'Enter a name, phone, email, and organization to assemble a vCard payload phones save as a contact after one scan.',
      howToHeading: 'Build a contact QR code',
      howToSteps: [
        'Enter the contact in Name, Phone, Email, and Organization.',
        'Select Contact QR Code (vCard) to encode the payload and read the size line.',
        'Download contact-qr.svg for print or contact-qr.txt to inspect the encoded vCard.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Blank fields drop out cleanly',
          body: 'Empty Phone, Email, or Organization lines are omitted, and an empty Name becomes FN:Contact, so partial cards stay valid.',
        },
        {
          icon: 'file-text',
          title: 'Fixed vCard 3.0 line order',
          body: 'Writes BEGIN:VCARD, VERSION:3.0, FN, ORG, TEL;TYPE=CELL, and EMAIL in that order, ending with END:VCARD every time.',
        },
        {
          icon: 'download',
          title: 'Text file mirrors the payload',
          body: 'contact-qr.txt holds the exact bytes the modules encode, so you can archive or compare the card without rescanning.',
        },
      ],
      faqsHeading: 'Contact QR Code questions',
      faqs: [
        {
          question: 'Do commas and semicolons in names need escaping?',
          answer: 'No. Commas, semicolons, and backslashes pass through exactly as typed, with no backslash escapes added. Strict contact importers may still split a name like Doe, Jane; Ops into separate fields on import.',
        },
        {
          question: 'What is the smallest possible contact code?',
          answer: 'Running with every field blank encodes a four-line card with FN:Contact only, which renders as a 33×33 symbol at version 4.',
        },
        {
          question: 'Why does a very long name fail to encode?',
          answer: 'The shared QR engine caps payloads at 180 UTF-8 bytes at ECC medium. A 200-character name is refused with a shorten-or-split message, so trim titles or move details into Organization.',
        },
      ],
      relatedSlugs: ['qr-generator', 'wifi-qr', 'qr-scanner'],
    },
  },
};

export default editorial;
