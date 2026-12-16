import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TGA to PNG — Lossless Convert, Keep Alpha',
      description:
        'Convert uncompressed 24-bit and 32-bit TGA images to lossless PNG. Transparency carries over, with optional resize before download.',
    },
    marketing: {
      subtitle:
        'Turn uncompressed TGA textures and artwork into lossless PNG images with transparency intact, ready for editors and the web.',
      howToHeading: 'Convert a TGA to PNG',
      howToSteps: [
        'Choose an uncompressed TGA file up to 16 MB, or drag it into the area above.',
        'Leave Width (px) and Height (px) blank to keep the original look, or type values to fit the picture smaller.',
        'Select Convert TGA to PNG, then download the finished PNG image.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Transparency carries over',
          body: 'Alpha travels into the PNG unchanged, so see-through regions and soft edges stay see-through.',
        },
        {
          icon: 'sliders',
          title: 'Resize before export when needed',
          body: 'Leave Width and Height blank for the original look, or set bounds to fit smaller. Fitting keeps shape without stretching.',
        },
        {
          icon: 'eye',
          title: 'Know when PNG grows larger',
          body: 'Lossless PNG preserves every pixel, so busy artwork can outweigh the original. Compare sizes before swapping files.',
        },
      ],
      faqsHeading: 'TGA to PNG questions',
      faqs: [
        {
          question: 'Will transparency stay intact in the downloaded PNG?',
          answer:
            'Yes. PNG keeps full alpha, so see-through regions and soft edges stay transparent in the download. Artwork without transparency exports with a solid frame.',
        },
        {
          question: 'Are compressed or color-mapped TGA files supported?',
          answer:
            'The tool reads uncompressed true-color TGA files. Files saved with run-length encoding, color maps, or other depths need to be re-saved as uncompressed true-color TGA first.',
        },
        {
          question: 'Why is the exported PNG larger than the original?',
          answer:
            'PNG stores every pixel without loss, so detailed artwork can take more space than the source. Shrink the result afterward when size matters.',
        },
        {
          question: 'Does the picture open upright whatever way it was stored?',
          answer:
            'Yes. Some TGA files store rows from the top and others from the bottom. The converter follows the stored orientation, so the PNG always opens upright.',
        },
      ],
      relatedSlugs: ['tga-to-jpg', 'tga-to-webp', 'compress-image'],
    },
  },
};

export default editorial;
