import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CHAPTERS, FX } from './chapters.js';
import { createToolkit } from './components/procedural.js';

// DEMO WORLD: replace the scene content for each project, keep the skeleton (environment, light, rig, update order).
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const seg = (p, a, b) => clamp01((p - a) / (b - a));
const ease = (x) => x * x * (3 - 2 * x);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));

export async function createWorld(renderer, { mobile, reduce, lang = 'fr' }) {
  // canvas textures that draw text need the brand fonts first (otherwise a serif fallback is baked in)
  await Promise.all(['700 100px Poppins', '400 30px Manrope'].map((f) => document.fonts.load(f))).catch(() => {});
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 400);
  scene.add(camera);                                                    // camera children (HUD planes, viewer dim) render
  const P = createToolkit(renderer, scene);

  // ---------- environment ----------
  const skyDay = new THREE.Color('#efe6d6'), skyDusk = new THREE.Color('#e9b48c'), skyNight = new THREE.Color('#151c2b');
  scene.background = skyDay.clone();
  scene.fog = new THREE.Fog(scene.background, 30, 110);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();

  // ---------- materials ----------
  const M = {
    ground: new THREE.MeshStandardMaterial({ map: P.patchedGround('#b8936d', ['rgba(150,110,75,', 'rgba(210,180,140,'], 30), roughness: 1 }),
    lime: new THREE.MeshStandardMaterial({ map: P.flat('#efebe3', 8, 3), roughness: 0.95 }),
    concrete: new THREE.MeshStandardMaterial({ map: P.flat('#cfc8bc', 10, 4), roughness: 0.6 }),
    earth: new THREE.MeshStandardMaterial({ map: P.flat('#a4573a', 16, 2), roughness: 1 }),
    claustra: new THREE.MeshStandardMaterial({ map: P.flat('#c26a45', 14, 3), roughness: 0.95 }),
    wood: new THREE.MeshStandardMaterial({ color: '#3b2a20', roughness: 0.75 }),
    glow: new THREE.MeshStandardMaterial({ color: '#2a2018', emissive: '#ffc98a', emissiveIntensity: 0 }),
  };
  Object.values(M).forEach(P.track);

  const ground = new THREE.Mesh(P.track(new THREE.PlaneGeometry(300, 300)), M.ground);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  P.palms([[-9, -6], [-11, 3], [8, -8], [11, -4], [-7, 9], [14, 9], [20, -6], [-18, -10]]);

  // ---------- hero object: assembles itself while the camera approaches (pieces drop in on a schedule) ----------
  const hero = new THREE.Group(); scene.add(hero);
  const pieces = [];
  const piece = (geom, mat, x, y, z, from, to, ry = 0) => {
    const o = new THREE.Mesh(P.track(geom), mat); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; o.visible = false;
    hero.add(o); pieces.push({ o, y, from, to });
  };
  piece(new THREE.BoxGeometry(9, 0.3, 6), M.concrete, 0, 0.15, 0, 0.0, 0.2);
  [[-4.3, 2.7], [-1.5, 2.7], [1.3, 2.7], [4.2, 2.7], [4.2, -2.7]].forEach(([x, z], i) => piece(new THREE.BoxGeometry(0.18, 3.9, 0.18), M.wood, x, 2.25, z, 0.15 + i * 0.05, 0.4 + i * 0.05));
  piece(new THREE.BoxGeometry(0.3, 3.9, 6), M.earth, -4.35, 2.25, 0, 0.4, 0.58);
  { const cl = P.claustraGeometry(7.4, 3.2, 0.44); piece(cl, M.claustra, 0.6, 0.3, -2.95, 0.55, 0.75); }
  piece(new THREE.BoxGeometry(10.4, 0.24, 7.4), M.lime, 0, 4.32, 0, 0.75, 1.0);
  const strip = new THREE.Mesh(P.track(new THREE.BoxGeometry(7, 0.05, 0.12)), M.glow); strip.position.set(-0.4, 4.17, 1.6); strip.visible = false; hero.add(strip);
  const lamp = new THREE.PointLight('#ffc98a', 0, 14, 2); lamp.position.set(0, 3.4, 0); hero.add(lamp);

  // ---------- story object: one thing that travels between beats (the narrative thread) ----------
  const plinths = [[2.6, 0, 1.4], [-2.2, 0, 1.2], [0.4, 0, -0.6]];
  plinths.forEach(([x, , z]) => P.box(0.6, 0.9, 0.6, M.lime, x, 0.3, z));
  const story = new THREE.Mesh(P.track(new THREE.IcosahedronGeometry(0.22, 1)), new THREE.MeshStandardMaterial({ color: '#c26a45', roughness: 0.4, metalness: 0.1 }));
  story.castShadow = true; scene.add(story);
  P.flush();

  // ---------- light: one sun + sky; lamps take over at night ----------
  const hemi = new THREE.HemisphereLight('#e6eef2', '#a07a58', 0.6);
  const sun = new THREE.DirectionalLight('#fff1dc', 3.4);
  sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 90 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);
  const warm = new THREE.Color('#ffb070'), noon = new THREE.Color('#fff4e4'), tmp = new THREE.Color();
  const state = { day: 0.35, night: 0 };
  function lightFor(t, n) {
    const a = THREE.MathUtils.lerp(-0.5, 0.7, t), e = THREE.MathUtils.lerp(0.9, 0.2, t), d = 40;
    sun.position.set(-Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, -Math.cos(a) * Math.cos(e) * d);   // sun behind the claustra
    sun.color.copy(noon).lerp(warm, clamp01((t - 0.3) * 1.3));
    sun.intensity = (3.6 - t * 1.1) * (1 - n); sun.visible = sun.intensity > 0.02;
    tmp.copy(skyDay).lerp(skyDusk, clamp01((t - 0.45) * 1.8)).lerp(skyNight, n);
    scene.background.copy(tmp); scene.fog.color.copy(tmp);
    hemi.intensity = (0.6 - t * 0.2) * (1 - n) + 0.2 * n;
    scene.environmentIntensity = 0.35 * (1 - n) + 0.1 * n;
    lamp.intensity = 22 * n; lamp.visible = n > 0.01; M.glow.emissiveIntensity = 3 * n;
  }

  // ---------- camera rig: ledger endpoints, dwell, waypoints ----------
  const endpoints = CHAPTERS.map((c) => { const src = mobile && c.m ? { ...c.cam, ...c.m } : c.cam;
    return { p: new THREE.Vector3(...src.p), t: new THREE.Vector3(...src.t), fov: src.fov, via: c.via ? new THREE.Vector3(...c.via) : null }; });
  const cam = { p: endpoints[0].p.clone(), t: endpoints[0].t.clone(), fov: endpoints[0].fov }, want = { p: new THREE.Vector3(), t: new THREE.Vector3() };
  const look = new THREE.Vector2();
  const segK = (pr) => { const last = endpoints.length - 1, i = Math.min(last, Math.floor(pr)), dw = CHAPTERS[i].dwell || 0;
    return { i, j: Math.min(last, i + 1), k: ease(clamp01((pr - i - dw) / (1 - dw))) }; };
  function cameraAt(pr) {
    const { i, j, k } = segK(pr), A = endpoints[i], B = endpoints[j];
    if (B.via) { if (k < 0.5) want.p.copy(A.p).lerp(B.via, ease(k * 2)); else want.p.copy(B.via).lerp(B.p, ease((k - 0.5) * 2)); }
    else want.p.copy(A.p).lerp(B.p, k);
    want.t.copy(A.t).lerp(B.t, k);
    return THREE.MathUtils.lerp(A.fov, B.fov, k);
  }

  // ---------- per-frame update ----------
  const v = new THREE.Vector3();
  function update(pr, dt, time) {
    let day = FX.day[0][2]; for (const [a, b, d0, d1] of FX.day) if (pr >= a) day = THREE.MathUtils.lerp(d0, d1, seg(pr, a, b));
    const night = ease(seg(pr, ...FX.night)); state.day = day; state.night = night; lightFor(day, night);

    const asm = seg(pr, ...FX.assemble);
    pieces.forEach(({ o, y, from, to }) => { const k = easeOut(clamp01((asm - from) / (to - from))); o.visible = k > 0.001; o.position.y = y + (1 - k) * 3; });
    strip.visible = asm > 0.99;                                          // details attached to a piece appear with it

    // story object: rests on the plinth of the current beat, arcs to the next during the segment
    const beats = FX.story, { i, k } = segK(pr);
    const at = (n) => v.set(plinths[n][0], 1.42, plinths[n][2]);
    if (pr <= beats[0]) story.position.copy(at(0));
    else if (pr >= beats.at(-1)) story.position.copy(at(beats.length - 1));
    else { const n = beats.indexOf(i); const A = at(n).clone(), B = at(n + 1).clone(); story.position.copy(A.lerp(B, k)); story.position.y += Math.sin(k * Math.PI) * 0.8; }
    story.rotation.y = time * 0.6; story.rotation.x = time * 0.3;

    const fov = cameraAt(pr);
    if (!reduce) { want.p.x += look.x * 0.25; want.p.y -= look.y * 0.12; }
    const lam = reduce ? 1e3 : 7;
    cam.p.x = damp(cam.p.x, want.p.x, lam, dt); cam.p.y = damp(cam.p.y, want.p.y, lam, dt); cam.p.z = damp(cam.p.z, want.p.z, lam, dt);
    cam.t.x = damp(cam.t.x, want.t.x, lam, dt); cam.t.y = damp(cam.t.y, want.t.y, lam, dt); cam.t.z = damp(cam.t.z, want.t.z, lam, dt);
    cam.fov = damp(cam.fov, fov, lam, dt);
    camera.position.copy(cam.p); camera.lookAt(cam.t);
    const film = mobile ? 0 : -3.2;                                     // lens shift: subject sits right of the copy column
    if (Math.abs(camera.fov - cam.fov) > 0.01 || Math.abs(camera.filmOffset - film) > 0.001) { camera.fov = cam.fov; camera.filmOffset = film; camera.updateProjectionMatrix(); }
  }
  // jump the camera to a chapter position at once (boot, reload mid-page)
  function snap(pr) { cam.fov = cameraAt(pr); cam.p.copy(want.p); cam.t.copy(want.t); }
  function setSize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function dispose() { P.dispose(); scene.environment?.dispose(); }
  return { scene, camera, update, setSize, snap, state, look, dispose };
}
