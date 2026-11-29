import * as THREE from 'three';

// Reusable 3D photo album.
// Data: JSON array of { slug, name, hero?, lieu, categorie, statut, client, text, url, images:[{src, thumb, w, h}], en?:{...same fields} }.
// Scroll turns curling paper leaves; the settled spread's hero photo lifts off the page; open(j) flies every photo
// of project j into a 3D arc in front of the camera (viewer). Labels come from `strings` (one entry per language).
export const DEFAULT_STRINGS = {
  fr: { heading: 'Nos projets.', open: (n) => `Ouvrir le projet, ${n} photos`, keys: ['lieu', 'catégorie', 'statut', 'client'] },
  en: { heading: 'Our projects.', open: (n) => `Open the project, ${n} photos`, keys: ['location', 'category', 'status', 'client'] },
};

// Photo album: scroll turns real curling paper leaves; the settled spread's photo lifts out;
// clicking opens a 3D viewer where every photo of the project flies out of the album into an arc.
const PI = Math.PI;
const PW = 0.62, PH = 0.84;                 // page size (m)
const CW = 768, CH = 1040;                  // page canvas (px), same ratio as the page
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const leafVS = `
  uniform float uTurn, uYR, uYL, uW, uCurl;
  varying vec2 vUv; varying float vShade;
  void main(){
    float s = position.x, T = uTurn;
    float c = uCurl * sin(T * 3.14159265);
    float A = T * 3.14159265 - 0.35 * c, B = c / uW;
    vec2 p = abs(B) < 1e-4 ? vec2(s * cos(A), s * sin(A))
                           : vec2((sin(A + B * s) - sin(A)) / B, (cos(A) - cos(A + B * s)) / B);
    float phi = A + B * s;
    vec3 pos = vec3(p.x, p.y + mix(uYR, uYL, smoothstep(0.0, 1.0, T)), position.z);
    vUv = uv;
    vShade = (0.8 + 0.2 * abs(cos(phi))) * mix(0.84, 1.0, smoothstep(0.0, 0.12, s / uW));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }`;
const leafFS = `
  uniform sampler2D uFront, uBack; uniform vec3 uTint;
  varying vec2 vUv; varying float vShade;
  void main(){
    vec3 col = gl_FrontFacing ? texture2D(uFront, vUv).rgb : texture2D(uBack, vec2(1.0 - vUv.x, vUv.y)).rgb;
    gl_FragColor = vec4(col * vShade * uTint, 1.0);
    #include <colorspace_fragment>
  }`;

function loadImage(src) {
  return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
}
function cover(g, im, x, y, w, h) {
  if (!im) { g.fillStyle = '#d8d0c4'; g.fillRect(x, y, w, h); return; }
  const r = Math.max(w / im.width, h / im.height), sw = w / r, sh = h / r;
  g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h);
}
function wrap(g, text, x, y, maxW, lh, maxLines) {
  const words = text.split(' '); let line = '', n = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (g.measureText(test).width > maxW && line) {
      if (++n === maxLines) { g.fillText(line.replace(/[,.;:]?$/, '…'), x, y); return; }
      g.fillText(line, x, y); y += lh; line = words[i];
    } else line = test;
  }
  if (line) g.fillText(line, x, y);
}
function paper(g) {
  g.fillStyle = '#f3eee6'; g.fillRect(0, 0, CW, CH);
  const img = g.getImageData(0, 0, CW, CH);
  for (let i = 0; i < CW * CH; i++) { const n = (Math.random() - 0.5) * 7; img.data[i * 4] += n; img.data[i * 4 + 1] += n; img.data[i * 4 + 2] += n * 0.9; }
  g.putImageData(img, 0, 0);
}

