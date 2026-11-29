// FR / EN dictionary. Every visible string lives here; DOM nodes carry data-i18n / data-i18n-html / data-i18n-alt /
// data-i18n-aria / data-i18n-href (+ data-href-fr / data-href-en). Prefer the client's own official translations.
export const DICT = {
  'boot.note': ['Préparation de l’expérience 3D', 'Preparing the 3D experience'],
  'meta.title': ['Titre du site', 'Site title'],
  'meta.desc': ['Description du site.', 'Site description.'],
  'nav.a': ['projets.', 'projects.'], 'nav.b': ['à propos.', 'about.'], 'nav.c': ['contact.', 'contact.'],
  'nav.home': ['Accueil', 'Home'], 'nav.main': ['principale', 'main'],
  'intro.kicker': ['studio, ville', 'studio, city'],
  'intro.title': ['Un titre fort qui porte l’idée.', 'A strong title that carries the idea.'],
  'intro.lede': ['Une phrase d’introduction issue du contenu réel du client.', 'An introduction sentence from the client’s real content.'],
  'intro.cue': ['Faites défiler pour entrer.', 'Scroll to enter.'],
  'approach.title': ['L’approche.', 'The approach.'],
  'approach.p': ['Le contenu du deuxième temps du récit.', 'The content of the second story beat.'],
  'details.word': ['trois détails, un seul objet.', 'three details, one object.'],
  'details.s0': ['Premier temps du récit.', 'First story beat.'], 'details.t0': ['Matière.', 'Material.'], 'details.p0': ['Texte du premier détail.', 'First detail text.'],
  'details.s1': ['Deuxième temps.', 'Second beat.'], 'details.t1': ['Lumière.', 'Light.'], 'details.p1': ['Texte du deuxième détail.', 'Second detail text.'],
  'details.s2': ['Troisième temps.', 'Third beat.'], 'details.t2': ['Plan.', 'Plan.'], 'details.p2': ['Texte du troisième détail.', 'Third detail text.'],
  'night.title': ['La nuit tombe.', 'Night falls.'], 'night.p': ['Le lieu s’allume.', 'The place lights up.'],
  'end.title': ['Contact.', 'Contact.'], 'end.p': ['Phrase de conclusion et appel à l’action.', 'Closing line and call to action.'], 'end.cta': ['Écrire au studio', 'Write to the studio'],
  'hud.menu': ['Aller à un chapitre', 'Go to a chapter'],
  'ch.intro': ['Introduction', 'Introduction'], 'ch.approach': ['L’approche', 'The approach'], 'ch.details': ['Les détails', 'The details'],
  'ch.detail-a': ['Matière', 'Material'], 'ch.detail-b': ['Lumière', 'Light'], 'ch.detail-c': ['Plan', 'Plan'],
  'ch.night': ['La nuit', 'Night'], 'ch.end': ['Contact', 'Contact'],
};
export const NOTES = {   // clock captions along the day (day value thresholds)
  fr: [[0.5, 'l’après-midi'], [0.75, 'la lumière se réchauffe'], [0.92, 'le soir tombe'], [1.01, 'la nuit']],
  en: [[0.5, 'afternoon'], [0.75, 'the light grows warmer'], [0.92, 'evening falls'], [1.01, 'night']],
};

const saved = (() => { try { return localStorage.getItem('site-lang'); } catch { return null; } })();
const fromUrl = new URLSearchParams(location.search).get('lang');
export let lang = ['fr', 'en'].includes(fromUrl) ? fromUrl : ['fr', 'en'].includes(saved) ? saved : (document.documentElement.lang || 'fr');
export const t = (key) => (DICT[key] ? DICT[key][lang === 'en' ? 1 : 0] : key);

function apply() {
  document.documentElement.lang = lang;
  document.title = t('meta.title');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.desc'));
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });   // trusted local strings only
  document.querySelectorAll('[data-i18n-alt]').forEach((el) => { el.alt = t(el.dataset.i18nAlt); });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.querySelectorAll('[data-i18n-href]').forEach((el) => { el.href = el.dataset[lang === 'en' ? 'hrefEn' : 'hrefFr']; });
  document.querySelectorAll('[data-lang]').forEach((b) => { const on = b.dataset.lang === lang; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); });
}
export function setLang(next) {
  if (next === lang || !['fr', 'en'].includes(next)) return;
  document.dispatchEvent(new CustomEvent('site:beforelang'));            // split headings revert first
  lang = next;
  try { localStorage.setItem('site-lang', lang); } catch { /* private mode */ }
  const u = new URL(location.href); u.searchParams.set('lang', lang); history.replaceState(null, '', u);
  apply();
  document.dispatchEvent(new CustomEvent('site:lang', { detail: lang }));
}
export function initI18n() {
  apply();
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
}
