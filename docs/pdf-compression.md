# PDF compression plan

Keep the three existing levels and run everything on the device. Compare the actual candidate with the input and reuse it for download. If savings are below 1%, keep the original bytes and filename. A lossy pass must also beat the lossless result by at least 1%.

## Implemented

1. **Reuse duplicate resources.** All levels use qpdf to remove unused objects and compress streams. Compare encoded image and font program bytes only when the stream dictionaries match. A hash bucket narrows the search, and a complete byte comparison decides whether to reuse a reference across both indirect dictionaries and stream dictionaries (such as Form XObjects with inline `/Resources`). Keep font descriptors and character maps separate.
2. **Size photos by placement.** Moderate targets 150 pixels per inch and Strong targets 100. Measure both transformed axes at every use, including rotated images and images inside forms. Use the largest placement. Cap the long edge at 1,700 or 1,100 pixels, respectively. Never upscale. When placement data is unavailable, use the cap alone. Support `DeviceRGB`, `DeviceGray`, 1- and 3-component `ICCBased` color spaces, identity `/Decode` arrays, and PNG-predicted `FlateDecode` images.
3. **Protect black-and-white scans.** For eligible Flate images containing only black and white (including RGB-encoded B&W scans), pack 1 bit per sample as `DeviceGray` and preserve the pixel dimensions. Keep the original image if packing saves too little. Skip masks, transparency and unsupported color spaces.
4. **Clarify identical level estimates.** When Moderate or Strong cannot improve on Basic's lossless output by at least 1%, reuse the lossless file and show `Same as Basic · no extra image savings` in the estimate box so the user knows why the numbers match.

## Next experiments

- **Font subsetting.** Measure how much space unique font programs occupy after deduplication. Prototype on static, simple fonts first. Skip editable forms and complex scripts until glyph dependencies, text extraction, copy and paste, and rendering are verified. Keep the original when mappings are ambiguous.
- **Metadata cleanup.** Measure the bytes occupied by metadata before offering an optional control. Keep metadata by default. Preserve accessibility tags, forms, annotations, attachments and color profiles. Rewriting a signed PDF can invalidate its signature.
- **Device testing.** Benchmark representative reports, scans and mixed documents near the 10 MB and 100-page limits. Record output bytes, time and peak memory on real phones. Compare visual crops of fine print and diagrams before adjusting resolution or quality defaults.

## Regression checks

Run `npm run check` and `npm run test:e2e -- tests/compress-levels.spec.ts tests/compress-result-export.spec.ts tests/compress-continue-in.spec.ts tests/compress-pdf-landing.spec.ts`. The fixtures cover repeated banners, different rendering settings, shared fonts, rotated placements, padded one-bit rows, transparency, searchable text, editable fields and byte-identical fallback.
