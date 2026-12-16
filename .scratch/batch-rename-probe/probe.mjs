// Plain-JS replication of the batch-rename naming logic copied from
// src/tools/suite/files-extras.ts (slug === 'batch-rename', lines 252-277)
// and the no-files guard at lines 156-158. ZIP/data handling is reduced to
// the entry filenames; the processor copies file bytes unchanged into
// createZipArchive(entries) and downloads 'renamed-files.zip'.

function rename(files, values) {
  if (!files.length) throw new Error('Choose at least one file first.');
  const mode = String(values.mode || 'numbering');
  const prefix = String(values.prefix || 'file').trim() || 'file';
  const start = Math.max(0, Math.round(Number(values.start) || 1));
  const pad = Math.max(1, Math.min(6, Math.round(Number(values.pad) || 3)));
  const rows = [['Original', 'New name']];
  const entries = [];
  files.forEach((name, i) => {
    const f = { name };
    const ext = f.name.includes('.') ? `.${f.name.split('.').pop()}` : '';
    const base = f.name.slice(0, f.name.length - ext.length);
    let newName;
    if (mode === 'prefix') newName = `${prefix}-${base}${ext}`;
    else if (mode === 'suffix') newName = `${base}-${prefix}${ext}`;
    else newName = `${prefix}-${String(start + i).padStart(pad, '0')}${ext}`;
    rows.push([f.name, newName]);
    entries.push(newName);
  });
  return { meta: `Renamed ${files.length} file(s) (${mode}).`, rows, entries, zip: 'renamed-files.zip' };
}

const cases = [
  ['worked numbering holiday start7 pad3', ['IMG_4821.JPG', 'IMG_4822.JPG', 'receipt-scan.pdf'], { mode: 'numbering', prefix: 'holiday', start: 7, pad: 3 }],
  ['defaults numbering file/1/3', ['beach.png', 'dinner.jpg', 'itinerary.txt'], { mode: 'numbering', prefix: 'file', start: 1, pad: 3 }],
  ['prefix approved', ['beach.png', 'dinner.jpg', 'itinerary.txt'], { mode: 'prefix', prefix: 'approved', start: 1, pad: 3 }],
  ['suffix final', ['beach.png', 'dinner.jpg', 'itinerary.txt'], { mode: 'suffix', prefix: 'final', start: 1, pad: 3 }],
  ['numbering overflow past pad width', ['a.jpg', 'b.jpg', 'c.jpg'], { mode: 'numbering', prefix: 'p', start: 98, pad: 2 }],
  ['numbering start 0 (Number(0)||1)', ['a.jpg', 'b.jpg'], { mode: 'numbering', prefix: 'file', start: 0, pad: 3 }],
  ['numbering start -3 clamps to 0', ['a.jpg', 'b.jpg'], { mode: 'numbering', prefix: 'file', start: -3, pad: 3 }],
  ['numbering start 1.9 rounds to 2', ['a.jpg'], { mode: 'numbering', prefix: 'file', start: 1.9, pad: 3 }],
  ['pad 9 clamps to 6', ['a.jpg', 'b.jpg'], { mode: 'numbering', prefix: 'file', start: 1, pad: 9 }],
  ['pad 0 falls back to 3', ['a.jpg'], { mode: 'numbering', prefix: 'file', start: 1, pad: 0 }],
  ['pad -1 clamps to 1', ['a.jpg', 'b.jpg'], { mode: 'numbering', prefix: 'file', start: 1, pad: -1 }],
  ['pad 2.6 rounds to 3', ['a.jpg'], { mode: 'numbering', prefix: 'file', start: 1, pad: 2.6 }],
  ['blank prefix whitespace -> file', ['a.jpg'], { mode: 'prefix', prefix: '   ', start: 1, pad: 3 }],
  ['empty prefix numbering -> file', ['a.jpg'], { mode: 'numbering', prefix: '', start: 1, pad: 3 }],
  ['prefix trimmed ends only, interior kept', ['photo.jpg'], { mode: 'prefix', prefix: '  my proj  ', start: 1, pad: 3 }],
  ['unknown mode falls to numbering branch', ['a.jpg', 'b.jpg'], { mode: 'bogus', prefix: 'file', start: 1, pad: 3 }],
  ['duplicate stems prefix collision (no dedupe)', ['photo.jpg', 'photo.jpg'], { mode: 'prefix', prefix: 'proj', start: 1, pad: 3 }],
  ['duplicate stems numbering discards base', ['photo.jpg', 'photo.png'], { mode: 'numbering', prefix: 'holiday', start: 1, pad: 3 }],
  ['multi-dot archive.tar.gz prefix', ['archive.tar.gz'], { mode: 'prefix', prefix: 'p', start: 1, pad: 3 }],
  ['no extension prefix', ['noext'], { mode: 'prefix', prefix: 'p', start: 1, pad: 3 }],
  ['dotfile .hidden prefix', ['.hidden'], { mode: 'prefix', prefix: 'p', start: 1, pad: 3 }],
  ['trailing dot prefix', ['trailing.'], { mode: 'prefix', prefix: 'p', start: 1, pad: 3 }],
  ['extension case preserved numbering', ['IMG.JPG', 'scan.PdF'], { mode: 'numbering', prefix: 'holiday', start: 1, pad: 3 }],
  ['suffix with no extension', ['noext'], { mode: 'suffix', prefix: 'final', start: 1, pad: 3 }],
];

for (const [label, files, values] of cases) {
  const out = rename(files, values);
  console.log(`\n## ${label}`);
  console.log(`values=${JSON.stringify(values)} meta=${JSON.stringify(out.meta)} zip=${out.zip}`);
  for (const [orig, next] of out.rows.slice(1)) console.log(`${orig} -> ${next}`);
}

try {
  rename([], { mode: 'numbering' });
} catch (e) {
  console.log(`\n## no files\nerror=${JSON.stringify(e.message)}`);
}
