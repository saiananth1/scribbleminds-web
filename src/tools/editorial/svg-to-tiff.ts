import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SVG to TIFF — Vector Art for Print Layouts',
      description: 'Turn a self-contained SVG into a lossless single-page TIFF that keeps transparency. Keep the declared size or set a custom width and height first.',
    },
    marketing: {
      subtitle: 'Turn a self-contained SVG into a lossless TIFF for print layouts, keeping transparency and the declared drawing size.',
      howToHeading: 'Rasterize an SVG to TIFF',
      howToSteps: [
        'Choose a self-contained SVG file; linked images, fonts, and scripts are omitted from the export.',
        'Leave Width (px) and Height (px) blank to keep the declared drawing size, or type values to resize before export.',
        'Select Convert SVG to TIFF, then place the downloaded single-page TIFF in the print layout.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Transparency stays transparent',
          body: 'See-through backgrounds and soft cutout edges remain transparent in the TIFF, ready to place over any layout background.',
        },
        {
          icon: 'shield',
          title: 'Only embedded artwork converts',
          body: 'Linked images, web fonts, and scripts never load, so the export holds exactly what is stored inside the file.',
        },
        {
          icon: 'convert',
          title: 'Lossless page for print',
          body: 'The download is a single losslessly compressed page that print and archiving tools open without recompression marks.',
        },
      ],
      faqsHeading: 'SVG to TIFF questions',
      faqs: [
        {
          question: 'Will transparency in my SVG survive the conversion?',
          answer: 'Yes. TIFF keeps full alpha transparency, so see-through backgrounds and feathered cutout edges stay see-through. Place the download directly over colored panels with no white box behind it.',
        },
        {
          question: 'What happens to linked images, fonts, or motion in my SVG?',
          answer: 'Only artwork stored inside the file is rasterized. Linked images, web fonts, and scripts are left out, and motion never carries over, so the TIFF holds one still frame.',
        },
        {
          question: 'What kind of TIFF file do I download?',
          answer: 'A single-page TIFF with lossless compression, ready for desktop print and archiving tools. It keeps the drawing at its declared size unless new width and height values were typed.',
        },
        {
          question: 'Is there a file size limit?',
          answer: 'Yes. SVG files up to 16 MB are accepted. Larger files are refused before drawing starts, so simplify the artwork and try again.',
        },
      ],
      relatedSlugs: ['svg-to-png', 'svg-to-jpg', 'svg-to-webp'],
    },
  },
};

export default editorial;
