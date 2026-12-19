import { launch } from './lib.mjs';
import { runFixture } from './runner.mjs';

const plan = {
  'simple-3p': { file: 'simple-3p.pdf' },
  'one-page': { file: 'one-page.pdf' },
  'mixed-sizes': { file: 'mixed-sizes.pdf' },
  'rotated': { file: 'rotated.pdf', checkOrientation: true },
  'images': { file: 'images.pdf' },
  'tables': { file: 'tables.pdf' },
  'acroform': { file: 'acroform.pdf' },
  'attachment': { file: 'attachment.pdf' },
  'scanned': { file: 'scanned.pdf' },
  'blank-mixed': { file: 'blank-mixed.pdf' },
  'twelve-pages': { file: 'twelve-pages.pdf' },
  'twelve-pages-range': { file: 'twelve-pages.pdf', pages: '5-8, 2' },
  'sixty-pages': { file: 'sixty-pages.pdf', pages: '1-30', expectedPages: 30 },
};
const names = process.argv.slice(2);
if (!names.length) names.push(...Object.keys(plan));
const browser = await launch();
for (const name of names) {
  const options = plan[name];
  if (!options) throw new Error(`unknown fixture ${name}`);
  const started = Date.now();
  const record = await runFixture(browser, options);
  console.log(`\n=== ${name} (${((Date.now() - started) / 1000).toFixed(1)}s) ===`);
  console.log(JSON.stringify({
    ok: record.ok,
    problems: record.problems,
    outputCount: record.outputCount,
    zipVisible: record.zipVisible,
    zipName: record.zipName,
    names: record.names,
    outputs: record.outputs.map((o) => ({ name: o.name, size: `${o.width}x${o.height}`, bytes: o.bytes, centroid: o.centroid && { x: Number(o.centroid.x.toFixed(2)), y: Number(o.centroid.y.toFixed(2)) } })),
    logs: record.logs,
  }, null, 1));
}
await browser.close();
