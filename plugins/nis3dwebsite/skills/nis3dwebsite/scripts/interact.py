#!/usr/bin/env python3
"""Real interaction tests for a site built on the starter: language switch + persistence, chapter menu, keyboard,
titles never cut, console errors.

  python interact.py <url> [--out audit/interact]

Extend it per project (album viewer, video player, clicks on 3D objects): copy it into audit/tools and add checks.
"""
import argparse, os
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument("url"); ap.add_argument("--out", default="audit/interact")
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
URL = a.url.split("?")[0]
ARGS = ["--enable-gpu", "--ignore-gpu-blocklist"] + (["--use-angle=d3d11"] if os.name == "nt" else [])
fails = 0
def ok(c, m):
    global fails
    fails += 0 if c else 1
    print(("PASS " if c else "FAIL ") + m)

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=ARGS)
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errs.append(m.text))
    missing = set()
    pg.on("response", lambda r: r.status >= 400 and "favicon" not in r.url and missing.add(f"{r.status} {r.url}"))
    pg.goto(URL + "?lang=fr"); pg.wait_for_selector("body.ready", timeout=60000)

    # language: switch, URL + html lang, persistence after reload, back
    h1_fr = pg.inner_text("h1")
    if pg.locator("button[data-lang=en]").count():
        pg.click("button[data-lang=en]"); pg.wait_for_timeout(700)
        h1_en = pg.inner_text("h1")
        ok(h1_en != h1_fr, f"EN title differs from FR ({h1_en[:40]!r})")
        ok("lang=en" in pg.url and pg.evaluate("document.documentElement.lang") == "en", "URL + html lang = en")
        pg.goto(URL); pg.wait_for_selector("body.ready", timeout=60000)
        ok(pg.evaluate("document.documentElement.lang") == "en", "language persisted after reload")
        pg.click("button[data-lang=fr]"); pg.wait_for_timeout(700)
        ok(pg.inner_text("h1") == h1_fr, "back to FR restores the title")
    else:
        ok(False, "no FR/EN buttons [data-lang] found")

    # chapter menu: open, jump to the last entry, progress moves, Escape closes
    if pg.locator("#hud-btn").count():
        pg.click("#hud-btn"); pg.wait_for_timeout(400)
        items = pg.locator("#chap-menu button, #chap-menu a")
        ok(items.count() > 1, f"chapter menu lists {items.count()} entries")
        if items.count():
            items.last.click(); pg.wait_for_timeout(3000)
            prog = pg.evaluate("__app.progress()"); n = pg.evaluate("__app.anchors().length")
            ok(prog > n * 0.6, f"menu jump reached progress {prog:.2f} / {n - 1}")
            pg.screenshot(path=os.path.join(a.out, "menu-jump.png"))
        pg.click("#hud-btn"); pg.wait_for_timeout(300); pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        ok(pg.locator("#chap-menu").is_hidden(), "Escape closes the chapter menu")
    else:
        ok(False, "no chapter menu button #hud-btn")

    # keyboard: Tab reaches a visible focused element
    pg.evaluate("window.scrollTo(0, 0)"); pg.wait_for_timeout(500)
    pg.keyboard.press("Tab")
    ok(pg.evaluate("document.activeElement && document.activeElement !== document.body"), "Tab moves focus into the page")

    # titles never cut
    for w in (806, 1024, 1280, 390):
        pg.set_viewport_size({"width": w, "height": 800 if w > 400 else 660}); pg.wait_for_timeout(700)
        bad = pg.evaluate("""() => [...document.querySelectorAll('h1, h2')].filter((h) => h.offsetParent &&
              (h.scrollWidth > h.clientWidth + 1 || h.getBoundingClientRect().right > innerWidth + 1)).map((h) => h.textContent.trim())""")
        ok(not bad, f"{w}px: no cut title {bad[:3]}")
    ok(not errs, f"no console/page errors {errs[:3]}")
    ok(not missing, f"no failed requests {sorted(missing)[:3]}" + (" (poster-*.jpg is normal until poster.py has run)" if any("poster-" in m for m in missing) else ""))
    b.close()
print("\nALL PASS" if not fails else f"\n{fails} FAIL(s)")
