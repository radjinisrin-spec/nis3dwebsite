#!/usr/bin/env python3
"""WebGL / immersive site QA with Playwright (Python).

Usage:
  python webgl_qa.py <url> [--out DIR] [--steps N] [--wait MS] [--min-fps N] [--headed | --software] [--only desktop|mobile]

For each viewport (desktop 1440x900, mobile 390x844 touch) it:
  - records console errors, page errors, failed requests (HTTP >= 400 or network failures)
  - detects canvases and their context type (webgl, webgl2, webgpu, 2d) and the GPU renderer string
  - samples FPS and frame-time p95 at the top of the page
  - scrolls through the page in N steps (wheel first, so Lenis-style smooth scroll reacts) and
    screenshots each step, flagging blank / flat canvases from the pixels
  - measures LCP, CLS, transferred bytes by resource type, JS heap, WebGL context losses
Then a reduced-motion pass screenshots the top of the page.

Writes <out>/report.json and PNG screenshots, prints a summary and exits 1 when a gate fails.
Default: new headless Chromium on the real GPU (ANGLE). --headed shows the browser. --software forces
SwiftShader (CPU) to check that the site falls back to its static poster on GPU-less clients;
FPS is not gated in that mode.
"""
import argparse
import json
import os
import sys
import time

from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright

INIT_JS = r"""
(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  window.__qa = { contexts: [], renderer: null, lost: 0, lcp: 0, cls: 0 };
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const ctx = orig.call(this, type, ...args);
    if (ctx && !this.__qaType) {
      this.__qaType = type;
      window.__qa.contexts.push(type);
      if (/webgl/.test(type) && !window.__qa.renderer) {
        try {
          const ext = ctx.getExtension('WEBGL_debug_renderer_info');
          window.__qa.renderer = ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER);
        } catch (e) {}
      }
      if (type === 'webgpu' && !window.__qa.renderer) window.__qa.renderer = 'webgpu';
    }
    return ctx;
  };
  window.addEventListener('webglcontextlost', () => { window.__qa.lost++; }, true);
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__qa.lcp = e.startTime; })
      .observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__qa.cls += e.value; })
      .observe({ type: 'layout-shift', buffered: true });
  } catch (e) {}
})();
"""

FPS_JS = """(ms) => new Promise((resolve) => {
  let frames = 0; const t0 = performance.now(); let last = t0; const d = [];
  function tick(t) {
    frames++; d.push(t - last); last = t;
    if (t - t0 < ms) requestAnimationFrame(tick);
    else { d.sort((a, b) => a - b);
      resolve({ fps: +(frames * 1000 / (t - t0)).toFixed(1),
                p95_ms: +(d[Math.floor(d.length * 0.95)] || 0).toFixed(1),
                long_frames: d.filter((x) => x > 50).length }); }
  }
  requestAnimationFrame(tick);
})"""

CANVAS_JS = """() => [...document.querySelectorAll('canvas')].map((c) => {
  const r = c.getBoundingClientRect();
  return { type: c.__qaType || null, w: c.width, h: c.height,
           css: [Math.round(r.width), Math.round(r.height)],
           top: Math.round(r.top + scrollY), left: Math.round(r.left),
           fixed: getComputedStyle(c).position === 'fixed' };
})"""

STATE_JS = """() => {
  const res = performance.getEntriesByType('resource');
  const nav = performance.getEntriesByType('navigation')[0];
  const by = {};
  let total = nav ? (nav.transferSize || 0) : 0;
  for (const e of res) {
    const ext = (e.name.split('?')[0].match(/\\.([a-z0-9]+)$/i) || [, e.initiatorType])[1].toLowerCase();
    by[ext] = (by[ext] || 0) + (e.transferSize || 0); total += e.transferSize || 0;
  }
  return { qa: window.__qa, total_kb: Math.round(total / 1024),
           by_type_kb: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round(v / 1024)]).sort((a, b) => b[1] - a[1]).slice(0, 10)),
           heap_mb: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
           scroll_h: document.documentElement.scrollHeight, inner_h: innerHeight };
}"""

