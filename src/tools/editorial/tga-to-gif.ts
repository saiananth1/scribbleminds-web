import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TGA to GIF Converter — Small Shareable GIFs',
      description: 'Convert an uncompressed Targa image to GIF in your browser. Keep full size or fit smaller, and get a palette GIF with transparency for wide support.',
    },
    marketing: {
      subtitle: 'Turn an uncompressed Targa texture or sprite into a widely supported GIF that keeps full size or fits smaller before saving.',
      howToHeading: 'Convert a Targa sprite to GIF',
      howToSteps: [
        'Choose a TGA image with Choose TGA.',
        'Leave Width (px) and Height (px) blank to keep display size, or type values to fit inside smaller bounds.',
        'Select Convert TGA to GIF, then download the finished GIF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Made for flat-color sprites',
          body: 'GIF keeps a small fixed palette, so logos and pixel sprites with solid fills stay crisp while photos would band.',
        },
        {
          icon: 'layers',
          title: 'Hard-edged transparency',
          body: 'See-through areas export as fully clear or fully solid pixels. Soft shadows lose their feathering, so check edges first.',
        },
        {
          icon: 'sliders',
          title: 'Resize while converting',
          body: 'Blank Width (px) and Height (px) keep display size. Typed values fit the GIF inside smaller bounds in one step.',
        },
      ],
      faqsHeading: 'TGA to GIF questions',
      faqs: [
        {
          question: 'Which Targa files can this tool read?',
          answer: 'The tool reads uncompressed true-color Targa images, including files that carry transparency. Save any other variant as an uncompressed true-color TGA first, then convert it again.',
        },
        {
          question: 'Why do smooth gradients show bands in the GIF?',
          answer: 'GIF holds at most 256 colors per picture, so skies and shading split into visible steps. Convert the same Targa to PNG or WebP when smooth blends must stay smooth.',
        },
        {
          question: 'Does transparency stay soft in the GIF?',
          answer: 'No. Every GIF pixel is either fully clear or fully solid, so feathered shadows and glows arrive with hard edges. Convert to PNG or WebP instead when soft alpha edges matter.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion accepts one Targa up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels overall. Files beyond those ceilings are refused, so shrink the picture in an editor first and try again.',
        },
      ],
      relatedSlugs: ['tga-to-png', 'tga-to-jpg', 'tga-to-webp'],
    },
  },
};

export default editorial;
