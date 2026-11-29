import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Procedural toolkit. Everything is generated in code: no downloads, art-directable.
//   const P = createToolkit(renderer, scene);   P.flat('#efebe3', 8, 3) ... P.box(...) ... P.flush();
// Always P.dispose() on teardown.

export function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function createToolkit(renderer, scene) {
  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // ---------- canvas textures ----------
  function canvasTex(w, h, draw, { srgb = true, repeat = [1, 1], clamp = false } = {}) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = aniso;
    return track(t);
  }
  function grain(g, w, h, amt) {
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < w * h; i++) { const n = (Math.random() - 0.5) * amt; img.data[i * 4] += n; img.data[i * 4 + 1] += n * 0.9; img.data[i * 4 + 2] += n * 0.8; }
    g.putImageData(img, 0, 0);
  }
  // one grain texture per (colour, grain, repeat): grain loops are the slowest part of boot, never regenerate them
  const flatCache = new Map();
  function flat(color, amt = 10, rep = 2) {
    const k = `${color}|${amt}|${rep}`;
    if (!flatCache.has(k)) flatCache.set(k, canvasTex(256, 256, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); grain(g, w, h, amt); }, { repeat: [rep, rep] }));
    return flatCache.get(k);
  }
  // soft-patched ground (earth, sand, laterite): base colour + darker/lighter blotches + grain
  function patchedGround(base, tones, repeat = 14, size = 512) {
    return canvasTex(size, size, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 80; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 100, tone = tones[i % tones.length];
        for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
          const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          gr.addColorStop(0, tone + '0.22)'); gr.addColorStop(1, tone + '0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        }
      }
      grain(g, w, h, 16);
    }, { repeat: [repeat, repeat] });
  }

  // ---------- static batching: one draw call per material for everything that never moves ----------
  const batches = new Map(); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1);
  function put(geom, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    m4.compose(v3.set(x, y, z), q.setFromEuler(eu.set(rx, ry, rz)), s3.set(1, 1, 1)); geom.applyMatrix4(m4);
    if (!batches.has(mat)) batches.set(mat, []); batches.get(mat).push(geom);
  }
  // box standing on y (its base at y), like a wall or a table leg
  const box = (w, h, d, mat, x, y, z, ry = 0) => put(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, 0, ry, 0);
  function flush({ noShadow = [] } = {}) {
    const meshes = [];
    for (const [mat, geoms] of batches) {
      const merged = mergeGeometries(geoms, false); geoms.forEach((g) => g.dispose());   // all inputs must be indexed (built-ins are)
      const mesh = new THREE.Mesh(track(merged), mat);
      const shadow = !noShadow.includes(mat) && !mat.transparent;
      mesh.castShadow = shadow; mesh.receiveShadow = shadow; scene.add(mesh); meshes.push(mesh);
    }
    batches.clear(); return meshes;
  }
  // merge a list of [geometry, x, y, z, ry] into one geometry (for one animated or fading group)
  function merge(parts) {
    const gs = parts.map(([g, x, y, z, ry = 0]) => { m4.compose(v3.set(x, y, z), q.setFromEuler(eu.set(0, ry, 0)), s3.set(1, 1, 1)); return g.applyMatrix4(m4); });
    const out = mergeGeometries(gs, false); gs.forEach((g) => g.dispose()); return track(out);
  }

  // ---------- claustra (perforated screen). Keep depth small vs. openings or no light passes at oblique sun ----------
  function claustraGeometry(w, h, cell = 0.44, depth = 0.1) {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, h); shape.lineTo(-w / 2, h); shape.closePath();
    const cols = Math.floor(w / cell), rows = Math.floor(h / cell);
    const x0 = -cols * cell / 2 + cell / 2, y0 = (h - rows * cell) / 2 + cell / 2, r = cell * 0.46;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const cx = x0 + i * cell, cy = y0 + j * cell, hole = new THREE.Path();
      if ((i + j) % 2 === 0) { hole.moveTo(cx, cy - r); hole.lineTo(cx + r, cy); hole.lineTo(cx, cy + r); hole.lineTo(cx - r, cy); }
      else { hole.moveTo(cx - r * 0.8, cy - r * 0.8); hole.lineTo(cx + r * 0.8, cy - r * 0.8); hole.lineTo(cx, cy + r * 0.1); }
      hole.closePath(); shape.holes.push(hole);
    }
    return track(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 }));
  }

  // ---------- palms (instanced trunks + alpha-tested fronds that droop outward) ----------
  function palms(spots, { y = 0 } = {}) {
    const frondTex = canvasTex(128, 512, (g) => {
      g.strokeStyle = '#4c6a38'; g.lineCap = 'round'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 512); g.lineTo(64, 0); g.stroke();
      for (let yy = 500; yy > 10; yy -= 9) { const len = 58 * Math.sin((yy / 512) * Math.PI) + 6; g.lineWidth = 4; g.strokeStyle = yy % 2 ? '#3f5e30' : '#557a3e';
        g.beginPath(); g.moveTo(64, yy); g.lineTo(64 - len, yy - 26); g.stroke(); g.beginPath(); g.moveTo(64, yy); g.lineTo(64 + len, yy - 26); g.stroke(); }
    }, { clamp: true });
    const frondMat = track(new THREE.MeshStandardMaterial({ map: frondTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }));
    const frondG = track(new THREE.PlaneGeometry(1.1, 3.4, 1, 10)); frondG.translate(0, 1.7, 0);
    { const pos = frondG.attributes.position; for (let i = 0; i < pos.count; i++) { const yy = pos.getY(i); pos.setZ(i, 0.13 * yy * yy); } frondG.computeVertexNormals(); }
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.15, 2.5, 0.05), new THREE.Vector3(0.5, 5, 0.2), new THREE.Vector3(0.9, 7, 0.35)]);
    const trunkG = track(new THREE.TubeGeometry(curve, 14, 0.17, 7, false));
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: '#6e5f50', roughness: 1 }));
    const trunks = new THREE.InstancedMesh(trunkG, trunkMat, spots.length), fronds = new THREE.InstancedMesh(frondG, frondMat, spots.length * 12);
    trunks.castShadow = fronds.castShadow = true;
    const F = new THREE.Matrix4(), top = new THREE.Vector3();
    spots.forEach(([x, z], i) => {
      const s = 0.85 + ((i * 37) % 10) / 22, ry = i * 2.1;
      m4.compose(v3.set(x, y, z), q.setFromEuler(eu.set(0, ry, 0)), s3.set(s, s, s)); trunks.setMatrixAt(i, m4);
      top.copy(curve.getPoint(1)).applyMatrix4(m4);
      for (let k = 0; k < 12; k++) { const tilt = 0.55 + ((k * 7 + i) % 5) * 0.16;
        F.compose(top, q.setFromEuler(eu.set(tilt, ry + k * (Math.PI / 6), 0, 'YXZ')), s3.set(s, s, s)); fronds.setMatrixAt(i * 12 + k, F); }
    });
    scene.add(trunks, fronds); disposables.push(trunks, fronds);
    return { trunks, fronds };
  }

  // ---------- additive glow pool on the ground (street lamps, uplights) ----------
  function glowPoolMaterial(color = '255,205,140') {
    const tex = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, `rgba(${color},1)`); gr.addColorStop(1, `rgba(${color},0)`); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }, { clamp: true });
    return track(new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  }

  function dispose() { disposables.forEach((d) => d.dispose && d.dispose()); flatCache.clear(); }
  return { track, canvasTex, grain, flat, patchedGround, put, box, flush, merge, claustraGeometry, palms, glowPoolMaterial, dispose, aniso };
}
