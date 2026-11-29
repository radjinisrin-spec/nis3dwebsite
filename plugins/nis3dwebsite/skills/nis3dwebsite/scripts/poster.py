#!/usr/bin/env python3
"""Render the opening frame as the boot poster (desktop + mobile), UI hidden.

  python poster.py <url> <site_dir>

Writes <site_dir>/assets/poster-desktop.jpg and poster-mobile.jpg. The poster shows in <1 s while the 3D boots
(cold shader compile can take ~10 s on integrated GPUs), then cross-fades when body.ready is set.
Re-run whenever the opening scene changes.
"""
import os, sys
from PIL import Image
from playwright.sync_api import sync_playwright
url, site = sys.argv[1], sys.argv[2]
HIDE = "main, header, .hud, .veil, #poster, .album-hud { visibility: hidden !important; }"
os.makedirs(os.path.join(site, "assets"), exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel="chromium", headless=True, args=["--enable-gpu", "--ignore-gpu-blocklist"] + (["--use-angle=d3d11"] if os.name == "nt" else []))
    for name, vp, mob, dpr in [("desktop", {"width": 1600, "height": 1000}, False, 1), ("mobile", {"width": 390, "height": 844}, True, 2)]:
        pg = b.new_page(viewport=vp, is_mobile=mob, has_touch=mob, device_scale_factor=dpr)
        pg.goto(url, wait_until="networkidle")
        pg.wait_for_function("document.body.classList.contains('ready')", timeout=90000); pg.wait_for_timeout(2500)
        pg.add_style_tag(content=HIDE); pg.wait_for_timeout(300)
        tmp = os.path.join(site, "assets", f"_poster-{name}.png"); pg.screenshot(path=tmp)
        im = Image.open(tmp).convert("RGB")
        if mob: im = im.resize((585, 1266), Image.LANCZOS)
        im.save(os.path.join(site, "assets", f"poster-{name}.jpg"), quality=78, optimize=True, progressive=True)
        os.remove(tmp); print(name, im.size); pg.close()
    b.close()
