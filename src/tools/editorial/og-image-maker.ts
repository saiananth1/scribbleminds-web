import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Make Social Banner Cards — PNG Export',
      description: 'Enter a headline, subtitle, and brand colors to render a sharp social preview banner with an accent edge for articles and pages.',
    },
    marketing: {
      subtitle: 'Type a headline and subtitle, pick brand colors, and download a clean social preview banner for every new post.',
      howToHeading: 'Render a social preview banner',
      howToSteps: [
        'Type the post title into Headline and add the site name or tagline into Subtitle / URL.',
        'Pick Background, Text color, and Accent stripe to match the brand palette.',
        'Select Render Banner PNG and save the preview card for the post.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Headline wraps to fit the card',
          body: 'Long titles break across lines automatically, so full post names stay readable without manual shortening.',
        },
        {
          icon: 'sliders',
          title: 'Brand colors with accent edge',
          body: 'Set background, text, and accent tones to match the site, keeping the side stripe bold while the subtitle stays softer.',
        },
      ],
      faqsHeading: 'Social preview banner questions',
      faqs: [
        {
          question: 'What happens to a very long headline?',
          answer: 'Long headlines wrap onto new lines automatically. Only four lines appear on the card, so lead with the key words.',
        },
        {
          question: 'Can I leave the subtitle blank?',
          answer: 'Yes. The card still renders with headline, colors, and stripe. Add a site name or tagline when the card appears without context.',
        },
        {
          question: 'What do I receive after the run?',
          answer: 'A PNG banner image ready to attach as the social preview for a post or page. Re-run with new colors when the brand palette changes.',
        },
      ],
      relatedSlugs: ['share-link-generator', 'hashtag-organizer', 'profile-picture-maker'],
    },
  },
};

export default editorial;
