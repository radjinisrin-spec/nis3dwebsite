# Story, chapters, camera, scroll

## 1. The idea and the story thread

- **One idea** in one sentence, from the client's own world. Example (an architecture studio whose name means "build" in the local language): "to build is to write with earth".
- **Why 3D**: what 3D lets the visitor feel that photos cannot (light through a claustra, a product in hand, a place
  to walk). If 3D adds nothing, say so.
- **A story thread**: ONE thing the visitor follows from beat to beat so scenes are connected, not juxtaposed.
  Example: a model of a pavilion is built, tested in sun and wind, dressed with local materials, refined on the
  drafting table, then grows into a real place. Visitors and clients reject "stations with text" without a story.
  Each beat gets a one-line caption that says what happens ("The model begins with its structure.").
- **Signature moment**: one unforgettable interaction (move the sun, open the album, enter through the door).

## 2. Chapter ledger (chapters.js) — data, never scattered thresholds

Per beat: copy, camera endpoint (desktop + mobile), what changes in the scene, interaction, transition to the next,
reduced-motion variant. Fields: `id, section, at, cam{p,t,fov}, m, via, dwell, menu` (see starter/chapters.js).
Effects (`FX`) are windows in chapter units (p = 0 … N-1): day/night, assembly, story stops, material changes.

## 3. Camera rules

- One persistent world; native scroll is the source of truth; smoothed progress drives camera and visuals.
- `dwell` (0.2-0.5 for story beats, up to 0.8 for an interactive object like the album) holds the camera while the
  story plays and the text is read.
- `via` waypoint whenever a segment would cross geometry (door, opening). Check every segment: from A to B, does the
  straight line cross a wall? Add a via on the destination chapter.
- Lens shift (`camera.filmOffset`, about -3.2 on desktop) puts the subject right of the text column; set it to 0 while
  an object must be centred (album focus).
- Frame every endpoint on desktop AND mobile; mobile needs wider FOV / pulled-back positions.
- When the camera is too close to a big object (under a roof, in front of a wall), the beat becomes unreadable:
  pull back, raise, or scale the object to fit the space.

## 4. Scroll budget (3 000 vh and more feels endless)

- Target ~1 500-1 800 vh in total (~120-150 wheel notches). Normal chapter 110-135 vh; shared story section with
  N beats ≈ 60-65 vh per beat; album ≈ 50 vh per page turn.
- Merge related beats into one shared section (`section` + `at`), text swapping in place with a step indicator.
- Always provide the chapter menu (HUD button) to jump anywhere.
- Lenis: `wheelMultiplier ≈ 1.15`, `touchMultiplier ≈ 1.3`.

## 5. Text on screen

- Titles start with a capital letter, end with a full stop like the brand voice if it does.
- Titles must never be cut: size them with container units (`clamp(34px, 13.5cqi, 88px)` on a `.card` with
  `container-type: inline-size`), check at 806, 1024, 1280 px and mobile.
- One sticky card per section, left column over a paper veil (dark veil at night); cards fade out before the next
  arrives (scrubbed). Never put text on the live 3D without a guaranteed contrast.
- Real HTML for all content (SEO, screen readers); the canvas is decoration (`aria-hidden`).
