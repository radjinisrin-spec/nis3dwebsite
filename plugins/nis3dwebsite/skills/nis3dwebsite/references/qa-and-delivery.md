# QA loop and delivery

## The visual loop (after EVERY meaningful change)

```bash
S="<skill dir>/scripts"     # the skill folder is given in SKILL.md (${CLAUDE_SKILL_DIR})
python $S/shots.py http://127.0.0.1:<port>/ audit/shots-vN 0 1 2 3 …           # one shot per beat (+ mid-transitions)
python $S/shots.py http://127.0.0.1:<port>/ audit/shots-vN --mobile 0 2 4 …
python $S/sheet.py audit/shots-vN desk audit/shots-vN/sheet.jpg 480 3           # then READ the sheet
```

Write an honest critique list before fixing (too dark, unreadable text, effect invisible, camera too close, object
cut, floating artefact, overlapping cards…). Fix, re-shoot into a new folder (never delete old ones: deleting with a
glob is blocked; just use -v2, -v3). When an effect "does not show", add a debug view (`?top`, hide occluders)
before tweaking values.

## Automatic gates

```bash
python $S/webgl_qa.py http://127.0.0.1:<port>/ --out audit/qa --steps 12          # real wheel scroll, desktop + mobile
python $S/webgl_qa.py "http://127.0.0.1:<port>/?lang=en" --out audit/qa-sw --steps 2 --software --only desktop   # static fallback
python $S/perf.py http://127.0.0.1:<port>/ 0 4 8                                  # blank-page baseline, boot time, fps/draw calls per beat
python $S/poster.py http://127.0.0.1:<port>/ site                                  # after the opening scene is final
python $S/boot_test.py http://127.0.0.1:<port>/                                # phone-like boot: no scroll before the 3D is ready
python $S/interact.py http://127.0.0.1:<port>/ --out audit/interact              # language, menu, keyboard, cut titles, errors
python $S/check_preload.py site                                                  # every local module preloaded, after the import map
```

Gates: no page/console errors, no failed requests, no blank canvas, FPS ≥ 50 (only if about:blank is ~60 on this
machine), CLS < 0.1, LCP on the HTML title < 2.5 s, static page works in both languages, reduced motion works.
`interact.py` covers the starter's interactions; copy it into audit/tools and add the project's own (album viewer,
video player, clicks on 3D objects). Report what was verified and what was not.

Remember: `?p=` jumps in a fresh browser can catch the camera mid-travel while the 3D boots; shots.py waits for
`body.ready`. A wrong-looking QA shot may be a QA artefact: check the camera position before "fixing" the site.

## Delivery

1. `git init -b main`, `.gitignore` with `audit/`, README (how to run, structure, rights), commit with the attribution
   line. Set repo-local `user.name`/`user.email` if the global ones are missing.
2. GitHub auth: if pushing fails (no credentials / credential manager crashes in a non-interactive session), the
   USER must authenticate in their own terminal: `winget install --id GitHub.cli -e`, `gh auth login` (GitHub.com →
   Login with a web browser → enter the code), `gh auth setup-git`, then `git push -u origin main`. Never ask for a
   token in the chat. After that, pushes from this machine work.
3. Netlify: a `netlify.toml` at the repo root with `publish = "site"` (otherwise the site 404s: index.html is not at
   the root). Netlify redeploys on every push; verify the live URL with curl and one webgl_qa run.
4. Rights: client photos/texts/brand → private repo; a Netlify site is public by default. Warn the user before
   sharing; password protection needs a paid Netlify plan.