VIEWPORTS = {
    "desktop": dict(viewport={"width": 1440, "height": 900}, device_scale_factor=1),
    "mobile": dict(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                   is_mobile=True, has_touch=True,
                   user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
                              "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"),
}


def canvas_pixels(png, box, dpr):
    """Return (stddev of luminance, distinct colors) inside the visible part of a canvas box."""
    img = Image.open(png).convert("RGB")
    x0, y0, x1, y1 = [int(v * dpr) for v in box]
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(img.width, x1), min(img.height, y1)
    if x1 - x0 < 8 or y1 - y0 < 8:
        return None
    crop = img.crop((x0, y0, x1, y1)).resize((96, 96))
    std = ImageStat.Stat(crop.convert("L")).stddev[0]
    colors = len(crop.getcolors(maxcolors=96 * 96) or [])
    return round(std, 2), colors


def run_viewport(browser, url, name, args, out):
    ctx = browser.new_context(**VIEWPORTS[name])
    ctx.add_init_script(INIT_JS)
    page = ctx.new_page()
    errors, page_errors, failed = [], [], []
    page.on("console", lambda m: errors.append(m.text[:300])
            if m.type == "error" and "favicon" not in (m.location or {}).get("url", "") else None)
    page.on("pageerror", lambda e: page_errors.append(str(e)[:300]))
    page.on("requestfailed", lambda r: failed.append(f"{r.failure} {r.url[:160]}"))
    page.on("response", lambda r: failed.append(f"HTTP {r.status} {r.url[:160]}")
            if r.status >= 400 and not r.url.endswith("favicon.ico") else None)

    t0 = time.time()
    try:
        page.goto(url, wait_until="load", timeout=90000)
    except Exception as e:  # keep going: a slow network-idle should not kill the report
        page_errors.append(f"goto: {e}"[:300])
    try:
        page.wait_for_load_state("networkidle", timeout=20000)
    except Exception:
        pass
    page.wait_for_timeout(args.wait)
    load_s = round(time.time() - t0, 1)

    fps_top = page.evaluate(FPS_JS, 3000)
    load_vitals = page.evaluate("({lcp: window.__qa ? window.__qa.lcp : 0, cls: window.__qa ? window.__qa.cls : 0})")
    dpr = VIEWPORTS[name]["device_scale_factor"]
    state = page.evaluate(STATE_JS)
    steps = []
    max_scroll = max(0, state["scroll_h"] - state["inner_h"])
    n = max(1, args.steps)
    for i in range(n + 1):
        target = round(max_scroll * i / n)
        if i:
            before = page.evaluate("scrollY")
            if name == "desktop":
                page.mouse.move(700, 450)
                remaining = target - before
                while remaining > 0:
                    d = min(400, remaining)
                    page.mouse.wheel(0, d)
                    remaining -= d
                    page.wait_for_timeout(40)
            page.wait_for_timeout(500)
            if abs(page.evaluate("scrollY") - target) > state["inner_h"] * 0.5:
                page.evaluate(f"window.scrollTo(0, {target})")
            page.wait_for_timeout(900)
        png = os.path.join(out, f"{name}-{i:02d}.png")
        page.screenshot(path=png, timeout=90000)
        scroll_y = page.evaluate("scrollY")
        canv = page.evaluate(CANVAS_JS)
        samples = []
        for c in canv:
            if c["css"][0] < 50 or c["css"][1] < 50:
                continue
            top = c["top"] - scroll_y  # c["top"] is document-relative (rect.top + scrollY)
            box = (c["left"], top, c["left"] + c["css"][0], top + c["css"][1])
            if box[3] <= 0 or box[1] >= state["inner_h"]:
                continue
            px = canvas_pixels(png, box, dpr)
            if px:
                samples.append({"type": c["type"], "std": px[0], "colors": px[1],
                                "flat": px[0] < 2.0 and px[1] < 6})
        steps.append({"i": i, "scroll_y": scroll_y, "png": png, "canvases": samples})

    state = page.evaluate(STATE_JS)
    ctx.close()
    return {"viewport": name, "load_s": load_s, "fps_top": fps_top, "load_vitals": load_vitals, "steps": steps,
            "canvases": canv, "state": state,
            "console_errors": errors[:30], "page_errors": page_errors[:30], "failed_requests": failed[:30]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("--out", default=".qa")
    ap.add_argument("--steps", type=int, default=6)
    ap.add_argument("--wait", type=int, default=2500, help="ms to wait after load")
    ap.add_argument("--min-fps", type=float, default=50)
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--headed", action="store_true", help="visible browser")
    mode.add_argument("--software", action="store_true", help="SwiftShader CPU rendering")
    ap.add_argument("--only", choices=list(VIEWPORTS))
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    report = {"url": args.url, "mode": "software" if args.software else "gpu", "runs": []}
    with sync_playwright() as p:
        if args.software:
            browser = p.chromium.launch(headless=True, args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
        else:
            browser = p.chromium.launch(channel="chromium", headless=not args.headed,
                                        args=["--enable-gpu", "--ignore-gpu-blocklist"]
                                        + (["--use-angle=d3d11"] if os.name == "nt" else []))
        for name in ([args.only] if args.only else list(VIEWPORTS)):
            report["runs"].append(run_viewport(browser, args.url, name, args, args.out))
        # reduced motion pass
        ctx = browser.new_context(reduced_motion="reduce", **VIEWPORTS["desktop"])
        page = ctx.new_page()
        try:
            page.goto(args.url, wait_until="load", timeout=90000)
            page.wait_for_timeout(args.wait)
            rm = os.path.join(args.out, "reduced-motion-00.png")
            page.screenshot(path=rm, timeout=90000)
            report["reduced_motion_png"] = rm
        except Exception as e:
            report["reduced_motion_error"] = str(e)[:300]
        ctx.close()
        browser.close()

    gates = []
    for r in report["runs"]:
        v = r["viewport"]
        qa = r["state"]["qa"]
        if r["page_errors"]:
            gates.append(f"{v}: {len(r['page_errors'])} page error(s)")
        if r["console_errors"]:
            gates.append(f"{v}: {len(r['console_errors'])} console error(s)")
        if r["failed_requests"]:
            gates.append(f"{v}: {len(r['failed_requests'])} failed request(s)")
        if qa and qa.get("lost"):
            gates.append(f"{v}: WebGL context lost {qa['lost']}x")
        flats = [s["i"] for s in r["steps"] for c in s["canvases"] if c["flat"]]
        if flats:
            gates.append(f"{v}: flat/blank canvas at steps {sorted(set(flats))}")
        if not args.software and r["fps_top"]["fps"] < args.min_fps:
            gates.append(f"{v}: FPS {r['fps_top']['fps']} < {args.min_fps}")
        if qa and qa.get("cls", 0) > 0.1:
            gates.append(f"{v}: CLS {qa['cls']:.3f} > 0.1")
    report["gates_failed"] = gates

    with open(os.path.join(args.out, "report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    for r in report["runs"]:
        qa = r["state"]["qa"] or {}
        print(f"[{r['viewport']}] load {r['load_s']}s | fps {r['fps_top']['fps']} p95 {r['fps_top']['p95_ms']}ms "
              f"| contexts {qa.get('contexts')} | renderer {qa.get('renderer')} | LCP {round(r['load_vitals']['lcp'])}ms (load) "
              f"| CLS {qa.get('cls', 0):.3f} | {r['state']['total_kb']} KB | heap {r['state']['heap_mb']} MB")
        print(f"   top transfer: {r['state']['by_type_kb']}")
    print("screenshots + report.json in", os.path.abspath(args.out))
    if gates:
        print("GATES FAILED:\n - " + "\n - ".join(gates))
        sys.exit(1)
    print("All automatic gates passed. Now look at the screenshots.")


if __name__ == "__main__":
    main()
