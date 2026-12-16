import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Parse a User-Agent Into Browser, OS, Device',
      description: 'Paste any browser user-agent string to read its browser, operating system, and device class in a plain table, with the raw string kept alongside.',
    },
    marketing: {
      subtitle: 'Paste a confusing user-agent string and see which browser, system, and device it describes, row by row.',
      howToHeading: 'Inspect a user-agent string',
      howToSteps: [
        'Paste the string into Input, or leave Input empty to inspect this browser.',
        'Select User-Agent Inspector to parse the string on this page.',
        'Read the Browser, Operating system, and Device class rows, then copy the raw string when needed.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Four rows, no guessing',
          body: 'Browser, operating system, device class, and the raw string appear side by side, so each reading stays traceable.',
        },
        {
          icon: 'globe',
          title: 'Empty box still answers',
          body: 'Leave Input blank and the page reads this browser instead, which helps when support asks what you run.',
        },
        {
          icon: 'eye',
          title: 'Unknown stays honest',
          body: 'Strings the parser cannot place read as Unknown rather than a guess, so odd clients stand out.',
        },
      ],
      faqsHeading: 'User-Agent Inspector questions',
      faqs: [
        {
          question: 'What happens if I leave Input empty?',
          answer: 'The page parses the user agent of the browser you are using now, so the table still fills. Paste a string whenever you need to inspect a different client.',
        },
        {
          question: 'What does Unknown mean in a row?',
          answer: 'It means the string held no pattern the parser recognises for that row. The raw string stays visible, so you can still read the client by eye.',
        },
        {
          question: 'How are phones and tablets told apart?',
          answer: 'A phone string carries a mobile marker, while a tablet string either names an iPad or mentions Android without that marker. Anything else reads as Desktop.',
        },
        {
          question: 'Does Safari need anything special?',
          answer: 'No. Safari carries its release in a separate Version token, and the table resolves it on its own. The raw row keeps the full string for checking.',
        },
      ],
      relatedSlugs: ['browser-info', 'url-parser', 'http-client'],
    },
  },
};

export default editorial;
