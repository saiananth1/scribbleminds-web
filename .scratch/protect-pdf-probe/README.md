# protect-pdf probe (Node replay)

Ran 14 Dec 2026, Node v26.15.0, repo dependencies (@arshad-shah/qpdf-wasm 0.1.0, pdf-lib, pdfjs-dist legacy).

`probe.mjs` replicates the protect branch of `src/tools/pdf/qpdf-worker.ts`:
random 32-byte hex owner password + `encrypt(input, { userPassword, ownerPassword })`
with no permission flags. Source: synthetic 1-page pdf-lib PDF (865 bytes, text "Original PDF text").

Outcomes:
- qpdf-wasm `encrypt()` passes `--bits=256` (dist/index.js:133); error text mentions "secure AES-256 encryption".
- Output 1,670 bytes, no warnings. qpdf JSON inspection with the correct password:
  `encrypted:true, V:5, R:6, bits:256, method/streammethod/stringmethod/filemethod:AESv3`,
  all capabilities allowed (print/copy/modify/etc. true), `userpasswordmatched:true`.
  Raw encrypt dict contains `/CFM /AESV3`, `/Length 256` (dict length), crypt filter `/Length 32`.
- pdfjs: no password -> PasswordException (code 1, "No password given");
  wrong password -> PasswordException (code 2, "Incorrect Password");
  correct `Montréal-étoile` (17 UTF-8 bytes) -> opens, text ["Original PDF text"].
  The retained random owner password also opened it in the probe — in the real worker
  that owner password is generated and discarded, never shown.
- Re-inspecting the protected file with no password: qpdf exit 2 "invalid password",
  which the worker maps (protect branch) to "Choose an unlocked PDF to protect."
  (or the encrypted:true inspection path returns the same message).

`make-example.mjs` generated the public example `public/examples/protect-pdf/sample-statement.pdf`
(1,141 bytes, 1 page: "Sample statement", "Account holder: Example Reader",
"Balance shown for the demo: 42.00", "This synthetic file holds no real account data.").

`probe-sample.mjs` then ran the same encrypt call on the published sample itself:
1,141 -> 1,943 bytes, no warnings; pdfjs rejected no/wrong password with
PasswordException and opened the correct password copy to the identical page text,
and the source sample still opens with no password.

Not run here (per task constraints): browser/dev-server/build. The Playwright replay in
tests/protect-pdf-landing.spec.ts exercises the same behaviour through the real UI;
tests/advanced-pdf.spec.ts already covers protect/unlock with Montréal-étoile in-browser.
