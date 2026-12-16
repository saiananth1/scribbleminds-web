import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Make a Share Image With Title and Colors',
      description: 'Type a title and subtitle, pick background, text and accent colors, and download a wide share image for link previews and posts.',
    },
    marketing: {
      subtitle: 'Design a bold share card for your post or page with your own words and colors, ready to download.',
      howToHeading: 'Build your share image',
      howToSteps: [
        'Type your headline into Title and add a supporting line in Subtitle, or leave Subtitle blank for a title-only card.',
        'Pick Background color, Foreground, and Accent color until the combination matches your brand.',
        'Select Social Image Maker, read the confirmation line, then download the PNG.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Title-led layout with accent band',
          body: 'Your headline sits large over the background while the accent color paints a slim band across the top edge.',
        },
        {
          icon: 'eye',
          title: 'Readable text on your colors',
          body: 'Foreground sets the text ink, so pair a dark background with light text or reverse it for a bright card.',
        },
        {
          icon: 'share',
          title: 'Ready for link previews and posts',
          body: 'Export the finished card as a PNG for link previews, announcements, or cover art.',
        },
      ],
      faqsHeading: 'Social Image Maker questions',
      faqs: [
        {
          question: 'What happens if I leave Title empty?',
          answer: 'The tool asks for a title and creates nothing. Add at least a short headline, then run it again.',
        },
        {
          question: 'Can I make a title-only card with no subtitle?',
          answer: 'Yes. Leave Subtitle blank and only the headline is drawn, which suits announcements with very short wording.',
        },
        {
          question: 'How do long headlines fit on the card?',
          answer: 'Long titles wrap onto extra lines automatically. Keep headlines short so each line stays large and easy to read.',
        },
        {
          question: 'Where does the Accent color show up?',
          answer: 'As a slim band across the top of the card. Use it for a brand stripe while Background color fills the rest.',
        },
      ],
      relatedSlugs: ['social-image-resizer', 'x-post-image', 'linkedin-post-image'],
    },
  },
};

export default editorial;
