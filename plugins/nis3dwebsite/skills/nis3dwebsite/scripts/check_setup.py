#!/usr/bin/env python3
"""Check that this machine has what the nis3dwebsite method needs, and print how to install what is missing.

  python check_setup.py

Required: Python 3.9+, Playwright (Python) + its Chromium, Pillow, git.
Optional: Node/npm (jury, awwwards), imageio-ffmpeg (video inspirations), GitHub CLI (delivery), Netlify CLI.
Nothing is installed by this script: it only reports. Ask the user before installing anything.
"""
import importlib.util, shutil, subprocess, sys

rows, missing = [], []

def check(name, ok, fix, required=True):
    rows.append(("OK  " if ok else ("MISS" if required else "opt ")) + f" {name}" + ("" if ok else f"   ->  {fix}"))
    if not ok and required:
        missing.append(name)

def has_mod(m):
    return importlib.util.find_spec(m) is not None

def run(cmd):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=20).returncode == 0
    except Exception:
        return False

check(f"Python {sys.version.split()[0]} (3.9+)", sys.version_info >= (3, 9), "install Python 3.11+ from python.org")
check("playwright (Python)", has_mod("playwright"), "python -m pip install playwright")
check("Pillow", has_mod("PIL"), "python -m pip install pillow")

chromium_ok = False
if has_mod("playwright"):
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True); b.close(); chromium_ok = True
    except Exception:
        chromium_ok = False
check("Playwright Chromium", chromium_ok, "python -m playwright install chromium")
check("git", shutil.which("git") is not None, "install Git (git-scm.com)")

check("Node + npm (for jury / awwwards QA)", shutil.which("node") is not None and shutil.which("npm") is not None,
      "install Node LTS from nodejs.org", required=False)
check("imageio-ffmpeg (video inspirations)", has_mod("imageio_ffmpeg"), "python -m pip install imageio-ffmpeg", required=False)
check("GitHub CLI gh (delivery)", shutil.which("gh") is not None,
      "winget install --id GitHub.cli -e  (macOS: brew install gh), then gh auth login", required=False)
if shutil.which("gh"):
    check("gh logged in", run(["gh", "auth", "status"]), "run `gh auth login` then `gh auth setup-git` in your own terminal", required=False)
check("Netlify CLI (optional, Git deploys work without it)", shutil.which("netlify") is not None,
      "npm i -g netlify-cli", required=False)

print("\n".join(rows))
print("\nREADY" if not missing else f"\nMISSING (required): {', '.join(missing)}")
sys.exit(1 if missing else 0)
