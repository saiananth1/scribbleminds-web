import { advancedPdfTool } from '../../pdf/advanced-definition';

export default advancedPdfTool('unlock-pdf', 100, [{ id: 'password', kind: 'password', required: true, maxLength: 127 }], {
  title: 'Unlock PDF',
  description: 'Use the PDF’s password to download a copy without encryption. Your document and password stay on your device.',
  searchTerms: ['remove PDF password', 'decrypt pdf', 'unlock protected pdf'],
  action: 'Unlock PDF',
  fields: { password: { label: 'PDF password', hint: 'Use the open or owner password. For a PDF that opens with editing restrictions, use the owner password.' } },
  limitations: ['Works with standard PDF password encryption. Certificate-encrypted PDFs require their original reader.'],
  instructions: ['Choose a protected PDF and enter its applicable password.', 'Unlock PDF and download a copy that opens without a password.'],
});
