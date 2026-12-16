import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SVG to PNG Converter — Crisp Alpha & Sizing',
      description: 'Rasterize self-contained SVG graphics to transparent 8-bit sRGB PNG on your device. Resolves width, height, or viewBox bounds and fits custom pixel sizes.',
    },
    marketing: {
      subtitle: 'Turn a self-contained SVG graphic into a transparent PNG at its declared dimensions or custom pixel bounds.',
      howToHeading: 'Rasterize an SVG file to PNG',
      howToSteps: [
        'Click Choose SVG to load a self-contained .svg file up to 16 MB.',
        'Leave Width (px) and Height (px) blank to use the SVG size, or enter custom bounds up to 4,096 px.',
        'Select Convert SVG to PNG, review any omitted-asset notice, then click Download image.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Keeps clean alpha and transparent backgrounds',
          body: 'Preserves empty background areas and semi-transparent fills as 8-bit RGBA PNG pixels without white padding.',
        },
        {
          icon: 'sliders',
          title: 'Respects attributes and viewBox dimensions',
          body: 'Reads explicit pixel width and height attributes first, falling back per side to viewBox when sizes are omitted or percentages.',
        },
        {
          icon: 'shield',
          title: 'Blocks external fetches and SVG scripts',
          body: 'Strips animation tags and ignores remote fonts or linked images, displaying a notice when external assets are omitted.',
        },
      ],
      faqsHeading: 'SVG to PNG questions',
      faqs: [
        {
          question: 'How are pixel dimensions chosen when an SVG uses percentages or lacks width and height?',
          answer: 'Explicit plain or px width and height attributes on the root tag take priority. Missing or percentage values fall back per side to viewBox dimensions, and non-pixel units like cm or pt are rejected.',
        },
        {
          question: 'Why did an external font or linked image disappear in the PNG?',
          answer: 'For safety and offline consistency, SVG files render in an isolated image context that omits remote URLs, @import rules, scripts, and SMIL animations. Convert text to outlines and embed assets inside the SVG first.',
        },
        {
          question: 'Can I scale a small SVG up to a large PNG without losing sharpness?',
          answer: 'If your SVG declares a small size like 64 × 32, typing a larger Width (px) scales the rasterized bitmap rather than re-rendering the vectors at high DPI. Edit the SVG width and height attributes for crisp high-resolution exports.',
        },
      ],
      relatedSlugs: ['svg-to-jpg', 'svg-to-webp', 'image-to-ico'],
    },
  },
};

export default editorial;
