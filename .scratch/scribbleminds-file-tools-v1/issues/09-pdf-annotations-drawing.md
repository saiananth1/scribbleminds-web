# 09. PDF annotations, highlights, and drawing workspace

Status: resolved

Implementation notes: new `pdf-annotator` studio tool (public + app routes) with highlight/draw/note/rect/ellipse/arrow annotations, freehand pointer drawing, move/delete/keyboard operation, optional flatten pass reusing Flatten form-mode behaviour, and export with appearance baked as page content. Verified: check + build clean; pdf-annotator suite 10/10 (desktop + mobile); edit-pdf + pdf-tools + advanced-pdf regression 70/70.
Blocked-by: 08-pdf-text-editing-and-insertion.md

Highlight (rect regions), freehand drawing strokes, sticky-note/text annotations and shape annotations in the studio workspace; flatten option reuses Flatten tool behaviour; annotations survive export and flattening with appearance intact. Parent: 05.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.
