import { conversionDefinition } from '../../image/image-tool';
import { conversionMarketing } from '../../image/conversion-marketing';
import type { ToolMarketingContent } from '../../types';

const base = conversionDefinition('jpg', 'png');
const baseMarketing: ToolMarketingContent = conversionMarketing('jpg', 'png');

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'JPG to PNG — Keep Every Pixel, Expect a Bigger File',
        description: 'Convert JPG photos to lossless PNG in your browser at the same display dimensions. PNG stops further quality loss on re-saving — and usually makes photo files larger, not smaller.',
        heading: 'Convert JPG to PNG',
      },
      searchTerms: ['jpg to png', 'jpeg to png', 'convert jpg to png online', 'jpg picture to png'],
      marketing: {
        subtitle: 'Turn a JPG into a lossless PNG copy for editing, archiving, or tools that require PNG — at the same display dimensions, on your device.',
        trustBullets: [
          'Decode once, store losslessly: the PNG keeps the JPG’s decoded pixels exactly',
          'Same display dimensions by default, upright even when the JPG relies on an orientation tag',
          'No transparency is created — a JPG has none to preserve',
        ],
        example: {
          title: 'A photo JPG becomes a much larger PNG',
          input: 'photo-noise.jpg · JPG · stored 800 × 600 px, EXIF orientation 6 · 398,234 bytes',
          output: 'photo-noise.png · PNG · 600 × 800 px · 1,425,625 bytes\nWith Width 400: 400 × 533 px · 582,280 bytes',
          note: 'The PNG is about 3.6× the JPG’s size: lossless storage keeps every decoded pixel, including photographic grain that JPG compression smoothed away. It cannot restore detail the original JPG already discarded. The dimensions swap because the recorded orientation is applied to the pixels.',
        },
        comparison: {
          title: 'What changes — and what does not',
          columns: ['', 'JPG original', 'PNG copy'],
          rows: [
            ['Stored pixels', 'The decoded photo after lossy compression.', 'Exactly those decoded pixels, stored losslessly.'],
            ['Detail', 'Whatever survived the original JPG compression.', 'No new detail appears; later re-saves lose none.'],
            ['File size', 'Compact — often several times smaller for photos.', 'Usually larger for photos; smaller only for very flat graphics.'],
            ['Transparency', 'None — JPG has no alpha channel.', 'Still none. Conversion does not cut out a background.'],
          ],
        },
        features: [
          {
            icon: 'layers',
            title: 'Lossless from here on',
            body: 'Decoding happens once: the JPG’s pixels are written into PNG without another lossy pass, so edges and colors stop degrading when you save again in an editor. Conversion cannot recover detail the original JPG already threw away or sharpen its compression artifacts — the PNG faithfully preserves the decoded picture, artifacts included.',
          },
          {
            icon: 'sliders',
            title: 'Same size by default; fit inside smaller dimensions if needed',
            body: 'Leave Width and Height blank to keep the display dimensions, with recorded EXIF orientation applied (a stored 800 × 600 photo with orientation 6 exports as 600 × 800). Set Width or Height to fit proportionally inside a smaller box — a 400 px width turns that photo into 400 × 533. There is no quality slider: PNG has none to set.',
          },
          {
            icon: 'shield',
            title: 'Opaque pixels and stripped metadata',
            body: 'A JPG carries no transparency, so the PNG is fully opaque — converting never invents an alpha channel or removes a background. Camera and location metadata are not copied into the 8-bit sRGB export; the measured example’s PNG carries no EXIF. Processing runs on your device, and only Share privately uploads the finished PNG.',
            links: [{ label: 'Remove Image Background', href: '/image-tools/remove-image-background/' }],
          },
        ],
        howToHeading: 'Convert a JPG to a lossless PNG',
        howToSteps: [
          'Choose one JPG up to 16 MB, no more than 4,096 px on either side and 12.5 megapixels.',
          'Leave Width and Height blank for the original display dimensions, or set them to fit inside smaller dimensions.',
          'Select Convert JPG to PNG.',
          'Download the PNG and compare its byte size with the JPG before using it — photo PNGs are usually several times larger.',
        ],
        artworkVariant: 'image-convert',
        faqsHeading: 'JPG to PNG',
        faqs: [
          {
            question: 'Will converting JPG to PNG improve quality?',
            answer: 'No. The JPG is decoded once and its pixels are stored losslessly, so the PNG looks exactly like the decoded JPG — including any compression artifacts already present. Detail the original JPG discarded does not come back. The gain is that future saves in an editor will not keep degrading the image.',
          },
          {
            question: 'Why is the PNG larger than my JPG?',
            answer: 'PNG keeps every decoded pixel, including grain and noise that JPG compression smoothed away. In the measured example a 398,234-byte photo JPG became a 1,425,625-byte PNG (about 3.6×) at the same display dimensions. Very flat graphics can go the other way — the repository’s flat 48 × 24 JPG fixture (721 bytes) becomes a 142-byte PNG.',
          },
          {
            question: 'Does the PNG gain transparency?',
            answer: 'No. JPG has no alpha channel, so there is nothing to preserve and conversion invents none: the PNG is fully opaque, background included. To turn a background transparent, remove it as its own step with Remove Image Background instead of relying on format conversion.',
          },
          {
            question: 'Will dimensions and orientation stay the same?',
            answer: 'Display dimensions stay the same by default. Recorded EXIF orientation is applied to the pixels, so a photo stored as 800 × 600 with orientation 6 exports as an upright 600 × 800 PNG. Optional Width and Height fields fit the result proportionally inside smaller dimensions (400 × 533 in the example) without distorting it.',
          },
          {
            question: 'What happens to metadata such as GPS location?',
            answer: 'The PNG is exported as standard 8-bit sRGB without EXIF or ICC metadata: camera details and GPS coordinates from the JPG are not carried over, after orientation has been applied to the pixels. The measured outputs carry no EXIF chunk.',
          },
          {
            question: 'Is my JPG uploaded during conversion?',
            answer: 'No. Decoding, optional resizing, and PNG encoding run in your browser tab. Nothing is sent anywhere unless you choose Share privately on the finished PNG, which uploads that result — not your original JPG — for the verified recipient you name.',
          },
        ],
        relatedSlugs: baseMarketing.relatedSlugs,
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
