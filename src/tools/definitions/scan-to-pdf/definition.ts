import { imageLimits } from '../../pdf/limits';
import { pdfWorkspace } from '../../pdf/tool-definitions';

export default pdfWorkspace('scan', {
  title: 'Scan to PDF',
  description: 'Photograph paper documents with your phone or choose existing photos and combine the pages into one PDF.',
  searchTerms: ['scan documents', 'camera scanner', 'photo scan pdf'],
  limitations: [
    imageLimits,
    'Camera access depends on your device and browser. If the camera is unavailable or produces HEIC, take or export a JPEG and choose it from your device.',
    'Pages are photo images with a white background, up to 2,400 pixels per side and 5 megapixels after conversion. Automatic edge correction and searchable text are unavailable here. The PDF can be up to 80 MB.',
  ],
  instructions: ['Use Camera for each paper page, or choose JPEG and PNG images already on your device.', 'Check orientation and order, and choose a paper size.', 'Save and download your scanned PDF.'],
});
