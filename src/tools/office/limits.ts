/**
 * Ticket 10/11 caps for Office conversions.
 *
 * Word/Excel/PowerPoint/ODF->PDF runs browser-local in LibreOffice WASM. The
 * engine itself is heavy (about 243 MB download, about 1.3 GB peak process
 * memory on desktop; see docs/research/office-engine-evaluation.md Phase-0),
 * so per-file caps guard parse/convert cost, not the engine baseline. Phone
 * behavior is the residual risk and is disclosed on the tool pages.
 */
export const officeBrowserBytes = 10 * 1024 * 1024;
export const officeBrowserMiB = 10;
