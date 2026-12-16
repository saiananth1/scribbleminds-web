"""webp-to-avif audit run: screenshots + control inventory (headless Chromium)."""
import json, sys, time
from playwright.sync_api import sync_playwright

OUT = "/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/webp-to-avif"
FIX_RGBA = "/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/rgba.webp"
FIX_MOTION = "/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/motion.webp"
log = []

def snap_controls(page, limit=80):
    items = page.evaluate("""() => {
      const els = [...document.querySelectorAll('button, a, input, select, textarea, [role=button]')];
      return els.slice(0, 200).map(e => {
        const t = (e.innerText || e.value || e.getAttribute('aria-label') || e.name || e.type || e.tagName || '').trim().replace(/\\s+/g,' ').slice(0,120);
        return e.tagName.toLowerCase() + (e.type && e.tagName==='INPUT' ? '['+e.type+']' : '') + ' :: ' + t + (e.disabled ? ' [disabled]' : '');
      });
    }""")
    return items[:limit]

def body_text(page, n=3000):
    return page.evaluate("() => document.body.innerText.slice(0, 3000)")

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 1366, "height": 900}, accept_downloads=True)
    page = ctx.new_page()

    # ---- OURS: public landing ----
    try:
        page.goto("http://127.0.0.1:4321/image-tools/webp-to-avif/", wait_until="domcontentloaded", timeout=20000)
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{OUT}/01-ours-public-landing.png")
        log.append(("ours-public-title", page.title()))
        log.append(("ours-public-controls", snap_controls(page)))
    except Exception as e:
        log.append(("ours-public-ERROR", str(e)[:300]))

    # ---- OURS: app landing ----
    try:
        page.goto("http://127.0.0.1:4321/app/webp-to-avif/", wait_until="domcontentloaded", timeout=20000)
        page.wait_for_timeout(1500)
        page.screenshot(path=f"{OUT}/02-ours-app-landing.png")
        log.append(("ours-app-controls-landing", snap_controls(page)))
        inputs = page.evaluate("() => [...document.querySelectorAll('input[type=file]')].map(e => e.accept || '(any)'))")
        log.append(("ours-file-inputs", inputs))
    except Exception as e:
        log.append(("ours-app-ERROR", str(e)[:300]))

    # ---- OURS: upload rgba.webp ----
    try:
        fi = page.query_selector("input[type=file]")
        if fi:
            fi.set_input_files(FIX_RGBA)
            page.wait_for_timeout(2500)
            page.screenshot(path=f"{OUT}/03-ours-uploaded.png")
            log.append(("ours-after-upload-text", body_text(page)))
            log.append(("ours-after-upload-controls", snap_controls(page)))
        else:
            log.append(("ours-upload", "NO file input found"))
    except Exception as e:
        log.append(("ours-upload-ERROR", str(e)[:300]))

    # ---- OURS: click convert (if a convert button exists) ----
    try:
        btns = page.query_selector_all("button")
        names = [(btn.inner_text().strip()[:40]) for btn in btns]
        log.append(("ours-buttons-after-upload", names[:20]))
        for btn in btns:
            t = (btn.inner_text() or "").strip().lower()
            if any(k in t for k in ("convert", "start", "create avif", "to avif")) and btn.is_enabled():
                btn.click()
                page.wait_for_timeout(3000)
                break
        page.wait_for_timeout(1500)
        page.screenshot(path=f"{OUT}/04-ours-result.png")
        log.append(("ours-after-convert-text", body_text(page)))
    except Exception as e:
        log.append(("ours-convert-ERROR", str(e)[:300]))

    # ---- OURS: click download ----
    try:
        dl_info = {}
        btns = page.query_selector_all("button, a")
        clicked = None
        for el in btns:
            t = ((el.inner_text() or "")).strip().lower()
            href = (el.get_attribute("href") or "")
            if "download" in t or href.endswith(".avif"):
                clicked = (el.inner_text() or "").strip()[:60]
                try:
                    with page.expect_download(timeout=15000) as dinfo:
                        el.click()
                    dl = dinfo.value
                    dl_path = f"{OUT}/ours-download" + ("-" + dl.suggested_filename if dl.suggested_filename else "")
                    dl.save_as(dl_path)
                    import os
                    dl_info = {"suggested_filename": dl.suggested_filename, "bytes": os.path.getsize(dl_path), "saved": dl_path}
                except Exception as e2:
                    dl_info = {"click": clicked, "note": f"no playwright download event: {str(e2)[:200]}"}
                    page.wait_for_timeout(1500)
                    page.screenshot(path=f"{OUT}/05-ours-after-download-click.png")
                break
        log.append(("ours-download", dl_info or {"note": "no download control found"}))
        # also record links
        links = page.evaluate("() => [...document.querySelectorAll('a')].map(a => (a.innerText||'').trim().slice(0,60) + ' -> ' + (a.getAttribute('href')||'').slice(0,120)).slice(0,30))")
        log.append(("ours-links", links))
    except Exception as e:
        log.append(("ours-download-ERROR", str(e)[:300]))

    # ---- OURS edge case: animated webp ----
    try:
        page.goto("http://127.0.0.1:4321/app/webp-to-avif/", wait_until="domcontentloaded", timeout=20000)
        page.wait_for_timeout(1200)
        fi = page.query_selector("input[type=file]")
        if fi:
            fi.set_input_files(FIX_MOTION)
            page.wait_for_timeout(2500)
            page.screenshot(path=f"{OUT}/06-ours-animated.png")
            log.append(("ours-animated-text", body_text(page)))
    except Exception as e:
        log.append(("ours-animated-ERROR", str(e)[:300]))

    # ---- OURS edge case: invalid file (txt) ----
    try:
        with open(f"{OUT}/_invalid.txt", "w") as f:
            f.write("not an image")
        page.goto("http://127.0.0.1:4321/app/webp-to-avif/", wait_until="domcontentloaded", timeout=20000)
        page.wait_for_timeout(1200)
        fi = page.query_selector("input[type=file]")
        if fi:
            fi.set_input_files(f"{OUT}/_invalid.txt")
            page.wait_for_timeout(2000)
            page.screenshot(path=f"{OUT}/07-ours-invalid.png")
            log.append(("ours-invalid-text", body_text(page)))
    except Exception as e:
        log.append(("ours-invalid-ERROR", str(e)[:300]))

    # ---- COMPETITOR landing ----
    try:
        page.goto("https://cloudconvert.com/webp-to-avif", wait_until="domcontentloaded", timeout=30000)
        page.wait_for_timeout(2500)
        log.append(("comp-final-url", page.url))
        log.append(("comp-title", page.title()))
        page.screenshot(path=f"{OUT}/10-comp-landing.png")
        log.append(("comp-controls", snap_controls(page, 100)))
        log.append(("comp-text", body_text(page, 3000)))
    except Exception as e:
        log.append(("comp-landing-ERROR", str(e)[:300]))

    # ---- COMPETITOR upload attempt ----
    try:
        fi = page.query_selector("input[type=file]")
        log.append(("comp-file-input", bool(fi)))
        if fi:
            fi.set_input_files(FIX_RGBA)
            page.wait_for_timeout(4000)
            page.screenshot(path=f"{OUT}/11-comp-uploaded.png")
            log.append(("comp-after-upload-text", body_text(page)))
            log.append(("comp-after-upload-controls", snap_controls(page, 100)))
            # look for convert button
            btns = page.query_selector_all("button")
            names = [(btn.inner_text().strip()[:50]) for btn in btns]
            log.append(("comp-buttons", names[:30]))
            for btn in btns:
                t = (btn.inner_text() or "").strip().lower()
                if t == "convert" or (("convert" in t) and len(t) < 30):
                    if btn.is_enabled():
                        btn.click()
                        page.wait_for_timeout(8000)
                        break
            page.screenshot(path=f"{OUT}/12-comp-convert.png")
            log.append(("comp-after-convert-text", body_text(page)))
            log.append(("comp-after-convert-controls", snap_controls(page, 100)))
            # download attempt
            dls = page.query_selector_all("button, a")
            for el in dls:
                t = ((el.inner_text() or "")).strip().lower()
                if "download" in t:
                    try:
                        with page.expect_download(timeout=20000) as dinfo:
                            el.click()
                        dl = dinfo.value
                        import os
                        dp = f"{OUT}/comp-download-{dl.suggested_filename or 'file'}"
                        dl.save_as(dp)
                        log.append(("comp-download", {"suggested_filename": dl.suggested_filename, "bytes": os.path.getsize(dp)}))
                    except Exception as e2:
                        log.append(("comp-download", {"control": (el.inner_text() or '').strip()[:60], "note": f"click done, no download captured: {str(e2)[:250]}"}))
                        page.wait_for_timeout(1500)
                        page.screenshot(path=f"{OUT}/13-comp-download.png")
                    break
    except Exception as e:
        log.append(("comp-upload-ERROR", str(e)[:300]))

    b.close()

with open(f"{OUT}/runlog.json", "w") as f:
    json.dump(log, f, indent=1)
print("LOG-BEGIN")
for k, v in log:
    s = json.dumps(v)[:1500]
    print(f"## {k}\n{s}\n")
print("LOG-END")
