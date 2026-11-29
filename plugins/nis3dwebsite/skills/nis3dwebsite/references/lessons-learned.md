# Lessons learned (real builds with this method)

Read this before starting. Every line below cost one iteration once already.

## Story and pacing

| Symptom | Cause | Fix |
|---|---|---|
| "No story between scenes" | Stations juxtaposed, only the text changed | A story-thread object that travels between beats, with one-line captions |
| Scroll feels endless | 3 000+ vh, a 1 200 vh album | 1 500-1 800 vh total, merge beats in one shared section, chapter menu |

## Camera and scene

| Symptom | Cause | Fix |
|---|---|---|
| Camera crosses a wall between chapters | Straight interpolation | `via` waypoint through the door/opening on the destination chapter |
| Camera ends under a roof / inside geometry | Object too big for the space | Scale the object to the space, pull the camera back or up |
| Object sinks into its support | Tilted object rotated around its centre | Raise it by sin(tilt)·half-depth and add a real support (book rest, wedge) |
| Floating dark line in the sky | A detail visible before its parent piece exists | Tie details' visibility to their parent's assembly |
| Dark block in daylight shots | Later-chapter props visible from earlier cameras | Make them emerge in their own chapter (scale from 0) |
| Figures' arms swing backwards | Sign convention | rotation.x > 0 swings a hanging limb forward (-z) |

## Light and materials

| Symptom | Cause | Fix |
|---|---|---|
| Light pattern of a perforated screen invisible | Screen too thick vs. openings: oblique sun blocked inside each hole | Thin screen (~8-10 cm), large openings, sun 15-45°; verify with a top debug view |
| Whole scene too dark / text unreadable | Camera on the shadow side, text over 3D | Light the subject side, environment fill, split layout or paper veil behind text |
| Interior too white and flat | Ambient too strong | Lower hemisphere/environment intensity so sun patches read |

## Text, fonts, languages

| Symptom | Cause | Fix |
|---|---|---|
| Canvas text drawn in a fallback serif font | Canvas drawn before web fonts loaded | `await document.fonts.load('700 100px <Font>', 'text')` before any canvas text |
| Title cut ("architectur") at ~800 px | Font size in vw, word wider than its column | Container units: `.card{container-type:inline-size}` + `font-size: clamp(34px, 13.5cqi, 88px)`; check 806/1024/1280/mobile |
| Language switch broke split headings | SplitText lines kept the old text | Revert splits before changing text, re-split after (`site:beforelang` / `site:lang`) |
| Language toggle hidden on mobile | CSS `display:none` | Keep it visible, compact |

## Mobile: real phones are shorter than the emulator

- A 390x844 emulation hides the problem: with browser bars a real phone shows ~390x660. Shoot mobile beats with
  `shots.py --mobile --height 660` too. At 660 px a tall text card can cover the 3D completely.
- Fix that holds on every phone height: keep the ledger fov authored for 390x844 and convert it to a constant
  horizontal field (`vfov = 2*atan(tan(fov/2) * (390/844) / aspect)`), then lift the picture with a per-chapter
  `m.up` view offset (`camera.setViewOffset`) instead of tilting the camera down.
- `camera.setViewOffset(fullW, fullH, ...)` OVERWRITES `camera.aspect` with fullW/fullH: pass `fullW = 1000 * aspect`
  and keep the real aspect in a variable (set in setSize), or the picture is stretched sideways.
- On phones give each text card its own dark backdrop (`.card::before`, gradient fading in from the top, `isolation:
  isolate` on the card). Do NOT set `position: relative` on the card: it breaks the `position: sticky`.
- Phones: show images, hide long descriptions in project stacks (keep story line, title, meta, CTA).

## Boot and performance

| Symptom | Cause | Fix |
|---|---|---|
| 3D appears ~10 s after load | Cold shader compile + texture generation | Poster cross-fade, cached textures, fewer materials, lazy generation |
| 30 fps everywhere suddenly | Machine throttled (power saving): about:blank also ~30 fps | Always measure about:blank first (perf.py) |
| "The text moves but the 3D catches up 2-3 s later" | Module cascade, native scroll free during boot, camera travelling from chapter 1 | See below (already fixed in the starter) |

Boot fix now in the starter: `<link rel="modulepreload">` for every module (AFTER the import map, or "three" fails to
resolve), `html.booting` holds scroll on the opening screen until `body.ready` (9 s safety net in main.js, small boot
note after 0.7 s), `world.snap(progress)` before the first frame, warm-up that compiles hidden objects. Add a
modulepreload line for each module a project adds (components/*.js, three addons): `scripts/check_preload.py` lists
the missing ones. Test with `scripts/boot_test.py` (CPU x4, ~800 kB/s, 150 ms): a fast PC on fibre never shows it.

## QA and delivery

| Symptom | Cause | Fix |
|---|---|---|
| QA shot shows the wrong view | Port used by another local server; or 3D still booting | Free port + curl the title; wait for `body.ready` |
| Deleting old screenshots blocked | Safety check on globbed rm | Write each iteration to a new folder |
| Netlify "page not found" | index.html in site/, Netlify published the root | `netlify.toml` → `publish = "site"` |
| git push impossible from the session | No credentials, credential manager GUI crashes | User runs `gh auth login` + `gh auth setup-git` in their own terminal |
