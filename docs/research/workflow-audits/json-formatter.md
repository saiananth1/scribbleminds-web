# JSON Formatter search research and verification

- **Slug:** `json-formatter`
- **Category:** `developer`
- **Public route:** `/developer-tools/json-formatter/`
- **App route:** `/app/json-formatter/` (`noindex`)
- **Date:** 2026-12-12
- **Implementation files verified:**
  - `src/tools/suite/registry.ts` (lines 718–739)
  - `src/tools/suite/data-suite.ts` (lines 80–90, 335–351)
  - `src/tools/suite/samples.ts` (line 294)
  - `src/tools/workbench-client.ts` (lines 12–13, 97–131, 206–345)
  - `src/tools/editorial/json-formatter.ts`

## Search queries and results

The agent used Google-grounded web search on December 12, 2026. The observations describe the pages opened during that search.

| Query | Returned & opened URLs | Observed coverage & unmet needs |
| --- | --- | --- |
| `json formatter` | `https://jsonformatter.org/`<br>`https://json-indent.com/`<br>`https://jsonviewer.stack.hu/` | `jsonformatter.org` centers on formatting, XML/CSV conversion, and "Save and Share JSON" with little explanation of strict RFC 8259 failures or JavaScript precision limits. `json-indent.com` covers 2/4/tab indentation and terminology ("beautifier vs pretty printer vs indenter") but omits key-sorting order semantics and large-output truncation/export behavior. |
| `json validator syntax error line column` | `https://jsonlint.com/`<br>`https://jsonchecker.com/` | `jsonlint.com` and `jsonchecker.com` explain basic syntax mistakes (single quotes, trailing commas, unquoted keys, comments) but do not document silent last-key-wins handling on duplicate object keys or IEEE-754 `binary64` rounding on 64-bit integer IDs during `JSON.parse()` / `JSON.stringify()`. |

## Specifications and documentation

- **IETF RFC 8259 (STD 90, December 2017) — *The JavaScript Object Notation (JSON) Data Interchange Format***
  - Opened: `https://datatracker.ietf.org/doc/html/rfc8259` and `https://www.rfc-editor.org/rfc/rfc8259.txt`
  - Key rules cited on page:
    - **§4 Objects:** Member names must be double-quoted strings and SHOULD be unique; duplicate names yield unpredictable parser behavior (many report only the last pair, some error). Object member ordering is not guaranteed interoperable.
    - **§6 Numbers:** Base-10 decimal digits only; no leading zeros, `Infinity`, or `NaN`; implementations commonly use IEEE 754 `binary64` double-precision floats.
    - **§8.1 Character Encoding:** Interchanged JSON text MUST be UTF-8 and senders must omit the byte order mark (`U+FEFF`).
- **MDN Web Docs — `JSON.parse()` & `JSON.stringify()`**
  - Opened: `https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse` and `https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify`
  - Verified runtime semantics: `JSON.parse()` throws `SyntaxError` on non-JSON syntax (trailing commas, single quotes, unquoted keys, comments) and `JSON.stringify(value, null, space)` applies numeric space indentation (`2`, `4`, or `0` for compact output).
- **Google Search Central Documentation**
  - Opened:
    - `https://developers.google.com/search/docs/appearance/title-link`
    - `https://developers.google.com/search/docs/appearance/snippet`
    - `https://developers.google.com/search/docs/fundamentals/creating-helpful-content`
  - Applied principles: descriptive, non-stuffed `<title>` and `<h1>`, accurate `<meta name="description">`, visible FAQs aligned 1:1 with `FAQPage` structured data, `WebApplication` without fabricated ratings, and tool-specific guidance grounded in real processor behavior.

## Verified controls and output

- **Controls on `/developer-tools/json-formatter/`:**
  - `Import .json file (optional)` (`accept=".json,.txt"`, loads `file.text()` into textarea and triggers formatting)
  - `JSON input` (`textarea`, monospace, 8 rows)
  - `Indentation` (`select`: `2` -> `2 spaces` [default], `4` -> `4 spaces`, `0` -> `Minified (0)`)
  - `Sort object keys A–Z` (`checkbox`, default `false`; sorts keys of nested objects and preserves array element order. JavaScript serializes array-index keys first in numeric order)
  - Buttons: `Try sample`, `Clear`, `Format JSON`, `Copy output`, `Download formatted.json` (`application/json` blob)
- **Diagnostic & truncation behavior (`src/tools/workbench-client.ts` & `src/tools/suite/data-suite.ts`):**
  - Live `input` events call `execute(true)` (`silent = true`), which avoids flashing alerts while typing broken JSON.
  - Submitting via **Format JSON** calls `execute(false)` and renders `Invalid JSON: <SyntaxError.message>` inside `[data-wb-error]` (`role="alert"`), preserving textarea content for recovery.
  - Previews over `600` lines or `120,000` chars truncate in `<pre>` with a note, while `Copy output` and `Download formatted.json` always emit 100% of the formatted JSON.
- **Reproducible worked sample:**
  - Input: `{"site":"Scribbleminds","offline":true,"categories":["pdf","image","developer"]}`
  - With `Indentation = 2 spaces` and `Sort object keys A–Z` checked -> `Valid JSON (111 chars).`

Integration kept the standard workbench route. The sorter uses a null-prototype object to preserve literal property names during export. A browser regression test checks sorted numeric keys and a literal reserved-looking key in nested JSON. [MDN on JavaScript key order](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/keys)
