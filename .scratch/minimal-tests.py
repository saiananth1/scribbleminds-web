from pathlib import Path
import re
p=Path('src/components/interactive/PlaygroundStudio.astro')
s=p.read_text().replace('  <div class="studio-grid">','  <span class="visually-hidden" data-status role="status"></span>\n  <div class="studio-grid">').replace('    const buildDoc =',"""    const statusEl = root.querySelector('[data-status]');
    const buildDoc =""").replace('      if (frame) frame.srcdoc = buildDoc();',"""      if (frame) frame.srcdoc = buildDoc();
      if (statusEl) statusEl.textContent = 'Preview updated just now.';""")
p.write_text(s)
p=Path('src/components/interactive/TimerStudio.astro')
p.write_text(p.read_text().replace('data-status role="status"></span>','data-status role="status">Ready.</span>'))
for p in Path('tests').glob('*.spec.ts'):
 s=p.read_text()
 if "page.getByText('This tool processes files on your device.')" not in s:continue
 s=s.replace("await expect(page.getByText('This tool processes files on your device.')).toBeVisible();","await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');")
 s=re.sub(r"^  await expect\(page.*?getByText\('(First run downloads a conversion engine|Chinese, Japanese, and Korean characters|Transparent areas become white\.).*?\)\.toBeVisible\(\);",lambda m:m[0].replace("expect(page.getByText(","expect(page.locator('[data-generic-workspace]').getByText(").replace('toBeVisible();','toHaveCount(0);'),s,flags=re.M)
 p.write_text(s)
p=Path('tests/number-watermark-previews.spec.ts')
s=p.read_text()
s=s[:s.index('  // One-file scope line.')] + """  const panel = page.locator('[data-generic-workspace] .converter-panel');
  await expect(panel).not.toContainText(/one PDF at a time|centred diagonal|on your device|unlocked PDF|up to 80 characters/i);
  await expect(panel.locator('.hint, .limitations, .stamp-note, .workspace-meta')).toHaveCount(0);
  await expect(page.locator('[data-preview-count]')).toHaveText('3 pages');

""" + s[s.index('  // Character counter updates'):]
s=s.replace("await expect(page.getByText(/applied to 1 page/i)).toBeVisible();", "await expect(page.locator('[data-preview-count]')).toHaveText('1 page');").replace('watermark shows counter, scope, appearance and a live preview with inline validation','watermark keeps controls, counter, live preview and inline validation without extra notes')
p.write_text(s)
p=Path('tests/ui-smallpdf-layout.spec.ts')
p.write_text(p.read_text().replace("""  await expect(page.locator('[data-panel="document"]')).toBeVisible();""","""  await expect(page.locator('[data-converter-heading]')).toContainText('Convert to PDF');
  await expect(page.locator('[data-panel]:visible')).toHaveCount(0);"""))
p=Path('tests/ticket-12-scan-images-converter.spec.ts')
p.write_text(p.read_text().replace("converter document note no longer promises searchable OCR","converter shows the PDF output without extra instructions or OCR promises").replace("await expect(page.getByText('This file becomes a PDF on your device.')).toBeVisible();","""await expect(page.locator('[data-converter-heading]')).toContainText('Convert to PDF');
  await expect(page.locator('.converter-panel-note')).toHaveCount(0);"""))
