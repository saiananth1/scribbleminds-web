# tga-to-gif probe log

main rgba.tga bytes=8210 classify=tga (expect 18+64*32*4=8210)
main decoded TGA 64x32 colorSpace=23 hasAlpha=true depth=8
main TGA pixels display: (8,16)=32,120,208,255 (40,8)=0,0,0,0 (48,24)=24,190,96,128
main GIF {"header":"GIF89a","width":64,"height":32,"packedByte":"f1","gctEntries":4,"gce":{"packed":1,"transIndex":0},"bytes":191}
main GIF pixels: (8,16)=32,120,208,255 (40,8)=0,0,0,0 (48,24)=24,190,96,255
main GIF meta {"format":"gif","width":64,"height":32,"pages":1,"hasAlpha":true,"isPalette":true}
main GIF width32 {"header":"GIF89a","width":32,"height":16,"packedByte":"f4","gctEntries":32,"gce":{"packed":1,"transIndex":0},"bytes":238} pixels (4,8)=42,115,199,255 (20,4)=0,0,0,0 (24,12)=24,190,96,255
origin-bottom bytes=114 classify=tga; origin-top bytes=114 classify=tga
origin GIFs: bottom {"header":"GIF89a","width":8,"height":4,"packedByte":"f3","gctEntries":16,"gce":{"packed":0,"transIndex":0},"bytes":101} top {"header":"GIF89a","width":8,"height":4,"packedByte":"f3","gctEntries":16,"gce":{"packed":0,"transIndex":0},"bytes":101} identicalBytes=true
origin pixel (0,0): bottom=255,0,0,255 top=255,0,0,255 expected=255,0,0,255
origin pixel (3,0): bottom=255,255,255,255 top=255,255,255,255 expected=255,255,255,255
origin pixel (0,3): bottom=200,180,20,255 top=200,180,20,255 expected=200,180,20,255
origin pixel (5,2): bottom=0,128,0,255 top=0,128,0,255 expected=0,128,0,255
origin pixel (7,1): bottom=0,0,0,255 top=0,0,0,255 expected=0,0,0,255
origin-top-right(0x30) classify=tga gifIdentical=true
rgb24 bytes=786 classify=tga
rgb24 GIF {"header":"GIF89a","width":16,"height":16,"packedByte":"f0","gctEntries":2,"gce":{"packed":0,"transIndex":0},"bytes":72} meta={"hasAlpha":false,"isPalette":true,"pages":1} pixels (4,8)=200,200,40,255 (12,8)=40,40,200,255
sweep classify=tga decodedAlphas=0,1,16,32,64,96,110,120,127,128,160,192,224,254,255
alpha sweep in->GIF alpha: 0->0 1->0 16->0 32->0 64->0 96->0 110->0 120->0 127->0 128->255 160->255 192->255 224->255 254->255 255->255
sweep GIF {"header":"GIF89a","width":15,"height":1,"packedByte":"f0","gctEntries":2,"gce":{"packed":1,"transIndex":0},"bytes":45} pixel0=0,0,0,0 pixel14=200,40,160,255
desc 0x00 classify=tga decodedRGBA alphas=0,128,255,255 hasAlpha=true
desc 0x08 classify=tga decodedRGBA alphas=0,128,255,255 hasAlpha=true
rle-nofooter bytes=26 classify=tgaVariant
rle-nofooter Magick GIF {"header":"GIF89a","width":8,"height":2,"packedByte":"f0","gctEntries":2,"gce":{"packed":0,"transIndex":0},"bytes":46} pixels (0,0)=0,0,255,255 (0,1)=255,0,0,255
rle-footer bytes=52 classify=tga
rle-footer Magick GIF {"header":"GIF89a","width":8,"height":2,"packedByte":"f0","gctEntries":2,"gce":{"packed":0,"transIndex":0},"bytes":46} pixels (0,0)=0,0,255,255 (0,1)=255,0,0,255
16bit bytes=34 classify=tgaVariant (expect tgaVariant)
gray8 bytes=26 classify=tgaVariant (expect tgaVariant)
truncated-24bit bytes=111 classify=tgaVariant (expect tgaVariant)
bad-bytes classify=invalid (expect invalid)
with-id bytes=118 classify=tga gifIdenticalToBottom=false
main+footer bytes=8236 classify=tga gifIdentical=true
fixtures written: tests/fixtures/examples/tga-to-gif/{rgba.tga,rgba.gif,origin-bottom.tga,origin-top.tga}

## Follow-up probes (probe2.mjs + inline)
- Resize width 32 interior pixels exact: (4,4)=220,36,34,255 (12,4)=220,36,34,255 (4,12)=32,120,208,255 (20,4)=0,0,0,0 (24,12)=24,190,96,255; GIF 238 bytes. Boundary pixel (4,8) blends (42,115,199,255) — Lanczos at zone edge, not asserted.
- ID-field file (idLen=4, 'test'): identifyTga mirror accepts (exact-size rule counts ID), but Magick mirror decode scrambles pixels (GIF 154 vs 101 bytes, colours wrong). NOT claimed in landing beyond the coded recognition rule; gap reported.
- Colour-mapped type-1 TGA (24-bit entries): Magick decodes with and without footer. Browser without footer refuses at identify (tgaVariant path); with footer signature it is recognised and handed to the same decoder.
- Descriptor alpha nibble: 32-bit descriptor 0x00 and 0x08 both decode the 4th byte as alpha (0,128,255,255 preserved) — Magick ignores low nibble for this.
