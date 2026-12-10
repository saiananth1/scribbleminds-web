# 02. Compress result card, split Download, Export As

Status: ready-for-agent
Blocked-by: 01-level-pipelines-estimate.md

Done card (filename, measured size, struck original, signed delta, proportional bar, try-another-option), split Download button + menu (Download/Share privately/Print), Export As menu with JPG/PNG only (ZIP multi-page), share/print/delete icon row. Spec: ../spec.md

## Acceptance

- Public + app routes as guest, desktop + mobile; artifacts independently verified per level (Basic keeps selectable text; Strong <= Moderate on scan fixture).
- Estimate marked approximate; result shows measured delta; invalid/encrypted/oversize rejected pre-run.
- Keyboard flow, 320px reflow, no-upload network check pass. `npm run check` + `npm run build` pass.
