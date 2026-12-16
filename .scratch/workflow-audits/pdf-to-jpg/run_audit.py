"""Scratch helper: audit pdf-to-jpg competitor + ours with Playwright. Not source code."""
import os, time, json
from playwright.sync_api import sync_playwright

OUT = "/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/pdf-to-jpg"
FIX = os.path.join(OUT, "input.pdf")
log = []
def note(msg):
    log.append(msg); print(msg, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--disable-blink-features=AutomationControlled"])
    ctx = b.new_context(viewport={"width": 1360, "height": 900}, accept_downloads=True)
    page = ctx.new_page()

    # --- Competitor landing ---
    try:
        page.goto("https://smallpdf.com/pdf-to-jpg", wait_until="domcontentloaded", timeout=45000)
        page.wait_for_timeout(4000)
        note("COMP title: " + page.title())
        note("COMP url: " + page.url)
        page.screenshot(path=os.path.join(OUT, "comp-01-landing.png"))
        # look for file inputs / choose buttons
        inputs = page.query_selector_all('input[type="file"]')
        note(f"COMP file inputs found: {len(inputs)}")
        btns = page.query_selector_all('button, a[href*="upload"], [role="button"]')
        labels = [ (el.inner_text() or "")[:60] for el in btns[:40] ]
        note("COMP buttons: " + json.dumps(labels[:25]))
    except Exception as e:
        note("COMP landing error: " + repr(e)[:300])

    # --- Competitor upload attempt ---
    try:
        inputs = page.query_selector_all('input[type="file"]')
        if inputs:
            inputs[0].set_input_files(FIX)
            note("COMP: file set on input")
            page.wait_for_timeout(6000)
            page.screenshot(path=os.path.join(OUT, "comp-02-uploaded.png"))
            note("COMP after-upload url: " + page.url)
            body = page.inner_text("body")[:1500]
            note("COMP after-upload text: " + body.replace("\n", " | ")[:1500])
            # look for convert options
            page.screenshot(path=os.path.join(OUT, "comp-03-configure.png"))
            # try clicking a Convert button
            for sel in ['button:has-text("Convert")', 'button:has-text("convert")', 'text=Convert entire pages', 'text=Extract']:
                try:
                    el = page.query_selector(sel)
                    if el:
                        note("COMP found convert-ish: " + sel + " :: " + (el.inner_text() or "")[:80])
                except Exception:
                    pass
        else:
            # try drag-drop zone click that opens picker (can't pick) -> screenshot only
            note("COMP: no file input; trying dropzone click")
            dz = page.query_selector('[class*="drop"], [class*="Drop"], [class*="upload"], [class*="Upload"]')
            note("COMP dropzone: " + repr(dz)[:200] if dz else "COMP dropzone: none")
    except Exception as e:
        note("COMP upload error: " + repr(e)[:300])

    # --- Competitor: try convert/download if UI present ---
    try:
        page.wait_for_timeout(2000)
        page.screenshot(path=os.path.join(OUT, "comp-04-result.png"))
        # attempt download click
        for sel in ['button:has-text("Download")', 'a:has-text("Download")', 'text=Download']:
            try:
                el = page.query_selector(sel)
                if el and el.is_visible():
                    note("COMP download control: " + (el.inner_text() or "")[:100])
                    with page.expect_download(timeout=15000) as dl_info:
                        el.click()
                    dl = dl_info.value
                    path = os.path.join(OUT, "comp-download" + ("-" + dl.suggested_filename if dl.suggested_filename else ""))
                    dl.save_as(path)
                    note(f"COMP downloaded: {dl.suggested_filename} -> {path}")
                    break
            except Exception as e:
                note(f"COMP download try {sel}: " + repr(e)[:200])
        else:
            note("COMP: no Download control clickable (likely paywall/login or no conversion without interaction)")
    except Exception as e:
        note("COMP result error: " + repr(e)[:300])

    # --- Ours: public page ---
    ours = ctx.new_page()
    try:
        ours.goto("http://127.0.0.1:4321/pdf-tools/pdf-to-jpg/", wait_until="domcontentloaded", timeout=30000)
        ours.wait_for_timeout(2500)
        note("OURS title: " + ours.title())
        ours.screenshot(path=os.path.join(OUT, "ours-01-landing.png"), full_page=True)
        oinputs = ours.query_selector_all('input[type="file"]')
        note(f"OURS file inputs: {len(oinputs)}")
        snap = ours.inner_text("body")[:1200].replace("\n", " | ")
        note("OURS landing text: " + snap[:1200])
        if oinputs:
            oinputs[0].set_input_files(FIX)
            ours.wait_for_timeout(4000)
            ours.screenshot(path=os.path.join(OUT, "ours-02-uploaded.png"), full_page=True)
            note("OURS after-upload text: " + ours.inner_text("body")[:1500].replace("\n", " | ")[:1500])
            # fill pages field if present and convert
            for sel in ['input[name="pages"]', 'input[placeholder*="page" i]', 'input[type="text"]']:
                el = ours.query_selector(sel)
                if el:
                    note("OURS pages field: " + sel)
                    break
            for sel in ['button:has-text("Convert to JPG")', 'button[type="submit"]', 'button:has-text("Convert")']:
                el = ours.query_selector(sel)
                if el and el.is_visible():
                    note("OURS clicking: " + (el.inner_text() or "")[:60])
                    el.click()
                    break
            ours.wait_for_timeout(6000)
            ours.screenshot(path=os.path.join(OUT, "ours-03-result.png"), full_page=True)
            note("OURS after-convert text: " + ours.inner_text("body")[:2000].replace("\n", " | ")[:2000])
            # downloads
            links = ours.query_selector_all('a[download], a[href^="blob:"]')
            note(f"OURS download links: {len(links)}")
            for a in links[:5]:
                try:
                    with ours.expect_download(timeout=10000) as dl_info:
                        a.click()
                    dl = dl_info.value
                    dl.save_as(os.path.join(OUT, "ours-download-" + (dl.suggested_filename or "file")))
                    note("OURS downloaded: " + str(dl.suggested_filename))
                    break
                except Exception as e:
                    note("OURS dl try: " + repr(e)[:200])
    except Exception as e:
        note("OURS error: " + repr(e)[:300])

    # --- Ours: app page landing only ---
    app = ctx.new_page()
    try:
        app.goto("http://127.0.0.1:4321/app/pdf-to-jpg/", wait_until="domcontentloaded", timeout=30000)
        app.wait_for_timeout(2500)
        app.screenshot(path=os.path.join(OUT, "ours-04-app-landing.png"), full_page=True)
        note("APP title: " + app.title())
    except Exception as e:
        note("APP error: " + repr(e)[:300])

    b.close()

with open(os.path.join(OUT, "run-log.txt"), "w") as f:
    f.write("\n".join(log))
note("DONE")
