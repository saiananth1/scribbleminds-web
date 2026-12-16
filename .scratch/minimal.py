from pathlib import Path
import re
def update(name,*rules):
 p=Path('src')/name
 s=p.read_text()
 for a,b in rules:
  s,n=re.subn(a,b,s,flags=re.M)
  assert n,(p,a)
 p.write_text(s)
update('components/BrowserWorkflow.astro',
 ('import { fileSize, messages','import { messages'),
 (r'const \{ label, choose, formats \} = copy.files\[group.id\];[\s\S]*?        const error', 'const { label, choose } = copy.files[group.id];\n        const error'),
 (r'aria-describedby=\{`\$\{hint\} \$\{error\}`\}', 'aria-describedby={error}'),
 ('^ +<p id=\{hint\} class="tool-hero-formats".*\n',''),
 (r'^      \{\(inputs.length > 1[\s\S]*?^      \)\}\n',''),
 (r'^                    \{tool.slug === .watermark-pdf. && \([\s\S]*?^                  </fieldset>',"""                    {tool.slug === 'number-pdf-pages' && (
                      <p class="visually-hidden" data-number-live aria-live="polite"></p>
                    )}
                  </fieldset>"""),
 ('<legend>\{text.outputOptions\}', '<legend class="visually-hidden">{text.outputOptions}'),
 ('Split points — use the page previews above as a guide.', 'Split points'),
 (r'^              <div class="tool-workflow-panel">[\s\S]*?^              </div>\n',''),
 (r'^ +<p class="(?:local-note|converter-scope|converter-panel-note)".*\n',''),
 (r'^            <div data-panel="document" hidden>\n            </div>\n',''),
 (r'^  \.(?:converter-scope|total-hint|stamp-extras|stamp-note|workspace-meta|local-note|limitations|converter-panel-actions \.tool-workflow-panel).*\n',''),
 (r'^ +<small>\{value === .portrait.*\n',''))
update('tools/converter-workspace.ts',(r'^  (?:const panelDoc|panelDoc\?).*\n',''))
update('tools/pdf/stamp-preview.ts',(r'^  const scope = .*data-stamp-scope.*\n',''),(r'^  if \(scope\) \{[\s\S]*?^  \}\n',''))
update('tools/tool-workspace.ts',("message = 'Ready to process on this device.'",'message?: string'),("  const hint = document.createElement\\('span'\\);\n  hint.textContent = message;\n  placeholder.append\\(name, hint\\);","""  placeholder.append(name);
  if (message) {
    const hint = document.createElement('span');
    hint.textContent = message;
    placeholder.append(hint);
  }"""))
update('components/WorkbenchWorkflow.astro',(r'\n    \{appMode && \([\s\S]*?^    \)\}\n',''),('Ready · 100% local',''),(r', \.wb-note :global\(svg\)',''),(r'^  \.wb-meta-notes \{[\s\S]*?</style>', '</style>'))
update('tools/workbench-client.ts',('Processing locally…','Processing…'), ('Done · 100% local','Done'),("setStatus\\('Ready(?: · review options and run)?'\\)", "setStatus('')"))
update('styles/tool-workspace.css',(r', \.tool-workflow-panel\),\n\.converter-panel-actions > \.local-note \+ \.button',')'),(r'^\.converter-panel \.local-note \{[^}]*\}\n\n',''),(r'^\.pdf-limits-details [\s\S]*?(?=/\* Grid studio layout)',''))
update('styles/tool-hero.css',(r'/\* The PDF editor repeats[\s\S]*?\.tool-hero-formats \{\n[^}]*\}\n\n',''))
update('styles/global.css',(r'^\.tool-hero-formats,\n',''))
update('tools/pdf/PdfWorkspace.astro',(r'^ +<p class="tool-hero-formats".*\n',''),(r'^ +<details class="pdf-limits-details">[\s\S]*?</details>\n',''),(r'^  \.pdf-(?:note|limits).*\n',''),(r'  \.pdf-hint, \.pdf-limits \{','  .pdf-hint { font-size: 0.875rem;'),(r'^ +<p .*data-crop-scope-note.*\n',''))
update('tools/pdf/workspace.ts',(r'^  (?:const cropScopeNote| +if \(cropScopeNote\)).*\n',''),(r'^    const help = document.createElement\(.p.\);\n    help.className = .pdf-hint.;\n    help.textContent = .Separate files.*\n',''),('separateLabel, help','separateLabel'))
for p in Path('src/tools/definitions').glob('*/workspace.astro'):
 if 'tool-hero-formats' not in p.read_text(): continue
 rules=[(r'^ +<p class="tool-hero-formats".*\n','')]
 if 'copy.processingNote' in p.read_text(): rules.append((r'^        <details>\n          <summary>(?:Local|Server) processing and limits</summary>[\s\S]*?^        </details>\n',''))
 update(p.relative_to('src'),*rules)
def workspace(tool,*rules):update('tools/definitions/'+tool+'/workspace.astro',*rules)
workspace('redact-pdf',('Draw a box over each area to remove. Review the exported pages before sharing.', 'Draw a box over each area to remove.'),(r'\{copy.limitations\[1\]\}', 'Redaction permanently removes marked content and turns all pages into images.'))
workspace('edit-pdf',(r'Pick an item, then select the preview.*?</p>', 'Select an item, then click the page to place it.</p>'),(r'New content is drawn over.*?</p>', 'Cover boxes leave text searchable. Use Redact PDF to remove it.</p>'),(r'^ +<p class="sign-hint">PNG or JPEG.*\n',''))
workspace('pdf-annotator',(r'Pick an annotation, then select.*?</p>', 'Select a tool, then click or draw on the page.</p>'),(r'^ +<p class="sign-hint">.*\n',''),(r'^  \.sign-hint .*\n',''))
workspace('sign-pdf',(r'Select the page preview to place.*?</p>', 'Click the page to place your signature. Drag to move it.</p>'),(r'Latin letters, numbers, and common punctuation.*?</p>', 'This signature is visual only and has no digital certificate.</p>'),('Draw inside the box with a pointer, then place the stamp on the preview.', 'Draw your signature here.'))
workspace('fill-pdf-form',('Enter values here, then save a copy. The preview shows your original PDF.', 'Preview shows the original PDF only.'))
for name in ['HttpClientStudio','QrScannerStudio','ScreenshotStudio','TimerStudio','PdfPresentationStudio','ImageViewerStudio','PlaygroundStudio','MediaRecorderStudio']:
 rules=[(r'(<span class="studio-status" data-status role="status">).*?(</span>)',r'\1\2')]
 if name in ['PdfPresentationStudio','ImageViewerStudio']:rules.append((r"'Choose (?:a PDF with up to 500 pages|one or more images. They stay on your device)\.'","''"))
 if name=='ScreenshotStudio':rules.append((r'^  <p class="studio-note">.*\n',''))
 if name=='PdfPresentationStudio':rules.append((r'Arrow keys, Space, and PageUp.*?</p>', 'Navigate with the arrow keys, Space or Page Up/Down.</p>'))
 if name=='MediaRecorderStudio':rules.append(('Your media stays in this tab. Download a copy before leaving the page.', 'Download your recording before leaving.'))
 update('components/interactive/'+name+'.astro',*rules)
update('styles/interactive.css',(r'^\.studio-bar \{ font-variant', '.studio-bar:has(.studio-status:empty) { display: none; }\n.studio-bar { font-variant'))
