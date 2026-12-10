# 08. PDF text editing, additions, image and shape insertion

Status: ready-for-agent
Blocked-by: none

Build on existing studio/preview foundations: edit existing text where the font/model safely allows (state limits honestly), add new text boxes, insert images and basic shapes (line/rect) with click/keyboard placement, move/resize, preview before download, export survives in independent reader. Where true in-place text editing is not safely possible for a font, fall back to covering + retyping with clear disclosure and tests proving exported appearance. Audits: edit-pdf, pdf-viewer. Parent: 05.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.
