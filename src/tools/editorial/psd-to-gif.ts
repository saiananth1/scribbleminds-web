import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Convert PSD to GIF — Share Photoshop Art',
      description: 'Turn a Photoshop PSD composite into a GIF that opens anywhere. Keep full size or fit smaller first; layers flatten and soft edges turn hard.',
    },
    marketing: {
      subtitle: 'Save the flattened preview of a Photoshop file as a GIF for sharing simple graphics where PSD files are rejected.',
      howToHeading: 'Convert a Photoshop file to GIF',
      howToSteps: [
        'Choose one PSD Photoshop file up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the original size, or set them to fit the artwork smaller.',
        'Select Convert PSD to GIF, then check flat areas and edges before downloading the GIF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'A GIF that opens anywhere',
          body: 'Photoshop files open only in editors, while the exported GIF displays in browsers, chats, and upload forms.',
        },
        {
          icon: 'layers',
          title: 'Composite preview exported',
          body: 'The tool reads the saved flattened preview, so editable layers and effects collapse into one still image.',
        },
        {
          icon: 'eye',
          title: 'Hard edges need a glance',
          body: 'Soft semi-transparent edges turn fully solid or fully clear, so inspect cutouts and lettering before sharing.',
        },
      ],
      faqsHeading: 'PSD to GIF questions',
      faqs: [
        {
          question: 'Do Photoshop layers stay editable in the GIF?',
          answer: 'No. The export reads the flattened preview saved inside a standard RGB Photoshop file, so layers and effects arrive merged into one still image. Save with the compatibility preview enabled so that preview is present.',
        },
        {
          question: 'Why do photos or smooth gradients show banding in the GIF?',
          answer: 'GIF holds a small palette, so gentle shading can split into visible bands. Flat logos and simple graphics convert cleanly. For smooth photos, convert the same file to PNG or JPG instead.',
        },
        {
          question: 'What happens to soft shadows and see-through edges?',
          answer: 'GIF transparency is all or nothing, so feathered shadows and soft corners turn hard. Solid see-through backgrounds still convert cleanly. For smooth see-through edges, convert the same file to PNG or WebP instead.',
        },
        {
          question: 'What do blank Width and Height do?',
          answer: 'Blank fields keep the original display size of the composite preview. Typed values fit the artwork smaller before export.',
        },
      ],
      relatedSlugs: ['psd-to-png', 'psd-to-jpg', 'psd-to-webp'],
    },
  },
};

export default editorial;
