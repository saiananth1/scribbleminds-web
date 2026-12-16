// Check browser scripts independently while other tool folders are being edited.
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const slug = process.argv[2];
if (!slug || !/^[a-z0-9-]+$/.test(slug)) throw new Error('Pass a tool slug');
const file = `src/tools/definitions/${slug}/interface.astro`;
const source = readFileSync(file, 'utf8');
const scripts = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)];
const options = {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler, strict: true,
  skipLibCheck: true, noEmit: true, types: [],
};
for (const [, script] of scripts) {
  const name = file + '.ts';
  const host = ts.createCompilerHost(options);
  const read = host.readFile.bind(host);
  host.readFile = path => path === name ? script + '\nexport {};' : read(path);
  const program = ts.createProgram([name], options, host);
  if (!program.getSourceFile(name)) throw new Error('Could not load script');
  const errors = ts.getPreEmitDiagnostics(program);
  if (errors.length) {
    console.error(ts.formatDiagnostics(errors, host));
    process.exitCode = 1;
  }
}
