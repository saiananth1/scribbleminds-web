# Scribbleminds

Scribbleminds is a catalog of PDF and image tools. Guests can work with PDF pages, combine photos into PDFs, and convert or edit images on-device. The supported image formats and variants are listed in the [image workflow verification notes](docs/research/browser-image-verification.md).

## Tool sources

The catalog contains **612 tools** across 13 categories: 145 dedicated definition tools under `src/tools/definitions/` (the PDF and image suites plus interactive studios such as recorders, playgrounds, and timers) and 467 declarative workbench tools registered in `src/tools/suite/registry.ts`. 600 tools are pre-rendered; the 12 Office-conversion tools render on the server. Each tool has a public landing page and an app workspace. Local Office imports run in the browser. PDF exports to editable Word, Excel, and PowerPoint require a configured conversion service. See the [tool-by-tool source map and supported formats](docs/research/tool-sources.md) and the [Jellykit parity analysis](docs/research/jellykit-analysis.md).

## Search quality and Google updates

We follow Google's core and spam update policies as a publishing constraint, not an afterthought: every indexable page must run a real tool and carry tool-specific content (real formats, limits, examples, failure modes) in a composition that fits its job — shared templated marketing across hundreds of pages is treated as a defect (scaled-content risk) and guarded by tests. App workspaces and private share links stay out of search. The living reference — update types, confirmed 2022–2026 rollout history, every spam policy, demotion/manual-action mechanics, our monthly monitoring routine, and per-rollout log — is [Google updates, spam policies, and our response routine](docs/research/google-updates.md), with planned improvements in the [Google update readiness spec](.scratch/google-update-readiness/spec.md).

## Run locally

Use Node.js 24 or newer. Hostinger targets Node.js 24.

