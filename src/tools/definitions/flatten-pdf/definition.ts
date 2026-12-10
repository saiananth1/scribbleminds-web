import { advancedPdfTool } from '../../pdf/advanced-definition';

export default advancedPdfTool('flatten-pdf', 30, [{
  id: 'mode',
  kind: 'radio',
  initial: 'form',
  values: ['form', 'image'],
}], {
  title: 'Flatten PDF',
  description: 'Make completed PDF form entries permanent or create an image-based copy of each visible page.',
  searchTerms: ['flatten pdf', 'flatten form fields', 'make pdf static', 'rasterize pdf'],
  action: 'Flatten PDF',
  fields: {
    mode: {
      label: 'Flattening mode',
      hint: 'Form mode keeps searchable page text. Image mode removes selectable text, links, and interactive controls.',
      choices: {
        form: 'Make form entries permanent — keeps searchable text and links',
        image: 'Render pages as images — static copy, no selectable text or links',
      },
    },
  },
  limitations: [
    'Choose an unlocked PDF up to 10 MB and 30 pages.',
    'Form mode requires standard PDF fields with saved appearances. Other annotations remain interactive.',
    'Image mode preserves the visible page layout at up to 144 dpi and discards interactive document features.',
    'Exporting can invalidate existing digital signatures. Keep the original PDF.',
  ],
  instructions: [
    'Choose or drop an unlocked PDF.',
    'Pick a flattening mode based on whether you need searchable text or a static image of each page.',
    'Select Flatten PDF and download the separate copy.',
  ],
});
