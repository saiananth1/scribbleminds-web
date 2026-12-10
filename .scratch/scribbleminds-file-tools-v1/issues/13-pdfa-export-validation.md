# 13. PDF/A export with declared profile validation

Status: ready-for-agent
Blocked-by: 10-office-conversions-engine-and-word.md

PDF to a named PDF/A profile (choose profile from engine evidence), output validated against declared profile (veraPDF or engine validator evidence recorded), honest failure when conformance cannot be achieved. Parent: 06.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.
