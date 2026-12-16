import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Shrink SVG Files Without Changing the Art',
      description: 'Paste SVG markup or upload a file to strip headers, comments, and spare spacing. Preview the cleaned drawing and download the smaller file.',
    },
    marketing: {
      subtitle: 'Upload an SVG or paste its markup to remove hidden bulk, preview the tidied drawing, and download a lighter file that looks the same.',
      howToHeading: 'Trim an exported SVG down to size',
      howToSteps: [
        'Place your drawing via Upload .svg file (optional), or paste its code into Or paste SVG markup.',
        'Select Optimize SVG to strip headers, comments, metadata, and spare spacing.',
        'Preview the tidied drawing, read the size summary, and download the smaller file.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Lighter markup, same drawing',
          body: 'Headers, comments, metadata blocks, and doubled spacing are removed while shapes and colors stay untouched.',
        },
        {
          icon: 'eye',
          title: 'Preview before you download',
          body: 'The cleaned drawing renders beside its code, so odd exports can be spotted before the file ships.',
        },
        {
          icon: 'info',
          title: 'A size summary with every run',
          body: 'Each run reports the original and cleaned byte counts with the saving, so the gain is plain to see.',
        },
      ],
      faqsHeading: 'SVG Optimizer questions',
      faqs: [
        {
          question: 'What exactly does the optimizer remove?',
          answer: 'It deletes headers, comments, and metadata blocks. It also collapses doubled spacing and joins tags, while shapes and colors stay as they were.',
        },
        {
          question: 'Will my drawing look different afterwards?',
          answer: 'No. Only hidden bulk and spare spacing are removed. The shapes, colors, and layout render exactly as before.',
        },
        {
          question: 'What happens if I paste something that is not SVG?',
          answer: 'The run stops and asks for valid SVG artwork instead of writing a file. Check that the pasted text holds a complete SVG drawing.',
        },
        {
          question: 'What does the size summary line mean?',
          answer: 'It shows the original byte count beside the cleaned count with the saving between them. A larger gap means the export carried more hidden bulk.',
        },
      ],
      relatedSlugs: ['svg-inspector', 'favicon-generator', 'html-minifier'],
    },
  },
};

export default editorial;