export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export async function createAlbum({ scene, camera, renderer, mobile, reduce, lang = 'fr', at = [0, 1.2, 0], tilt = 0.42, dataUrl = 'assets/albums/projects.json', strings = DEFAULT_STRINGS }) {
  const ALBUM = strings;
  let LG = lang;
  const loc = (p) => (LG === 'en' && p.en ? { ...p, ...p.en } : p);
  const projects = await fetch(dataUrl).then((r) => r.json());
  const heroOf = (p) => p.hero || p.images[0].src;
  projects.forEach((p) => { p.name = cap(p.name); });
  const N = projects.length;
  await document.fonts?.ready;
  const disposables = [];
  const group = new THREE.Group();
  group.position.set(...at); group.rotation.x = tilt;                   // rests on a tilted book rest
  group.visible = false;
  scene.add(group);

  // ----- page textures (generated on demand, small LRU cache) -----
  const blank = (() => { const c = document.createElement('canvas'); c.width = CW; c.height = CH; paper(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; disposables.push(t); return t; })();
  const cache = new Map(); let tick = 0;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  function pageTexture(kind, j, onReady) {
    const key = `${kind}${j}`;
    let e = cache.get(key);
    if (!e) {
      e = { tex: null, last: 0, waiters: [] }; cache.set(key, e);
      (kind === 'L' ? drawHero(j) : drawInfo(j)).then((canvas) => {
        const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
        e.tex = t; e.waiters.forEach((f) => f(t)); e.waiters = [];
      });
      if (cache.size > 12) {                                   // evict least recently used
        const old = [...cache.entries()].filter(([, v]) => v.tex).sort((a, b) => a[1].last - b[1].last)[0];
        if (old) { old[1].tex.dispose(); cache.delete(old[0]); }
      }
    }
    e.last = ++tick;
    if (e.tex) return e.tex;
    if (onReady) e.waiters.push(onReady);
    return blank;
  }

  async function drawHero(j) {
    const p = projects[j], c = document.createElement('canvas'); c.width = CW; c.height = CH; const g = c.getContext('2d');
    paper(g);
    const im = await loadImage(heroOf(p));
    const ar = im ? im.width / im.height : 1.3;
    let w = 630, h = w / ar; if (h > 700) { h = 700; w = h * ar; }
    const x = (CW - w) / 2, y = 84;
    g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + 4, y + 6, w, h);          // print shadow on paper
    cover(g, im, x, y, w, h);
    g.fillStyle = '#2a201b';                                              // album photo corners
    for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
      g.beginPath(); g.moveTo(cx - sx * 8, cy - sy * 8); g.lineTo(cx + sx * 46, cy - sy * 8); g.lineTo(cx - sx * 8, cy + sy * 46); g.closePath(); g.fill();
    }
    g.fillStyle = '#141414'; g.font = '700 30px Poppins'; g.fillText(p.name, x, y + h + 62);
    const L = loc(p); g.fillStyle = '#5a524d'; g.font = '400 21px Manrope'; g.fillText([L.lieu, (L.statut || '').toLowerCase()].filter(Boolean).join(', '), x, y + h + 96);
    p.heroRect = { u0: x / CW, u1: (x + w) / CW, v0: y / CH, v1: (y + h) / CH };
    return c;
  }

  async function drawInfo(j) {
    const p = projects[j], c = document.createElement('canvas'); c.width = CW; c.height = CH; const g = c.getContext('2d');
    paper(g);
    const L = 64, R = CW - 64;
    const A = ALBUM[LG], P = loc(p);
    g.fillStyle = '#141414'; g.font = '600 20px Poppins'; g.fillText(A.heading, L, 86);
    g.textAlign = 'right'; g.font = '400 20px Poppins'; g.fillText(`${String(j + 1).padStart(2, '0')} / ${N}`, R, 86); g.textAlign = 'left';
    let size = 70; g.font = `700 ${size}px Poppins`;
    while (g.measureText(p.name).width > R - L && size > 40) { size -= 2; g.font = `700 ${size}px Poppins`; }
    g.letterSpacing = '-2px'; g.fillText(p.name, L - 3, 196); g.letterSpacing = '0px';
    const rows = [[A.keys[0], P.lieu], [A.keys[1], P.categorie], [A.keys[2], P.statut], [A.keys[3], P.client]].filter((r) => r[1]);
    g.font = '400 19px Manrope';
    rows.forEach(([k, v], i) => { g.fillStyle = '#8a817a'; g.fillText(k, L, 262 + i * 34); g.fillStyle = '#141414'; g.fillText(v, L + 150, 262 + i * 34); });
    g.strokeStyle = 'rgba(20,20,20,.18)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L, 262 + rows.length * 34 + 4); g.lineTo(R, 262 + rows.length * 34 + 4); g.stroke();
    g.fillStyle = '#3d3734'; g.font = '400 22px Manrope';
    wrap(g, P.text, L, 262 + rows.length * 34 + 52, R - L, 34, 6);
    const thumbs = await Promise.all(p.images.slice(1, 3).map((im) => loadImage(im.thumb)));
    const tw = (R - L - 28) / 2, th = tw * 0.74;
    thumbs.forEach((im, i) => cover(g, im, L + i * (tw + 28), 720, tw, th));
    g.fillStyle = '#141414'; g.font = '600 23px Poppins';
    const label = A.open(p.images.length);
    g.fillText(label, L, 990); g.fillRect(L, 1000, g.measureText(label).width, 2);
    return c;
  }

  // ----- geometry: covers, page blocks, leaves -----
  const coverMat = new THREE.MeshStandardMaterial({ color: '#7d3524', roughness: 0.9 });
  const blockMat = new THREE.MeshStandardMaterial({ color: '#e9e2d6', roughness: 0.95 });
  disposables.push(coverMat, blockMat);
  const coverG = new THREE.BoxGeometry(2 * PW + 0.06, 0.012, PH + 0.04); disposables.push(coverG);
  const coverM = new THREE.Mesh(coverG, coverMat); coverM.position.y = -0.006; coverM.receiveShadow = true; group.add(coverM);
  const blockG = new THREE.BoxGeometry(PW - 0.004, 1, PH - 0.006); blockG.translate(0, 0.5, 0); disposables.push(blockG);
  const blockR = new THREE.Mesh(blockG, blockMat); blockR.position.x = PW / 2;
  const blockL = new THREE.Mesh(blockG, blockMat); blockL.position.x = -PW / 2;
  group.add(blockR, blockL);

  const leafG = new THREE.PlaneGeometry(PW, PH, 48, 1); leafG.rotateX(-PI / 2); leafG.translate(PW / 2, 0, 0);
  disposables.push(leafG);
  const tint = new THREE.Vector3(1.0, 0.95, 0.86);
  function leafMaterial(turn) {
    const m = new THREE.ShaderMaterial({
      uniforms: { uTurn: { value: turn }, uYR: { value: 0 }, uYL: { value: 0 }, uW: { value: PW }, uCurl: { value: 0.95 },
                  uFront: { value: blank }, uBack: { value: blank }, uTint: { value: tint } },
      vertexShader: leafVS, fragmentShader: leafFS, side: THREE.DoubleSide, toneMapped: false,
    });
    disposables.push(m); return m;
  }
  const baseL = new THREE.Mesh(leafG, leafMaterial(1));                 // left page of spread 0
  const baseR = new THREE.Mesh(leafG, leafMaterial(0));                 // right page of the last spread
  group.add(baseL, baseR);
  const leaves = [];
  for (let j = 0; j < N - 1; j++) {                                     // leaf j: front = info(j), back = hero(j+1)
    const m = new THREE.Mesh(leafG, leafMaterial(0)); m.visible = false; m.renderOrder = 1;
    group.add(m); leaves.push(m);
  }
  let based = false;                                                    // pages are generated lazily, when the album first shows
  function initBase() {
    based = true;
    baseL.material.uniforms.uBack.value = pageTexture('L', 0, (t) => { baseL.material.uniforms.uBack.value = t; });
    baseR.material.uniforms.uFront.value = pageTexture('R', N - 1, (t) => { baseR.material.uniforms.uFront.value = t; });
  }

  // pick surfaces (invisible, raycastable)
  const pickMat = new THREE.MeshBasicMaterial({ visible: false }); disposables.push(pickMat);
  const pickG = new THREE.PlaneGeometry(2 * PW, PH); pickG.rotateX(-PI / 2); disposables.push(pickG);
  const pick = new THREE.Mesh(pickG, pickMat); pick.position.y = 0.03; group.add(pick);

  // ----- lifting photo (the settled spread's hero leaves the page) -----
  const cardMat = new THREE.MeshBasicMaterial({ color: '#fff', toneMapped: false }); disposables.push(cardMat);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), cardMat); disposables.push(card.geometry);
  const cardPivot = new THREE.Group(); cardPivot.add(card); card.rotation.x = -PI / 2; group.add(cardPivot);
  const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); disposables.push(t); return t; })();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
  shadow.rotation.x = -PI / 2; group.add(shadow); disposables.push(shadow.geometry, shadow.material);
  const heroTex = new Map();
  const texLoader = new THREE.TextureLoader();
  function heroTexture(j) {
    if (!heroTex.has(j)) heroTex.set(j, new Promise((res) => texLoader.load(heroOf(projects[j]), (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; res(t); }, undefined, () => res(null))));
    return heroTex.get(j);
  }
  let cardIndex = -1, lift = 0, hoverLift = 0;

  // ----- per-frame album update -----
  const state = { T: 0, spread: 0, hover: false };
  function update(T, dt, visible) {
    group.visible = visible;
    if (!visible) return;
    if (!based) initBase();
    if (reduce) T = Math.round(T);
    state.T = T;
    const i = Math.min(N - 1, Math.floor(T + 1e-4)), f = T - i;
    state.spread = Math.min(N - 1, Math.round(T));
    const thick = 0.016, done = T / (N - 1);
    const hR = 0.003 + thick * (1 - done), hL = 0.003 + thick * done;
    blockR.scale.y = hR; blockL.scale.y = hL;
    baseL.material.uniforms.uYL.value = hL + 0.0006; baseR.material.uniforms.uYR.value = hR + 0.0006;
    leaves.forEach((leaf, j) => {
      const turn = clamp01(T - j);
      const show = j >= i - 1 && j <= i + 1;
      leaf.visible = show;
      if (!show) return;
      const u = leaf.material.uniforms;
      u.uTurn.value = turn; u.uYR.value = hR + 0.0012 + (N - j) * 0.00002; u.uYL.value = hL + 0.0012 + j * 0.00002;
      u.uFront.value = pageTexture('R', j, (t) => { u.uFront.value = t; });
      u.uBack.value = pageTexture('L', j + 1, (t) => { u.uBack.value = t; });
    });
    // prefetch neighbours
    if (i + 2 < N) { pageTexture('R', i + 2); pageTexture('L', i + 2); }

    // lifting photo on the settled spread
    const settle = 1 - smooth(0.0, 0.16, Math.min(f, 1 - f));
    const s = state.spread;
    if (s !== cardIndex && projects[s].heroRect) {
      cardIndex = s; cardMat.map = null; cardMat.needsUpdate = true;
      heroTexture(s).then((t) => { if (cardIndex === s && t) { cardMat.map = t; cardMat.needsUpdate = true; } });
    }
    const r = projects[s].heroRect;
    const target = r && cardMat.map ? settle : 0;
    lift = reduce ? target : damp(lift, target, 6, dt);
    hoverLift = damp(hoverLift, state.hover ? 1 : 0, 8, dt);
    cardPivot.visible = shadow.visible = !!r && lift > 0.01;
    if (r) {
      const w = (r.u1 - r.u0) * PW, h = (r.v1 - r.v0) * PH;
      const cx = -PW + ((r.u0 + r.u1) / 2) * PW, cz = -PH / 2 + ((r.v0 + r.v1) / 2) * PH;
      const k = lift * (1 + hoverLift * 0.5);
      card.scale.set(w, h, 1);
      cardPivot.position.set(cx, hL + 0.0025 + k * 0.085, cz + k * 0.02);
      cardPivot.rotation.set(k * 0.42, 0, k * -0.05);
      shadow.position.set(cx + k * 0.02, hL + 0.0016, cz + k * 0.035); shadow.scale.set(w * (1.05 + k * 0.25), h * (1.05 + k * 0.25), 1);
      shadow.material.opacity = 0.55 * Math.min(1, k * 2);
    }
  }
  function hitAlbum(raycaster) {
    if (!group.visible) return false;
    return raycaster.intersectObjects([pick, card], false).length > 0;
  }
  function heroWorldMatrix() { card.updateWorldMatrix(true, false); return card.matrixWorld.clone(); }

  // ----- 3D viewer: the project's photos fly out into an arc -----
  const viewer = { active: false, project: -1, index: 0, cards: [], closing: false, onChange: null };
  const dimMat = new THREE.MeshBasicMaterial({ color: '#0b0f17', transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  const dim = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), dimMat); dim.position.z = -3; dim.renderOrder = 50; dim.visible = false;
  camera.add(dim); disposables.push(dimMat, dim.geometry);
  const vGroup = new THREE.Group(); scene.add(vGroup);
  const tmpM = new THREE.Matrix4(), from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
  const to = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
  const e = new THREE.Euler();

  function open(j, gsap) {
    if (viewer.active) return;
    const p = projects[j];
    viewer.active = true; viewer.closing = false; viewer.project = j; viewer.index = 0;
    dim.visible = true;
    gsap.to(dimMat, { opacity: 0.82, duration: reduce ? 0 : 0.7, ease: 'power2.out' });
    heroWorldMatrix().decompose(from.p, from.q, from.s);
    viewer.from = { p: from.p.clone(), q: from.q.clone(), s: from.s.clone() };
    p.images.forEach((im, k) => {
      const mat = new THREE.MeshBasicMaterial({ color: '#fff', toneMapped: false, transparent: true, depthTest: false });
      const frame = new THREE.MeshBasicMaterial({ color: '#f3eee6', toneMapped: false, transparent: true, depthTest: false });
      const g = new THREE.Group();
      const back = new THREE.Mesh(new THREE.PlaneGeometry(1.035, 1.035 * 1, 1, 1), frame); back.renderOrder = 60;
      const photo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); photo.renderOrder = 61; photo.position.z = 0.001;
      g.add(back, photo); vGroup.add(g);
      const ar = im.w / im.h;
      const c = { k, g, mat, frame, photo, back, ar, fly: 0, x: 0, y: 0, z: 0, ry: 0, sc: 1, op: 1, tex: null };
      const pad = 0.035;
      back.scale.set(1 + pad / ar, 1 + pad, 1);
      texLoader.load(im.thumb, (t) => { t.colorSpace = THREE.SRGBColorSpace; if (!c.tex) { c.tex = t; mat.map = t; mat.needsUpdate = true; } });
      texLoader.load(im.src, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; c.tex?.dispose(); c.tex = t; mat.map = t; mat.needsUpdate = true; });
      viewer.cards.push(c);
      gsap.to(c, { fly: 1, duration: reduce ? 0 : 1.25, delay: reduce ? 0 : 0.12 + k * 0.07, ease: 'power3.inOut' });
    });
    viewer.onChange?.(viewer);
  }
  function close(gsap, done) {
    if (!viewer.active || viewer.closing) return;
    viewer.closing = true;
    const n = viewer.cards.length;
    viewer.cards.forEach((c) => gsap.to(c, { fly: 0, duration: reduce ? 0 : 0.95, delay: reduce ? 0 : Math.abs(c.k - viewer.index) * 0.05, ease: 'power3.inOut' }));
    gsap.to(dimMat, { opacity: 0, duration: reduce ? 0 : 0.8, delay: reduce ? 0 : 0.35 + n * 0.03, ease: 'power2.inOut', onComplete: () => {
      viewer.cards.forEach((c) => { c.tex?.dispose(); c.mat.dispose(); c.frame.dispose(); c.photo.geometry.dispose(); c.back.geometry.dispose(); vGroup.remove(c.g); });
      viewer.cards = []; viewer.active = false; viewer.closing = false; dim.visible = false; viewer.onChange?.(viewer); done?.();
    } });
  }
  function go(k) {
    if (!viewer.active) return;
    viewer.index = Math.max(0, Math.min(viewer.cards.length - 1, k));
    viewer.onChange?.(viewer);
  }
  const vRay = new THREE.Raycaster();
  function pickCard(ndc) {
    if (!viewer.active) return -1;
    vRay.setFromCamera(ndc, camera);
    const hit = vRay.intersectObjects(viewer.cards.map((c) => c.photo), false)[0];
    return hit ? viewer.cards.find((c) => c.photo === hit.object).k : -1;
  }

  function updateViewer(dt, aspect) {
    if (!viewer.cards.length) return;
    const D = 1.3, viewH = 2 * D * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), viewW = viewH * aspect;
    const maxH = viewH * (mobile ? 0.42 : 0.64), maxW = viewW * (mobile ? 0.84 : 0.46);
    const shiftX = mobile ? 0 : viewW * 0.16, shiftY = mobile ? viewH * 0.12 : viewH * 0.03;
    camera.updateMatrixWorld();
    viewer.cards.forEach((c) => {
      const o = c.k - viewer.index, a = Math.abs(o), sg = Math.sign(o);
      let h = maxH, w = h * c.ar; if (w > maxW) { w = maxW; h = w / c.ar; }
      const unit = Math.min(maxW, maxH * 1.4);
      const spread = o < 0 && !mobile ? 0.55 : 1;
      const tx = shiftX + (a === 0 ? 0 : sg * spread * (unit * 0.62 + (a - 1) * unit * 0.3));
      const tz = -D - Math.min(a, 4) * 0.22, ry = -sg * Math.min(a, 1) * 0.55, sc = 1 - Math.min(a, 3) * 0.16;
      const op = a > 3.5 ? 0 : 1 - Math.min(a, 3) * 0.22;
      const l = reduce ? 1e3 : 9;
      c.x = damp(c.x, tx, l, dt); c.z = damp(c.z, tz, l, dt); c.ry = damp(c.ry, ry, l, dt); c.sc = damp(c.sc, sc, l, dt); c.op = damp(c.op, op, l, dt);
      // target in camera space -> world
      to.p.set(c.x, shiftY, c.z).applyMatrix4(camera.matrixWorld);
      to.q.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromEuler(e.set(0, c.ry, 0)));
      to.s.set(w * c.sc, h * c.sc, 1);
      // origin: lying on the album page where the hero photo sits
      const fp = viewer.from;
      const t = c.fly;
      c.g.position.copy(fp.p).lerp(to.p, t);
      c.g.position.y += Math.sin(t * PI) * 0.25;                       // arc out of the album
      c.g.quaternion.copy(fp.q).slerp(to.q, t);
      c.g.scale.copy(fp.s).lerp(to.s, t);
      c.mat.opacity = c.frame.opacity = Math.min(1, 0.2 + t * 1.2) * (t < 0.98 ? 1 : c.op);
      c.g.renderOrder = 100 - a;
      c.back.renderOrder = 160 - a * 2; c.photo.renderOrder = 161 - a * 2;
    });
  }

  function dispose() {
    disposables.forEach((d) => d.dispose && d.dispose());
    cache.forEach((v) => v.tex?.dispose());
    heroTex.forEach((p) => p.then((t) => t?.dispose()));
  }

  function setLang(next) {                                              // redraw every page in the new language
    LG = next;
    cache.forEach((v) => v.tex?.dispose()); cache.clear();
    baseL.material.uniforms.uBack.value = blank; baseR.material.uniforms.uFront.value = blank;
    leaves.forEach((l) => { l.material.uniforms.uFront.value = blank; l.material.uniforms.uBack.value = blank; });
    based = false;
  }

  return { group, projects, state, setLang, update, hitAlbum, viewer, open, close, go, pickCard, updateViewer, dispose };
}
