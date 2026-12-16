import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TIFF to WebP — Lighter Images for the Web',
      description:
        'Turn bulky TIFF scans into compact WebP images for faster pages, keeping transparency intact. Leave size and quality blank for lossless output.',
    },
    marketing: {
      subtitle:
        'Convert bulky TIFF scans and print images into compact WebP files for faster pages, keeping transparency and detail intact.',
      howToHeading: 'Convert a TIFF scan for the web',
      howToSteps: [
        'Choose one TIFF scan up to 16 MB, or drag it into the area above.',
        'Leave Width (px) and Height (px) blank to keep the original size, or type values to fit smaller. Leave WebP quality blank for lossless output.',
        'Select Convert TIFF to WebP, then download the finished WebP image.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Only the opening page exports',
          body: 'A multi-page TIFF exports its opening page as WebP, while later pages stay behind in the original.',
        },
        {
          icon: 'compress',
          title: 'Lossless WebP unless you choose smaller',
          body: 'Blank quality keeps every exported pixel exact with modern compression. Type a value only when a smaller file matters more than exact detail.',
        },
        {
          icon: 'eye',
          title: 'Transparency stays transparent',
          body: 'See-through TIFF regions stay transparent in the download. Opaque scans export with a solid frame, ready for pages.',
        },
      ],
      faqsHeading: 'TIFF to WebP questions',
      faqs: [
        {
          question: 'Which TIFF files work, and what happens with extra pages?',
          answer:
            'The converter reads the first page of TIFF files saved in standard RGB color. Extra pages in a multi-page file are left behind. Files saved with deeper color depths or print color need a fresh save as standard RGB first.',
        },
        {
          question: 'Will transparency survive the conversion?',
          answer:
            'Yes. WebP keeps full transparency, so see-through regions and soft edges from the TIFF stay intact. Opaque scans simply export with a solid frame.',
        },
        {
          question: 'What does a blank quality field do?',
          answer:
            'It keeps lossless output with every exported pixel exact. Type a value only when you prefer a smaller file and accept some softening.',
        },
        {
          question: 'Where can I use the WebP file afterward?',
          answer:
            'WebP suits fast web pages and current browsers, pairing small files with full detail. Older desktop tools and some upload forms still prefer JPG or PNG, so keep the TIFF when a portal rejects the file.',
        },
      ],
      relatedSlugs: ['tiff-to-png', 'tiff-to-jpg', 'tiff-to-avif'],
    },
  },
};

export default editorial;
