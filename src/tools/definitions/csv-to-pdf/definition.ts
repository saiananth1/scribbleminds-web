import { documentDefinition } from '../../documents/browser-definition';

export default documentDefinition('csv-to-pdf', 'CSV', ['.csv'],
  'Turn a CSV spreadsheet into a printable PDF table in your browser.',
  ['Renders up to 200 rows and 12 columns with equal column widths.', 'Long cell values are clipped to fit the table.']);