```sh
npm ci
npm run dev
npm run check
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

`npm start` serves the standalone build. To test that build, run the browser suite with `E2E_BASE_URL` set to the running server's URL. Tests default to a Playwright-managed development server.

Most public pages are pre-rendered into `dist/client`. The Node entry point is `dist/server/entry.mjs`. Office workspaces use request-time rendering so the browser receives the cross-origin isolation headers required by the conversion engine. The test suite defaults to one worker to exercise the shared Office job limits and keep browser memory bounded. Set `SHARING_ORIGIN` at build time to emit absolute canonical and social URLs.

### Verify tool entry

Public pages collect source input. Typing or pasting must leave the visitor on the landing screen until they submit. Selecting a file, submitting a field, or choosing a sample opens the app view in the same tab. Tools that need a live device or have no source input use an explicit launch button. Keep settings, previews, processing, upload consent and downloads in the app. Reset clears the work and leaves the app open.

After building, start a local test instance with `NODE_ENV=test HOST=127.0.0.1 PORT=4361 npm start`. In another terminal, run both catalog checks.

```sh
REPORT=/tmp/entry-desktop.json npm run check:entry
REPORT=/tmp/entry-mobile.json npm run check:entry -- --mobile
```

The audit reads the homepage catalog, including server-rendered tools. It checks the public controls, transition, Reset, and direct app route in Chromium or emulated mobile WebKit. It flags page errors, external requests and non-GET requests during entry. Set `E2E_BASE_URL` for another loopback port or `ONLY=word-count,pdf-viewer` for a focused rerun. Use processor-specific tests for output correctness.

## Publish a tool

Add a directory under `src/tools/definitions/<slug>/` with a default-exported `definition.ts` using `defineTool`. Use a unique slug that equals the folder name and choose the `pdf` or `image` category. The catalog and route discover definitions automatically. Commit a definition when its workflow is ready to publish. Routes look like `/image-tools/png-to-jpg/` and `/pdf-tools/<slug>/`.

For a form-based on-device tool, use `workflow: 'browser'` and add a sibling `processor.ts` with a named `process` export of type `ToolProcessor`. Its module loads when the form is submitted. The job contains ordered `File[]` groups keyed by their IDs, field values keyed by their IDs, localized `messages`, an abort `signal`, and `onDispose` to register synchronous cleanup. Text and select values are strings, a number is a number or `null` when empty, and checkboxes are booleans. A new selection replaces the files in that group and retains the other groups.

Specify accepted types, file counts, and byte limits for each group and a total byte limit for the job. The accept filter helps people select files. The processor validates the actual format, work and memory bounds, and output. Read files as binary data. Use `ToolError` with a localized recovery message for actionable failures, check the abort signal around asynchronous work, and register cleanup for resources such as workers, object URLs, canvas buffers, and engine handles. Dispose callbacks run after success or failure and when the page is left. Return one or more `{ blob, filename }` results. Image results can include `dimensions` or request an `exactSize` label in bytes. For partial batches, `onWarning` can present a recoverable issue alongside valid downloads. The shared UI creates and revokes their download URLs.

For an editor, viewer, or explicitly disclosed upload, use `workflow: 'custom'` and add a sibling `workspace.astro`. It receives `{ tool, locale }` and renders inside `src/layouts/UtilityLayout.astro`, which provides the page metadata, breadcrumbs, header, and instructions. Use the workspace for controls like page previews, reordering, and overlays. Upload-backed workspaces display the upload notice before the action and call a separately implemented server route.

Standalone pages can import `src/layouts/SiteLayout.astro` with `title`, `description`, and `path`. It also accepts `locale`, `noindex`, `alternates`, and optional `accountLinks`. The default header links to **Shared files**.

Browser workflows offer **Share privately** for eligible `{ blob, filename }` outputs. A custom workspace can mount `src/components/ShareResultDialog.astro` once and call `canShareResult(result)` and `openShareResult(result)` from `src/sharing/share-client.ts` on an explicit user click. The dialog checks sign-in and uploads only after the sender chooses **Upload and create link**.

Keep user-facing tool copy together under `copy.en`. Shared UI strings live in `src/i18n/en.ts`. When publishing another locale, register its strings, add its tool copy and pre-rendered locale-prefixed routes, and provide language alternates through the layout. Keep English routes unprefixed.

## Reuse local PDF rendering

Import `openLocalPdf(file, { signal, maxPages })` from `src/tools/pdf/local-pdf.ts` in a browser workspace or processor. It opens an unlocked PDF from a local `Blob` and returns a session with `pageCount`, `renderPage(pageNumber, options)`, and `close()`. Page numbers start at 1. Pass `scale`, `maxSide`, and `maxPixels` to bound each render. Optional settings include a per-render abort signal, a clockwise `rotationDelta`, and a print intent. A render returns `{ canvas, viewport, release }`. Use `viewport.convertToPdfPoint(x, y)` to map canvas coordinates to PDF coordinates, call `release()` when finished with the canvas, and await `close()` in a `finally` block. The session owns its worker and closes it when the opening signal is aborted. The PDF.js worker and decoding assets are served from the app origin.

## Deploy on Hostinger

Select Node.js 24, build with `npm run build`, and use `dist/server/entry.mjs` as the standalone entry. Keep the private SQLite database on durable local storage outside `hbuilds`, `public_html`, and the release directory. Create an app-owned directory with `0700` permissions, such as `/home/u123456789/.scribbleminds-data`. The server and cron job must use the same path and Unix account. [Hostinger Node.js deployment](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)

Set these environment variables in hPanel. Supply the canonical origin at build time and runtime so Astro can accept that host’s forwarded HTTPS headers. Use one HTTPS hostname for sign-in and share links. Client IP throttling relies on the proxy replacing incoming `X-Forwarded-For` with a trusted client address. Per-email and global throttles also apply.

| Variable | Value |
| --- | --- |
| `SHARING_ORIGIN` | Canonical HTTPS origin, such as `https://scribbleminds.example`, without a trailing slash |
| `SHARING_DATA_DIR` | Absolute path to the private directory |
| `SHARING_SECRET` | Stable 32-byte random value encoded as base64url. Generate with `node --input-type=module -e 'import { randomBytes } from "node:crypto"; console.log(randomBytes(32).toString("base64url"))'` |
| `SHARING_RESEND_API_KEY` | Resend sending key |
| `SHARING_EMAIL_FROM` | From address on a verified Resend domain, such as `Scribbleminds <sign-in@scribbleminds.example>` |
| `OFFICE_DATA_DIR` | Absolute path to a separate durable, private directory for job files and the monthly conversion counter |
| `OFFICE_PROVIDER_URL` | HTTPS conversion service endpoint that accepts multipart `file` (PDF) and `output` (`docx`, `xlsx`, or `pptx`), and responds with the converted Office file |
| `OFFICE_CONVERT_API_KEY` | Server-side bearer token for the configured endpoint |

