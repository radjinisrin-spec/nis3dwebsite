# Production rules for immersive WebGL sites

Apply on every build. Parts of this file adapt the WebGL profile of darkroom.engineering's
cc-settings (MIT License, Copyright (c) 2024 darkroom.engineering), the team behind Lenis.

## Architecture

- **One root canvas** for the whole site. Portal scene content into it (R3F: `tunnel-rat` or drei
  `View`) instead of mounting a canvas per section. Browsers cap live WebGL contexts (~16).
- **WebGL elements follow DOM boxes.** Measure a placeholder element placed by CSS and map its rect
  to the 3D object. Never size or position 3D from design constants.
- **Chapters as data.** Camera targets, scene states and copy live in one ledger object read by the
  scroll conductor.

## Frame loop ordering

One RAF drives everything. Lenis updates first, then anything that reads scroll, then rendering.

GSAP ticker driving Lenis:

```ts
const lenis = new Lenis({ autoRaf: false })
lenis.on('scroll', ScrollTrigger.update)
const tick = (time: number) => lenis.raf(time * 1000)
gsap.ticker.add(tick)
gsap.ticker.lagSmoothing(0)
// cleanup: gsap.ticker.remove(tick); lenis.destroy()
```

With R3F, read scroll inside `useFrame` (never React state per frame). If a separate RAF manager is
used (e.g. Tempus), give every callback an explicit order: Lenis -1, canvas 1, followers 2. A reader
that runs before Lenis makes the canvas lag the DOM by one frame on every wheel flick.

Refresh ScrollTrigger after fonts, images and the 3D scene finish loading (`ScrollTrigger.refresh()`).

## Ownership and disposal

- The mount effect owns GPU resources (render targets, FBO sims, renderers): create there, dispose in
  the cleanup. Creating them in a `useState` initializer orphans an instance and leaks GPU memory.
- Dispose geometries, materials, textures and render targets you create imperatively. R3F disposes
  declarative objects but not `<primitive object>` or shared cached assets.
- Verify: navigate away and back 5 times; `renderer.info.memory.geometries/textures` must return to
  baseline.

## Performance

- 60 fps = 16.7 ms per frame; keep JS work under ~10 ms.
- Cap DPR: `Math.min(devicePixelRatio, 2)` desktop, 1.5 or 1 on phones; drop further adaptively
  (drei `PerformanceMonitor` / `AdaptiveDpr`) when FPS falls.
- Pause rendering when the canvas is offscreen or the tab is hidden (`frameloop="demand"` +
  `invalidate()`, or stop `setAnimationLoop`).
- Instancing for repeated objects, merge static meshes, few lights with shadows (bake when possible),
  environment maps for reflections instead of many lights.
- No allocation in the frame loop: reuse vectors, colors, matrices.
- Triangles: low-poly < 10k, medium 10k-50k, high 50k-200k per asset; textures power of two,
  KTX2/Basis or WebP.
- Post-processing is expensive on phones: one composer, merge effects, half-resolution bloom.

## Robustness

- **Software-renderer gate.** Read `UNMASKED_RENDERER_WEBGL` (or `gl.RENDERER`); if it matches
  `/swiftshader|llvmpipe|softpipe|software/i`, mount the static fallback instead of the live scene,
  then release the probe context with `WEBGL_lose_context`. Otherwise Lighthouse/PSI report
  `PAGE_HUNG`.
- Put the gate in the page and load the scene with `import('./scene.js')` only when it passes, so
  GPU-less clients never download three.js; never stop a module by throwing (it logs a page error).
- Text never sits on the live 3D unless a measured contrast is guaranteed in every lighting state;
  prefer a paper column or a band of sky behind copy.
- When a light or shadow effect "does not show", render a debug top view without occluders
  (`?top&noroof`-style flags) before tweaking values: it shows at once whether the geometry blocks it.
- Handle `webglcontextlost` / `webglcontextrestored`: pause, show the poster, rebuild on restore.
- **No-WebGL fallback**: a designed static poster (image or video) with all content still readable.
- **Reduced motion** (`prefers-reduced-motion: reduce`): disable smooth scroll and scrubbed camera
  moves, show final states immediately, keep the scene static or replace it with the poster.
- Content is real HTML: headings, copy, links and CTA exist in the DOM for SEO, screen readers and
  agents. Never render essential text only inside the canvas.

## Next.js specifics

- Client-only 3D: `dynamic(() => import('./Scene'), { ssr: false })`; GSAP setup in client
  components with `useGSAP` and a `scope`.
- Keep the root canvas in the root layout so it persists across route changes; animate route
  transitions on the canvas instead of remounting it.
- Show `r3f-perf` only in development.
