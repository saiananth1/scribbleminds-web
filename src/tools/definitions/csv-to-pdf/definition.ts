import { documentDefinition } from '../../documents/browser-definition';
import { defineTool } from '../../types';

const base = documentDefinition(
  'csv-to-pdf',
  'CSV',
  ['.csv'],
  'Turn a CSV spreadsheet into a printable PDF table in your browser.',
  ['Use a comma-separated UTF-8 file. Large tables need more browser memory.'],
  { characters: 'A cell contains an unsupported character or line break. Check for emoji and multiline values.' },
);

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Turn CSV rows and columns into a printable PDF table.',
        features: [
          {
            icon: 'grid',
            title: 'Structured Tables With Bold Headers & Grid Borders',
            body: 'Row one is styled automatically in bold header type while every cell is framed inside crisp light-gray borders across US Letter portrait pages. Quoted values containing commas or escaped quotes are parsed accurately without breaking columns.',
          },
          {
            icon: 'shield',
            title: 'Keep Financial & Contact Data Off External Servers',
            body: 'Client lists, expense exports, and internal datasets never leave your browser tab during conversion. Scribbleminds parses your CSV and generates the PDF table locally using client-side JavaScript.',
          },
          {
            icon: 'sliders',
            title: 'Consistent Column Sizing & Overflow Protection',
            body: 'Columns share the printable page width evenly so tables stay balanced when viewed or printed. Long values wrap inside each cell. Extra columns continue on additional pages.',
          },
          {
            icon: 'pdf',
            title: 'Searchable Vector Table Text Across Multiple Pages',
            body: 'Search for currency codes, copy amounts and select text directly in the PDF. The converter embeds extra fonts when needed for symbols such as ₹, ₾ and ៛.',
          },
          {
            icon: 'layers',
            title: 'Pair Table Exports With Other PDF Tools',
            body: 'Combine an exported CSV report with cover memos, compress multi-page packets for email, or convert other text and image formats from one workspace.',
            links: [
              { label: 'PDF Converter', href: '/pdf-tools/pdf-converter/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
              { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
            ],
          },
          {
            icon: 'share',
            title: 'Fast Local Download',
            body: 'Save your newly generated PDF table right away.',
          },
        ],
        howToHeading: 'How to Convert a CSV Spreadsheet to PDF for Free',
        howToSteps: [
          'Drop a valid UTF-8 .csv file into the upload box, or click Choose CSV to browse your device.',
          'Click Convert CSV to PDF to parse quoted cells and lay out the bordered table locally in your browser.',
          'Download your printable PDF table immediately.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'CSV to PDF FAQs',
        faqs: [
          {
            question: 'How many rows, columns, and bytes can CSV to PDF handle?',
            answer:
              'There are no fixed CSV size, row, column or PDF page limits. Available memory on your device determines how large a file you can convert.',
          },
          {
            question: 'How does the tool format long cell text and columns?',
            answer:
              'Long values wrap onto additional lines. Wide tables print in groups of 12 columns. For example, a 15-column sheet prints columns 1–12 first, then columns 13–15.',
          },
          {
            question: 'Are quoted fields with commas and empty rows handled properly?',
            answer:
              'Yes. The built-in parser handles standard double-quoted CSV cells—including embedded commas like "Reyes, Amelia" and escaped "" quotes—while filtering out completely blank lines.',
          },
          {
            question: 'Which character sets and spreadsheet formats are supported?',
            answer:
              'Use a comma-separated UTF-8 CSV. The converter supports international currency symbols, accented Latin text, Cyrillic and Arabic. Some scripts, emoji and line breaks inside cells are unsupported.',
          },
          {
            question: 'Does Scribbleminds upload my CSV data to the cloud?',
            answer:
              'Never during conversion. Parsing and table rendering happen exclusively inside your browser tab. Data is never uploaded.',
          },
          {
            question: 'Can I edit or merge the resulting PDF table afterward?',
            answer:
              'Yes. All table text is selectable and searchable, and you can immediately pass your downloaded file into Merge PDFs or Compress PDF right on Scribbleminds—all free with no account required.',
          },
        ],
        relatedSlugs: ['pdf-converter', 'txt-to-pdf', 'html-to-pdf', 'merge-pdf', 'compress-pdf'],
      },
    },
  },
});
