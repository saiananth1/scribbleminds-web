import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Share Link Builder for X, LinkedIn, WhatsApp',
      description:
        'Paste a page URL and message text, pick X, LinkedIn, or WhatsApp, and copy the encoded share link for buttons, emails, or posts.',
    },
    marketing: {
      subtitle:
        'Paste a page URL with a short message, choose a platform, and copy a ready share link for posts, buttons, or emails.',
      howToHeading: 'Build a share link',
      howToSteps: [
        'Paste the page address into Target URL and add an optional note in Default share text.',
        'Open the Platform menu and choose X, LinkedIn, or WhatsApp.',
        'Select Build Share Link, then copy the generated link from the result.',
      ],
      features: [
        {
          icon: 'share',
          title: 'One link per platform',
          body: 'Builds the correct share address for each network, with encoded text placed exactly where that platform expects it.',
        },
        {
          icon: 'copy',
          title: 'Copy-ready encoded output',
          body: 'Spaces and symbols are encoded automatically, so pasting the link into a button, email, or post keeps it working.',
        },
        {
          icon: 'globe',
          title: 'LinkedIn carries the page only',
          body: 'LinkedIn links send the page address alone, so put names or context in the post itself rather than the share text.',
        },
      ],
      faqsHeading: 'Share Link Generator questions',
      faqs: [
        {
          question: 'Why does my LinkedIn link ignore the share text?',
          answer:
            'LinkedIn accepts only the page address, so the tool builds its link from Target URL alone. Write the message in the LinkedIn post itself after opening the link.',
        },
        {
          question: 'What happens when I leave Default share text empty?',
          answer:
            'X links carry only the page address, and WhatsApp sends the page alone. Add text whenever the share should arrive with context.',
        },
        {
          question: 'Should the page address include its full beginning?',
          answer:
            'Paste the full address as it appears in the browser bar, from the start through the page path. The tool encodes it exactly as typed, so a partial address shares a partial address.',
        },
        {
          question: 'Where can I paste the finished link?',
          answer:
            'Anywhere a web address works: behind a website button, inside an email, or in a post. Opening it loads the platform share screen with your page and text filled in.',
        },
      ],
      relatedSlugs: ['hashtag-organizer', 'social-count', 'thread-splitter'],
    },
  },
};

export default editorial;
