import { editDefinition } from '../../image/edit-tools';
import { defineTool } from '../../types';

const base = editDefinition('compress-image');

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      seo: {
        title: 'Compress Image to a File Size Limit | JPG & WebP',
        description: 'Fit a photo under an upload limit. Choose a file size, keep the original dimensions or allow resizing, and download a JPG or WebP directly in your browser.',
        heading: 'Compress image',
      },
      fields: {
        bytes: {
          label: 'Maximum bytes',
          hint: 'Pick a limit below or type an exact number of bytes. 1 KB = 1,000 bytes.',
        },
        output: { label: 'Output format', choices: { jpg: 'JPG', webp: 'WebP' } },
        downscale: {
          label: 'Allow smaller dimensions',
          hint: 'Only resize if reducing quality alone can’t meet your limit.',
        },
      },
      marketing: {
        subtitle: 'Set a size limit for your JPG or WebP and choose whether to keep the original dimensions.',
        howToHeading: 'How to compress an image',
        howToSteps: [
          'Choose one image from your device. The editor opens with a preview of your file.',
          'Pick a size limit or enter the exact number of bytes allowed. Choose JPG or WebP.',
          'Select Compress image. Check the file size and pixel dimensions before downloading your copy.',
        ],
        features: [],
        faqsHeading: 'Frequently asked questions',
        faqs: [
          {
            question: 'Will the file be exactly the size I choose?',
            answer: 'The limit is a maximum. The compressor tries different quality levels and checks the encoded file size. Your download may be smaller. If the file still exceeds the limit, you’ll see a message instead of an oversized download.',
          },
          {
            question: 'How do I enter a limit in KB or MB?',
            answer: 'Choose a size shortcut in the editor or type a whole number in Maximum bytes. Multiply KB by 1,000 or MB by 1,000,000. If the form gives an exact byte limit, use that number. The largest limit you can set is 16,777,216 bytes.',
          },
          {
            question: 'What if my photo looks blurry?',
            answer: 'Start again from the original and raise the file size limit if you can. If the form allows fewer pixels, try a smaller image. Check fine details such as signatures and small print at full size before submitting.',
          },
          {
            question: 'Why was my image rejected?',
            answer: 'Select one file up to 16 MB (16,777,216 bytes), with no side longer than 4,096 pixels and no more than 12.5 megapixels. These limits apply before compression. TIFF files must use 8-bit RGB or RGBA. For animated GIFs, animated WebP files and multipage TIFFs, only the first frame or page is saved.',
          },
          {
            question: 'Does my photo leave my device?',
            answer: 'Compression happens in your browser. The download keeps the displayed orientation and drops embedded camera and location metadata. If you choose Share privately, the finished file is uploaded for the recipient. Your original stays on your device.',
          },
        ],
        relatedSlugs: ['resize-image', 'crop-image', 'bulk-resize-images', 'png-to-jpg', 'heic-to-jpg', 'images-to-pdf'],
      },
    },
  },
});