The app delivers sign-in codes through the [Resend email API](https://resend.com/docs/api-reference/emails/send-email). Changing `SHARING_SECRET` invalidates existing share links and pending codes. Keep the database and its backups private. Budget disk space for the 512 MiB file quota, SQLite journaling, and backups. Individual files are limited to 10 MiB, with 100 MiB per sender. The supported formats are PDF, JPG, PNG, GIF, WebP, and AVIF. PDF preview uses the browser’s built-in PDF viewer and the same protected file endpoint as download.

Schedule `scripts/cleanup-sharing.mjs` in **Advanced → Cron Jobs**, for example every 15 minutes. Keep the `SHARING_DATA_DIR` setting in the cron environment too. A private cron env file can contain just that setting. Use an absolute path to the deployed script and retain `src/sharing/server/database.mjs` if packaging a release manually. [Hostinger Node.js cron setup](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/)

```sh
/opt/alt/alt-nodejs24/root/bin/node --env-file=/home/u123456789/.scribbleminds-cron.env /home/u123456789/domains/example.com/hbuilds/current/nodejs/scripts/cleanup-sharing.mjs
```

Expiry takes effect at the displayed UTC timestamp regardless of cron timing. Three months means three calendar months in UTC, capped at the destination month’s last day when needed. Revocation removes the stored file as part of revoking the link. Cleanup removes expired bytes and keeps inactive share metadata visible to the sender for 30 days. The command can be rerun after a failure.

Run `npm run test:sharing` on Node 24 with the Playwright browsers installed. The suite builds the standalone app and starts temporary loopback instances with isolated SQLite storage and an offline email outbox. No provider credentials are required. The test outbox and clock are enabled only with `NODE_ENV=test` and an HTTP loopback origin.

### Office exports and the release smoke test

Schedule a second cleanup command using the same Node executable and private cron env file. Add `OFFICE_DATA_DIR` to that file and retain `src/office/server/jobs.ts` and `src/tools/office/limits.ts` when packaging an app. Retryable uploads and successful downloads can remain for 24 hours plus the time until the next sweep. The endpoint contract in the table above is also implemented by the [test stub](tests/helpers/stub-office-provider.mjs). A vendor that doesn't implement this contract needs a compatible adapter.

```sh
/opt/alt/alt-nodejs24/root/bin/node --env-file=/home/u123456789/.scribbleminds-cron.env /home/u123456789/domains/example.com/hbuilds/current/nodejs/scripts/cleanup-office-jobs.mjs
```

- [ ] Open the HTTPS homepage, both catalogs, a guide, and an Office input tool. Confirm public tool canonicals use the production hostname and app tool pages carry `noindex`.
- [ ] Confirm the Office workspace sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. Verify Word to PDF, PDF/A, and a regular image conversion from the hosted build.
- [ ] Receive a real Resend code. Share a signed PDF to a second verified account, download it, revoke it, and confirm that another download fails.
- [ ] Export real PDF fixtures to Word, Excel, and PowerPoint through the configured service. Open the results and check that text, cells, and slide contents are editable. Keep the service's spending cap under the launch budget.
- [ ] Run both cleanup jobs under the Hostinger app account and check their logs. Confirm the public server cannot serve either storage directory.
- [ ] Run `verapdf -f 2b <export.pdf>` on representative archival exports. Test the Office/PDF-A engine and large image tools on physical iOS and Android devices before advertising performance at their limits. [veraPDF CLI validation](https://docs.verapdf.org/cli/validation/)
