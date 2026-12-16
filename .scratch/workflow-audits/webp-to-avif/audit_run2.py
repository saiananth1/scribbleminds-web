"""webp-to-avif audit run 2: competitor Options + real Convert; ours animated convert."""
import json
from playwright.sync_api import sync_playwright

OUT = "/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/webp-to-avif"
FIX_RGBA = "/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/rgba.webp"
FIX_MOTION = "/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/motion.webp"
log = []

def snap(page, limit=60):
    items = page.evaluate("() => [...document.querySelectorAll('button, a, input, select, textarea')].slice(0, 200).map(e => e.tagName.toLowerCase() + ' :: ' + ((e.innerText || e.value || e.getAttribute('aria-label') || '') + '').trim().slice(0,100))")
    return items[:limit]

def txt(page, n=2500):
    return page.evaluate(f"() => document.body.innerText.slice(0, {n})")

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 1366, "height": 900}, accept_downloads=True)
    page = ctx.new_page()

    # ---- COMPETITOR: upload then Options ----
    page.goto("https://cloudconvert.com/webp-to-avif", wait_until="domcontentloaded", timeout=30000)
    page.wait_for_timeout(2000)
    page.query_selector("input[type=file]").set_input_files(FIX_RGBA)
    page.wait_for_timeout(3000)
    # click Options (exact)
    for btn in page.query_selector_all("button"):
        if (btn.inner_text() or "").strip() == "Options":
            btn.click(); break
    page.wait_for_timeout(2000)
    page.screenshot(path=f"{OUT}/11-comp-options.png")
    log.append(("comp-options-text", txt(page)))
    log.append(("comp-options-controls", snap(page)))
    # close options dialog if open
    for btn in page.query_selector_all("button"):
        t = (btn.inner_text() or "").strip().lower()
        if t in ("ok", "save", "close", "cancel", "×"):
            try: btn.click(); page.wait_for_timeout(800); break
            except Exception: pass
    page.keyboard.press("Escape")
    page.wait_for_timeout(800)

    # ---- COMPETITOR: click exact Convert ----
    clicked = False
    for btn in page.query_selector_all("button"):
        if (btn.inner_text() or "").strip() == "Convert" and btn.is_enabled():
            btn.click(); clicked = True; break
    log.append(("comp-convert-clicked", clicked))
    page.wait_for_timeout(3000)
    page.screenshot(path=f"{OUT}/12-comp-processing.png")
    log.append(("comp-processing-text", txt(page)))
    # wait for download/finish (up to 45s)
    try:
        page.wait_for_selector("text=/Download|conversion (complete|finished)|Your file/i", timeout=45000)
    except Exception as e:
        log.append(("comp-wait-note", f"no finish marker in 45s: {str(e)[:150]}"))
    page.wait_for_timeout(2000)
    page.screenshot(path=f"{OUT}/13-comp-result.png")
    log.append(("comp-result-text", txt(page)))
    log.append(("comp-result-controls", snap(page, 80)))
    # try download
    done = False
    for el in page.query_selector_all("button, a"):
        t = ((el.inner_text() or "")).strip()
        if t.lower() == "download" and el.is_enabled():
            try:
                with page.expect_download(timeout=25000) as di:
                    el.click()
                dl = di.value
                import os
                dp = f"{OUT}/comp-download-{dl.suggested_filename or 'file'}"
                dl.save_as(dp)
                log.append(("comp-download", {"suggested_filename": dl.suggested_filename, "bytes": os.path.getsize(dp)}))
            except Exception as e2:
                log.append(("comp-download", {"control": t[:60], "note": f"clicked, no file captured: {str(e2)[:250]}"}))
                page.wait_for_timeout(1200)
                page.screenshot(path=f"{OUT}/14-comp-download-state.png")
            done = True
            break
    if not done:
        log.append(("comp-download", {"note": "no enabled Download control found; see 13-comp-result.png"}))

    # ---- OURS: animated convert ----
    page.goto("http://127.0.0.1:4321/app/webp-to-avif/", wait_until="domcontentloaded", timeout=20000)
    page.wait_for_timeout(1200)
    page.query_selector("input[type=file]").set_input_files(FIX_MOTION)
    page.wait_for_timeout(2000)
    for btn in page.query_selector_all("button"):
        if "Convert WebP to AVIF" in (btn.inner_text() or "") and btn.is_enabled():
            btn.click(); break
    page.wait_for_timeout(3000)
    page.screenshot(path=f"{OUT}/06-ours-animated-result.png")
    log.append(("ours-animated-result", txt(page)))
    b.close()

with open(f"{OUT}/runlog2.json", "w") as f:
    json.dump(log, f, indent=1)
print("LOG2-BEGIN")
for k, v in log:
    print(f"## {k}\n{json.dumps(v)[:2000]}\n")
print("LOG2-END")
