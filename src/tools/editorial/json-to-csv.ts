import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JSON to CSV Converter — Arrays & Nested Fields',
      description: 'Convert a JSON array of objects or nested arrays into RFC-4180 CSV with a table preview, union headers, Copy output, and data.csv download.',
    },
    marketing: {
      subtitle: 'Turn a JSON array of objects or row arrays into quoted CSV with a live table preview and downloadable data.csv file.',
      howToHeading: 'Export a JSON array to CSV',
      howToSteps: [
        'Paste a non-empty JSON array into JSON array, or use Import .json file (optional) to load a .json or .txt file.',
        'Select Convert to CSV to build the header row, CSV text, and table preview.',
        'Review the preview rows, then use Copy output or download data.csv.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Union of keys across every object',
          body: 'Collects distinct property names in first-seen order so optional keys appearing in later records become CSV columns automatically.',
        },
        {
          icon: 'grid',
          title: 'Compact JSON for nested values',
          body: 'Serializes nested objects and arrays inside cells as JSON text, or exports arrays of arrays without a header row.',
        },
        {
          icon: 'download',
          title: 'Table preview plus data.csv export',
          body: 'Shows up to 100 rows in a table preview and generates a downloadable data.csv file with LF line endings.',
        },
      ],
      faqsHeading: 'JSON to CSV questions',
      faqs: [
        {
          question: 'Why is a single JSON object or empty array refused?',
          answer: 'The converter expects a non-empty top-level JSON array such as [{"id":1}]. Empty arrays ([]) and top-level objects or scalars show "Provide a non-empty JSON array of objects or arrays." Wrap a single object in brackets or paste only the inner array from an API response.',
        },
        {
          question: 'How are nested objects and arrays of arrays formatted?',
          answer: 'In an array of objects, nested objects or arrays serialize as compact JSON strings inside the cell, while missing or null values become empty cells. If the first item is itself an array, every inner array exports directly as a row with no header line.',
        },
        {
          question: 'Are cells starting with = or + escaped for spreadsheets?',
          answer: 'No. Values starting with =, +, -, or @ are written verbatim using RFC-4180 quoting only for commas, double quotes, and newlines. Inspect untrusted exports before opening data.csv in spreadsheet software.',
        },
      ],
      relatedSlugs: ['csv-to-json', 'json-flatten', 'csv-delimiter-converter'],
    },
  },
};

export default editorial;
