import type { APIRoute } from 'astro';
import { officePollStartMs, officeServerBytes } from '../../../tools/office/limits';
import { InputError, json, privateResponse } from '../../../sharing/server/http';
import { JobInputError, createJob, parseDirection, pollJob } from '../../../office/server/jobs';
import { requireSameOrigin } from '../../../office/server/origin';

export const prerender = false;

/** Bounded multipart read: the body cap also applies when no Content-Length is sent. */
async function readUpload(request: Request) {
  const contentType = request.headers.get('Content-Type') ?? '';
  if (contentType.split(';')[0].trim().toLowerCase() !== 'multipart/form-data' || !request.body) {
    throw new JobInputError('Choose a PDF file to continue.');
  }
  const limit = officeServerBytes + 65_536;
  if (Number(request.headers.get('Content-Length')) > limit) {
    throw new JobInputError('The file exceeds the 10 MB limit. Choose a smaller file.', 413);
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 30_000);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        throw new JobInputError('The file exceeds the 10 MB limit. Choose a smaller file.', 413);
      }
      chunks.push(value);
    }
    if (timedOut) throw new JobInputError('The upload took too long. Try again.', 408);
    const body = Buffer.concat(chunks, size);
    return new Response(body, { headers: { 'Content-Type': contentType } }).formData();
  } catch (error) {
    if (error instanceof JobInputError) throw error;
    throw new JobInputError('The upload could not be read. Try again.');
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
}

const create: APIRoute = async ({ request, clientAddress }) => {
  requireSameOrigin(request);
  const data = await readUpload(request);
  const file = data.get('document');
  if (!(file instanceof File)) throw new JobInputError('Choose a PDF file to continue.');
  const direction = data.get('direction');
  const job = await createJob(clientAddress, {
    filename: file.name,
    bytes: new Uint8Array(await file.arrayBuffer()),
  }, direction === null ? 'pdf-to-word' : parseDirection(direction));
  return json({ id: job.id, status: job.status, direction: job.direction, pollAfterMs: officePollStartMs }, 202);
};

const poll: APIRoute = async ({ url }) => {
  const id = url.searchParams.get('id') ?? '';
  const job = await pollJob(id);
  if (!job) return json({ error: 'Unknown conversion job.' }, 404);
  return json({
    id: job.id,
    status: job.status,
    direction: job.direction,
    ...(job.code ? { code: job.code } : {}),
    ...(job.message ? { message: job.message } : {}),
    ...(job.retryable !== undefined ? { retryable: job.retryable } : {}),
    ...(job.uploadDeleted ? { uploadDeleted: true } : {}),
    ...(job.status === 'succeeded' ? { downloadUrl: `/api/office-jobs/download/?id=${job.id}` } : {}),
    ...(job.status === 'queued' || job.status === 'processing' ? { pollAfterMs: officePollStartMs } : {}),
  });
};

export const ALL: APIRoute = async (context) => {
  try {
    if (context.request.method === 'POST') return await create(context);
    if (context.request.method === 'GET') return await poll(context);
    return privateResponse(null, { status: 405, headers: { Allow: 'GET, POST' } });
  } catch (error) {
    if (error instanceof JobInputError) return json({ error: error.message }, error.status);
    if (error instanceof InputError) return json({ error: error.message }, error.status);
    console.error('Unable to process the Office conversion job.');
    return json({ error: 'Conversion is unavailable right now. Try again later.' }, 503);
  }
};
