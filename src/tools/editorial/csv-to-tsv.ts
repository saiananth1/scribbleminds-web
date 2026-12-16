import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV to TSV Converter — Tab-Delimited Tables',
      description: 'Convert comma, semicolon, or pipe CSV data into tab-separated TSV rows with minimal tab quoting, 100-row table preview, and Copy output.',
    },
    marketing: {
      subtitle: 'Turn comma-separated rows into tab-delimited text for spreadsheet pasting while keeping comma-filled values in one cell.',
      howToHeading: 'Convert CSV rows to tab-separated TSV',
      howToSteps: [
        'Paste delimited text into CSV input, or use Or import CSV file to load a .csv or .txt file.',
        'Select Convert to TSV to detect the source delimiter from row one and convert cells to tabs.',
        'Review the output table preview, then copy the TSV text with Copy output.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Minimal quoting around tab fields',
          body: 'Unquotes comma-bearing cells such as "Lopez, Marta" into plain text and quotes fields only when tabs, quotes, or newlines appear.',
        },
        {
          icon: 'search',
          title: 'Auto-detected input separators',
          body: 'Reads commas, semicolons, pipes, or tabs from the first line so mixed delimiter exports convert straight to TSV.',
        },
        {
          icon: 'grid',
          title: 'Leading zeros and spacing preserved',
          body: 'Drops blank rows and normalizes CRLF to LF while keeping cell padding, doubled quotes, and codes like 00123.',
        },
      ],
      faqsHeading: 'CSV to TSV Converter questions',
      faqs: [
        {
          question: 'Why were quotes removed around names containing commas?',
          answer: 'In tab-separated TSV, commas are plain characters instead of column dividers, so "Lopez, Marta" converts cleanly to Lopez, Marta. Quotes remain only when a cell contains a tab character, a double quote, or a line break.',
        },
        {
          question: 'What happens if line one is blank or has quoted commas in a semicolon file?',
          answer: 'Delimiter detection inspects only the first line and counts separators inside quotes too. Remove any blank line above your header and make sure row one uses your true delimiter before converting.',
        },
        {
          question: 'Why is there no Download TSV button?',
          answer: 'CSV to TSV Converter outputs copyable text and a 100-row preview table via Copy output rather than generating a file download, ready to paste into Excel, Google Sheets, or a text editor.',
        },
      ],
      relatedSlugs: ['tsv-to-csv', 'csv-delimiter-converter', 'csv-formatter'],
    },
  },
};

export default editorial;
