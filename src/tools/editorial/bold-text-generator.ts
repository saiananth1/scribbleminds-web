import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Bold Text Generator — Unicode Bold for Posts',
      description: 'Convert plain letters and digits into bold Unicode lookalikes for bios and posts, keeping spaces, punctuation, and emoji unchanged.',
    },
    marketing: {
      subtitle: 'Type or paste plain text to get bold Unicode letters and digits that paste into bios, captions, and messages.',
      howToHeading: 'Make text look bold anywhere',
      howToSteps: [
        'Paste or type your text into Input text.',
        'Select Bold Text Generator to map A–Z, a–z, and 0–9 to bold Unicode matches.',
        'Copy the output after checking accented letters, non-Latin scripts, and emoji, which pass through unchanged.',
      ],
      features: [
        {
          icon: 'copy',
          title: 'Letters and digits convert',
          body: 'Uppercase, lowercase, and digits each shift into their own bold Unicode range while spaces, tabs, and line breaks stay put.',
        },
        {
          icon: 'eye',
          title: 'Unsupported characters pass through',
          body: 'Accented letters such as e with an acute, Greek, emoji, and already-bold characters keep their original shape for easy spotting.',
        },
        {
          icon: 'info',
          title: 'Characters change, not formatting',
          body: 'The output uses different Unicode symbols, so search and screen readers treat bold words as distinct characters.',
        },
      ],
      faqsHeading: 'Bold Text Generator questions',
      faqs: [
        {
          question: 'Why did the accented letter in Café stay plain?',
          answer: 'Only unaccented A–Z, a–z, and 0–9 map into the bold ranges. The accented letter has no bold match, so it passes through while the plain letters around it convert.',
        },
        {
          question: 'Will bold digits work in every app?',
          answer: 'Digits map into the mathematical bold range starting at U+1D7CE. Most modern apps render them, but older systems may show boxes, so check the exact destination first.',
        },
        {
          question: 'Can I convert the output back to plain text?',
          answer: 'Yes. Paste the styled result into Fancy To Plain Text to recover the original letters and digits.',
        },
      ],
      relatedSlugs: ['italic-text-generator', 'fancy-text-generator', 'cursive-text-generator'],
    },
  },
};

export default editorial;
