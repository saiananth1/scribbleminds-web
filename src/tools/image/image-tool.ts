import { defineTool, type BrowserTool, type ToolField } from '../types';
import { conversionMarketing } from './conversion-marketing';
import { colorNote, formats, frameNote, limitsNote, maxDimension, maxInputBytes, type InputFormat, type OutputFormat } from './formats';

export const imageMessages = {
  invalid: 'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  psdVariant: 'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  tgaVariant: 'This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.',
  tiffVariant: 'Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again.',
  svgRemote: 'Some linked images, fonts, or styles were omitted. Only artwork stored inside this file was converted.',
  dimensions: 'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  sequence: 'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  encode: 'The requested image could not be encoded. Try a smaller image or another output format.',
  timeout: 'Processing took too long on this device. Try a smaller image or fewer frames.',
  worker: 'The image processor could not start. Reload the page or try a current browser.',
  settings: 'Check the image settings and try again.',
  rectangle: 'The selected area must fit within the image. Update its position and size.',
  unreachable: 'The encoder could not reach this byte ceiling. Increase the ceiling or allow smaller dimensions.',
  unreachableSmall: 'The encoder could not reach this byte ceiling with smaller dimensions. Increase the ceiling or try a different output format.',
  batchOutput: 'This output would exceed the 48 MB batch download limit. Try a smaller batch or size.',
  background: 'This tool supports images up to 4 megapixels. Resize the image first.',
} as const;

const inputNotes: Record<InputFormat, string> = {
  jpg: 'EXIF orientation is applied before export.',
  png: 'Supports still PNG files. Use a GIF or WebP source to convert an animation.',
  webp: 'Supports still and animated WebP.',
  avif: 'Supports still AVIF images. HDR and wide-gamut colors can change.',
  gif: 'Supports still and animated GIF.',
  tiff: 'Exports the first page of an 8-bit RGB or RGBA TIFF. EXIF orientation is applied.',
  heic: 'Supports still HEIC photos. The primary photo is exported. Auxiliary images, HDR gain maps and metadata are discarded.',
  svg: 'Rasterizes a self-contained SVG at its declared pixel size, or its viewBox size. External resources are omitted. The raster output has no animation.',
  psd: 'Exports the saved composite of an 8-bit RGB PSD. Editable layers and layer effects are discarded.',
  cr2: 'Develops a supported full-size Bayer-mosaic Canon CR2. Dimensions, color and exposure can differ from your camera preview.',
  dng: 'Develops a supported Bayer-mosaic DNG as an 8-bit image. Color and exposure can differ from your camera preview.',
  bmp: 'Reads uncompressed or run-length encoded 24-bit and 32-bit BMP bitmaps. Alpha in 32-bit BMPs is preserved.',
  ico: 'Reads the largest embedded image of a Windows icon. Multi-size icon files export a single still frame.',
  tga: 'Reads uncompressed 24-bit and 32-bit Targa images. Alpha in 32-bit files is preserved.',
};

const outputNotes: Record<OutputFormat, string> = {
  jpg: 'JPG is lossy. Transparent pixels are composited on white.',
  png: 'PNG keeps transparency and uses lossless compression.',
  webp: 'WebP keeps transparency and uses lossless compression.',
  avif: 'AVIF uses lossy compression and keeps transparency.',
  gif: 'GIF reduces colors to a palette of up to 256 entries and supports fully transparent or fully opaque pixels.',
  tiff: 'TIFF keeps transparency in a single losslessly compressed page.',
};

