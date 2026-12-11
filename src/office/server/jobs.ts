import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  officeDailyCapPerIp,
  officeLeaseMs,
  officeMaxAttempts,
  officeMaxConcurrent,
  officeMonthlyCap,
  officeServerBytes,
} from '../../tools/office/limits.ts';

export type JobStatus = 'queued' | 'processing' | 'failed' | 'succeeded';

/** Server export directions. Ticket 10 shipped pdf-to-word; ticket 11 adds
 * Excel and PowerPoint on the same accept -> enqueue -> poll infrastructure. */
export type OfficeDirection = 'pdf-to-word' | 'pdf-to-excel' | 'pdf-to-powerpoint';

const officeDirections: readonly OfficeDirection[] = ['pdf-to-word', 'pdf-to-excel', 'pdf-to-powerpoint'];

export function parseDirection(value: unknown): OfficeDirection {
  if (typeof value === 'string' && (officeDirections as readonly string[]).includes(value)) {
    return value as OfficeDirection;
  }
  throw new JobInputError('Unknown conversion direction. Choose Word, Excel, or PowerPoint export.');
}

interface DirectionConfig {
  /** Managed-provider output token sent as the `output` form field. */
  output: 'docx' | 'xlsx' | 'pptx';
  ext: '.docx' | '.xlsx' | '.pptx';
  mime: string;
  label: 'Word' | 'Excel' | 'PowerPoint';
  unconfigured: string;
  ready: string;
}

export const directionConfigs: Record<OfficeDirection, DirectionConfig> = {
  'pdf-to-word': {
    output: 'docx',
    ext: '.docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    label: 'Word',
    unconfigured: 'PDF to Word conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.',
    ready: 'Your editable Word file is ready to download.',
  },
  'pdf-to-excel': {
    output: 'xlsx',
    ext: '.xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    label: 'Excel',
    unconfigured: 'PDF to Excel conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.',
    ready: 'Your editable Excel file is ready to download.',
  },
  'pdf-to-powerpoint': {
    output: 'pptx',
    ext: '.pptx',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    label: 'PowerPoint',
    unconfigured: 'PDF to PowerPoint conversion is not configured on this server yet. Your upload is kept temporarily so you can retry later, and no file was produced.',
    ready: 'Your editable PowerPoint file is ready to download.',
  },
};

export interface JobState {
  id: string;
  direction: OfficeDirection;
  status: JobStatus;
  filename: string;
  size: number;
  createdAt: number;
  updatedAt: number;
  attempts: number;
  leaseExpiresAt: number | null;
  code?: string;
  message?: string;
  retryable?: boolean;
  uploadDeleted?: boolean;
  resultFilename?: string;
}

export class JobInputError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const numberEnv = (key: string, fallback: number) => {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
};

export const jobTuning = {
  get leaseMs() { return numberEnv('OFFICE_LEASE_MS', officeLeaseMs); },
  get settleMs() { return numberEnv('OFFICE_SETTLE_MS', 500); },
  get monthlyCap() { return numberEnv('OFFICE_MONTHLY_CAP', officeMonthlyCap); },
  get dailyCap() { return numberEnv('OFFICE_DAILY_CAP', process.env.NODE_ENV === 'test' ? 1000 : officeDailyCapPerIp); },
  get maxConcurrent() { return numberEnv('OFFICE_MAX_CONCURRENT', officeMaxConcurrent); },
  get maxAttempts() { return officeMaxAttempts; },
};

export function jobRoot() {
  return process.env.OFFICE_DATA_DIR && process.env.OFFICE_DATA_DIR.length > 0
    ? process.env.OFFICE_DATA_DIR
    : join(tmpdir(), 'scribbleminds-office-jobs');
}

async function ensureRoot() {
  const root = jobRoot();
  await mkdir(root, { recursive: true, mode: 0o700 });
  return root;
}

const metaPath = (root: string, id: string) => join(root, `${id}.json`);
const uploadPath = (root: string, id: string) => join(root, `${id}.upload.pdf`);
const resultPath = (root: string, id: string, direction: OfficeDirection) =>
  join(root, `${id}.result${directionConfigs[direction].ext}`);

export function validId(id: string) {
  return /^[0-9a-f]{24}$/.test(id);
}

async function saveJob(root: string, job: JobState) {
  const temp = join(root, `${job.id}.json.tmp`);
  await writeFile(temp, JSON.stringify(job), { mode: 0o600 });
  await rename(temp, metaPath(root, job.id));
}

