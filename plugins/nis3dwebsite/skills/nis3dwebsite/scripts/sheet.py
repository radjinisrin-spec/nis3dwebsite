#!/usr/bin/env python3
"""Contact sheet of shots.py screenshots, labelled with their progress value.

  python sheet.py <dir> <desk|mob> <out.jpg> [thumb_width=480] [columns=3]
"""
import sys, glob, re
from PIL import Image, ImageDraw
d, mode, out = sys.argv[1], sys.argv[2], sys.argv[3]
W = int(sys.argv[4]) if len(sys.argv) > 4 else 480
cols = int(sys.argv[5]) if len(sys.argv) > 5 else 3
files = sorted(glob.glob(f"{d}/{mode}-p*.png"), key=lambda f: float(re.search(r"-p([\d.]+)\.png", f).group(1)))
ims = []
for f in files:
    im = Image.open(f).convert("RGB"); im.thumbnail((W, W * 3)); dr = ImageDraw.Draw(im)
    dr.rectangle([0, 0, 70, 22], fill="black"); dr.text((4, 4), re.search(r"-p([\d.]+)", f).group(1), fill="white"); ims.append(im)
h = max(i.height for i in ims); rows = (len(ims) + cols - 1) // cols
S = Image.new("RGB", (W * cols, h * rows), "white")
for k, i in enumerate(ims): S.paste(i, ((k % cols) * W, (k // cols) * h))
S.save(out, quality=88); print(out, len(ims), "shots")
