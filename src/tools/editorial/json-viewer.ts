import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JSON Viewer — Tree View of Any Document',
      description:
        'Paste JSON to print a plain-text tree from the root path, with object and array sizes plus one line per value for quick inspection.',
    },
    marketing: {
      subtitle:
        'Paste JSON into Input text and press JSON Viewer to read a top-down tree of paths, container sizes, and scalar values.',
      howToHeading: 'Walk a JSON tree from the root',
      howToSteps: [
        'Paste one JSON value into Input text.',
        'Select JSON Viewer to print the tree from the root path $.',
        'Read container sizes first, follow a path to the value you need, then Copy output.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Sizes beside every container',
          body: 'Objects print with their key count and arrays with their length, so a missing record shows up in the counts before you read values.',
        },
        {
          icon: 'file-text',
          title: 'Large arrays stop at 200 items',
          body: 'Only the first 200 items of a container print, and long arrays add a more-items line. Objects beyond 200 keys simply omit the rest.',
        },
        {
          icon: 'info',
          title: 'Static text, not collapsible nodes',
          body: 'The output is a fixed block of path lines with two spaces of indent per depth; nothing expands or collapses in the result.',
        },
      ],
      faqsHeading: 'JSON Viewer questions',
      faqs: [
        {
          question: 'What does $.server.port mean?',
          answer:
            'It is the path from the document root: the port key inside the server object. An index such as routes[0] always refers to the first item of that list.',
        },
        {
          question: 'What does Tree view, 10 node(s) mean?',
          answer:
            'It counts every printed line — containers and values alike. Compare the count with a previous run to spot added or dropped branches.',
        },
        {
          question: 'Why did I get Invalid JSON instead of a tree?',
          answer:
            'The text failed to parse, including empty input. The message starts with Invalid JSON followed by this parser wording for the failure.',
        },
      ],
      relatedSlugs: ['json-validator', 'json-path', 'json-formatter'],
    },
  },
};

export default editorial;
