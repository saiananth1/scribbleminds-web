# 03. Browser image conversion and editing suite

Status: ready-for-agent
Blocked-by: [01](01-site-foundation-and-png-to-jpg.md)

Complete browser-local workflows for the supported JPG, PNG, WebP, AVIF, HEIC, GIF, TIFF, and SVG conversion directions, including HEIC to JPG, plus verified PSD and camera RAW inputs. Add target-size compression, resize by dimensions or scale, bulk resize, crop, rotate, flip, text and basic photo edits, watermark, face blur, transparent background removal, and upscale. See the [V1 spec](../spec.md), [design system](../../../DESIGN.md), and [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## End-to-end acceptance

- A guest opens each published tool or conversion pair directly and downloads a valid result on supported desktop and mobile browsers. Verify format, dimensions, orientation, color, transparency, GIF frame timing and looping, and supported PSD and RAW variants as applicable. Disclose material quality or feature loss and device-tested limits before processing.
- Each advertised edit appears in the downloaded image. Bulk resize applies the chosen settings to all valid inputs, background removal exports transparency, and upscale exports the selected larger dimensions. Every successful target-size result measures at or below the requested byte ceiling, with actionable feedback when the target cannot be met.
- File bytes and derived content stay on-device throughout selection, preview, processing, and retry.
