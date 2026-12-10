# 05. Advanced PDF editing, signing, protection, OCR, and compression

Status: ready-for-agent
Blocked-by: [02](02-browser-pdf-viewing-and-page-tools.md)

Implement PDF text editing and additions, image and shape insertion, highlights, drawing, annotations, supported form filling and flattening, personal signing, permanent redaction, password protection and unlocking with the applicable password, searchable OCR, and compression. See the [V1 spec](../spec.md), [design system](../../../DESIGN.md), and [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

Catalog source: Smallpdf PDF catalog and logged-in app screens (editor, sign, protect, OCR, and flatten patterns). See [Tool sources and catalog provenance](../../../docs/research/tool-sources.md).

## Implemented PDF workspaces

- Fill PDF Form saves editable values in standard text, checkbox, and single-choice fields. It supports the standard Latin PDF font.
- Flatten PDF either makes saved form appearances permanent while preserving searchable text or exports static page images.
- Redact PDF rebuilds the document from visible page pixels after replacing the marked areas. The export discards source metadata, attachments, searchable text, and interactive controls.
- Make PDF Searchable adds an invisible English text layer to scan-only pages and preserves existing selectable text on other pages. Pages that mix a scan with existing selectable text are skipped.

Editing existing PDF text and the full annotation workspace remain open. Physical-device performance at the advertised limits still needs verification.

## End-to-end acceptance

- Guests can open each tool directly and complete the workflow on supported desktop and mobile browsers. Independent readers confirm that edits, placed signatures, and form values survive export, and that supported fields and annotations retain their appearance after flattening. Signed PDFs download as eligible share results when sharing is available.
- Artifact checks confirm that marked text and pixels cannot be recovered and that hidden data is sanitized as disclosed. Protected PDFs require the applicable password, wrong passwords fail, and authorized unlocking exports an openable copy.
- Mixed scans and text PDFs preserve their pages and yield selectable, searchable OCR text. Compressed outputs remain readable and honor any advertised byte ceiling. Representative phone tests establish limits. Disclose any server-backed path before explicit upload and verify job limits, recoverable failure, and automatic temporary-file cleanup.
