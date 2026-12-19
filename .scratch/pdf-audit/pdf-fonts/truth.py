# Ground-truth font inventory using PyMuPDF (MuPDF), independent of the tool's pdf-lib path.
import os
import sys
import pymupdf

DIR = "/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files"
files = sys.argv[1:] or sorted(f for f in os.listdir(DIR) if f.endswith(".pdf"))

for name in files:
    path = os.path.join(DIR, name)
    try:
        doc = pymupdf.open(path)
        if doc.needs_pass:
            print(f"{name} => ENCRYPTED (password required)")
            continue
        seen = {}
        for pno in range(doc.page_count):
            page = doc[pno]
            for f in page.get_fonts(full=True):
                xref, ext, ftype, basefont, refname, enc = f[:6]
                key = basefont
                entry = seen.setdefault(key, {"type": ftype, "ext": ext, "pages": set(), "count": 0})
                entry["pages"].add(pno + 1)
                entry["count"] += 1
        if not seen:
            print(f"{name} => (no fonts)")
        else:
            parts = []
            for k, v in sorted(seen.items()):
                subset = "subset" if "+" in k else "full"
                embedded = "embedded" if v["ext"] not in ("", "n/a", None) else "not-embedded"
                parts.append(f"{k} [{v['type']}, {subset}, {embedded}] pages={sorted(v['pages'])} refs={v['count']}")
            print(f"{name} => " + " | ".join(parts))
        doc.close()
    except Exception as e:
        print(f"{name} => ERROR {type(e).__name__}: {e}")
