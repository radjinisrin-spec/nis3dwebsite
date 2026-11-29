#!/usr/bin/env python3
"""Boot test under phone-like conditions (4x CPU slowdown, ~800 kB/s, 150 ms latency, no cache).

  python boot_test.py <url> [--reload-at N]

Reports: module request timeline, page timestamps (h1, unbooted, ready, firstScroll), whether the page scrolled before
the 3D was ready (it must not), time to body.ready, and after a reload mid-page whether the camera starts at the
scrolled chapter (no travel from chapter 1). Needs the starter's QA hook window.__app.
"""
import argparse, os, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument("url"); ap.add_argument("--reload-at", type=int, default=3)
a = ap.parse_args()
ARGS = ["--enable-gpu", "--ignore-gpu-blocklist"] + (["--use-angle=d3d11"] if os.name == "nt" else [])
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=ARGS)
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    pg = ctx.new_page(); cdp = ctx.new_cdp_session(pg)
    cdp.send("Network.enable")
    cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 800e3, "uploadThroughput": 94e3})
    cdp.send("Network.setCacheDisabled", {"cacheDisabled": True})
    cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    t0 = time.time(); ev = []
    pg.on("request", lambda r: ev.append((round(time.time() - t0, 2), r.url.split("/")[-1])) if r.resource_type == "script" else None)
    pg.add_init_script('''(() => { window.__t = {}; const mark = (k) => { if (!(k in __t)) __t[k] = Math.round(performance.now()); };
      new MutationObserver(() => { const h = document.documentElement, b = document.body;
        if (!h.classList.contains('booting')) mark('unbooted'); if (b && b.classList.contains('ready')) mark('ready');
        if (document.querySelector('h1')) mark('h1'); }).observe(document, { subtree: true, attributes: true, childList: true });
      addEventListener('scroll', () => { if (scrollY > 0) mark('firstScroll'); }, { passive: true }); })();''')
    pg.goto(a.url, wait_until="commit")
    pg.wait_for_selector("h1", timeout=30000); pg.wait_for_timeout(300)
    pg.mouse.move(700, 450); pg.mouse.wheel(0, 2500); pg.wait_for_timeout(600)
    y_boot = pg.evaluate("scrollY"); booting = pg.evaluate("document.documentElement.classList.contains('booting')")
    pg.wait_for_selector("body.ready", timeout=60000); ready = round(time.time() - t0, 2)
    print("script requests (s, file):"); [print("  ", e) for e in ev]
    print("page timeline (ms):", pg.evaluate("__t"))
    print("scrolled during boot:", y_boot, "px | still booting ~1 s after first wheel:", booting,
          "->", "OK" if (y_boot == 0 or not booting) else "FAIL text moved while 3D was not ready")
    print("body.ready at", ready, "s (throttled)")
    cdp.send("Emulation.setCPUThrottlingRate", {"rate": 1})
    n = pg.evaluate(f"Math.min({a.reload_at}, __app.anchors().length - 1)")
    pg.evaluate(f"__app.lenis.scrollTo(__app.anchors()[{n}], {{ immediate: true }})"); pg.wait_for_timeout(1500)
    pg.reload(); pg.wait_for_selector("body.ready", timeout=60000)
    d = pg.evaluate("() => { const c = __app.world.camera.position; return [__app.progress().toFixed(2), c.x.toFixed(1), c.y.toFixed(1), c.z.toFixed(1)]; }")
    print(f"after reload at chapter {n}: progress, camera xyz =", d, "(progress should be ~", n, ")")
    print("errors:", errs or "none")
    b.close()
