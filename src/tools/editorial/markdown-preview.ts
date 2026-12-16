import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Markdown Preview — Render & Check Drafts',
      description: 'Paste Markdown to inspect rendered headings, lists, quotes, code, and links live, with word counts and Markdown or HTML downloads.',
    },
    marketing: {
      subtitle: 'Type or paste Markdown beside its rendered output, then download the checked source or a standalone HTML file.',
      howToHeading: 'Preview and download Markdown',
      howToSteps: [
        'Paste your source into the entry field and open the studio.',
        'Edit the text and watch headings, lists, quotes, and links render in the preview.',
        'Choose Download Markdown for the verbatim source or Download HTML for the wrapped document.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Live heading and list rendering',
          body: 'One, two, and three hashes become h1, h2, and h3 with inline marks kept; a blank line splits runs into separate lists.',
        },
        {
          icon: 'globe',
          title: 'Strict http-only link anchors',
          body: 'Only bracketed http and https targets become new-tab anchors; relative paths and bare addresses stay plain text.',
        },
        {
          icon: 'download',
          title: 'Two faithful downloads',
          body: 'Markdown saves the typed source byte for byte as markdown.md; HTML wraps the rendered fragment in a fixed template.',
        },
      ],
      faqsHeading: 'Markdown Preview questions',
      faqs: [
        {
          question: 'Why did my list split into two bullet groups?',
          answer: 'A blank line closes the current list, so items around it render as two separate lists. Remove the blank line to keep one list.',
        },
        {
          question: 'Why is my link not clickable?',
          answer: 'Only http and https targets in brackets become anchors. Relative links and bare addresses stay as text, so recheck the address after export.',
        },
        {
          question: 'What do the status numbers count?',
          answer: 'Words counts whitespace-separated tokens and characters counts the raw length of the source you typed, not the rendered preview.',
        },
        {
          question: 'Does typed HTML run in the preview?',
          answer: 'No. Markup is escaped and shown as visible text, including inside fenced blocks whose language word is dropped.',
        },
      ],
      relatedSlugs: ['markdown-formatter', 'markdown-to-html', 'markdown-editor'],
    },
  },
};

export default editorial;
