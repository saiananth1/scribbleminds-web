import { advancedPdfTool } from '../../pdf/advanced-definition';

export default advancedPdfTool('protect-pdf', 100, [{ id: 'password', kind: 'password', required: true, maxLength: 127 }], {
  title: 'Password Protect PDF',
  description: 'Require a password to open your PDF with AES-256 encryption. Your document and password stay on your device.',
  searchTerms: ['encrypt pdf', 'password protection', 'lock pdf', 'AES-256'],
  action: 'Protect PDF',
  fields: { password: { label: 'Open password', hint: 'Save this password somewhere safe. You will need it to open the exported copy.' } },
  limitations: ['Choose an unlocked PDF. Exporting rewrites the file and can invalidate existing certificate signatures.'],
  instructions: ['Choose a PDF and enter the password readers will use to open it.', 'Protect PDF and download the encrypted copy.'],
});
