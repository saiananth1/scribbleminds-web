# 01. Site foundation and guest PNG to JPG

Status: resolved
Blocked-by: none

Build the responsive Scribbleminds site shell, searchable task-based catalog, locale-ready tool definitions and strings, and reusable tool workflow. Deliver **Convert PNG to JPG** through that workflow. Follow the [V1 spec](../spec.md), [design system](../../../DESIGN.md), and [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

Catalog source: image conversion pairs are mapped to the CloudConvert image converter catalog in [Tool sources and catalog provenance](../../../docs/research/tool-sources.md).

## End-to-end acceptance

- A guest finds the converter through catalog search and category navigation or opens its pre-rendered English URL directly. The page has its own title and metadata and shows supported input, limits, on-device processing, and the effect on transparency before conversion.
- A guest on desktop or mobile selects a PNG with the native picker. Desktop drag and drop and keyboard-only use also work. Converting produces a downloadable JPEG whose type, dimensions, and handling of transparency match the published behavior.
- An invalid file and a failed conversion show actionable recovery. A guest can retry, and processing and completion are announced accessibly. Network inspection confirms that the selected file and derived content stay on-device.

## Verification

- On Node.js 24, `npm ci`, `npm run check`, and the standalone `npm run build` passed. Playwright passed 10 tests across Chromium and mobile WebKit, with two desktop-only tests skipped on mobile.
- An independent JPEG decode verified the output, and network inspection confirmed that selected and derived file data stayed on-device.
