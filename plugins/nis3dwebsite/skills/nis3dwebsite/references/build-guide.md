# Build guide

## Project layout

```
<project>/
  BRIEF.md  DIRECTION.md  README.md  netlify.toml  .gitignore (audit/)
  site/                      ← copy of templates/starter
    index.html style.css main.js app.js world.js chapters.js i18n.js
    components/              ← copy of the skill's components/*.js
    assets/                  ← photos, data, poster-desktop.jpg / poster-mobile.jpg
  audit/                     ← screenshots, QA reports, scratch scripts (never committed)
```

Copy: `cp -r <skill>/templates/starter <project>/site && cp <skill>/components/*.js <project>/site/components/`
and `mv <project>/site/netlify.toml <project>/`. Serve with `python -m http.server <free port> -d site`
(find a free port first; another local server may already answer on a common port: confirm the title with curl).

## Stack (pinned, no build step)

Three.js r186 (skills `threejs-*` target r186; do not bump without checking), GSAP 3.15.1 (+ ScrollTrigger, SplitText),
Lenis 1.3.28, ES modules + import map from jsDelivr. For a multi-page React project use Next.js + R3F instead
(`threejs-react-three-fiber`), keeping the same ledger/conductor ideas.

## What each starter file does (keep the skeleton, replace the content)

| File | Keep | Replace per project |
|---|---|---|
| app.js | renderer, conductor (anchors, `section`/`at`), Lenis on GSAP ticker, split headings + language revert, card fades, HUD, generated chapter menu, shadow throttling, poster reveal, `?p=` QA jump, `window.__app` | rarely; add album UI if used |
| world.js | fonts-before-canvas, environment, sun `lightFor(day, night)`, camera rig (dwell, via, lens shift), update order | the scene: ground, hero object, story object, people, props |
| chapters.js | field format | all beats and FX windows |
| i18n.js | engine | the dictionary (official client translations first) |
| index.html / style.css | structure, HUD, veil, cards, static mode, mobile | copy, brand colours/fonts (`--ink`, `--paper`, font families) |

## Components

- `procedural.js`: `createToolkit(renderer, scene)` → `flat()` cached grain textures, `patchedGround()`, `canvasTex()`,
  static batching `put/box/flush` (one draw call per material), `merge()` for a group, `claustraGeometry()`,
  `palms()`, `glowPoolMaterial()`.
- `figures.js`: white architectural-model people (`sit-type`, `sit-think`, `stand-point`, `stand-draw`, `stand-talk`),
  animated with `update(time)`. Faceless on purpose; ask the user if they want something else.
- `album.js` + `album-ui.js`: 3D album (curling pages, lifting photo) and its viewer (photos fly out in an arc).
  Data format in the header of album.js. Markup needed for the viewer:

```html
<section class="ch" data-ch="album" style="--h:550vh" aria-label="…">
  <ol class="project-list"><li><button type="button" data-open="0">Project name.</button></li>…</ol>
  <p class="album-hud" aria-hidden="true"><span id="alb-index"></span><span id="alb-name"></span><span class="alb-hint"></span></p>
</section>
<div class="viewer" id="viewer" role="dialog" aria-modal="true" aria-labelledby="v-name" hidden>
  <div class="v-info"><p class="v-count" id="v-count"></p><h2 id="v-name"></h2><p class="v-meta" id="v-meta"></p>
    <p class="v-text" id="v-text"></p><p class="v-link"><a id="v-url" href="#" target="_blank" rel="noopener" data-i18n="v.link"></a></p></div>
  <div class="v-nav"><button type="button" id="v-prev"><span data-i18n="v.prev"></span></button><button type="button" id="v-next"><span data-i18n="v.next"></span></button></div>
  <button type="button" class="v-close" id="v-close" data-i18n="v.close"></button>
</div>
```
  In world.js: `const album = await createAlbum({ scene, camera, renderer, mobile, reduce, lang, at, tilt })`, call
  `album.update(seg(pr, ...FX.pages) * (album.projects.length - 1), dt, visible)` and `album.updateViewer(dt, camera.aspect)`
  each frame, expose `pickAlbum(ndc)` and `state.albumFocus`. In app.js use `initAlbumUI` (see its header) and
  freeze `smooth` while the viewer is open. style.css already contains the album/viewer styles.

## Assets

Order of preference: client assets → procedural geometry → CC0 (Poly Haven) → licensed (record in ASSETS.md).
Photos: resize to 1024 px (album pages) / 1280 px (viewer) / 400 px thumbs, JPEG q78-82. GLB: `threejs-asset-pipeline`.

## Performance patterns that worked

- Batch static geometry by material; merge animated groups; instancing for repeated plants.
- Only torso/head of figures cast shadows; `shadowMap.autoUpdate = false` + refresh every other frame or when the sun moves.
- Cached grain textures (grain loops are the slowest boot step); no grain on large paper textures.
- Lazy work: album pages generated when the album first becomes visible.
- `await renderer.compileAsync(scene, camera)` then poster cross-fade; cold shader compile can still take ~10 s on an
  integrated GPU with many materials: keep the number of distinct materials low.
- Toggling a light's `visible` changes the shader light count (recompile hitch): prefer intensity 0 for lights that
  come and go often, or accept one hitch at the transition.

## Specialist skills to load while building

`threejs-fundamentals`, `threejs-materials`, `threejs-lighting`, `threejs-shaders`, `threejs-postprocessing`,
`threejs-loaders`, `threejs-asset-pipeline`, `threejs-performance`, `threejs-react-three-fiber` (React projects),
`build-threejs-scroll-worlds`, `cinematic-gsap-lenis-motion-system`, `gsap-scrolltrigger`, `gsap-timeline`,
`gsap-plugins` (SplitText), `gsap-performance`, `gsap-core`, `gsap-react` (React projects), `frontend-design`,
`ui-ux-pro-max` (design-system search: palettes, font pairings, 141 UX rules; run its scripts with `python`, not `python3`), `awwwards` (concept bar), `jury` (independent
score), `web-quality-audit` + `performance` + `core-web-vitals` + `accessibility`.
