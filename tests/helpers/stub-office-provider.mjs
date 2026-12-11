/**
 * Local TEST-ONLY stub for the managed Office conversion provider.
 *
 * It answers POST /convert with hand-built editable OOXML fixtures so the
 * Ticket 11 suite can verify the adapter plumbing (output parameter, magic
 * check, MIME, editable elements, print area) end to end without vendor
 * accounts. It is never used in production and never produces real
 * conversions: every payload is a fixed fixture.
 *
 * Usage (separate terminal, before starting the dev server):
 *   node tests/helpers/stub-office-provider.mjs 4491
 *   OFFICE_CONVERT_API_KEY=test-stub \
 *   OFFICE_PROVIDER_URL=http://127.0.0.1:4491/convert \
 *   npm run dev -- --port 4381
 *   OFFICE_LIVE_PROVIDER=1 E2E_BASE_URL=http://127.0.0.1:4381 \
 *   npx playwright test tests/office-suite.spec.ts --workers=1
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'office');
const port = Number(process.argv[2] ?? '4491');

const payloads = {
  xlsx: {
    file: 'stub-table.xlsx',
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  pptx: {
    file: 'stub-deck.pptx',
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  docx: {
    file: 'meeting.docx',
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
};

const server = createServer(async (request, response) => {
  if (request.method !== 'POST' || new URL(request.url ?? '/', 'http://localhost').pathname !== '/convert') {
    response.writeHead(404).end();
    return;
  }
  if (!request.headers.authorization?.startsWith('Bearer ')) {
    response.writeHead(401).end('missing bearer key');
    return;
  }
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks).toString('latin1');
  const output = body.match(/name="output"\r\n\r\n([a-z]+)/)?.[1] ?? 'docx';
  const payload = payloads[output];
  if (!payload) {
    response.writeHead(422).end('unsupported output');
    return;
  }
  const bytes = await readFile(join(root, payload.file));
  response.writeHead(200, { 'Content-Type': payload.type, 'Content-Length': bytes.length });
  response.end(bytes);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`stub office provider on http://127.0.0.1:${port}/convert`);
});
