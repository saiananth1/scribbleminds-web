import type { APIRoute } from 'astro';
import { privateResponse } from '../../../sharing/server/http';
import { readJob, readResult } from '../../../office/server/jobs';

export const prerender = false;

function asciiDownload(filename: string) {
  const safe = filename.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 120) || 'document.docx';
  return `attachment; filename="${safe}"`;
}

const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const ALL: APIRoute = async ({ request, url }) => {
  const head = request.method === 'HEAD';
  if (request.method !== 'GET' && !head) {
    return privateResponse(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const id = url.searchParams.get('id') ?? '';
  const job = await readJob(id);
  if (!job || job.status !== 'succeeded') return privateResponse(head ? null : 'File unavailable.', { status: 404 });
  const result = await readResult(id);
  if (!result) return privateResponse(head ? null : 'File unavailable.', { status: 410 });
  return privateResponse(head ? null : Buffer.from(result.bytes), {
    headers: {
      'Content-Type': docxMime,
      'Content-Length': String(result.bytes.length),
      'Content-Disposition': asciiDownload(result.filename),
    },
  });
};
