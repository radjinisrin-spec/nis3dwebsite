# Analysing inspirations

Goal: turn what the user likes into principles the new site can use, without copying.

## By type

- **Website URL**: capture it with Playwright before judging.
  `python <skill dir>/scripts/webgl_qa.py <url> --out insp/<name> --steps 8` gives desktop + mobile screenshots at scroll steps,
  the libraries in use (canvas contexts, renderer), transfer size and FPS. Read every screenshot.
  For text content: extract `document.body.innerText`. Never reuse their code or assets.
- **Image / screenshot / moodboard**: read it (the Read tool shows images). Note palette (hex), type, composition,
  light, materials.
- **Video**: extract frames (ffmpeg is available through `imageio_ffmpeg` in Python):
  `python -c "import imageio_ffmpeg,subprocess;subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-i','in.mp4','-vf','fps=1/2,scale=960:-1','frames/%03d.jpg'])"`
  then make a contact sheet and read it. Note camera moves, transitions, pacing.
- **Client's existing site**: audit it as a reference too (content, brand, what is weak), it is usually the best source
  of real content, photos, fonts, palette and official translations (look for `-en` pages or a language switch).

## What to extract (fill a table in BRIEF.md)

| Inspiration | Pacing / scroll | Camera language | Light / material mood | Typography / layout | Signature interaction | Take | Avoid |
|---|---|---|---|---|---|---|---|

## Rules

- Principles only: rhythm, density, camera grammar, colour logic, material honesty, interaction ideas.
- The idea must come from the client's own world (their name, materials, climate, process, products), not from the
  inspiration. The inspiration says HOW it feels; the client says WHAT it is about.
- Mix at most 2-3 inspirations; one dominant.
- If an inspiration conflicts with the user's stated direction, the user's direction wins; say so.