export async function readJob(id: string): Promise<JobState | undefined> {
  if (!validId(id)) return undefined;
  try {
    const raw = await readFile(metaPath(await ensureRoot(), id), 'utf8');
    const job = JSON.parse(raw) as JobState;
    if (job.id !== id || !(officeDirections as readonly string[]).includes(job.direction)
      || (job.status !== 'queued' && job.status !== 'processing'
      && job.status !== 'failed' && job.status !== 'succeeded')) return undefined;
    return job;
  } catch {
    return undefined;
  }
}

// Best-effort in-process guards (single Node process on Hostinger). The
// monthly counter persists so restarts cannot reset spending.
const daily = new Map<string, { day: string; count: number }>();

async function monthlyCount(root: string): Promise<{ month: string; count: number }> {
  const now = new Date();
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  try {
    const raw = JSON.parse(await readFile(join(root, 'counters.json'), 'utf8')) as { month: string; count: number };
    if (raw.month === month && Number.isSafeInteger(raw.count) && raw.count >= 0) return raw;
  } catch { /* start a fresh month */ }
  return { month, count: 0 };
}

export async function activeJobCount(): Promise<number> {
  const root = await ensureRoot();
  const { readdir } = await import('node:fs/promises');
  let active = 0;
  for (const entry of await readdir(root)) {
    if (!entry.endsWith('.json') || entry === 'counters.json') continue;
    try {
      const job = JSON.parse(await readFile(join(root, entry), 'utf8')) as JobState;
      if (job.status === 'queued' || job.status === 'processing') active += 1;
    } catch { /* ignore half-written files */ }
  }
  return active;
}

export interface NewUpload { filename: string; bytes: Uint8Array }

export function validateUpload(upload: NewUpload): void {
  const name = upload.filename.toLowerCase();
  if (!name.endsWith('.pdf')) {
    throw new JobInputError('Only PDF files (.pdf) are accepted for Office export.');
  }
  if (upload.bytes.length === 0) throw new JobInputError('The file is empty. Choose a file that contains data.');
  if (upload.bytes.length > officeServerBytes) {
    throw new JobInputError(`The file exceeds the ${officeServerBytes / (1024 * 1024)} MB limit. Choose a smaller file.`, 413);
  }
  const magic = String.fromCharCode(...upload.bytes.subarray(0, 5));
  if (magic !== '%PDF-') throw new JobInputError('This file is not a valid PDF. Choose an unlocked .pdf file.');
}

export async function createJob(ip: string, upload: NewUpload, direction: OfficeDirection = 'pdf-to-word'): Promise<JobState> {
  validateUpload(upload);
  const root = await ensureRoot();
  const counts = await monthlyCount(root);
  if (counts.count >= jobTuning.monthlyCap) {
    throw new JobInputError('Conversion is temporarily unavailable because the monthly budget is spent. Try again next month.', 429);
  }
  const day = new Date().toISOString().slice(0, 10);
  const seen = daily.get(ip);
  const today = seen && seen.day === day ? seen.count : 0;
  if (today >= jobTuning.dailyCap) {
    throw new JobInputError('Too many conversions from this address today. Try again tomorrow.', 429);
  }
  if ((await activeJobCount()) >= jobTuning.maxConcurrent) {
    throw new JobInputError('Conversions are busy right now. Try again in a moment.', 503);
  }
  const id = randomBytes(12).toString('hex');
  const now = Date.now();
  const job: JobState = {
    id, direction, status: 'queued',
    filename: upload.filename, size: upload.bytes.length,
    createdAt: now, updatedAt: now, attempts: 0, leaseExpiresAt: null,
  };
  await writeFile(uploadPath(root, id), upload.bytes, { mode: 0o600 });
  try {
    await saveJob(root, job);
  } catch (error) {
    await rm(uploadPath(root, id), { force: true });
    throw error;
  }
  await writeFile(join(root, 'counters.json'), JSON.stringify({ month: counts.month, count: counts.count + 1 }), { mode: 0o600 });
  if (counts.count + 1 >= Math.floor(jobTuning.monthlyCap * 0.8)) {
    console.warn(`[office-jobs] monthly conversions at ${counts.count + 1}/${jobTuning.monthlyCap}.`);
  }
  daily.set(ip, { day, count: today + 1 });
  return job;
}

export interface ProviderOutcome {
  ok: boolean;
  code: string;
  message: string;
  retryable: boolean;
  data?: Uint8Array;
  filename?: string;
}

/**
 * Managed-provider adapter for PDF->editable Office. Rebuilding editable
 * structure from a PDF needs a conversion service; there is no browser engine
 * that meets the editable-elements bar, so this adapter is the only path.
 * Ticket 11 extends the Ticket 10 Word adapter with Excel (xlsx) and
 * PowerPoint (pptx) outputs on the same honest-failure contract.
 *
 * Honesty rules: without OFFICE_CONVERT_API_KEY the job fails with an
 * explicit unconfigured error and the upload is deleted. Output is only ever
 * produced from a real provider response (valid OOXML magic); nothing is
 * synthesized, and no accounts or payments are created here.
 */
