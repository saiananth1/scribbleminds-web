import { defineTool } from '../../types';

export default defineTool({
  slug: 'qr-scanner',
  category: 'utilities',
  workflow: 'custom',
  copy: {
    en: {
      title: 'QR Scanner',
      description: 'Read a QR code from a picture or scan it with your camera.',
      searchTerms: ['qr scanner', 'qr scanner'],
      processingNote: 'QR recognition runs in your browser. Only camera scanning asks for camera access.',
      limitations: ['Both methods require a browser with QR support in BarcodeDetector.'],
      instructions: [
        'Select Decode QR image and choose a picture, or use Start Camera Scan and allow camera access.',
        'Check the decoded text before copying the result or opening a link.',
      ],
    },
  },
});
