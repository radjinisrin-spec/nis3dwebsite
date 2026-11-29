import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { SplitText } from 'gsap/SplitText.js';
import Lenis from 'lenis';
import { CHAPTERS } from './chapters.js';
import { createWorld } from './world.js';
import { t, lang, NOTES } from './i18n.js';

gsap.registerPlugin(ScrollTrigger, SplitText);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px)').matches;
const params = new URLSearchParams(location.search);

// ---------- renderer ----------
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;                                  // refreshed every other frame, or when the sun moves
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const world = await createWorld(renderer, { mobile, reduce, lang });
const { scene, camera } = world;
// warm-up: compile every material (also objects hidden until later chapters) and upload still textures now,
// so their first appearance never stalls the scroll
{ const hidden = []; scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  try { await renderer.compileAsync(scene, camera); } catch { /* optimisation only */ }
  hidden.forEach((o) => { o.visible = false; });
  scene.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    ms.forEach((m) => { if (m.map && m.map.image && !m.map.isVideoTexture) renderer.initTexture(m.map); }); }); }
function resize() { renderer.setSize(innerWidth, innerHeight, false); world.setSize(innerWidth, innerHeight); }
addEventListener('resize', resize); resize();

// ---------- scroll conductor: section anchors → fractional chapter progress ----------
const sections = CHAPTERS.map((c) => document.querySelector(`[data-ch="${c.section || c.id}"]`));
let anchors = [];
function measure() {
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  anchors = sections.map((el, i) => {
    if (i === 0) return 0;
    if (i === sections.length - 1) return max;
    return Math.min(max, Math.max(0, el.offsetTop + el.offsetHeight * (CHAPTERS[i].at ?? 0.5) - innerHeight * 0.5));
  });
  for (let i = 1; i < anchors.length; i++) anchors[i] = Math.max(anchors[i], anchors[i - 1] + 1);
}
function progressAt(y) {
  if (y <= anchors[0]) return 0;
  for (let i = 0; i < anchors.length - 1; i++) if (y <= anchors[i + 1]) return i + (y - anchors[i]) / Math.max(1, anchors[i + 1] - anchors[i]);
  return anchors.length - 1;
}
measure();
new ResizeObserver(() => { measure(); ScrollTrigger.refresh(); }).observe(document.body);
document.fonts?.ready.then(() => { measure(); ScrollTrigger.refresh(); });

// ---------- Lenis on the GSAP ticker: ONE loop (Lenis → scroll readers → render) ----------
const lenis = reduce ? null : new Lenis({ autoRaf: false, lerp: 0.09, wheelMultiplier: 1.15, touchMultiplier: 1.3 });
lenis?.on('scroll', ScrollTrigger.update);
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const el = document.querySelector(a.getAttribute('href')); if (!el) return;
  e.preventDefault(); if (lenis) lenis.scrollTo(el, { duration: 2.2 }); else el.scrollIntoView();
}));
if (params.has('p')) {                                                 // QA: deterministic jump, ?p=3.4
  const p = parseFloat(params.get('p')), i = Math.floor(p), f = p - i;
  const y = anchors[i] + (anchors[Math.min(anchors.length - 1, i + 1)] - anchors[i]) * f;
  scrollTo(0, y); lenis?.scrollTo(y, { immediate: true });
}

// ---------- DOM motion: split headings (rebuilt on language change), card reveals and fades ----------
let splits = [];
function splitAll() {
  if (reduce) return;
  splits = [...document.querySelectorAll('.split')].map((el) => SplitText.create(el, {
    type: 'lines', mask: 'lines', linesClass: 'line', autoSplit: true,
    onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 1.15, ease: 'power4.out', stagger: 0.09,
      scrollTrigger: { trigger: el.closest('.ch'), start: 'top 62%', end: 'bottom 30%', toggleActions: 'play reverse play reverse' } }),
  }));
}
document.addEventListener('site:beforelang', () => { splits.forEach((s) => s.revert()); splits = []; });
if (!reduce) {
  splitAll();
  document.querySelectorAll('.card').forEach((card) => {
    gsap.fromTo(card, { autoAlpha: 1 }, { autoAlpha: 0, ease: 'none', immediateRender: false,      // fade out before the next card arrives
      scrollTrigger: { trigger: card.closest('.ch'), start: 'bottom 78%', end: 'bottom 48%', scrub: true } });
    gsap.from(card.querySelectorAll(':scope > :not(.split)'), { y: 24, autoAlpha: 0, duration: 0.9, ease: 'power3.out', stagger: 0.06, delay: 0.15,
      scrollTrigger: { trigger: card.closest('.ch'), start: 'top 58%', end: 'bottom 30%', toggleActions: 'play reverse play reverse' } });
  });
}

// ---------- HUD: chapter label, progress rail, clock, story steps ----------
const hud = { clock: document.querySelector('.hud-clock'), time: document.getElementById('clock'), note: document.getElementById('clock-note'),
  index: document.getElementById('hud-index'), label: document.getElementById('hud-label'), bar: document.getElementById('hud-bar') };
