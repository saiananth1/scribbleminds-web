import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Image Filters — Noir, Warm & Mono Film Looks',
      description: 'Apply eight film-style presets — Noir, Warm, Matte, Vivid, Fade, Cool, Mono, Chrome — to a photo and download a same-size PNG.',
    },
    marketing: {
      subtitle: 'Pick a Noir, Warm, or Mono film preset and render the same-size PNG with one click.',
      howToHeading: 'Apply a film preset to a photo',
      howToSteps: [
        'Select an image under Choose file(s) to load it into the filter workspace.',
        'Pick a look under Preset — Noir is selected by default.',
        'Select Image Filters, check the dimensions line, and download the filtered PNG.',
      ],
      features: [
        {
          icon: 'spark',
          title: 'Eight coded filter chains',
          body: 'Noir, Warm, Matte, Vivid, Fade, Cool, Mono, and Chrome each combine grayscale, sepia, saturation, contrast, brightness, and hue shifts.',
        },
        {
          icon: 'eye',
          title: 'Same-size PNG output',
          body: 'The filtered picture keeps its original width and height and downloads named stem-preset, such as swatches-noir.png.',
        },
        {
          icon: 'shield',
          title: 'Over-limit pictures refused',
          body: 'Pictures above the 40-megapixel canvas cap stop with a clear message instead of a broken download.',
        },
      ],
      faqsHeading: 'Image Filters questions',
      faqs: [
        {
          question: 'Why does the same preset look slightly different in another browser?',
          answer: 'Each preset chain runs through the browser canvas filter engine, which may round or clamp between chained functions. Chromium renders the documented Noir, Warm, and Mono values within a few levels per channel, while an engine without canvas filter support returns the input unchanged.',
        },
        {
          question: 'What happens if the preset name is unknown?',
          answer: 'An unrecognised preset name falls back to Noir, so the run still produces a same-size PNG instead of failing.',
        },
        {
          question: 'Can I stack two presets on one photo?',
          answer: 'Each run renders a single preset onto a fresh download. To combine looks, download the first result and run that file through the tool again with a second preset.',
        },
      ],
      relatedSlugs: ['sepia-filter', 'image-effects', 'photo-editor'],
    },
  },
};

export default editorial;
