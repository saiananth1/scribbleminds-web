import { advancedPdfTool } from '../../pdf/advanced-definition';

export const ocrPageLimit = 10;

export default advancedPdfTool('pdf-ocr', ocrPageLimit, [], {
  title: 'Make PDF Searchable',
  description: 'Recognize printed English text on scanned PDF pages so you can search and select it.',
  searchTerms: ['pdf ocr', 'make pdf searchable', 'recognize text', 'search scanned pdf'],
  action: 'Recognize text',
  limitations: [
    'Choose an unlocked PDF up to 10 MB and 10 pages.',
    'Recognizes printed English on pages without selectable text. Pages with existing selectable text are kept as-is.',
    'Clear, upright scans give better results. Review recognized text for errors.',
  ],
  instructions: ['Choose a scanned PDF.', 'Select Recognize text to process it on your device.', 'Download the searchable PDF and check the text in your reader.'],
});
