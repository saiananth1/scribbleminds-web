import { defineTool } from '../../types';
import { maxDimension, maxFileBytes, maxPixels } from './limits';

const megapixels = maxPixels / 1_000_000;
const pixelsPerSide = maxDimension.toLocaleString('en');

export default defineTool({
  slug: 'png-to-jpg',
  category: 'image',
  workflow: 'browser',
  maxTotalBytes: maxFileBytes,
  inputs: [{ id: 'image', accept: ['.png', 'image/png'], minFiles: 1, maxFiles: 1, maxFileBytes }],
  fields: [
    { id: 'width', kind: 'number', min: 1, max: maxDimension },
    { id: 'height', kind: 'number', min: 1, max: maxDimension },
    { id: 'quality', kind: 'number', min: 1, max: 100 },
  ],
  copy: {
    en: {
      title: 'Convert PNG to JPG',
      description: 'Convert a PNG image to a JPG in your browser. Keep the original pixel dimensions or set an optional size and quality, then download the JPEG directly.',
      searchTerms: ['png to jpeg', 'image conversion', 'change photo format', 'picture converter', 'transparent png to jpg'],
      processingNote: 'This tool processes files on your device.',
      limitations: [
        'Convert one still PNG up to 20 MB. Export a still frame before converting an animated PNG.',
        'Transparent areas become white.',
        'JPG uses lossy compression. Keep the original PNG if you need to preserve every detail.',
        'Set an optional width and height to resize before export; blank keeps the original size.',
        'Set an optional JPG quality from 1 to 100; blank keeps the default of 92.',
        `Use a still PNG up to ${megapixels} megapixels and ${pixelsPerSide} pixels on either side.`,
        'Embedded metadata such as location and camera details is removed.',
      ],
      instructions: [
        'Choose or drop a PNG image into the file picker.',
        'Adjust the size and quality options, or leave them blank for the defaults.',
        'Select Convert PNG to JPG.',
        'Download the JPG when it is ready.',
      ],
      action: 'Convert PNG to JPG',
      success: 'Your JPG is ready to download.',
      download: 'Download JPG',
      files: { image: { label: 'PNG image', choose: 'Choose PNG', formats: 'PNG (.png)' } },
      fields: {
        width: { label: 'Width (px)', hint: 'Leave blank to keep the original width. When both sides are set, the image fits inside them without changing shape.' },
        height: { label: 'Height (px)', hint: 'Leave blank to keep the original height.' },
        quality: { label: 'JPG quality', hint: 'JPEG quality from 1 to 100. Leave blank for the default of 92.' },
      },
      processorMessages: {
        invalid: 'This file could not be read as a PNG. Choose a valid PNG image and try again.',
        animation: 'This PNG is animated. Export a still PNG with your image editor and try again.',
        dimensions: `This image exceeds ${megapixels} megapixels or ${pixelsPerSide} pixels on one side. Resize it and try again.`,
        settings: 'Check the size and quality options and try again.',
        encode: 'Your browser could not create a JPG. Try a smaller PNG or retry in another browser.',
      },
      seo: {
        title: 'PNG to JPG Converter — Resize and Set Quality',
        description: 'Convert a PNG to JPG in your browser. Keep the original pixel dimensions or resize proportionally, adjust JPEG quality, and fill transparency with white.',
        heading: 'Convert PNG to JPG',
      },
      marketing: {
        subtitle: 'Create a JPG for a form, email, or website. Transparent parts of your PNG appear white in the downloaded image.',
        trustBullets: [
          'Converts one still PNG up to 20 MB',
          'Keeps the original dimensions if you leave size fields blank',
          'Converts and downloads on your device',
        ],
        example: {
          title: 'Fit a wide image inside a square size limit',
          input: 'Transparent PNG · 48 × 24 px\nWidth: 24 px · Height: 24 px',
          output: 'JPG · 24 × 12 px\nTransparent areas become white.',
          note: 'Width and height set the bounds. The image keeps its proportions and the download has no extra padding.',
        },
        limitations: [
          `The input and resized output can have up to ${megapixels} megapixels and ${pixelsPerSide} pixels on either side.`,
          'For an animated PNG (APNG), export a still frame from your editor and convert that frame.',
        ],
        features: [
          {
            icon: 'layers',
            title: 'Check whether the background needs to stay transparent',
            body: 'JPEG has no transparency channel. Fully transparent areas become white, and partially transparent edges are blended with white. Keep the PNG or use a format like WebP if the background needs to show through.',
          },
          {
            icon: 'sliders',
            title: 'Check the downloaded size before sending',
            body: 'JPG quality defaults to 92 and accepts whole numbers from 1 to 100. A small logo can grow when converted from PNG. If you have a byte limit, try a lower quality setting and check the result for blurred edges.',
          },
        ],
        howToHeading: 'Make a JPG from your PNG',
        howToSteps: [
          'Choose a still PNG.',
          'Leave the size fields blank for the original dimensions, or enter the largest width and height that fit.',
          'Select Convert PNG to JPG. Check the preview and download the JPG.',
        ],
        faqsHeading: 'PNG to JPG',
        faqs: [
          {
            question: 'Does JPG keep a transparent background?',
            answer: 'JPEG has no alpha channel. This converter blends transparency onto white before saving. Keep a copy of the PNG if you need the original background.',
          },
          {
            question: 'What happens if I enter just one dimension?',
            answer: 'The other dimension scales in proportion. Enter both dimensions to fit the image within both bounds. Results cannot exceed the pixel limits.',
          },
          {
            question: 'Why did the JPG file get larger?',
            answer: 'PNG can store small, flat-color graphics in very few bytes. JPG may use more bytes for the same picture, especially at a high quality setting. Check the output size before replacing the PNG.',
          },
          {
            question: 'Does the JPG keep the source metadata?',
            answer: 'The browser draws the image onto a fresh canvas and encodes a new JPG. Source fields such as embedded camera and location tags do not carry over.',
          },
        ],
      },
    },
  },
});
