import * as THREE from 'three';

// White "architectural model" figures (faceless, matte) with simple joint animation.
// Reads as an architect's scale-model convention and avoids the uncanny valley of realistic people.
//   const people = createFigures(scene, { color: '#efeee9' });
//   people.add(x, z, ry, 'sit-type' | 'sit-think' | 'stand-point' | 'stand-draw' | 'stand-talk', phase);
//   people.update(timeSeconds);           // each frame
// Figures face -z by default. Only torso and head cast shadows (limbs would double the shadow draw calls).
export function createFigures(scene, { color = '#efeee9' } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.72 });
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
  const G = { torso: cap(0.155, 0.32), upper: cap(0.047, 0.24), fore: cap(0.042, 0.22), thigh: cap(0.065, 0.34), shin: cap(0.055, 0.34),
    head: new THREE.SphereGeometry(0.105, 16, 12), foot: new THREE.BoxGeometry(0.09, 0.06, 0.22) };
  const people = [];
  function limb(parent, geom, len, x, y, z) {
    const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j);
    const m = new THREE.Mesh(geom, mat); m.position.y = -len / 2; j.add(m);
    const end = new THREE.Group(); end.position.y = -len; j.add(end); return { j, end };
  }
  function add(x, z, ry, pose, phase = 0) {
    const root = new THREE.Group(); root.position.set(x, 0, z); root.rotation.y = ry; scene.add(root);
    const seated = pose.startsWith('sit'), hipY = seated ? 0.5 : 0.94;
    const legs = [-0.1, 0.1].map((dx) => { const hip = limb(root, G.thigh, 0.44, dx, hipY, 0); const knee = limb(hip.end, G.shin, 0.44, 0, 0, 0);
      const f = new THREE.Mesh(G.foot, mat); f.position.set(0, -0.03, -0.06); knee.end.add(f); return { hip, knee }; });
    // rotation.x > 0 swings a hanging limb forward (-z); the knee then bends it back down
    if (seated) legs.forEach((l) => { l.hip.j.rotation.x = Math.PI / 2; l.knee.j.rotation.x = -Math.PI / 2; });
    const spine = new THREE.Group(); spine.position.y = hipY; root.add(spine);
    const torso = new THREE.Mesh(G.torso, mat); torso.position.y = 0.3; torso.castShadow = true; spine.add(torso);
    const neck = new THREE.Group(); neck.position.y = 0.63; spine.add(neck);
    const head = new THREE.Mesh(G.head, mat); head.position.y = 0.06; head.castShadow = true; neck.add(head);
    const arms = [-0.21, 0.21].map((dx) => { const sh = limb(spine, G.upper, 0.3, dx, 0.52, 0); const el = limb(sh.end, G.fore, 0.27, 0, 0, 0); return { sh, el }; });
    const set = (a, sh, el) => { a.sh.j.rotation.x = sh; a.el.j.rotation.x = el; };
    if (pose === 'sit-type') { spine.rotation.x = -0.18; arms.forEach((a) => set(a, 0.55, 1.15)); }
    if (pose === 'sit-think') { spine.rotation.x = -0.08; set(arms[0], 0.5, 1.3); set(arms[1], 0.9, 2.2); neck.rotation.x = 0.1; }
    if (pose === 'stand-point') { set(arms[1], 1.25, 0.15); spine.rotation.x = -0.12; }
    if (pose === 'stand-draw') { spine.rotation.x = -0.42; set(arms[1], 0.9, 0.5); set(arms[0], 0.6, 0.4); }
    if (pose === 'stand-talk') { set(arms[0], 0.3, 1.4); neck.rotation.y = 0.4; }
    const P = { root, spine, neck, arms, pose, phase,
      base: { neckY: neck.rotation.y, neckX: neck.rotation.x, spine: spine.rotation.x, sh: arms.map((a) => a.sh.j.rotation.x), el: arms.map((a) => a.el.j.rotation.x) } };
    people.push(P); return P;
  }
  function update(time) {
    for (const P of people) {
      const t = time + P.phase, b = P.base;
      P.neck.rotation.y = b.neckY + Math.sin(t * 0.35) * 0.25; P.neck.rotation.x = b.neckX + Math.sin(t * 0.5) * 0.05;
      P.spine.rotation.x = b.spine + Math.sin(t * 0.9) * 0.012;
      if (P.pose === 'sit-type') P.arms.forEach((a, k) => { a.el.j.rotation.x = b.el[k] + Math.sin(t * 9 + k * 2) * 0.05; });
      if (P.pose === 'stand-draw') { P.arms[1].sh.j.rotation.x = b.sh[1] + Math.sin(t * 1.6) * 0.12; P.arms[1].el.j.rotation.x = b.el[1] + Math.cos(t * 1.6) * 0.1; }
      if (P.pose === 'stand-point') P.arms[1].sh.j.rotation.x = b.sh[1] + Math.sin(t * 0.7) * 0.08;
      if (P.pose === 'stand-talk') P.arms[0].el.j.rotation.x = b.el[0] + Math.sin(t * 1.3) * 0.15;
    }
  }
  function dispose() { mat.dispose(); Object.values(G).forEach((g) => g.dispose()); people.forEach((P) => scene.remove(P.root)); }
  return { add, update, dispose, people };
}
