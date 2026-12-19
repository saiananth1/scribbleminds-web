import { launch } from './lib.mjs';
import { runInvalid } from './runner.mjs';

const browser = await launch();
for (const [file, name] of [
  ['corrupt.pdf', 'corrupt'],
  ['zero-byte.pdf', 'zero-byte'],
  ['not-a-pdf.pdf', 'not-a-pdf'],
  ['protected.pdf', 'protected'],
]) {
  const record = await runInvalid(browser, file, name);
  console.log(JSON.stringify(record));
}
await browser.close();
