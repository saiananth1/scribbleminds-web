import type { BrowserTool, ToolField } from '../types';
import { imageDefinition } from './image-tool';
import { basicInputs, colorNote, frameNote, limitsNote } from './formats';

type Labels = NonNullable<BrowserTool['copy']['en']['fields']>;
type LabeledField = [ToolField, Labels[string]];

const number = (id: string, label: string, min: number, max: number, initial?: number, hint?: string): LabeledField =>
  [{ id, kind: 'number', min, max, initial }, { label, hint }];
const select = (id: string, label: string, choices: Record<string, string>, initial: string): LabeledField =>
  [{ id, kind: 'select', values: Object.keys(choices), initial }, { label, choices }];
const checkbox = (id: string, label: string, hint?: string): LabeledField =>
  [{ id, kind: 'checkbox' }, { label, hint }];
const area: LabeledField[] = [
  number('left', 'Left edge (%)', 0, 99, 0),
  number('top', 'Top edge (%)', 0, 99, 0),
  number('area-width', 'Area width (%)', 1, 100, 50),
  number('area-height', 'Area height (%)', 1, 100, 50),
];
const resize: LabeledField[] = [
  select('mode', 'Resize method', { fit: 'Fit within dimensions', exact: 'Exact dimensions', scale: 'Percentage of original' }, 'fit'),
  number('width', 'Width (px)', 1, 4096, undefined, 'Enter a width, a height or both for a dimension-based resize.'),
  number('height', 'Height (px)', 1, 4096),
  number('scale', 'Scale (%)', 1, 400, 50, 'Used when you select Percentage of original.'),
];
const textSettings: LabeledField[] = [
  select('position', 'Text placement', { top: 'Top', center: 'Center', bottom: 'Bottom' }, 'bottom'),
  select('text-color', 'Text color', { white: 'White', black: 'Black' }, 'white'),
  number('text-size', 'Text size (%)', 3, 40, 12, 'Measured as a percentage of the shorter image side.'),
];

