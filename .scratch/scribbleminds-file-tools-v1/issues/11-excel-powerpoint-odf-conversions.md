# 11. Excel, PowerPoint, and OpenDocument conversions

Status: ready-for-agent
Blocked-by: 10-office-conversions-engine-and-word.md

Excel and PowerPoint both directions plus ODT/ODP/ODS to PDF on the ticket-10 infrastructure, each verified with independent readers (editable elements, print areas). Parent: 06.

Spec: [V1 spec](../spec.md) / [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

## Acceptance

- Guest flow on public + app routes, desktop + mobile emulation; independent artifact verification.
- Invalid/failure/retry, keyboard, 320px, and network-boundary checks pass.
- `npm run check` + `npm run build` + relevant Playwright suites pass.
