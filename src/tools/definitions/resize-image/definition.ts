import { editDefinition } from '../../image/edit-tools';
import { defineTool } from '../../types';

const base = editDefinition('resize-image');

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      seo: {
        title: 'Resize Image by Pixels — Fit, Exact, or Percentage',
        description: 'Resize an image to exact pixels, fit within a maximum size without distortion, or scale by 1%–400%. Download a PNG processed on your device.',
        heading: 'Resize Image by Pixels',
      },
      marketing: {
        subtitle: 'Set exact pixel dimensions, fit an image inside a size limit, or scale it by percentage. Every mode saves a PNG.',
        trustBullets: [
          'JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, or TGA — one image up to 16 MiB and 12.5 megapixels',
          'Fit, Exact, or Percentage (1%–400%) sizing modes',
          'PNG download with transparency kept and metadata removed',
        ],
        comparison: {
          title: 'Which sizing mode matches the size you were given?',
          columns: ['Mode', 'Result for a 120 × 80 px image', 'Use it when'],
          rows: [
            ['Fit within dimensions', 'A 60 × 60 px box gives 60 × 40 px. The whole image stays in proportion; nothing is cropped or padded.', 'A form or template sets a maximum width, a maximum height, or both.'],
            ['Exact dimensions (both sides)', 'A 60 × 60 px box gives exactly 60 × 60 px, stretching the 3:2 image into a square.', 'Both pixel sides must match exactly, even if proportions change.'],
            ['Exact dimensions (one side)', 'Width 60 px alone gives 60 × 40 px. The blank side follows the original proportions.', 'You know only one required dimension for this mode.'],
            ['Percentage of original', '50% gives 60 × 40 px; 200% gives 240 × 160 px. Width and Height fields do not apply.', 'You want a smaller or larger copy based on the original size.'],
            ['Fill-and-crop (cover)', 'For a square that fills every pixel, crop to a square first and then set the final size.', 'You can trim edges to change the shape.'],
          ],
        },
        example: {
          title: 'Fit a 120 × 80 px image inside 60 × 60 px',
          input: 'scene.png — 120 × 80 px\nResize method: Fit within dimensions\nWidth (px): 60\nHeight (px): 60',
          output: 'scene-resize.png — 60 × 40 px, PNG\nProportions: 3:2 before and after\nCropped or padded: neither',
          note: 'The width reaches its 60 px limit first. The height scales by the same amount to 40 px.',
        },
        features: [
          {
            icon: 'sliders',
            title: 'Choose a maximum size or a fixed size',
            body: 'In Fit mode, one side can end up smaller than the width or height you typed because the original proportions are kept. Exact dimensions forces both typed sides at once, so check which kind of requirement you were given before choosing.',
            links: [
              { label: 'Crop Image', href: '/image-tools/crop-image/' },
              { label: 'Bulk Resize Images', href: '/image-tools/bulk-resize-images/' },
            ],
          },
          {
            icon: 'image',
            title: 'Check sharpness after enlarging',
            body: 'Fit and Exact can set dimensions larger than the original, and Percentage runs from 1% to 400%. Lanczos resampling estimates the new pixels from the ones already there, so a large enlargement can look soft. The result must still fit within 4,096 px per side and 12.5 megapixels.',
          },
          {
            icon: 'shield',
            title: 'Export a still PNG with transparency',
            body: 'Every download is an 8-bit sRGB PNG, so transparent areas stay transparent and embedded camera or location metadata is removed. An animated GIF or WebP exports its first displayed frame as a still, and a multi-page TIFF exports its first page.',
          },
        ],
        howToHeading: 'Resize an image by pixels or percentage',
        howToSteps: [
          'Choose one JPG, PNG, WebP, AVIF, GIF, TIFF, HEIC, BMP, or TGA image up to 16 MiB, or drag it into the workspace.',
          'Pick Fit within dimensions, Exact dimensions, or Percentage of original. For a dimension mode, enter a width, a height, or both; in Percentage mode, enter 1%–400%.',
          'Select Resize image, check the downloaded dimensions, and download the PNG. Use Compress Image afterwards if you also need a byte limit.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Resize Image',
        faqs: [
          {
            question: 'How do I resize to exact pixels without stretching the image?',
            answer: 'Use Fit within dimensions and enter the pixel width, the pixel height, or both. Proportions are kept, so the side you did not set — or the less restrictive side of a pair — is calculated from the original. Exact dimensions only keeps proportions when just one side is filled; filling both sides forces both numbers even when the shape changes.',
          },
          {
            question: 'What is the difference between fit and fill when resizing?',
            answer: 'The words are used inconsistently elsewhere, so check what this tool does rather than the label. Fit scales the whole image inside your width and height without cropping or padding. Exact dimensions with both sides fills the pixel grid by stretching or squeezing. There is no fill-and-crop (cover) mode and no padding mode here: crop first with Crop Image if edges may be removed to reach a shape.',
          },
          {
            question: 'Can I enlarge an image with Resize Image, and will it look sharper?',
            answer: 'Yes, within the output limits. Fit and Exact can request dimensions larger than the original, and Percentage goes up to 400%. Enlarging only estimates new pixels from existing ones, so detail is not recovered and the result can look soft, especially after a large increase. Outputs are capped at 4,096 px per side and 12.5 megapixels.',
          },
          {
            question: 'What happens when I enter only a width or only a height?',
            answer: 'In Fit and in Exact, one filled side is enough: the blank side is scaled by the same factor and rounded to whole pixels, with a minimum of 1 px. Percentage mode scales both sides by the same percentage instead. Leaving both dimension fields blank in Fit or Exact gives a settings error asking you to check the image settings.',
          },
          {
            question: 'What output format and limits should I expect?',
            answer: 'The download is always an 8-bit sRGB PNG named from your file, such as scene-resize.png, and transparency is preserved. The input must be at most 16 MiB. Both input and output have a 4,096 px limit per side and a 12.5 megapixel limit. Animated GIF and WebP inputs are limited to 48 frames and 12 million frame pixels and export the first displayed frame; multi-page TIFFs export the first page. Animated PNG (APNG) and AVIF/HEIC sequences are rejected rather than silently truncated to one frame, and SVG, PSD, CR2, DNG, and ICO files are not accepted here — convert those with their dedicated tools first.',
          },
          {
            question: 'Does Resize Image upload my photo or keep its metadata?',
            answer: 'Resizing runs on your device and the download stays local. EXIF orientation is applied before resizing, then embedded metadata such as camera and location details is removed from the PNG. If you need a JPG or a file-size ceiling after resizing, send the PNG to PNG to JPG or Compress Image. Creating a private share link is a separate action.',
          },
        ],
        relatedSlugs: ['bulk-resize-images', 'compress-image', 'crop-image', 'upscale-image', 'rotate-image', 'png-to-jpg'],
      },
    },
  },
});
