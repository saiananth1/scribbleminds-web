import { editDefinition } from '../../image/edit-tools';
import { defineTool } from '../../types';

const base = editDefinition('bulk-resize-images');

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Apply one consistent width, height, or percentage resize setting to up to 10 images at once and download each crisp lossless PNG inside your browser—free, fast, and with zero server uploads.',
        trustBullets: [
          'Batch-process up to 10 images per run (32 MiB input cap, 48 MiB output cap)',
          'Applies one uniform Fit, Exact, or Percentage setting via local WebAssembly',
          'Individual lossless PNG downloads with final pixel dimensions shown per image',
        ],
        features: [
          {
            icon: 'layers',
            title: 'Resize Up to 10 Images in One Pass',
            body: 'Prepare product galleries, blog screenshots, or document scans together instead of repeating single edits. Add up to 10 JPG, PNG, WebP, AVIF, GIF, TIFF, or HEIC images—up to 16 MiB per file and 32 MiB combined input.',
          },
          {
            icon: 'sliders',
            title: 'Uniform Fit, Exact, or Percentage Controls',
            body: 'Use Fit within dimensions to standardize mixed portrait and landscape images inside one max box, Exact dimensions when every file needs identical width and height pixels, or Percentage of original (1% to 400%).',
          },
          {
            icon: 'zap',
            title: 'Resilient Batch Processing With Clear Warnings',
            body: 'Each photo is resized sequentially with Lanczos filtering in a local Web Worker. If one item in a multi-file batch exceeds pixel limits or would push total downloads past 48 MiB, a warning identifies it while valid files still finish.',
          },
          {
            icon: 'image',
            title: 'Lossless PNG Outputs With Transparent Alpha',
            body: 'Every image exports as an 8-bit sRGB PNG with EXIF orientation applied, transparency preserved, and duplicate output names auto-numbered. Each file gets its own Download image button with exact pixel dimensions.',
            links: [
              { label: 'Resize Image', href: '/image-tools/resize-image/' },
              { label: 'Compress Image', href: '/image-tools/compress-image/' },
            ],
          },
          {
            icon: 'shield',
            title: 'Zero Server Queue—100% Browser Memory',
            body: 'Your batch never leaves your device during processing, avoiding cloud wait queues and third-party storage. Embedded location and camera metadata is stripped from every exported PNG automatically.',
          },
          {
            icon: 'devices',
            title: 'Download Separately, Merge to PDF, or Share',
            body: 'Save each resized PNG straight to Chrome, Safari, Firefox, or Edge on mobile or desktop, combine finished images with Images to PDF, or click Share privately on any individual result up to 10 MB.',
            links: [
              { label: 'Images to PDF', href: '/pdf-tools/images-to-pdf/' },
              { label: 'Shared files', href: '/shared-files/' },
            ],
          },
        ],
        howToHeading: 'How to Bulk Resize Up to 10 Images for Free',
        howToSteps: [
          'Click Choose images or drag 1 to 10 supported files (up to 16 MiB each and 32 MiB combined) into the workspace.',
          'Select your Resize method: Fit within dimensions, Exact dimensions, or Percentage of original.',
          'Enter Width (px), Height (px), or Scale (%)—the same configuration applies uniformly to every image in the batch.',
          'Click Bulk resize images to process locally, review each output size and pixel dimension, and save each PNG.',
        ],
        artworkVariant: 'image-edit',
        faqsHeading: 'Bulk Resize Images FAQs',
        faqs: [
          {
            question: 'What are the file count, 32 MiB input, and 48 MiB download limits?',
            answer:
              'Each batch accepts between 1 and 10 image files, up to 16 MiB per file and 32 MiB total input size across the selection. Combined exported PNG downloads are capped at 48 MiB per batch; if an output would exceed 48 MiB, that file is skipped with a clear warning while previously resized images remain downloadable.',
          },
          {
            question: 'Do resized batch outputs download as a ZIP or individual PNGs?',
            answer:
              'Each resized image appears as an individual lossless 8-bit sRGB PNG row with its own Download image link, final size, and width × height pixel dimensions (plus duplicate suffixes such as -2 if input names collide). There is no ZIP bundling step, so you can save or share any output directly.',
          },
          {
            question: 'How should I resize a mixed batch of horizontal and vertical images?',
            answer:
              'Choose Fit within dimensions and specify both Width (px) and Height (px) as upper bounds—or fill just one side. Every photo scales proportionally without distortion. Avoid Exact dimensions with both sides filled unless you intentionally want dissimilar aspect ratios stretched to identical pixel dimensions.',
          },
          {
            question: 'What happens if one image in my batch is corrupted, oversized, or animated?',
            answer:
              'In multi-file runs, an individual file that cannot decode or exceeds 4,096 pixels per side / 12.5 megapixels triggers a per-file warning without aborting the rest of your batch. Animated GIF or WebP files (up to 48 frames / 12 million frame pixels) and multi-page TIFFs export their first frame or page.',
          },
          {
            question: 'Are my batch photos uploaded to external servers?',
            answer:
              'Never during resizing. All decoding and Lanczos scaling happen locally in your browser via WebAssembly, and embedded GPS or camera metadata is stripped on export. Only clicking Share privately on an individual output up to 10 MB uploads that file to host a recipient-verified link.',
          },
          {
            question: 'When should I use single-image Resize image instead of Bulk resize images?',
            answer:
              'Use Resize image when you want to see a visual preview of your picture alongside the width and height controls before exporting, or when each image needs different dimensions rather than one shared batch rule.',
          },
        ],
        relatedSlugs: ['resize-image', 'compress-image', 'crop-image', 'images-to-pdf', 'rotate-image', 'png-to-jpg'],
      },
    },
  },
});
