import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'BMP to WebP — Smaller Files, Same Pixels',
      description:
        'Turn bulky BMP bitmaps into compact lossless WebP images for faster pages. Transparency is preserved, with optional resize and quality control.',
    },
    marketing: {
      subtitle:
        'Convert bulky BMP bitmaps into compact WebP images for faster web pages, keeping transparency intact and detail untouched.',
      howToHeading: 'Convert a BMP to WebP',
      howToSteps: [
        'Choose a BMP bitmap up to 16 MB, or drag it into the area above.',
        'Leave Width (px) and Height (px) blank to keep the original size, or type values to fit smaller. Leave WebP quality blank for lossless output.',
        'Select Convert BMP to WebP, then download the finished WebP image.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Bulky bitmaps become compact files',
          body: 'BMP stores pixels with almost no compression. Lossless WebP encoding keeps every pixel while shrinking the download for web pages.',
        },
        {
          icon: 'layers',
          title: 'Transparency stays transparent',
          body: 'See-through regions in a BMP carry into WebP unchanged, including soft edges. Opaque pictures export with a solid frame.',
        },
        {
          icon: 'sliders',
          title: 'Resize and quality on your terms',
          body: 'Leave the size fields blank for the original look, or set a smaller fit before saving. Blank quality keeps output lossless.',
        },
      ],
      faqsHeading: 'BMP to WebP questions',
      faqs: [
        {
          question: 'Why are BMP files so large, and does converting to WebP lose quality?',
          answer:
            'BMP stores pixels with little or no compression, so files run far larger than modern equivalents. This tool re-encodes the same pixels as lossless WebP by default, so nothing is lost while the file shrinks.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer:
            'Yes. WebP supports full alpha transparency, so see-through backgrounds and soft edges from the BMP stay intact in the download.',
        },
        {
          question: 'What does the quality field do?',
          answer:
            'Leave WebP quality blank for lossless output. Type a value only when you want to trade a little fidelity for a smaller file.',
        },
        {
          question: 'Will a bitmap from an old paint program work?',
          answer:
            'Most do. The tool reads uncompressed and run-length encoded bitmaps, which covers nearly every BMP saved by common paint programs.',
        },
      ],
      relatedSlugs: ['bmp-to-png', 'bmp-to-jpg', 'compress-image'],
    },
  },
};

export default editorial;
