// Build a 3-slide ODP fixture from the repo's slides.odp package structure.
import { mkdtemp, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const SOURCE = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office/slides.odp';
const OUT = new URL('./fixtures/slides-3.odp', import.meta.url).pathname;
const dir = await mkdtemp(path.join(tmpdir(), 'odp3-'));
execFileSync('unzip', ['-q', SOURCE, '-d', dir]);
const slides = [
  ['Alpha Slide One', 'Alpha detail A'],
  ['Bravo Slide Two', 'Bravo detail B'],
  ['Charlie Slide Three', 'Charlie detail C'],
];
const frames = ([title, detail]) => `<draw:frame svg:width="15cm" svg:height="2cm" svg:x="2cm" svg:y="1cm"><draw:text-box><text:p>${title}</text:p></draw:text-box></draw:frame><draw:frame svg:width="15cm" svg:height="2cm" svg:x="2cm" svg:y="4cm"><draw:text-box><text:p>${detail}</text:p></draw:text-box></draw:frame>`;
const content = `<?xml version='1.0' encoding='UTF-8'?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" office:version="1.2"><office:automatic-styles/><office:body><office:presentation>${slides.map((slide) => `<draw:page draw:master-page-name="Default">${frames(slide)}</draw:page>`).join('')}</office:presentation></office:body></office:document-content>`;
await writeFile(path.join(dir, 'content.xml'), content);
await rm(OUT, { force: true });
execFileSync('zip', ['-X0', OUT, 'mimetype'], { cwd: dir });
execFileSync('zip', ['-Xr9', OUT, 'content.xml', 'styles.xml', 'meta.xml', 'META-INF'], { cwd: dir });
await rm(dir, { recursive: true, force: true });
console.log('wrote', OUT);
