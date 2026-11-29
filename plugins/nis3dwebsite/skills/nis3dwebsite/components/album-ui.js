// DOM + input layer for components/album.js (viewer dialog, hover, click, keys, wheel, swipe, HUD line).
// Usage in app.js, after the world exposes `album` and `pickAlbum(ndc)`:
//   import { initAlbumUI } from './components/album-ui.js';
//   const albumUI = initAlbumUI({ album: world.album, pickAlbum: world.pickAlbum, gsap, lenis, t, mobile,
//                                 isFocused: () => world.state.albumFocus > 0.5, getLang: () => curLang });
//   in the frame loop:  albumUI.frame();   on language change: albumUI.setLang(lang)
//   while albumUI.active() is true, freeze the scroll progress (do not update `smooth`).
// Required markup (ids), see references/build-guide.md: #viewer, #v-count, #v-name, #v-meta, #v-text, #v-url,
// #v-prev, #v-next, #v-close; optional .album-hud with #alb-index, #alb-name, .alb-hint; buttons [data-open="j"].
import * as THREE from 'three';

export function initAlbumUI({ album, pickAlbum, gsap, lenis, t, mobile, isFocused, getLang }) {
  const $ = (id) => document.getElementById(id);
  const vEl = $('viewer');
  const v = { count: $('v-count'), name: $('v-name'), meta: $('v-meta'), text: $('v-text'), url: $('v-url'), prev: $('v-prev'), next: $('v-next'), close: $('v-close') };
  const hudLine = { box: document.querySelector('.album-hud'), index: $('alb-index'), name: $('alb-name'), hint: document.querySelector('.alb-hint') };
  let opener = null, lastSpread = -1, hovered = false, downX = null, downT = 0, wheelAcc = 0, wheelLock = 0;
  const ndc = new THREE.Vector2();
  const loc = (p) => (getLang() === 'en' && p.en ? { ...p, ...p.en } : p);

  function fill(p) { const L = loc(p); v.meta.textContent = [L.lieu, L.categorie, L.statut].filter(Boolean).join(', '); v.text.textContent = L.text || ''; v.url.href = L.url || '#'; }
  album.viewer.onChange = (vw) => {
    if (!vw.active) return;
    const p = album.projects[vw.project];
    v.count.textContent = `${vw.index + 1} / ${p.images.length}`;
    v.prev.disabled = vw.index === 0; v.next.disabled = vw.index === p.images.length - 1;
  };
  function open(j, from) {
    if (album.viewer.active) return;
    opener = from || document.activeElement;
    const p = album.projects[j]; v.name.textContent = p.name; fill(p);
    lenis?.stop(); document.body.classList.add('viewing'); vEl.hidden = false;
    requestAnimationFrame(() => vEl.classList.add('in'));
    album.open(j, gsap);
    setTimeout(() => v.next.focus({ preventScroll: true }), 50);
  }
  function close() {
    if (!album.viewer.active) return;
    vEl.classList.remove('in');
    album.close(gsap, () => { vEl.hidden = true; document.body.classList.remove('viewing'); lenis?.start(); opener?.focus?.({ preventScroll: true }); });
  }
  v.prev.addEventListener('click', () => album.go(album.viewer.index - 1));
  v.next.addEventListener('click', () => album.go(album.viewer.index + 1));
  v.close.addEventListener('click', close);
  addEventListener('keydown', (e) => {
    if (!album.viewer.active) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') album.go(album.viewer.index + 1);
    else if (e.key === 'ArrowLeft') album.go(album.viewer.index - 1);
    else if (e.key === 'Tab') {                                         // focus trap
      const f = [...vEl.querySelectorAll('button:not(:disabled), a[href]')]; if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    }
  });
  addEventListener('wheel', (e) => {
    if (!album.viewer.active) return;
    e.preventDefault(); if (performance.now() < wheelLock) return;
    wheelAcc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(wheelAcc) > 60) { album.go(album.viewer.index + Math.sign(wheelAcc)); wheelAcc = 0; wheelLock = performance.now() + 380; }
  }, { passive: false });
  document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
    if (document.body.classList.contains('static')) { window.open(loc(album.projects[+b.dataset.open]).url, '_blank', 'noopener'); return; }
    open(+b.dataset.open, b);
  }));
  // sections overlay the canvas: listen on window, ignore links and buttons
  addEventListener('pointermove', (e) => { ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); }, { passive: true });
  addEventListener('pointerdown', (e) => { if (e.target.closest('a, button')) { downX = null; return; } downX = e.clientX; downT = performance.now(); });
  addEventListener('pointerup', (e) => {
    if (downX === null) return;
    const dx = e.clientX - downX; downX = null;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (album.viewer.active) { if (Math.abs(dx) > 40) { album.go(album.viewer.index - Math.sign(dx)); return; } const k = album.pickCard(ndc); if (k >= 0 && k !== album.viewer.index) album.go(k); return; }
    if (Math.abs(dx) < 8 && performance.now() - downT < 500 && isFocused() && pickAlbum(ndc)) open(album.state.spread, null);
  });
  function setHint() { if (hudLine.hint) hudLine.hint.textContent = t(mobile ? 'album.hintTouch' : 'album.hint'); }
  setHint();
  function frame() {
    const focus = isFocused();
    document.body.classList.toggle('album-focus', focus);
    hudLine.box?.classList.toggle('on', focus && !album.viewer.active);
    const s = album.state.spread;
    if (s !== lastSpread && hudLine.index) { lastSpread = s; hudLine.index.textContent = `${String(s + 1).padStart(2, '0')} / ${album.projects.length}`; hudLine.name.textContent = album.projects[s].name; }
    const h = focus && !album.viewer.active && !mobile ? pickAlbum(ndc) : false;
    if (h !== hovered) { hovered = h; document.body.classList.toggle('hovering', h); }
    album.state.hover = h;
  }
  function setLang(lang) { album.setLang(lang); setHint(); lastSpread = -1; if (album.viewer.active) fill(album.projects[album.viewer.project]); }
  return { frame, setLang, open, close, active: () => album.viewer.active };
}
