import { conversionDefinition } from '../../image/image-tool';
import { conversionMarketing } from '../../image/conversion-marketing';
import type { ToolMarketingContent } from '../../types';

const base = conversionDefinition('heic', 'jpg');
const baseMarketing: ToolMarketingContent = conversionMarketing('heic', 'jpg');

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'Convert HEIC to JPG for Upload Forms — iPhone Photos',
        description: 'Convert a still iPhone HEIC photo to JPG in your browser for forms and Windows. Keeps full dimensions, removes GPS metadata, no upload or sign-up.',
        heading: 'Convert HEIC to JPG',
      },
      searchTerms: ['heic to jpg', 'heic to jpeg', 'iphone photo to jpg', 'convert heic online'],
      marketing: {
        subtitle: 'Your iPhone saves space with HEIC, but many forms and Windows apps still ask for JPG. Convert a copy here, on your device, and keep the original photo untouched.',
        trustBullets: [
          'Convert one still HEIC or HEIF photo up to 16 MB, 4,096 px per side, and 12.5 MP',
          'Keeps the original display dimensions when Width and Height are blank',
          'Runs on your device — GPS and camera metadata are removed from the JPG',
        ],
        example: {
          title: 'A full-size iPhone photo, kept at full size',
          input: 'phone-size.heic\n4032 × 3024 px · 1,033,000 bytes · still HEIC photo',
          output: 'phone-size.jpg\n4032 × 3024 px JPEG · same display dimensions',
          note: 'Leave Width and Height blank to keep every pixel dimension at JPG quality 92. Measured on this photo: the 1,033,000-byte HEIC becomes a 1,548,491-byte JPG at full size — larger, because HEVC packs tighter than quality-92 JPEG. At quality 75 it becomes 551,943 bytes, and at Width 2016 it becomes 413,959 bytes (2016 × 1512 px). Check the downloaded size against your form limit before uploading.',
        },
        comparison: {
          title: 'Keep the HEIC original, submit the JPG copy',
          columns: ['', 'HEIC original', 'JPG copy'],
          rows: [
            ['Typical upload forms', 'Often rejected when the form lists only JPG or PNG', 'Accepted where the form lists JPG or JPEG'],
            ['Depth, HDR, and motion extras', 'The original can keep portrait depth maps, HDR gain maps, and Live Photo motion', 'Exports the primary still photo only — maps and motion are not carried over'],
            ['Size at the same dimensions', 'Usually smaller, because HEVC compression is efficient', 'Depends on the JPG quality you choose — compare the downloaded size with the form limit'],
          ],
        },
        features: [
          {
            icon: 'zap',
            title: 'How HEIC to JPG Conversion Works',
            body: 'iPhones set to High Efficiency save photos in the HEIF container (.heic or .heif still image). This tool decodes that primary still photo in your browser and writes a standard 8-bit sRGB JPG. Nothing is installed, uploaded, or signed into, and your original HEIC stays exactly as it was.',
          },
          {
            icon: 'layers',
            title: 'Orientation, Color, and What Is Left Out',
            body: 'The recorded orientation is applied to the pixels during decoding, so a portrait photo exports upright even when the destination ignores orientation tags. Colors are mapped to standard 8-bit sRGB. Only the primary still image is exported: portrait depth maps, HDR gain maps, and other auxiliary images are discarded, and HEVC image sequences are rejected.',
          },
          {
            icon: 'sliders',
            title: 'Encoding, File Size, and JPG Quality',
            body: 'JPG export is lossy. Leaving JPG quality blank uses quality 92; set 1–100 to trade size against detail. Optional Width and Height fit the photo inside those pixel limits without changing its shape. JPG has no transparency, which does not matter for ordinary opaque photos. Always compare the downloaded byte size with the limit printed on your form.',
            links: [
              { label: 'Compress Image', href: '/image-tools/compress-image/' },
              { label: 'Resize Image', href: '/image-tools/resize-image/' },
            ],
          },
          {
            icon: 'shield',
            title: 'Private On-Device Processing and Metadata Removal',
            body: 'Decoding and encoding run locally in your browser tab. GPS location, camera details, and embedded color profiles are stripped from the JPG, so where you took the photo is not handed to an upload form. The finished JPG is uploaded only if you explicitly choose Share privately.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
          {
            icon: 'wand',
            title: 'After Conversion: Submit, Resize, or Bundle',
            body: 'Open the downloaded JPG once to confirm it is upright and sharp, then choose that .jpg file in the form — not the original .heic. If the form then complains about bytes or pixels, those are separate rules: shrink the copy with Compress Image or Resize Image, or keep a lossless copy with HEIC to PNG.',
            links: [
              { label: 'HEIC to PNG', href: '/image-tools/heic-to-png/' },
              { label: 'Images to PDF', href: '/pdf-tools/images-to-pdf/' },
            ],
          },
        ],
        howToHeading: 'Convert an iPhone HEIC photo for a form',
        howToSteps: [
          'Choose one still HEIC or HEIF photo up to 16 MB. The photo must be no more than 4,096 px on either side and 12.5 megapixels.',
          'Leave Width, Height, and JPG quality blank to keep the full dimensions at quality 92, or set them to fit a form limit.',
          'Select Convert HEIC to JPG. The recorded orientation is applied and metadata is removed during conversion.',
          'Download the JPG, open it to check it is upright, and upload the .jpg copy. Keep the original HEIC unchanged.',
        ],
        artworkVariant: 'image-convert',
        faqsHeading: 'HEIC to JPG FAQs',
        faqs: [
          {
            question: 'Why did a website reject my iPhone photo?',
            answer: 'Check the format list on the form first. Many forms accept JPG or PNG but not HEIC, because older systems cannot decode the HEIF container. Renaming photo.heic to photo.jpg does not help: the contents are still HEIF, and forms that inspect the file bytes will reject it. Conversion writes a real JPEG. If the JPG is still rejected, read the size and pixel-dimension rules, which are separate limits.',
          },
          {
            question: 'Will a portrait photo stay upright, or export sideways?',
            answer: 'The orientation recorded with the photo is applied to the pixels while the HEIC is decoded, before metadata is stripped. The downloaded JPG therefore shows upright in apps that ignore orientation tags, instead of relying on those tags to rotate it later.',
          },
          {
            question: 'What happens to a Live Photo, Portrait mode depth, or HDR?',
            answer: 'Only the primary still photo is exported as JPG. Portrait depth maps, Apple HDR gain maps, motion, and other auxiliary images inside the HEIF file are discarded, because a JPG has nowhere to store them. Burst photos and HEVC image sequences are rejected with a still-image message. Keep the HEIC original if you need those extras.',
          },
          {
            question: 'What are the file and pixel limits?',
            answer: 'One file per conversion, up to 16 MB, 4,096 pixels on either side, and 12.5 megapixels in total. A 4032 × 3024 photo is about 12.2 megapixels, so it converts at full size. A 48 MP photo, or any photo wider than 4,096 px, exceeds these limits and is rejected before export; export a smaller copy from Photos first. The Width and Height fields shrink a photo that passes the limits — they do not rescue one that fails them.',
          },
          {
            question: 'Will the JPG be smaller than the HEIC?',
            answer: 'Not guaranteed. HEIC uses efficient HEVC compression, so at identical dimensions a quality-92 JPG can be larger than the original. If your form has a byte limit, lower the JPG quality or fit Width and Height before converting, then compare the downloaded size with the printed limit. Pixel dimensions stay unchanged when those fields are blank.',
          },
          {
            question: 'Does converting upload my photo or keep its location?',
            answer: 'No. Decoding and encoding run on your device, and embedded metadata such as GPS coordinates and camera details is removed from the JPG, which is exported as 8-bit sRGB. Very wide-gamut or HDR tones may shift slightly in that standard color space. Nothing leaves the browser unless you choose Share privately on the finished result.',
          },
          {
            question: 'Why is there no photo preview after I choose a HEIC file?',
            answer: 'Chrome, Edge, and Firefox cannot display HEIC files in a standard image preview, so the workspace shows a neutral file card instead of your photo. That does not affect conversion: decoding still runs in your browser, and the finished JPG is previewed with the result. In Safari, which decodes HEIC natively, you may see the photo itself before converting.',
          },
          {
            question: 'Should I switch my iPhone camera to Most Compatible instead?',
            answer: 'That Apple setting (Settings, then Camera, then Formats, then Most Compatible) makes new photos save as JPEG, but it does not change photos already saved as HEIC, and files take more space. If you only need one existing photo accepted by a form, converting a copy here is enough. When you copy existing photos to a computer over USB, the Automatic transfer option in the Photos settings converts HEIC files to JPG during import. Change the camera setting only if you want future photos to be JPG as well.',
          },
        ],
        relatedSlugs: baseMarketing.relatedSlugs,
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
