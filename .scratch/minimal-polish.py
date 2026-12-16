from pathlib import Path
import re
def change(name,*pairs):
 p=Path(name)
 s=p.read_text()
 for a,b in pairs:
  assert a in s,(name,a)
  s=s.replace(a,b)
 p.write_text(s)
change('src/components/WorkbenchWorkflow.astro',('''        <div class="wb-output-stage" data-wb-output>
          <p class="wb-placeholder">Your results will appear here.</p>
        </div>''','''        <div class="wb-output-stage" data-wb-output></div>'''),('''.wb-output-stage:has(> :global(.wb-placeholder))''','.wb-output-stage:empty'),('''    align-content: center;
    justify-items: center;
    padding: 24px;
  }
  :global(.wb-placeholder) {
    color: var(--muted);
    font-size: 0.9375rem;
    max-inline-size: 34ch;
    text-wrap: balance;
    text-align: center;
''',''),('.wb-output-panel:has(:global(.wb-placeholder))','.wb-output-panel:has(.wb-output-stage:empty)'))
change('src/tools/workbench-client.ts',("""
    if (!outputStageEl.children.length) {
      const empty = document.createElement('p');
      empty.className = 'wb-placeholder';
      empty.textContent = 'Your results will appear here.';
      outputStageEl.append(empty);
    }
""",''))
change('src/styles/interactive.css',('  text-wrap: pretty;\n}\n.studio-bar:has', '  text-wrap: pretty;\n  font-variant-numeric: tabular-nums;\n}\n.studio-bar:has'),('.studio-bar { font-variant-numeric: tabular-nums; }\n',''))
change('src/tools/definitions/compress-image/definition.ts',("""        bytes: {
          label: 'Maximum bytes',
        },""","        bytes: { label: 'Maximum bytes' },"),("""        downscale: {
          label: 'Allow smaller dimensions',
        },""","        downscale: { label: 'Allow smaller dimensions' },"))
for slug,ext in [('rtf-to-pdf','rtf'),('odt-to-pdf','odt'),('pdf-to-pdfa','pdf')]:
 change(f'src/tools/definitions/{slug}/landing.astro',(f'''<dd><code>.{ext} · 1 file · 10 MB per file</code>. The maximum size is 10 MB (10 × 1,024 × 1,024 bytes). A larger file is stopped when
            chosen, before conversion.</dd>''',f'''<dd>One <code>.{ext}</code> file up to 10 MB (10 × 1,024 × 1,024 bytes). Larger files are rejected before conversion.</dd>'''))
 change(f'tests/{slug}-landing.spec.ts',(f"'.{ext} · 1 file · 10 MB per file'",f"'One .{ext} file up to 10 MB'"))
for slug in ['pdf-to-word','pdf-to-excel','pdf-to-powerpoint']:
 p=Path('src/tools/definitions')/slug/'landing.astro'
 s=p.read_text()
 s=re.sub(r'(<h3>Choose PDF</h3>\n          <p>\n) +[\s\S]*?Choosing a file',r'\1            Select <strong>Choose PDF</strong> or drop one unlocked PDF up to 10 MB into the area above.\n            Choosing a file',s,count=1)
 s=s.replace('<dd><code>PDF (.pdf) · 1 file · 10 MB per file</code>. The server checks the same limit of 10 MB', '<dd>One unlocked <code>.pdf</code> up to 10 MB').replace('<dd><code>PDF (.pdf) · 1 file · 10 MB per file</code>. The size limit is 10 MB', '<dd>One unlocked <code>.pdf</code> up to 10 MB')
 s=s.replace('''The picker accepts
            <code>.pdf,application/pdf</code> as the file type. There is no page-range field:
            the whole chosen file is uploaded as one job.''','The converter uploads the whole document.')
 p.write_text(s)
 tst=Path(f'tests/{slug}-landing.spec.ts')
 tst.write_text(tst.read_text().replace("expect(steps).toContainText('PDF (.pdf) · 1 file · 10 MB per file')","expect(steps).toContainText('one unlocked PDF up to 10 MB')").replace("expect(requirements).toContainText('PDF (.pdf) · 1 file · 10 MB per file')","expect(requirements).toContainText('One unlocked .pdf up to 10 MB')"))
change('src/tools/definitions/word-to-pdf/landing.astro',('<dd><code>.doc, .docx · 1 file · 10 MB per file</code></dd>', '<dd>One <code>.doc</code> or <code>.docx</code> file up to 10 MB.</dd>'))
change('tests/word-to-pdf-landing.spec.ts',("'.doc, .docx · 1 file · 10 MB per file'","'One .doc or .docx file up to 10 MB'"))
change('src/tools/definitions/powerpoint-to-pdf/landing.astro',('file into the area above. Allow up to 10 MB per file.', 'file up to 10 MB into the area above.'))
change('tests/powerpoint-to-pdf-landing.spec.ts',("expect(steps).toContainText('10 MB per file')","expect(steps).toContainText('.pptx file up to 10 MB')"))