export function imageDefinition(
  slug: string,
  { inputs, title, description, action = title, limits, instructions, fields, fieldLabels, imagePreview,
    fileCount = 1, searchTerms = [], marketing }: {
    inputs: readonly InputFormat[];
    title: string;
    description: string;
    action?: string;
    limits: readonly string[];
    instructions: readonly string[];
    fields?: BrowserTool['fields'];
    imagePreview?: BrowserTool["imagePreview"];
    fieldLabels?: BrowserTool['copy']['en']['fields'];
    fileCount?: number;
    searchTerms?: readonly string[];
    marketing?: BrowserTool['copy']['en']['marketing'];
  },
): BrowserTool {
  const one = inputs.length === 1 ? formats[inputs[0]] : undefined;
  const inputLabel = fileCount === 1 ? 'image' : 'images';
  return defineTool({
    slug,
    category: 'image',
    workflow: 'browser',
    inputs: [{
      id: 'image',
      accept: inputs.flatMap((input) => [...formats[input].accepts]),
      minFiles: 1,
      maxFiles: fileCount,
      maxFileBytes: maxInputBytes,
    }],
    maxTotalBytes: fileCount > 1 ? 2 * maxInputBytes : maxInputBytes,
    fields,
    imagePreview,
    copy: { en: {
      title, description, action, searchTerms,
      processingNote: 'This tool processes files on your device.',
      limitations: limits,
      instructions,
      download: 'Download image',
      success: fileCount === 1 ? 'Your image is ready to download.' : 'Your resized images are ready to download.',
      files: { image: {
        label: `Source ${inputLabel}`,
        choose: `Choose ${one?.label ?? inputLabel}`,
        formats: one ? `${one.label} (${one.accepts.filter((item) => item.startsWith('.')).join(', ')})`
          : inputs.map((input) => formats[input].label).join(', '),
      } },
      fields: fieldLabels,
      processorMessages: imageMessages,
      ...(marketing ? { marketing } : {}),
    } },
  });
}

const qualityDefaultHint: Record<'jpg' | 'webp' | 'avif', string> = {
  jpg: 'JPEG quality from 1 to 100. Leave blank for the default of 92.',
  webp: 'WebP quality from 1 to 100. Leave blank for lossless output.',
  avif: 'AVIF quality from 1 to 100. Leave blank for the default of 85.',
};

export function conversionDefinition(from: InputFormat, to: OutputFormat) {
  const source = formats[from].label;
  const output = formats[to].label;
  const animatedInput = from === 'gif' || from === 'webp';
  const animatedOutput = to === 'gif' || to === 'webp';
  const animation = animatedInput && animatedOutput
    ? 'Frame timing and looping carry over. GIF timing is rounded to the nearest centisecond, with a minimum of one centisecond.'
    : 'Animated input exports its first displayed frame.';
  const lossy = to === 'jpg' || to === 'webp' || to === 'avif';
  const fields: ToolField[] = [
    { id: 'width', kind: 'number', min: 1, max: maxDimension },
    { id: 'height', kind: 'number', min: 1, max: maxDimension },
    ...(lossy ? [{ id: 'quality', kind: 'number', min: 1, max: 100 } as ToolField] : []),
  ];
  const fieldLabels: NonNullable<BrowserTool['copy']['en']['fields']> = {
    width: { label: 'Width (px)', hint: 'Leave blank to keep the original width. When both sides are set, the image fits inside them without changing shape.' },
    height: { label: 'Height (px)', hint: 'Leave blank to keep the original height.' },
    ...(lossy ? { quality: { label: `${output} quality`, hint: qualityDefaultHint[to as 'jpg' | 'webp' | 'avif'] } } : {}),
  };
  const requirements = [
    { label: 'Input', value: inputNotes[from] },
    { label: 'Output', value: outputNotes[to] },
    ...(animatedInput ? [
      { label: 'Animation', value: animation },
      { label: 'Frame limit', value: frameNote },
    ] : []),
    { label: 'Resize', value: 'Set an optional width and height to resize before export. Leave both blank for the original size.' },
    ...(lossy ? [{ label: 'Quality', value: qualityDefaultHint[to] }] : []),
    { label: 'Dimensions', value: limitsNote },
    { label: 'Metadata', value: colorNote },
  ];
  return imageDefinition(`${from}-to-${to}`, {
    inputs: [from],
    title: `Convert ${source} to ${output}`,
    description: `Convert ${source} to ${output} on your device. Leave the size fields blank to keep the original display dimensions. ${outputNotes[to]}`,
    limits: requirements.map(({ value }) => value),
    instructions: [`Choose a ${source} file.`, `Adjust the size and quality options, or leave them blank for the defaults.`, `Select Convert ${source} to ${output}.`, `Download the ${output} image.`],
    searchTerms: [`${source} to ${output}`, (from === 'dng' || from === 'cr2') ? 'camera raw photo converter' : 'image converter',
      from === 'jpg' || to === 'jpg' ? 'jpeg' : ''],
    fields,
    fieldLabels,
    marketing: { ...conversionMarketing(from, to), limitations: requirements },
  });
}
