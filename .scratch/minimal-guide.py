from pathlib import Path
import re
p=Path('tests/ticket-12-scan-images-converter.spec.ts')
s=p.read_text().replace("page.getByLabel('Orientation').selectOption","page.getByRole('combobox', { name: 'Orientation' }).selectOption").replace("await expect(page.getByText('One file per conversion.')).toBeVisible();","await expect(page.locator('.converter-scope')).toHaveCount(0);")
p.write_text(s)
p=Path('tests/ui-smallpdf-layout.spec.ts')
p.write_text(p.read_text().replace("document.querySelector('.tool-workflow-panel, .pdf-drawer.tool-workflow-panel')","document.querySelector('.converter-workspace, .pdf-drawer')").replace("""    const expectedPosition = path === '/pdf-tools/pdf-converter/' ? 'missing' : 'before';
    expect(panelPosition).toBe(expectedPosition);""","""    expect(panelPosition).toBe('before');"""))
p=Path('src/i18n/en.ts')
p.write_text(re.sub(r'    groupLimits:[\s\S]*?    selectedCount:', '    selectedCount:',p.read_text()))
for t in ('word-to-pdf','powerpoint-to-pdf','odp-to-pdf','odt-to-pdf','rtf-to-pdf','pdf-to-pdfa','pdf-to-word','pdf-to-powerpoint','pdf-to-excel'):
 p=Path(f'src/tools/definitions/{t}/landing.astro')
 s=p.read_text()
 s=re.sub(r'The picker takes one file at a time and\s+shows its limit as &ldquo;([^&]+)&rdquo; — there is no (batch\s+queue and no page-setup field to set here\.|profile\s+picker and no page-setup field to set here\.)',r'Input limits — <code>\1</code>.',s)
 s=re.sub(r'The picker\s+(?:takes one file at a time and )?shows its limit as &ldquo;([^&]+)&rdquo;',r'Input limits — <code>\1</code>',s)
 s=re.sub(r'The picker states (?:the|its) limit on its panel:|The panel states its limit:',r'Input limits —',s)
 s=re.sub(r'The picker\s+(?:format )?reads (?:&ldquo;|“)([^”&]+)(?:&rdquo;|”)',r'Input limits — <code>\1</code>',s)
 s=s.replace('The picker format\n            reads','The picker format\n            reads')
 s=s.replace('and the panel states\n            <code>1 file · 10 MB per file</code>', 'as the file type')
 s=re.sub(r'<dd>One (?:unlocked )?<code>\.[a-z]+</code> (?:file )?up to 10 MB \(10 × 1,024 × 1,024 bytes\)\. Input limits — <code>([^<]+)</code>',r'<dd><code>\1</code>. The size limit is 10 MB (10 × 1,024 × 1,024 bytes)',s)
 s=s.replace('One <code>.doc</code> or <code>.docx</code> file up to 10 MB. Input limits — <code>.doc, .docx · 1 file · 10 MB per file</code>.','<code>.doc, .docx · 1 file · 10 MB per file</code>')
 s=s.replace('Input limits — <code>','<code>').replace('Input limits —\n            <code>','<code>').replace('Input limits —\n          <code>','<code>')
 s=s.replace('The size limit is 10 MB (10 × 1,024 × 1,024 bytes), and the server applies the\n            same 10 MB cap.', 'The server checks the same limit of 10 MB (10 × 1,024 × 1,024 bytes).')
 if s!=p.read_text():p.write_text(s)
