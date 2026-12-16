from pathlib import Path
import re
def change(path, old, new):
 p=Path(path);s=p.read_text();assert old in s,old;p.write_text(s.replace(old,new))
p=Path('src/components/PreviewToolbar.astro')
s=p.read_text().replace("| 'form' }","| 'form' | 'editor' }").replace('const { variant } = Astro.props;',"""const { variant } = Astro.props;
const replace = variant === 'form' || variant === 'editor';""").replace("variant !== 'form' ?", "!replace ?").replace("data-replace={variant === 'form' ?", "data-replace={replace ?").replace('  <p class="converter-preview-meta"', '''  {variant === 'editor' && (
    <div class="preview-zoom" role="group" aria-label="Preview zoom">
      <button type="button" class="preview-zoom-button" data-zoom-out aria-label="Zoom out">−</button>
      <span class="preview-zoom-label" data-zoom aria-live="polite">100%</span>
      <button type="button" class="preview-zoom-button" data-zoom-in aria-label="Zoom in">+</button>
      <button type="button" class="preview-zoom-button" data-zoom-fit aria-label="Fit width">Fit</button>
    </div>
  )}
  <p class="converter-preview-meta"
    data-editor-meta={variant === 'editor' ? '' : undefined}''')
p.write_text(s)
for slug in ['edit-pdf','pdf-annotator','redact-pdf','sign-pdf']:
 p=Path(f'src/tools/definitions/{slug}/workspace.astro')
 s=p.read_text().replace('---\n',"""---
import PreviewToolbar from '../../../components/PreviewToolbar.astro';
""",1)
 s=re.sub(r'        <div class="(?:sign|redact)-toolbar">', '''        <PreviewToolbar variant="editor" />
        <div class="editor-pagination" role="group" aria-label="Page navigation">''',s)
 s=re.sub(r'          <button [^\n]+data-zoom-out.*?data-zoom-fit[^\n]+\n','',s,flags=re.S)
 s=re.sub(r'          <button [^\n]+data-replace>Choose another PDF</button>\n','',s)
 s=re.sub(r'  \.(?:sign|redact)-toolbar, ', '  ',s)
 s=re.sub(r'  \.(?:sign|redact)-toolbar .button[^\n]+\n','',s)
 p.write_text(s)
for name in ['edit','redact','sign']:
 change(f'src/tools/pdf/{name}-workspace.ts','      workspace.hidden = false;',"""      const filename = workspace.querySelector<HTMLElement>('[data-editor-meta]')!;
      filename.textContent = file.name;
      filename.title = file.name;
      workspace.hidden = false;""")
p=Path('src/styles/tool-workspace.css');s=p.read_text().replace('.converter-preview-stage:first-child',':is(.converter-preview-stage, .preview-toolbar):first-child').replace('min(100%, 13rem)','min(100%, 15rem)')
s=s.replace('.converter-preview-stage {\n  container-type: inline-size;', '''.converter-preview:has(> .preview-toolbar),
.converter-preview-stage {
  container-type: inline-size;
}

.converter-preview:has(> .preview-toolbar) {
  justify-items: stretch;
  gap: 0;
}

.editor-pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding-block-start: 12px;
}

.editor-pagination .button { min-inline-size: var(--touch); padding: 0; }
.converter-preview > p[role="status"]:not(:empty) { padding: 8px 16px; text-align: center; }
.converter-panel :is([data-save], [data-sign]) { inline-size: 100%; min-block-size: 48px; }

.converter-preview-stage {''')
s=s.replace('.converter-tiles {', '''.converter-panel:has(.converter-tiles) { container-type: inline-size; }
@container (min-width: 360px) {
  [data-panel="pdf"] .converter-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  [data-panel="pdf"] .converter-tile { grid-template-columns: 1fr auto; gap: 6px; }
  [data-panel="pdf"] .converter-tile-icon { display: none; }
}

.converter-tiles {''',1)
s+="""
.pdf-list.pdf-thumb-grid > li:has(:checked, [aria-current="true"]) {
  border-color: var(--primary);
  box-shadow: inset 0 0 0 1px var(--primary);
  background: var(--primary-tint);
}
.pdf-list.pdf-thumb-grid > li[data-drag-target] {
  outline: 3px dashed var(--primary);
  outline-offset: 3px;
}
.pdf-thumb-grid [data-grip] { z-index: 1; min-block-size: var(--touch); display: grid; place-items: center; }
.pdf-thumb-grid [draggable="true"]:active [data-grip] { cursor: grabbing; }

@media (max-width: 899px) {
  .converter-panel :is(.sign-actions, .redact-actions):has([data-save], [data-sign]),
  .converter-panel-actions:has(.results[hidden]) {
    position: sticky;
    inset-block-end: 0;
    z-index: 3;
    background: var(--canvas);
    padding-block: 8px max(8px, env(safe-area-inset-bottom));
  }
}
"""
p.write_text(s)
change('src/tools/pdf/workspace.ts',"row.addEventListener('dragend', () => { dragFrom = undefined; });","""row.addEventListener('dragend', () => {
      dragFrom = undefined;
      list?.querySelectorAll('[data-drag-target]').forEach(item => item.removeAttribute('data-drag-target'));
    });""")
change('src/tools/browser-workflow.ts','status.textContent = text.selectedCount(files.length);',"status.textContent = files.length > 1 ? text.selectedCount(files.length) : '';")
change('tests/png-to-jpg.spec.ts',"""  await expect(page.getByRole('status')).toHaveText('1 file selected.');""","""  await expect(page.locator('[data-generic-meta]')).toHaveText('dropped.png');
  await expect(page.getByText('1 file selected.')).toHaveCount(0);""")
