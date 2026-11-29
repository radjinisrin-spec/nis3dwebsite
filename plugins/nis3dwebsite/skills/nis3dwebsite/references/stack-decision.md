# Stack decision guide

## 1. Real-time, pre-rendered, or hybrid?

| Question | Real-time 3D | Pre-rendered (video / image sequence) |
|---|---|---|
| Visitor manipulates the object (rotate, configure, pick)? | Yes | No |
| Photoreal quality beyond what a phone GPU can hold? | No | Yes |
| Many chapters with heavy geometry? | Only with strict budgets | Yes, scrubbed by scroll |
| Content changes often (CMS products, variants)? | Yes | No |

Hybrid is often best: pre-rendered background journey, real-time object where interaction matters.
Never present a video as real-time 3D.

## 2. Framework

| Need | Choose |
|---|---|
| Several pages, CMS, i18n, SEO, React team | Next.js App Router + R3F + drei |
| Single immersive page, smallest bundle, full control | Vite + vanilla Three.js |
| Static showcase, mostly HTML, a few 3D islands | Astro + islands |
| Existing site | Its current stack; add 3D as an island before considering a rewrite |

Common layer: GSAP (+ ScrollTrigger, SplitText) for choreography, Lenis for smooth scroll,
Tailwind or CSS modules for styles, TypeScript.

## 3. Renderer

- **WebGLRenderer** by default: widest support, mature post-processing.
- **WebGPURenderer + TSL** when the effect needs node materials, GPU compute (100k+ particles,
  simulations) or the project already uses it. Import from `three/webgpu`, it falls back to WebGL2
  automatically; test both paths.

## 4. 3D content source

| Source | When | Notes |
|---|---|---|
| User GLB / CAD | Product sites, configurators | Optimize with `threejs-asset-pipeline` |
| Procedural (code) | Abstract, architectural, particles, data | No download cost, fully art-directable |
| Poly Haven (CC0) | HDRIs, textures, some models | Safe license |
| Licensed marketplaces | Specific objects | Record license and credit in ASSETS.md |
| Spline / Blender scenes from the user | Designer-authored scenes | Export GLB rather than embedding runtime viewers when performance matters |

## 5. Signature-effect toolbox

- Scroll-driven camera journey through one world (`build-threejs-scroll-worlds`).
- Material transitions via shader uniforms (dissolve, reveal, morph between textures).
- Glass / transmission objects refracting the scene (`MeshPhysicalMaterial` transmission, or drei
  `MeshTransmissionMaterial`).
- Particles forming the product or logo (instanced points, GPU compute on WebGPU).
- Image planes with distortion on hover / scroll (shader on DOM-synced planes).
- Persistent canvas route transitions.

Choose one as the signature; at most two supporting effects.
