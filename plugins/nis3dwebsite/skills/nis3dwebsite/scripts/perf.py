#!/usr/bin/env python3
"""Performance probe: machine baseline, cold boot time, then FPS + draw calls per chapter.

  python perf.py <url> [p1 p2 ...]

1. FPS of about:blank FIRST. If the blank page is ~30 fps, the machine is throttled (power saving / battery):
   do not blame the site, re-measure on mains power.
2. Cold boot in a fresh browser: time to HTML+poster and to body.ready (3D took over).
3. Per chapter: fps (two samples), draw calls, triangles, shader programs, visible lights.
Requires the site to expose window.__app = { world, renderer, progress } (the starter does).
"""
import os, sys, time
from playwright.sync_api import sync_playwright
url, ps = sys.argv[1], sys.argv[2:] or ["0"]
FPS = "(ms)=>new Promise(r=>{let f=0,t0=performance.now();function k(t){f++; if(t-t0<ms) requestAnimationFrame(k); else r(+(f*1000/(t-t0)).toFixed(1))} requestAnimationFrame(k)})"
ARGS = ["--enable-gpu", "--ignore-gpu-blocklist"] + (["--use-angle=d3d11"] if os.name == "nt" else [])
with sync_playwright() as p:
    b = p.chromium.launch(channel="chromium", headless=True, args=ARGS)
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    pg.goto("about:blank"); base = pg.evaluate(FPS, 2000)
    print(f"blank page fps: {base}" + ("   <-- machine throttled, measurements below are not meaningful" if base < 50 else ""))
    t0 = time.time(); pg.goto(url, wait_until="domcontentloaded"); t1 = time.time()
    pg.wait_for_function("document.body.classList.contains('ready')", timeout=90000); t2 = time.time()
    print(f"boot: HTML {t1 - t0:.1f}s, 3D ready {t2 - t0:.1f}s (cold shader cache)")
    for v in ps:
        pg.goto(f"{url}?p={v}", wait_until="networkidle"); pg.wait_for_function("document.body.classList.contains('ready')", timeout=90000); pg.wait_for_timeout(2500)
        info = pg.evaluate("""(()=>{const i=__app.renderer.info; let pl=0,sl=0; __app.world.scene.traverse(o=>{if(o.isPointLight&&o.visible)pl++; if(o.isSpotLight&&o.visible)sl++});
          return `calls ${i.render.calls} tris ${i.render.triangles} programs ${i.programs.length} pointLights ${pl} spots ${sl}`})()""")
        print(f"p={v}: fps {pg.evaluate(FPS, 3000)} / {pg.evaluate(FPS, 3000)} | {info}")
    b.close()
