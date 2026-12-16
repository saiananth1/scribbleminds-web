import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TIFF to GIF Converter — Share Scans as GIF',
      description: 'Turn the first page of a TIFF scan into a GIF that opens anywhere. Keep full size or fit smaller, with flat art crisp and soft shading simplified.',
    },
    marketing: {
      subtitle: 'Save the first page of a TIFF scan as a GIF for sharing, keeping full size or fitting a smaller one first.',
      howToHeading: 'Convert a TIFF scan to GIF',
      howToSteps: [
        'Choose one TIFF scan with Choose TIFF.',
        'Leave Width (px) and Height (px) blank to keep display size, or type values to fit inside smaller bounds.',
        'Select Convert TIFF to GIF, then download the finished GIF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'A GIF that opens anywhere',
          body: 'Scans saved as TIFF often fail uploads. This export writes a genuine GIF that forums and older tools accept.',
        },
        {
          icon: 'layers',
          title: 'First page becomes the GIF',
          body: 'Only the opening page of a TIFF is saved. Extra pages are omitted, so single-page scans convert completely.',
        },
        {
          icon: 'eye',
          title: 'Flat art stays crisp',
          body: 'Solid fills and sharp borders map cleanly onto the small palette. Soft shadows turn hard and smooth tones can band.',
        },
      ],
      faqsHeading: 'TIFF to GIF questions',
      faqs: [
        {
          question: 'Which page of a multi-page TIFF becomes the GIF?',
          answer: 'Only the first page is exported as a still GIF. Later pages are omitted, so save the page you need as its own single-page TIFF first.',
        },
        {
          question: 'Why do photos or gradients show banding in the GIF?',
          answer: 'GIF holds a small palette, so gentle skies and skin tones can split into visible bands. Flat logos convert cleanly. For smooth shading, convert the same scan to PNG or JPG instead.',
        },
        {
          question: 'Do soft transparent edges stay smooth in GIF?',
          answer: 'No. Transparency in GIF is all or nothing, so feathered edges turn fully solid or fully clear while solid backgrounds convert cleanly. For soft see-through edges, convert the same scan to PNG instead.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion accepts one TIFF up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels overall. Blank size fields keep the source display size.',
        },
      ],
      relatedSlugs: ['tiff-to-png', 'tiff-to-jpg', 'tiff-to-webp'],
    },
  },
};

export default editorial;
