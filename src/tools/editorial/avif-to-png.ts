import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'AVIF to PNG — Pictures Ready for Editors',
      description: 'Convert still AVIF pictures to lossless PNG with transparency intact. Keep original size or set a smaller one for editors and upload forms.',
    },
    marketing: {
      subtitle: 'Turn still AVIF pictures into lossless PNG files that keep transparency and open in editors and forms that reject AVIF.',
      howToHeading: 'Convert an AVIF picture to PNG',
      howToSteps: [
        'Choose one still AVIF picture up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the original size, or set one to fit the picture smaller.',
        'Select Convert AVIF to PNG, then download the PNG and check transparency and color.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Transparency carried over',
          body: 'See-through AVIF backgrounds and soft cutout edges arrive in PNG unchanged, ready for compositing and page layouts.',
        },
        {
          icon: 'check',
          title: 'Every decoded pixel preserved',
          body: 'PNG compresses without discarding detail, so the download keeps exactly what the converter read from the AVIF.',
        },
        {
          icon: 'share',
          title: 'Opens where AVIF will not',
          body: 'PNG opens in older editors, office apps, and strict upload forms, so one conversion ends compatibility rejections.',
        },
      ],
      faqsHeading: 'AVIF to PNG questions',
      faqs: [
        {
          question: 'Will transparency survive the conversion?',
          answer: 'Yes. PNG keeps full alpha, so see-through backgrounds and soft edges from the AVIF stay transparent in the download.',
        },
        {
          question: 'Why is the PNG larger than my AVIF?',
          answer: 'AVIF compresses pictures into tiny files while PNG keeps every pixel exactly. The download grows because nothing is discarded.',
        },
        {
          question: 'Why can bright colors look slightly different after conversion?',
          answer: 'Many AVIF files store bright highlights or wide color ranges that standard screens show differently. Export maps tones into standard screen color for steady viewing, which can soften extreme highlights.',
        },
        {
          question: 'What happens with an animated AVIF sequence?',
          answer: 'The converter handles still pictures only. Save the moment you need as a still picture before converting.',
        },
      ],
      relatedSlugs: ['avif-to-jpg', 'avif-to-webp', 'png-to-avif'],
    },
  },
};

export default editorial;
