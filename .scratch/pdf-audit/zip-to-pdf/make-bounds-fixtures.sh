#!/bin/zsh
# Boundary fixtures for the zip-to-pdf audit (guards at their edges).
# All output stays under .scratch/pdf-audit/zip-to-pdf/fixtures.
set -euo pipefail
OUT=/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/zip-to-pdf/fixtures
SRC=$OUT/src/bounds
cd "$OUT"
mkdir -p "$SRC/twenty" "$SRC/twenty-flat"

# 20 documents in 20 subfolders, zipped the ordinary way (folder entries included).
for i in $(seq -w 1 20); do
  mkdir -p "$SRC/twenty/sub$i"
  printf 'nested %s\n' "$i" > "$SRC/twenty/sub$i/f$i.txt"
done
(cd "$SRC/twenty" && zip -q -r "$OUT/twenty-in-folders.zip" sub*)
# Same documents without directory entries: converts 20/20.
(cd "$SRC/twenty" && zip -q -D -r "$OUT/twenty-in-folders-nodirs.zip" sub*)

# Exactly 20 flat documents: converts 20/20.
for i in $(seq -w 1 20); do printf 'flat %s\n' "$i" > "$SRC/twenty-flat/f$i.txt"; done
(cd "$SRC/twenty-flat" && zip -q "$OUT/twenty-flat.zip" *.txt)
