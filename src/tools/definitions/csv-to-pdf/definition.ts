import { documentDefinition } from '../../documents/browser-definition';
import { defineTool } from '../../types';

const base = documentDefinition(
  'csv-to-pdf',
  'CSV',
  ['.csv'],
  'Turn a CSV spreadsheet into a printable PDF table in your browser.',
  ['Renders up to 200 rows and 12 columns with equal column widths.', 'Long cell values are clipped to fit the table.'],
);

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Turn comma-separated .csv spreadsheets into neatly gridded, printable PDF tables right inside your browser—ideal for reports, contact lists, and exports without opening heavy spreadsheet apps.',
        trustBullets: [
          'Browser-only processing — sensitive spreadsheets stay on your device',
          'Crisp bordered table layout supporting up to 200 rows & 12 columns',
          'Instant PDF download on desktop and mobile with no account required',
        ],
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
            body: 'Columns share the printable page width evenly so tables stay balanced when viewed or printed. Cell values longer than 48 characters are cleanly shortened with an ellipsis so text never spills into neighboring cells.',
          },
          {
            icon: 'pdf',
            title: 'Searchable Vector Table Text Across Multiple Pages',
            body: 'Every cell is drawn using real embedded Helvetica text rather than a flat screenshot, letting colleagues search entries, copy table values, and print clean multi-page reports up to 50 pages.',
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
            title: 'Fast Local Download or Recipient-Locked Sharing',
            body: 'Save your newly generated PDF table right away, or use Share privately after conversion to send an expiring link that only one verified email recipient can open.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Convert a CSV Spreadsheet to PDF for Free',
        howToSteps: [
          'Drop a valid UTF-8 .csv file (up to 256 KiB) into the upload box, or click Choose CSV to browse your device.',
          'Check that your spreadsheet contains up to 200 non-empty rows, 12 or fewer columns, and Western European characters.',
          'Click Convert CSV to PDF to parse quoted cells and lay out the bordered table locally in your browser.',
          'Download your printable PDF table immediately, or choose Share privately to protect access for one recipient.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'CSV to PDF FAQs',
        faqs: [
          {
            question: 'How many rows, columns, and bytes can CSV to PDF handle?',
            answer:
              'Each conversion accepts one non-empty UTF-8 .csv file up to 256 KiB, with up to 200 non-empty rows and between 1 and 12 columns. PDF output is capped at 50 US Letter portrait pages; larger datasets should be split into smaller CSV files first.',
          },
          {
            question: 'How does the tool format long cell text and columns?',
            answer:
              'The usable US Letter width is divided equally across all detected columns, with a bold first row for headers and 0.75 pt borders around every cell. Strings exceeding 48 characters are truncated with an ellipsis (…) so rows stay tidy and readable.',
          },
          {
            question: 'Are quoted fields with commas and empty rows handled properly?',
            answer:
              'Yes. The built-in parser handles standard double-quoted CSV cells—including embedded commas like "Reyes, Amelia" and escaped "" quotes—while filtering out completely blank lines.',
          },
          {
            question: 'Which character sets and spreadsheet formats are supported?',
            answer:
              'Upload comma-separated UTF-8 .csv files containing ASCII or Western European characters supported by the embedded Helvetica fonts. Native .xlsx workbooks, semicolon-separated variants, emoji, and non-Latin scripts are not supported here.',
          },
          {
            question: 'Does Scribbleminds upload my CSV data to the cloud?',
            answer:
              'Never during conversion. Parsing and table rendering happen exclusively inside your browser tab. Data is only uploaded if you choose to create a private recipient-only share link after your PDF is generated.',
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
