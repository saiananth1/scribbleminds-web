# 13. Image conversion resize/quality options

Status: ready-for-agent
Blocked-by: 05-result-zip-summary-startover.md, 06-result-continue-thumbnails.md

Add shared optional width/height fields to conversion pairs and quality for JPG/WebP/AVIF outputs; defaults preserve current behaviour; metadata always stripped and disclosed (no strip toggle). Animated-to-still pre-convert notice. Audits: CloudConvert pair audits (options observed), e.g. jpg-to-png, heic-to-jpg, webp-to-avif. Spec: Phase 3.

Spec: [Competitor Workflow Parity Fixes](../spec.md). Audits: `docs/research/workflow-audits/`.

## Acceptance

- Public and app routes complete the core flow as guest on desktop + mobile emulation.
- Downloaded artifacts independently verified (format/dimensions/text/encryption/ZIP as applicable).
- Invalid input, keyboard flow, 320px reflow, and no-upload network check pass where applicable.
- `npm run check` and `npm run build` pass; relevant Playwright suites pass.
