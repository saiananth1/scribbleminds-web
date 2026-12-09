import type { APIRoute } from 'astro';
import { signedInEmail } from '../../../sharing/server/auth';
import { privateResponse } from '../../../sharing/server/http';
import { filenameForDownload, recipientShare } from '../../../sharing/server/shares';

export const prerender = false;
export const ALL: APIRoute = ({ request, cookies, params, url }) => {
  const head = request.method === 'HEAD';
  if (request.method !== 'GET' && !head) return privateResponse(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  const email = signedInEmail(cookies);
  const share = email ? recipientShare(email, params.token, !head) : null;
  if (!share) return privateResponse(head ? null : 'File unavailable.', { status: 404 });

  const disposition = url.searchParams.get('preview') === '1' ? 'inline' : 'attachment';
  return privateResponse(head ? null : Buffer.from(share.content!), {
    headers: {
      'Content-Type': share.mime,
      'Content-Length': String(share.size),
      'Content-Disposition': `${disposition}; ${filenameForDownload(share.filename)}`,
    },
  });
};
