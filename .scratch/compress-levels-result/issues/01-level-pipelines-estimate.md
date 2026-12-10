# 01. Compression level pipelines and estimate

Status: ready-for-agent
Blocked-by: none

Implement Basic (lossless structural), Moderate (~1700px/q78 raster), Strong (~1100px/q62 raster, Smallest badge) in Compress PDF with per-level consequence copy and approximate pre-run estimate probe. Reuse existing raster-rebuild machinery. Spec: ../spec.md

## Acceptance

- Public + app routes as guest, desktop + mobile; artifacts independently verified per level (Basic keeps selectable text; Strong <= Moderate on scan fixture).
- Estimate marked approximate; result shows measured delta; invalid/encrypted/oversize rejected pre-run.
- Keyboard flow, 320px reflow, no-upload network check pass. `npm run check` + `npm run build` pass.
