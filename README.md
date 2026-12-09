# Scribbleminds

Scribbleminds is a catalog of PDF and image tools. The foundation publishes the guest PNG to JPG converter and the PDF and image directories.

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

Public pages are pre-rendered into `dist/client`. The Node entry point is `dist/server/entry.mjs`. Add `export const prerender = false` to individual API or private routes that need request-time execution. Set Astro's `site` in `astro.config.mjs` when the production origin is known so canonical and social URLs can be absolute.

## Publish a tool

Add a directory under `src/tools/definitions/<slug>/` with a default-exported `definition.ts` using `defineTool`. Use a unique slug that equals the folder name and choose the `pdf` or `image` category. The catalog and route discover definitions automatically. Commit a definition when its workflow is ready to publish. Routes look like `/image-tools/png-to-jpg/` and `/pdf-tools/<slug>/`.

For a form-based on-device tool, use `workflow: 'browser'` and add a sibling `processor.ts` with a named `process` export of type `ToolProcessor`. Its module loads when the form is submitted. The job contains ordered `File[]` groups keyed by their IDs, field values keyed by their IDs, localized `messages`, an abort `signal`, and `onDispose` to register synchronous cleanup. Text and select values are strings, a number is a number or `null` when empty, and checkboxes are booleans. A new selection replaces the files in that group and retains the other groups.

Specify accepted types, file counts, and byte limits for each group and a total byte limit for the job. The accept filter helps people select files. The processor validates the actual format, work and memory bounds, and output. Read files as binary data. Use `ToolError` with a localized recovery message for actionable failures, check the abort signal around asynchronous work, and register cleanup for resources such as workers, object URLs, canvas buffers, and engine handles. Dispose callbacks run after success or failure and when the page is left. Return one or more `{ blob, filename }` results. The shared UI creates and revokes their download URLs.

For an editor, viewer, or explicitly disclosed upload, use `workflow: 'custom'` and add a sibling `workspace.astro`. It receives `{ tool, locale }` and renders inside `src/layouts/UtilityLayout.astro`, which provides the page metadata, breadcrumbs, header, and instructions. Use the workspace for controls like page previews, reordering, and overlays. Upload-backed workspaces display the upload notice before the action and call a separately implemented server route.

Standalone pages can import `src/layouts/SiteLayout.astro` with `title`, `description`, and `path`. It also accepts `locale`, `noindex`, `alternates`, and optional `accountLinks` once account destinations exist. Sharing and account pages belong to ticket 04.

Keep user-facing tool copy together under `copy.en`. Shared UI strings live in `src/i18n/en.ts`. When publishing another locale, register its strings, add its tool copy and pre-rendered locale-prefixed routes, and provide language alternates through the layout. Keep English routes unprefixed.

## Reuse local PDF rendering

Import `openLocalPdf(file, { signal, maxPages })` from `src/tools/pdf/local-pdf.ts` in a browser workspace or processor. It opens an unlocked PDF from a local `Blob` and returns a session with `pageCount`, `renderPage(pageNumber, options)`, and `close()`. Page numbers start at 1. Pass `scale`, `maxSide`, and `maxPixels` to bound each render. Optional settings include a per-render abort signal, a clockwise `rotationDelta`, and a print intent. A render returns `{ canvas, viewport, release }`. Use `viewport.convertToPdfPoint(x, y)` to map canvas coordinates to PDF coordinates, call `release()` when finished with the canvas, and await `close()` in a `finally` block. The session owns its worker and closes it when the opening signal is aborted. The PDF.js worker and decoding assets are served from the app origin.
