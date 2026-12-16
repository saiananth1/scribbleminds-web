import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV to JSON Converter — Headers & Type Rules',
      description: 'Convert CSV or TSV rows into JSON objects or 2D arrays. Auto-detect delimiters, preserve leading-zero IDs, and download data.json.',
      heading: 'Online CSV & TSV to JSON Converter',
    },
    marketing: {
      subtitle: 'Turn a spreadsheet export or pasted table into formatted JSON objects or a 2D array for scripts and APIs.',
      howToHeading: 'Convert CSV or TSV to JSON',
      howToSteps: [
        'Paste rows into CSV / TSV input or choose Import .csv / .tsv file (optional).',
        'Verify Delimiter, First row, and Type inference, then select Convert to JSON.',
        'Check the parsed delimiter line and first record, then select Copy output or Download.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Preserve leading-zero codes',
          body: 'With Type inference on, digit strings like 00123 and values 16+ characters long stay strings while 98 and true convert.',
        },
        {
          icon: 'layers',
          title: 'Objects or raw 2D arrays',
          body: 'Use Header row for keyed objects, or switch First row to Data row to emit every line as an array.',
        },
        {
          icon: 'file-text',
          title: 'Full output beyond preview',
          body: 'The preview shortens after 600 lines or 120,000 characters, while Copy output and Download data.json keep the complete result.',
        },
      ],
      faqsHeading: 'CSV / TSV to JSON',
      faqs: [
        {
          question: 'Why did every row land in a single JSON field?',
          answer: 'Auto-detect counts commas, tabs, semicolons, and pipes on line one only, including characters inside quotes. Choose the right Delimiter manually, run Convert to JSON again, and check the Parsed line above the output.',
        },
        {
          question: 'Which values convert to numbers or booleans?',
          answer: 'Plain numbers under 16 characters (including 0, 0.5, and 1e3) become numbers and lowercase true or false become booleans. True, TRUE, null, dates, and leading-zero digit strings like 00123 stay strings.',
        },
        {
          question: 'What happens to empty cells and duplicate headers?',
          answer: 'Empty or missing trailing cells become empty strings "", never null. Blank rows are skipped, extra cells beyond the header count are dropped, and duplicate column names keep only the last column.',
        },
        {
          question: 'Why does "42" in quotes still become a number?',
          answer: 'Quotes only protect commas and line breaks during CSV parsing, so the parser passes 42 to Type inference. Switch Type inference to Keep all values as strings when mixed columns must stay text.',
        },
      ],
      relatedSlugs: ['csv-validator', 'csv-cleaner', 'csv-to-sql'],
    },
  },
};

export default editorial;
