#!/usr/bin/env python3
"""List local ES modules that index.html does not modulepreload, and preloads placed before the import map.

  python check_preload.py <site_dir>

Without a preload, a module is discovered late in the import cascade and the 3D boots later on phones.
A modulepreload of a bare-specifier dependency placed BEFORE the import map breaks "three" resolution.
"""
import os, re, sys

site = sys.argv[1] if len(sys.argv) > 1 else "site"
html = open(os.path.join(site, "index.html"), encoding="utf-8").read()
pre = re.findall(r'<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"', html)
imap = html.find('type="importmap"')
first_pre = html.find('rel="modulepreload"')
problems = 0
if first_pre != -1 and imap != -1 and first_pre < imap:
    print("FAIL a modulepreload appears before the import map: move every preload AFTER it"); problems += 1

local = set()
for root, _, files in os.walk(site):
    for f in files:
        if f.endswith((".js", ".mjs")):
            local.add(os.path.relpath(os.path.join(root, f), site).replace(os.sep, "/"))
# modules actually imported somewhere (local relative imports)
used = set()
for m in local:
    src = open(os.path.join(site, m), encoding="utf-8").read()
    base = os.path.dirname(m)
    for spec in re.findall(r'''(?:import|from)\s*\(?\s*['"](\.{1,2}/[^'"]+)['"]''', src):
        used.add(os.path.normpath(os.path.join(base, spec)).replace(os.sep, "/"))
entries = {spec.lstrip("./") for spec in re.findall(r'<script[^>]+type="module"[^>]+src="([^"]+)"', html)}
used -= entries   # the entry script itself is fetched first, it needs no preload
pre_norm = {p.lstrip("./") for p in pre if not p.startswith("http")}
for m in sorted(used & local):
    if m not in pre_norm:
        print(f"MISS <link rel=\"modulepreload\" href=\"./{m}\">"); problems += 1
print("OK all local modules are preloaded" if not problems else f"\n{problems} problem(s)")
print("Also preload any CDN addon you import (three/addons/..., gsap plugins) with its full jsDelivr URL.")
sys.exit(1 if problems else 0)
