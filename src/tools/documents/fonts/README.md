These are regular 400 script subsets from Fontsource 5.3.1 (Amiri and Noto Sans families). The SIL Open Font License files are included alongside the fonts.

Use the matching package's files/<basename>.woff. Convert with Python FontTools before bundling. Four-byte glyph alignment prevents broken outlines when @pdf-lib/fontkit subsets Arabic and Sinhala fonts.

```python
from fontTools.ttLib import TTFont

font = TTFont(source_woff)
font.flavor = None
font['glyf'].padding = 4
font.save(destination_ttf)
```
