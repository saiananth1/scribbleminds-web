/**
 * Ticket 10/11 caps for Office conversions.
 *
 * Word/Excel/PowerPoint/ODF->PDF runs browser-local in LibreOffice WASM. The
 * engine itself is heavy (about 243 MB download, about 1.3 GB peak process
 * memory on desktop; see docs/research/office-engine-evaluation.md Phase-0),
 * so per-file caps guard parse/convert cost, not the engine baseline. Phone
 * behavior is the residual risk and is disclosed on the tool pages.
 *
 * PDF->Word/Excel/PowerPoint runs server-side as async managed-provider jobs
 * because no browser engine rebuilds editable Office structure. Hostinger
 * kills requests after 120 s, so jobs are accept -> enqueue -> poll with a
 * short lease, and temporary files are removed by
 * scripts/cleanup-office-jobs.mjs.
 */
export const officeBrowserBytes = 10 * 1024 * 1024;
export const officeServerBytes = 10 * 1024 * 1024;

/** Metered in whole MiB so UI copy and server validation agree. */
export const officeBrowserMiB = 10;
export const officeServerMiB = 10;

/** Polling starts fast (local dispatch) and backs off; every poll is cheap. */
export const officePollStartMs = 500;
export const officePollMaxMs = 4_000;
export const officePollTimeoutMs = 110_000;

/** Server lease and retry budget. A lease must stay under Hostinger's 120 s. */
export const officeLeaseMs = 110_000;
export const officeMaxAttempts = 3;

/** Abuse and spending guards for the server direction. */
export const officeDailyCapPerIp = 10;
export const officeMaxConcurrent = 2;
export const officeMonthlyCap = 500;