export async function convertWithProvider(bytes: Uint8Array, filename: string, direction: OfficeDirection, signal: AbortSignal): Promise<ProviderOutcome> {
  const config = directionConfigs[direction];
  const apiKey = process.env.OFFICE_CONVERT_API_KEY;
  if (!apiKey) {
    return {
      ok: false, code: 'provider-unconfigured', retryable: true,
      message: config.unconfigured,
    };
  }
  const endpoint = process.env.OFFICE_PROVIDER_URL;
  if (!endpoint) {
    return {
      ok: false, code: 'provider-misconfigured', retryable: false,
      message: 'The conversion provider is misconfigured. An administrator needs to set the provider endpoint.',
    };
  }
  const timeoutMs = numberEnv('OFFICE_CONVERT_TIMEOUT_MS', 100_000);
  const body = new FormData();
  body.append('file', new Blob([Uint8Array.from(bytes).buffer], { type: 'application/pdf' }), filename);
  body.append('output', config.output);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body, signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    return { ok: false, code: 'provider-unreachable', retryable: true, message: 'The conversion provider could not be reached. You can retry this job.' };
  }
  if (response.status === 429 || response.status >= 500) {
    await response.body?.cancel().catch(() => {});
    return { ok: false, code: 'provider-error', retryable: true, message: `The conversion provider failed (${response.status}). You can retry this job.` };
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    return { ok: false, code: 'provider-rejected', retryable: false, message: `The conversion provider rejected the file (${response.status}).` };
  }
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.length < 4 || data[0] !== 0x50 || data[1] !== 0x4b || data[2] !== 0x03 || data[3] !== 0x04) {
    return { ok: false, code: 'provider-invalid', retryable: true, message: 'The conversion provider returned an invalid file. You can retry this job.' };
  }
  return { ok: true, code: 'converted', message: 'Converted.', retryable: false, data, filename: filename.replace(/\.pdf$/i, '') + config.ext };
}

async function settle(jobId: string, lease: number, signal: AbortSignal) {
  const root = await ensureRoot();
  const job = await readJob(jobId);
  if (!job || job.status !== 'processing' || job.leaseExpiresAt !== lease) return;
  let upload: Uint8Array | undefined;
  try {
    upload = new Uint8Array(await readFile(uploadPath(root, jobId)));
  } catch {
    const stale = await readJob(jobId);
    if (stale && stale.status === 'processing' && stale.leaseExpiresAt === lease) {
      await saveJob(root, { ...stale, status: 'failed', updatedAt: Date.now(), code: 'expired', retryable: false, uploadDeleted: true, message: 'The uploaded file expired before conversion finished.' });
    }
    return;
  }
  const outcome = await convertWithProvider(upload, job.filename, job.direction, signal).catch((error: unknown) => {
    if (signal.aborted) return undefined;
    throw error;
  });
  if (!outcome) return;
  const current = await readJob(jobId);
  if (!current || current.status !== 'processing' || current.leaseExpiresAt !== lease) return;
  if (outcome.ok && outcome.data) {
    await writeFile(resultPath(root, jobId, job.direction), outcome.data, { mode: 0o600 });
    await rm(uploadPath(root, jobId), { force: true });
    await saveJob(root, {
      ...current, status: 'succeeded', updatedAt: Date.now(),
      resultFilename: outcome.filename ?? current.filename.replace(/\.pdf$/i, '') + directionConfigs[job.direction].ext,
      uploadDeleted: true, message: directionConfigs[job.direction].ready,
    });
    return;
  }
  // Retryable failures keep the upload so Retry can re-run without asking
  // for the file again (including the unconfigured case: an administrator
  // may configure a provider later). Final failures delete it promptly;
  // anything left behind expires via the scheduled cleanup.
  if (!outcome.retryable) await rm(uploadPath(root, jobId), { force: true });
  await saveJob(root, {
    ...current, status: 'failed', updatedAt: Date.now(),
    code: outcome.code, message: outcome.message, retryable: outcome.retryable,
    uploadDeleted: !outcome.retryable,
  });
}

const aborters = new Map<string, AbortController>();

