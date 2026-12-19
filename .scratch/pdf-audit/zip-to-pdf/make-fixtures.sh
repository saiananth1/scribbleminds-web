#!/bin/zsh
# Builds the extra ZIP fixtures for the zip-to-pdf audit. Everything lives
# under .scratch/pdf-audit/zip-to-pdf/fixtures; no tracked file is touched.
set -euo pipefail
ROOT=/Users/sai/Documents/Scribbleminds
OUT=$ROOT/.scratch/pdf-audit/zip-to-pdf/fixtures
FIX=$ROOT/tests/fixtures
CORPUS=$ROOT/.scratch/pdf-edge-corpus/files
SRC=$OUT/src
rm -rf "$OUT"
mkdir -p "$OUT" "$SRC"

# ---- source material ----
MEMO=$FIX/office/memo.rtf
PNG=$FIX/red-and-transparent.png
JPG=$FIX/image-tools/rgb.jpg

# ---- nested folders (mixed content in deep paths) ----
mkdir -p "$SRC/nested/docs/deep/deeper" "$SRC/nested/docs/assets"
cp "$MEMO" "$SRC/nested/docs/deep/memo.rtf"
cp "$PNG" "$SRC/nested/docs/assets/photo.png"
printf 'Nested folder note line one.\nSecond line.\n' > "$SRC/nested/docs/notes.txt"
printf 'Deep text file.\n' > "$SRC/nested/docs/deep/deeper/deep.txt"
( cd "$SRC/nested" && zip -q -r "$OUT/nested.zip" docs )

# ---- images inside ----
mkdir -p "$SRC/images"
cp "$PNG" "$SRC/images/photo.png"
cp "$JPG" "$SRC/images/photo.jpg"
printf 'Caption for the images.\n' > "$SRC/images/caption.txt"
( cd "$SRC/images" && zip -q "$OUT/images.zip" photo.png photo.jpg caption.txt )

# ---- unicode names ----
mkdir -p "$SRC/unicode"
printf 'Unicode file content: café.\n' > "$SRC/unicode/café résumé.txt"
cp "$MEMO" "$SRC/unicode/ノート.rtf"
printf 'Plant emoji file.\n' > "$SRC/unicode/emoji-🌱.txt"
printf 'CJK text: 植物。\n' > "$SRC/unicode/中文.txt"
( cd "$SRC/unicode" && zip -q "$OUT/unicode.zip" * )

# ---- empty archive ----
mkdir -p "$SRC/empty"
( cd "$SRC/empty" && zip -q "$OUT/empty.zip" --filesync . 2>/dev/null || zip -q "$OUT/empty.zip" -r . -x '.*' 2>/dev/null || true )
# Force a valid 22-byte empty EOCD archive if zip refused an empty input.
if [ ! -s "$OUT/empty.zip" ]; then
  printf 'PK\x05\x06\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00' > "$OUT/empty.zip"
fi

# ---- corrupt inner entries ----
mkdir -p "$SRC/corrupt-inner"
printf 'Good text survives bad neighbours.\n' > "$SRC/corrupt-inner/good.txt"
printf 'not really a png' > "$SRC/corrupt-inner/broken.png"
printf 'PK\x03\x04garbage-docx' > "$SRC/corrupt-inner/broken.docx"
cp "$CORPUS/corrupt.pdf" "$SRC/corrupt-inner/corrupt.pdf"
( cd "$SRC/corrupt-inner" && zip -q "$OUT/corrupt-inner.zip" good.txt broken.png broken.docx corrupt.pdf )

# ---- 100 files (entry-count guard) ----
mkdir -p "$SRC/hundred"
for i in $(seq -w 1 100); do printf 'file %s\n' "$i" > "$SRC/hundred/file-$i.txt"; done
( cd "$SRC/hundred" && zip -q "$OUT/hundred.zip" *.txt )

# ---- truncated archive ----
head -c $(( $(stat -f%z "$FIX/office/mixed.zip") / 2 )) "$FIX/office/mixed.zip" > "$OUT/truncated.zip"

# ---- oversize entry (11 MiB of text, compresses small) ----
mkdir -p "$SRC/oversize"
python3 - "$SRC/oversize/huge.txt" <<'PY'
import sys
with open(sys.argv[1], 'w') as f:
    f.write('oversize line for the per-entry guard\n' * 300000)
PY
( cd "$SRC/oversize" && zip -q "$OUT/oversize.zip" huge.txt )

# ---- duplicate basenames in different folders ----
mkdir -p "$SRC/dup/a" "$SRC/dup/b" "$SRC/dup/c"
printf 'first same\n' > "$SRC/dup/a/same.txt"
printf 'second same\n' > "$SRC/dup/b/same.txt"
printf 'third same\n' > "$SRC/dup/c/SAME.txt"
( cd "$SRC/dup" && zip -q -r "$OUT/duplicates.zip" a b c )

# ---- macOS metadata entries mixed with a real document ----
mkdir -p "$SRC/meta/__MACOSX"
cp "$MEMO" "$SRC/meta/memo.rtf"
printf 'resource fork junk' > "$SRC/meta/__MACOSX/._memo.rtf"
printf 'store junk' > "$SRC/meta/.DS_Store"
( cd "$SRC/meta" && zip -q "$OUT/mac-metadata.zip" memo.rtf .DS_Store __MACOSX/._memo.rtf )

# ---- nested zip inside a zip (skipped by design) ----
mkdir -p "$SRC/nested-zip"
cp "$FIX/office/mixed.zip" "$SRC/nested-zip/inside.zip"
printf 'plain text beside nested archive\n' > "$SRC/nested-zip/note.txt"
( cd "$SRC/nested-zip" && zip -q "$OUT/nested-zip.zip" inside.zip note.txt )

# ---- directory-entry only archive ----
mkdir -p "$SRC/dirs/only-folder"
python3 - "$OUT/dirs-only.zip" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'w') as z:
    z.writestr('only-folder/', b'')
PY

ls -l "$OUT"/*.zip