const editors = {
  'compress-image': {
    title: 'Compress image',
    description: 'Set a maximum file size in bytes and download a JPG or WebP that fits your limit.',
    guide: 'Set the maximum number of bytes. Allow smaller dimensions if the upload also accepts a smaller image.',
    limits: ['JPG and WebP compression can reduce image quality. JPG fills transparent areas with white. WebP keeps transparency.',
      'When the encoder cannot reach your ceiling, the tool shows an error so you can adjust the options.'],
    fields: [
      number('bytes', 'Maximum bytes', 1, 16_777_216, 250_000),
      select('output', 'Output format', { jpg: 'JPG', webp: 'WebP' }, 'jpg'),
      checkbox('downscale', 'Allow smaller dimensions', 'Only used when reducing quality cannot meet the ceiling.'),
    ],
    searchTerms: ['image compressor', 'compress image to target size', 'maximum file size', 'reduce image kb'],
  },
  'resize-image': {
    title: 'Resize image',
    description: 'Set a width and height or scale an image by a percentage and download a PNG.',
    guide: 'Choose whether to fit within dimensions, set exact dimensions or resize by a percentage.',
    limits: ['Exact dimensions with both sides specified can change the aspect ratio.'],
    fields: resize,
  },
  'bulk-resize-images': {
    title: 'Bulk resize images',
    description: 'Apply one size or scale setting to up to 10 images and download the resized PNGs.',
    guide: 'Choose a resize method. The same settings apply to every image, and each output has its own download.',
    limits: ['Exact dimensions with both sides specified can change the aspect ratio. A batch can use 32 MiB of input and return up to 48 MiB of downloads.'],
    fields: resize,
    fileCount: 10,
  },
  'crop-image': {
    title: 'Crop image',
    description: 'Select the part of a picture to keep and download the cropped area as a PNG.',
    guide: 'Adjust the crop rectangle in percentages from the top left. The outline shows the part that will stay.',
    limits: [],
    fields: area,
    region: true,
  },
  'rotate-image': {
    title: 'Rotate image',
    description: 'Turn a photo a quarter turn or half turn and download it as a PNG.',
    guide: 'Choose the angle. A quarter turn swaps the image width and height.',
    limits: [],
    fields: [select('angle', 'Rotation', { '90': '90° clockwise', '270': '90° counterclockwise', '180': '180°' }, '90')],
  },
  'flip-image': {
    title: 'Flip image',
    description: 'Mirror an image horizontally or vertically and download it as a PNG.',
    guide: 'Choose left to right for a horizontal mirror, or top to bottom for a vertical flip.',
    limits: [],
    fields: [select('direction', 'Flip direction', { horizontal: 'Left to right', vertical: 'Top to bottom' }, 'horizontal')],
  },
  'watermark-image': {
    title: 'Watermark image',
    description: 'Add a text or logo watermark to a picture and choose its placement, size and opacity.',
    guide: 'Pick a text or logo mark, then choose where and how prominently it appears.',
    limits: ['The mark becomes part of the exported PNG.', 'Logo mode stamps a second image file chosen below.'],
    fields: [
      select('watermark-mode', 'Watermark type', { text: 'Text', logo: 'Logo image' }, 'text'),
      [{ id: 'text', kind: 'text', required: true, maxLength: 100 }, { label: 'Watermark text' }],
      ...textSettings,
      select('logo-corner', 'Logo corner', { 'top-left': 'Top left', 'top-right': 'Top right', 'bottom-left': 'Bottom left', 'bottom-right': 'Bottom right' }, 'bottom-right'),
      number('logo-size', 'Logo size (%)', 5, 50, 20, 'Logo width as a percentage of the image width.'),
      number('opacity', 'Watermark opacity (%)', 10, 100, 50),
    ],
  },
  'photo-editor': {
    title: 'Edit photo',
    description: 'Adjust brightness, contrast and saturation, and add a caption to your image.',
    guide: 'Adjust your photo and optionally add text. Saturation at 0 makes the photo grayscale.',
    limits: ['Adjustments and text are applied to a new PNG.'],
    fields: [
      number('brightness', 'Brightness', -100, 100, 0),
      number('contrast', 'Contrast', -100, 100, 0),
      number('saturation', 'Saturation (%)', 0, 200, 100),
      [{ id: 'text', kind: 'text', maxLength: 100 }, { label: 'Caption text' }],
      ...textSettings,
    ],
  },
  'blur-faces': {
    title: 'Blur faces',
    description: 'Place up to three boxes over faces and blur them together in one downloadable PNG.',
    guide: 'Position the first box over a face, tick extra boxes to cover more faces, and select a blur strength. All chosen areas blur in one run.',
    limits: ['You select each face manually. Check the download before sharing, since some details may remain recognizable.',
      'Extra boxes stay off until you tick their include box.'],
    fields: [
      ...area,
      number('strength', 'Blur strength (%)', 1, 100, 75),
      checkbox('include-second', 'Include second area', 'Blur a second box in the same run.'),
      number('left-2', 'Second area left edge (%)', 0, 99, 50),
      number('top-2', 'Second area top edge (%)', 0, 99, 50),
      number('area-width-2', 'Second area width (%)', 1, 100, 50),
      number('area-height-2', 'Second area height (%)', 1, 100, 50),
      checkbox('include-third', 'Include third area', 'Blur a third box in the same run.'),
      number('left-3', 'Third area left edge (%)', 0, 99, 25),
      number('top-3', 'Third area top edge (%)', 0, 99, 25),
      number('area-width-3', 'Third area width (%)', 1, 100, 50),
      number('area-height-3', 'Third area height (%)', 1, 100, 50),
    ],
    region: true,
  },
  'remove-image-background': {
    title: 'Remove image background',
    description: 'Make a connected, similar-colored background transparent and download a PNG.',
    guide: 'Pick a corner with the background color. Increase tolerance to remove a wider range of colors.',
    limits: ['Works best with a solid, contrasting background that touches the selected corner. Similar-colored parts of the subject can also disappear.',
      'Background removal supports up to 4 megapixels.'],
    fields: [
      select('corner', 'Background color sample', {
        'top-left': 'Top left corner', 'top-right': 'Top right corner', 'bottom-left': 'Bottom left corner', 'bottom-right': 'Bottom right corner',
      }, 'top-left'),
      number('tolerance', 'Color tolerance (%)', 0, 100, 15),
    ],
  },
  'upscale-image': {
    title: 'Upscale image',
    description: 'Enlarge a picture to two, three or four times its original dimensions.',
    guide: 'Choose an enlargement that fits within the output limits.',
    limits: ['Lanczos interpolation estimates new pixels from the existing image. The enlarged PNG can still look soft.'],
    fields: [select('factor', 'Enlargement', { 2: '2×', 3: '3×', 4: '4×' }, '2')],
  },
} satisfies Record<string, {
  title: string;
  description: string;
  guide: string;
  limits: string[];
  fields: LabeledField[];
  fileCount?: number;
  searchTerms?: string[];
  region?: true;
}>;

export function editDefinition(slug: keyof typeof editors) {
  const editor = editors[slug];
  return imageDefinition(slug, {
    inputs: basicInputs,
    title: editor.title,
    description: editor.description,
    fields: editor.fields.map(([field]) => field),
    fieldLabels: Object.fromEntries(editor.fields.map(([field, label]) => [field.id, label])),
    fileCount: 'fileCount' in editor ? editor.fileCount : undefined,
    searchTerms: 'searchTerms' in editor ? editor.searchTerms : undefined,
    imagePreview: 'region' in editor ? 'region' : slug === 'bulk-resize-images' ? undefined : 'photo',
    limits: [...editor.limits, limitsNote, frameNote, 'Edits use the first displayed GIF or WebP frame or first TIFF page. Choose still PNG, AVIF or HEIC files and 8-bit RGB TIFFs.', colorNote],
    instructions: ['Choose your image file or files.', editor.guide, 'Run the tool and download the finished image.'],
  });
}
