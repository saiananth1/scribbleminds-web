import { documentDefinition } from '../../documents/browser-definition';

export default documentDefinition('html-to-pdf', 'HTML', ['.html', '.htm'],
  'Turn a saved HTML file into a searchable PDF of its readable text in your browser.',
  ['Extracts the page title and body text. Page styling, scripts, and remote images are not preserved.']);
