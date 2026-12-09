import { defineTool } from '../../types';
import { conversionMarketing } from '../../image/conversion-marketing';
import { maxDimension, maxFileBytes, maxPixels } from './limits';

const megapixels = maxPixels / 1_000_000;
const pixelsPerSide = maxDimension.toLocaleString('en');

export default defineTool({
  slug: 'png-to-jpg',
  category: 'image',
  workflow: 'browser',
  maxTotalBytes: maxFileBytes,
  inputs: [{ id: 'image', accept: ['.png', 'image/png'], minFiles: 1, maxFiles: 1, maxFileBytes }],
  copy: {
    en: {
      title: 'Convert PNG to JPG',
      description: 'Convert a PNG image to a JPG in your browser. Keep the original pixel dimensions and download the JPEG directly.',
      searchTerms: ['png to jpeg', 'image conversion', 'change photo format', 'picture converter'],
      processingNote: 'This tool processes files on your device.',
      limitations: [
        'Transparent areas become white.',
        'JPG uses lossy compression. Keep the original PNG if you need to preserve every detail.',
        `Use a still PNG up to ${megapixels} megapixels and ${pixelsPerSide} pixels on either side.`,
      ],
      instructions: [
        'Choose or drop a PNG image into the file picker.',
        'Select Convert PNG to JPG.',
        'Download the JPG when it is ready.',
      ],
      action: 'Convert PNG to JPG',
      success: 'Your JPG is ready to download.',
      download: 'Download JPG',
      files: { image: { label: 'PNG image', choose: 'Choose PNG', formats: 'PNG (.png)' } },
      processorMessages: {
        invalid: 'This file could not be read as a PNG. Choose a valid PNG image and try again.',
        animation: 'This PNG is animated. Export a still PNG with your image editor and try again.',
        dimensions: `This image exceeds ${megapixels} megapixels or ${pixelsPerSide} pixels on one side. Resize it and try again.`,
        encode: 'Your browser could not create a JPG. Try a smaller PNG or retry in another browser.',
      },
      marketing: conversionMarketing('png', 'jpg'),
    },
  },
});
