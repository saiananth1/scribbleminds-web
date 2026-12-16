import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ICO to JPG — Turn an Icon into a Photo',
      description:
        'Save the largest image inside a Windows icon file as a JPG. Leave size blank or set JPG quality, with transparency flattened onto white.',
    },
    marketing: {
      subtitle:
        'Turn a Windows icon into a JPG photo for slides, documents, or listings where transparency is not needed.',
      howToHeading: 'Save an icon as a JPG',
      howToSteps: [
        'Choose one Windows ICO file; the largest embedded image converts.',
        'Leave Width (px) and Height (px) blank for the entry size, or set JPG quality to shrink the file.',
        'Select Convert ICO to JPG, then check white-filled corners before using the download.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Largest entry becomes the photo',
          body: 'Multi-size icon files export only their biggest embedded image, so detail is preserved without picking through directory entries.',
        },
        {
          icon: 'convert',
          title: 'Transparency flattens onto white',
          body: 'JPEG has no transparency channel, so rounded corners and see-through backgrounds arrive on solid white.',
        },
        {
          icon: 'sliders',
          title: 'Resize and quality in one pass',
          body: 'Leave the size fields blank for the entry size, or fit smaller and tune JPG quality before downloading.',
        },
      ],
      faqsHeading: 'ICO to JPG questions',
      faqs: [
        {
          question: 'Which icon image becomes the JPG?',
          answer:
            'The largest embedded image wins, no matter the order entries are stored in. Smaller sizes in the same file are skipped, so recreate them afterward with Resize image if you need a full set.',
        },
        {
          question: 'What happens to transparent corners?',
          answer:
            'JPEG cannot store transparency, so see-through areas are composited over solid white during export. If corners must stay see-through, convert to PNG instead.',
        },
        {
          question: 'Will sharp icon edges stay crisp?',
          answer:
            'JPG uses lossy compression, so razor-thin lines can soften slightly at the default quality. Keep the source icon when edges must remain exact.',
        },
        {
          question: 'Why choose JPG over PNG for an icon?',
          answer:
            'JPG suits slides, documents, and upload forms that expect a plain photo without transparency. PNG stays better for overlays, favicons, and graphics needing exact edges.',
        },
      ],
      relatedSlugs: ['ico-to-png', 'compress-image', 'resize-image'],
    },
  },
};

export default editorial;