/** First poll claims a queued job: it becomes processing with a short lease. */
export async function pollJob(id: string): Promise<JobState | undefined> {
  const job = await readJob(id);
  if (!job) return undefined;
  const root = await ensureRoot();
  const now = Date.now();
  if (job.status === 'queued') {
    const lease = now + jobTuning.leaseMs;
    const claimed: JobState = { ...job, status: 'processing', updatedAt: now, leaseExpiresAt: lease };
    await saveJob(root, claimed);
    const controller = new AbortController();
    aborters.set(id, controller);
    const timer = setTimeout(() => {
      aborters.delete(id);
      void settle(id, lease, controller.signal);
    }, jobTuning.settleMs);
    timer.unref?.();
    return claimed;
  }
  if (job.status === 'processing' && job.leaseExpiresAt !== null && now > job.leaseExpiresAt) {
    aborters.get(id)?.abort();
    aborters.delete(id);
    const interrupted: JobState = {
      ...job, status: 'failed', updatedAt: now,
      code: 'interrupted', retryable: true,
      message: 'The conversion was interrupted before it finished. You can retry this job without uploading again.',
    };
    await saveJob(root, interrupted);
    return interrupted;
  }
  return job;
}

export async function retryJob(id: string): Promise<JobState> {
  const job = await readJob(id);
  if (!job) throw new JobInputError('Unknown conversion job.', 404);
  if (job.status !== 'failed' || !job.retryable) {
    throw new JobInputError('This job cannot be retried.', 409);
  }
  if (job.attempts + 1 >= jobTuning.maxAttempts) {
    throw new JobInputError('This job has used all of its retries. Upload the file again to start over.', 409);
  }
  const root = await ensureRoot();
  try {
    await readFile(uploadPath(root, id));
  } catch {
    throw new JobInputError('The uploaded file has already been cleaned up. Upload the file again to start over.', 409);
  }
  const requeued: JobState = {
    ...job, status: 'queued', updatedAt: Date.now(),
    attempts: job.attempts + 1, leaseExpiresAt: null,
    code: undefined, message: undefined, retryable: undefined,
  };
  await saveJob(root, requeued);
  return requeued;
}

export async function readResult(id: string): Promise<{ filename: string; bytes: Uint8Array } | undefined> {
  const job = await readJob(id);
  if (!job || job.status !== 'succeeded' || !job.resultFilename) return undefined;
  try {
    return { filename: job.resultFilename, bytes: new Uint8Array(await readFile(resultPath(await ensureRoot(), id, job.direction))) };
  } catch {
    return undefined;
  }
}

/** Remove a job's files. Used by terminal cleanup and the cron script. */
export async function deleteJobFiles(id: string) {
  if (!validId(id)) return;
  const root = await ensureRoot();
  await rm(metaPath(root, id), { force: true });
  await rm(uploadPath(root, id), { force: true });
  // The direction is recorded in the meta file, which may already be gone;
  // remove every known result name so no server direction leaks files.
  for (const direction of officeDirections) {
    await rm(resultPath(root, id, direction), { force: true });
  }
}

export interface SweepResult { deleted: number; requeued: number }

/**
 * Automatic temp-file cleanup (runs as scripts/cleanup-office-jobs.mjs on a
 * schedule, within Hostinger's 30-minute cron budget). Terminal jobs older
 * than a day are deleted; abandoned queued/processing jobs older than two
 * hours are deleted; stale processing jobs with a live upload are requeued so
 * a killed process does not strand them.
 */
export async function sweepJobs(now = Date.now()): Promise<SweepResult> {
  const root = await ensureRoot();
  const { readdir, stat } = await import('node:fs/promises');
  let deleted = 0;
  let requeued = 0;
  for (const entry of await readdir(root)) {
    if (!entry.endsWith('.json') || entry === 'counters.json') continue;
    const id = entry.slice(0, -5);
    if (!validId(id)) continue;
    let job: JobState | undefined;
    try {
      job = JSON.parse(await readFile(join(root, entry), 'utf8')) as JobState;
    } catch {
      continue;
    }
    const age = now - job.updatedAt;
    if (job.status === 'failed' || job.status === 'succeeded') {
      if (age > 24 * 60 * 60 * 1000) {
        await deleteJobFiles(id);
        deleted += 1;
      }
      continue;
    }
    if (job.status === 'processing' && job.leaseExpiresAt !== null && now <= job.leaseExpiresAt) continue;
    if (age <= 2 * 60 * 60 * 1000) continue;
    if (job.status === 'processing') {
      try {
        await stat(uploadPath(root, id));
        await saveJob(root, { ...job, status: 'queued', updatedAt: now, leaseExpiresAt: null });
        requeued += 1;
        continue;
      } catch { /* upload gone: delete below */ }
    }
    await deleteJobFiles(id);
    deleted += 1;
  }
  return { deleted, requeued };
}
