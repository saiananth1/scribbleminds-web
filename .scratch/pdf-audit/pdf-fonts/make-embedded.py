# Extra fixture: a PDF with a genuinely embedded TrueType font (Arial) plus a subset-ish second face.
import pymupdf

doc = pymupdf.open()
page = doc.new_page()
page.insert_font(fontname="F0", fontfile="/System/Library/Fonts/Supplemental/Arial.ttf")
page.insert_text((72, 120), "Embedded Arial paragraph with several words.", fontname="F0", fontsize=12)
page2 = doc.new_page()
page2.insert_font(fontname="F0", fontfile="/System/Library/Fonts/Supplemental/Arial.ttf")
page2.insert_text((72, 120), "Second page also references Arial.", fontname="F0", fontsize=12)
doc.save("/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-fonts/embedded-arial.pdf")
doc.close()
print("written")