const steps = [...document.querySelectorAll('.pr')], stepDots = [...document.querySelectorAll('.pr-steps li')];
const storyFirst = CHAPTERS.findIndex((c) => c.section === 'details');
let curLang = lang, lastChapter = -1, lastMinute = -1, lastStep = -1;
function updateHud(p) {
  const c = Math.min(CHAPTERS.length - 1, Math.round(p));
  if (c !== lastChapter) { lastChapter = c; hud.index.textContent = String(c + 1).padStart(2, '0'); hud.label.textContent = t('ch.' + CHAPTERS[c].id); }
  hud.bar.style.width = `${(p / (CHAPTERS.length - 1)) * 100}%`;
  const showClock = p > 0.35 && p < CHAPTERS.length - 1.3;
  hud.clock.classList.toggle('on', showClock);
  if (showClock) {
    const min = Math.round((12.6 + world.state.day * 6.6) * 60);
    if (min !== lastMinute) { lastMinute = min; const n = NOTES[curLang];
      hud.time.textContent = `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
      hud.note.textContent = world.state.night > 0.5 ? n.at(-1)[1] : n.find(([l]) => world.state.day < l)[1]; }
  }
  if (steps.length && storyFirst >= 0) {
    const k = Math.max(0, Math.min(steps.length - 1, Math.round(p) - storyFirst));
    if (k !== lastStep) { lastStep = k; steps.forEach((e, i) => e.classList.toggle('on', i === k)); stepDots.forEach((e, i) => e.classList.toggle('on', i === k)); }
  }
  document.body.dataset.theme = world.state.night > 0.5 ? 'night' : 'day';
}

// ---------- chapter menu (generated from the ledger): jump anywhere ----------
const menuBtn = document.getElementById('hud-btn'), menu = document.getElementById('chap-menu');
CHAPTERS.forEach((c, i) => {
  if (c.menu === false) {                                              // shared sections appear once, at their first beat
    if (!c.section || CHAPTERS.findIndex((d) => d.section === c.section) !== i) return;
  }
  const li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button'; b.dataset.go = i; b.dataset.i18n = 'ch.' + (c.menu === false ? c.section : c.id); b.textContent = t(b.dataset.i18n);
  li.append(b); menu.append(li);
});
function setMenu(open) {
  menu.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open));
  if (open) { const cur = Math.round(smooth);
    menu.querySelectorAll('[data-go]').forEach((b) => b.setAttribute('aria-current', String(+b.dataset.go === cur)));
    (menu.querySelector('[aria-current="true"]') || menu.querySelector('button'))?.focus({ preventScroll: true }); }
}
menuBtn.addEventListener('click', (e) => { e.stopPropagation(); setMenu(menu.hidden); });
menu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  const i = +b.dataset.go; setMenu(false);
  if (lenis) lenis.scrollTo(anchors[i], { duration: Math.min(4, 1.4 + Math.abs(i - smooth) * 0.22), easing: (x) => 1 - Math.pow(1 - x, 3) }); else scrollTo(0, anchors[i]);
  menuBtn.focus({ preventScroll: true });
});
addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('.hud')) setMenu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); } });

document.addEventListener('site:lang', (e) => { curLang = e.detail; splitAll(); lastChapter = -1; lastMinute = -1; world.setLang?.(curLang); ScrollTrigger.refresh(); });

// ---------- pointer parallax ----------
addEventListener('pointermove', (e) => { world.look.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5); }, { passive: true });

// ---------- frame loop ----------
let smooth = progressAt(scrollY), last = performance.now(), frameNo = 0, shadowP = -1;
world.snap(smooth);                                                    // start where the visitor is, no catch-up from chapter 1
function frame() {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (lenis) lenis.raf(now);
  const exact = progressAt(lenis ? lenis.scroll : scrollY);
  smooth = reduce ? Math.round(exact * 4) / 4 : smooth + (exact - smooth) * (1 - Math.exp(-9 * dt));
  world.update(smooth, dt, now / 1000);
  if ((++frameNo & 1) === 0 || Math.abs(smooth - shadowP) > 0.002) { renderer.shadowMap.needsUpdate = true; shadowP = smooth; }
  updateHud(smooth);
  renderer.render(scene, camera);
}
gsap.ticker.add(frame);
gsap.ticker.lagSmoothing(0);
let readyFrames = 0;                                                   // cross-fade from the poster once frames flow
gsap.ticker.add(function reveal() { if (++readyFrames > 8) { document.body.classList.add('ready'); document.documentElement.classList.remove('booting'); lenis?.resize(); gsap.ticker.remove(reveal); } });

canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gsap.ticker.remove(frame); document.body.classList.add('static'); });
addEventListener('pagehide', () => { gsap.ticker.remove(frame); lenis?.destroy(); world.dispose(); renderer.dispose(); });
window.__app = { world, renderer, progress: () => smooth, lenis, anchors: () => anchors };   // QA hook
