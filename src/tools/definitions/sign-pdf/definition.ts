import { advancedPdfTool } from '../../pdf/advanced-definition';

export default advancedPdfTool('sign-pdf', 100, [{ id: 'name', kind: 'text', required: true, maxLength: 80 }], {
  title: 'Sign PDF',
  description: 'Add your own typed signature to the last page of a PDF in your browser. Download or share the signed copy.',
  searchTerms: ['sign pdf', 'add signature', 'sign document', 'personal signature'],
  action: 'Sign PDF',
  fields: { name: { label: 'Full name', hint: 'This name appears as your signature on the last page.' } },
  limitations: ['Adds a visible typed signature, not a certified digital signature.', 'Exporting rewrites the file and can invalidate existing certificate signatures.'],
  instructions: ['Choose a PDF and enter the name to sign with.', 'Sign PDF and download the signed copy.'],
});
