#!/usr/bin/env python3
"""Screenshot chapter states for visual review.

  python shots.py <url> <out_dir> [--mobile] [--height PX] [--wait MS] [--query EXTRA] p1 p2 ...

Each p is a scroll progress in chapter units (the site must support ?p=, the starter does).
Waits for body.ready (the 3D took over from the poster) before every shot, so the camera has arrived.
Prints console errors (ignores favicon 404). Then build a contact sheet with sheet.py and LOOK at it.
"""
import argparse, os
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("url"); ap.add_argument("out"); ap.add_argument("ps", nargs="+")
ap.add_argument("--mobile", action="store_true"); ap.add_argument("--height", type=int, default=0, help="viewport height (real phones show ~660 px with browser bars)"); ap.add_argument("--wait", type=int, default=2500); ap.add_argument("--query", default="")
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
mode = "mob" if a.mobile else "desk"
vp = {"width": 390, "height": 844} if a.mobile else {"width": 1440, "height": 900}
if a.height: vp["height"] = a.height
with sync_playwright() as p:
    b = p.chromium.launch(channel="chromium", headless=True, args=["--enable-gpu", "--ignore-gpu-blocklist"] + (["--use-angle=d3d11"] if os.name == "nt" else []))
    pg = b.new_page(viewport=vp, is_mobile=a.mobile, has_touch=a.mobile, device_scale_factor=2 if a.mobile else 1)
    errs = []
    pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "favicon" not in (m.location or {}).get("url", "") and "404" not in m.text else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)[:300]))
    for v in a.ps:
        q = f"p={v}" + (f"&{a.query}" if a.query else "")
        pg.goto(f"{a.url}?{q}", wait_until="networkidle")
        try: pg.wait_for_function("document.body.classList.contains('ready') || document.body.classList.contains('static')", timeout=90000)
        except Exception: errs.append(f"not ready at p={v}")
        pg.wait_for_timeout(a.wait)
        pg.screenshot(path=os.path.join(a.out, f"{mode}-p{v}.png"))
    print("\n".join(sorted(set(errs))) or "no console errors")
    b.close()
