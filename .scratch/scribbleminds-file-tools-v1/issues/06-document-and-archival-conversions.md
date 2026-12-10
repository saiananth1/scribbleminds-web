# 06. Document and archival PDF conversions

Status: ready-for-agent
Blocked-by: [02](02-browser-pdf-viewing-and-page-tools.md)

Implement Word, Excel, and PowerPoint in both directions, plus Pages, TXT, RTF, ODT, ODP, ODS, HWP, HTML files, EPUB, and CSV to PDF, supported ZIP contents to PDFs, and PDF to a named PDF/A profile. Share processing between general and pair-specific routes where applicable. See the [V1 spec](../spec.md), [design system](../../../DESIGN.md), and [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

Catalog source: Smallpdf PDF conversion catalog and app converter screens. See [Tool sources and catalog provenance](../../../docs/research/tool-sources.md) for which directions are published versus audited only.

## End-to-end acceptance

- A guest can use every published conversion direction on supported desktop and mobile browsers. The page states supported extensions, output, tested limits, and material fidelity loss. Fixtures cover unusual formats individually, ZIP contents, fonts, charts, tables, spreadsheet print areas, and mixed or scanned PDFs where supported.
- Independent readers confirm valid PDFs, editable Word, Excel, and PowerPoint elements, and PDF/A conformance against the declared profile. Evaluate Office to PDF, PDF/A, and uncommon formats in-browser with representative files and phones before selecting an engine. Treat PDF to editable Office as the first server candidate.
- Server-backed tools explain the upload and temporary retention before an explicit upload action. Local failure never initiates an upload. Verify server-side input validation, file, job, and spending limits, failure and retry behavior, and automatic cleanup of temporary files.
