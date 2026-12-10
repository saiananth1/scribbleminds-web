import { defineTool } from '../../types';

export default defineTool({
  slug: 'fill-pdf-form',
  category: 'pdf',
  workflow: 'custom',
  copy: { en: {
    title: 'Fill PDF Form',
    description: 'Fill text fields, checkboxes, and choice fields in an interactive PDF and save an editable copy.',
    searchTerms: ['fill pdf', 'fill pdf form', 'acroform', 'fillable pdf'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'Supports unlocked PDFs up to 10 MB and 30 pages.',
      'Requires a standard interactive PDF form. Scanned or dynamic XFA forms use different field formats.',
      'Text entries use the standard Latin PDF font. Saving a copy can invalidate existing digital signatures.',
    ],
    instructions: ['Choose a fillable PDF.', 'Enter values in the fields beside the preview.', 'Save and download your completed form.'],
  } },
});
