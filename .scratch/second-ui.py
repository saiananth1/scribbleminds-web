from pathlib import Path
p=Path('src/components/WorkbenchWorkflow.astro');s=p.read_text().replace('  data-wb-hero={heroMode}',"""  data-wb-hero={heroMode}
  data-calculator={tool.slug.endsWith('-calculator') ? '' : undefined}""").replace('    padding: var(--gutter) var(--gutter) 40px;', '    padding: 0;').replace('    max-inline-size: var(--workspace);','    max-inline-size: none;').replace('    border-radius: 12px;\n    border-color: var(--line);', '''    border: 0;
    border-block-end: 1px solid var(--line);
  }
  .wb-shell[data-wb-stage='workspace'] .wb-grid { gap: 0; }
  .wb-shell[data-wb-stage='workspace'] .wb-panel-bar {
    min-block-size: 65px;
    background: var(--canvas);
    border-radius: 0;
  }
  .wb-shell[data-calculator] .wb-meta {
    font-size: clamp(1.125rem, 2vw, 1.5rem);
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    padding: 16px;
    background: var(--primary-tint);
  }
  .wb-shell[data-calculator] :global(.wb-table td:last-child) {
    text-align: end;
    font-weight: 600;
  }
  @media (min-width: 900px) {
    .wb-shell[data-wb-stage='workspace'] .wb-grid { min-block-size: calc(100dvh - 65px); }
    .wb-shell[data-wb-stage='workspace'] .wb-input-panel { border-inline-end: 1px solid var(--line); }
    .wb-shell[data-wb-stage='workspace'][data-calculator] .wb-grid { grid-template-columns: minmax(20rem, 40%) minmax(0, 1fr); }
    .wb-shell[data-wb-stage='workspace'][data-wb-hero='text'] :is(.wb-textarea, :global(.wb-pre)) {
      min-block-size: clamp(16rem, 40svh, 36rem);
    }
  }
  @media (max-width: 899px) {
    .wb-shell[data-wb-stage='workspace'] .wb-submit-row {
      position: sticky;
      inset-block-end: 0;
      z-index: 2;
      background: var(--canvas);
      padding-block: 8px max(8px, env(safe-area-inset-bottom));
    }
    .wb-shell[data-wb-stage='workspace'] .wb-run-btn { inline-size: 100%; }
  }
  .wb-shell[data-wb-stage='workspace'] .wb-bar-actions :global(.wb-action-btn) {
    overflow-wrap: anywhere;
    min-inline-size: 0;''').replace('    max-block-size: 460px;\n','').replace('    max-block-size: 420px;\n','')
p.write_text(s)
p=Path('src/tools/workbench-client.ts');s=p.read_text().replace("copyBtn.textContent = 'Copy output';","copyBtn.textContent = 'Copy';").replace("      copyBtn.type = 'button';","      copyBtn.type = 'button';\n      copyBtn.title = 'Copy output';").replace('        link.textContent = `Download ${item.filename}`;','''        link.setAttribute('aria-label', `Download ${item.filename}`);
        link.title = item.filename;
        link.textContent = res.downloads.length === 1 ? 'Download' : `Download ${item.filename}`;''');p.write_text(s)
p=Path('src/components/BrowserWorkflow.astro');s=p.read_text().replace("{value === 'jpg' ? 'Image' : 'PNG image'}","{value === 'jpg' ? 'JPG image' : 'PNG image'}").replace('(.{value}) — {pdfOutput.choices?.[value]}','{pdfOutput.choices?.[value]}');p.write_text(s)
p=Path('src/tools/browser-workflow.ts');s=p.read_text().replace('        file.append(image);', '''        file.append(image);
        const original = fileGroups[0]?.files[0];
        if (original && lastInputs.length === 1 && outputs.length === 1 && isThumbnailRenderable(original.type)) {
          const before = URL.createObjectURL(original);
          urls.add(before);
          const comparison = document.createElement('div');
          comparison.className = 'image-comparison';
          comparison.setAttribute('role', 'group');
          comparison.setAttribute('aria-label', 'Compare images');
          for (const [label, src] of [['Before', before], ['After', url]] as const) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'button secondary';
            button.textContent = label;
            button.setAttribute('aria-pressed', String(src === url));
            button.addEventListener('click', () => {
              image.src = src;
              image.alt = src === url ? copy.imagePreview.resultAlt : original.name;
              for (const option of comparison.children) option.setAttribute('aria-pressed', String(option === button));
            });
            comparison.append(button);
          }
          image.before(comparison);
        }''');p.write_text(s)
p=Path('src/styles/tool-workspace.css');s=p.read_text()+"""
.image-comparison {
  display: flex;
  gap: 8px;
  margin-block-start: 12px;
}
.image-comparison .button[aria-pressed="true"] {
  background: var(--primary-tint);
  border-color: var(--primary);
  color: var(--primary);
}
.image-comparison + .result-image { margin-inline: auto; }
""";p.write_text(s)
