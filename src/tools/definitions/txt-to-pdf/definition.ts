import { documentDefinition } from '../../documents/browser-definition';

export default documentDefinition('txt-to-pdf', 'TXT', ['.txt'],
  'Turn a plain text file into a searchable, printable PDF in your browser.',
  ['Uses US Letter portrait pages, wraps long lines, and expands tabs into four spaces.']);
