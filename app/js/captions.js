/* Cadence — kinetic caption engine (v2).
   Not one centred line: each phrase gets a COMPOSITION, like a motion designer would place it —
     line     : classic centred lines (karaoke, minimal, banner…)
     stack    : small words above/below a huge keyword
     stair    : small words hooked to the keyword's left / right edges ("If the / PROSPECTS / meet you")
     corner   : big block anchored top-left or top-right
     shoulder : small elegant block beside the face
     behind   : giant word BEHIND the speaker (person cut-out drawn on top)
     number   : huge counting number with the words stacked next to it
   Typography = two roles (small words / keyword) with family, case, weight, colour and effect,
   so serif/sans, caps/lowercase, glow, gradient, outline, block… can be mixed freely. */
import { W, H, onFormat, clamp, lerp, P, eOut, eIn, eInOut, eExpo, eBack, measure, text, rr, withT, cleanWord, realWeight, lum, onColor, mixHex, rgba, rng, hash, fitSize } from './core.js';

export const keyCol = b => (lum(b.accent) > .8 ? b.primary : b.accent);
const FAM = { font: b => b.font, display: b => b.display, serif: b => b.serif, caps: b => b.caps };

/* ---------------------------------------------------------------- presets */
export const PRESETS = {
  neon: {
    label: 'Néon empilé', hint: 'Petits mots en escalier + mot-clé lumineux',
    small: { fam: 'font', w: 600, it: false, case: 'as', size: 46 }, key: { fam: 'display', w: 900, it: false, case: 'as', size: 170, color: 'accent', fx: 'glow' },
    line: { size: 68, w: 700, keyScale: 1.35 }, comps: { stair: 4, stack: 2, behind: 2, number: 3, line: 1 }, ghost: false, density: [26, 5],
  },
  createur: {
    label: 'Créateur', hint: 'Italique géant, lueur, chiffres qui comptent',
    small: { fam: 'font', w: 400, it: false, case: 'as', size: 50 }, key: { fam: 'caps', w: 900, it: true, case: 'upper', size: 160, color: 'accent', fx: 'neon' },
    line: { size: 72, w: 600, keyScale: 1.4 }, comps: { stack: 4, number: 4, line: 2, behind: 1 }, ghost: false, density: [26, 5],
  },
  editorial: {
    label: 'Éditorial', hint: 'Placements variés, mots géants derrière toi',
    small: { fam: 'font', w: 500, it: false, case: 'as', size: 38 }, key: { fam: 'display', w: 800, it: false, case: 'as', size: 190, color: 'white', fx: 'none' },
    line: { size: 62, w: 600, keyScale: 1.25 }, comps: { corner: 3, behind: 4, shoulder: 2, number: 3, stack: 2 }, ghost: false, giant: 'fade', density: [26, 5],
  },
  serif: {
    label: 'Serif luxe', hint: 'Majuscules espacées + serif italique',
    small: { fam: 'font', w: 600, it: false, case: 'upper', size: 30, ls: .16 }, key: { fam: 'serif', w: 400, it: true, case: 'as', size: 156, color: 'white', fx: 'none' },
    line: { size: 60, w: 600, keyScale: 1.5 }, comps: { stack: 4, corner: 2, shoulder: 2, behind: 1 }, ghost: false, density: [24, 5],
  },
  impact: {
    label: 'Impact', hint: 'Condensé italique, mot-clé en couleur',
    small: { fam: 'caps', w: 900, it: true, case: 'upper', size: 64, ls: 0 }, key: { fam: 'caps', w: 900, it: true, case: 'upper', size: 150, ls: 0, color: 'accent', fx: 'none' },
    line: { size: 92, w: 900, keyScale: 1.3, activeScale: 1.05 }, comps: { line: 5, stack: 2 }, ghost: false, density: [16, 3],
  },
  highlight: {
    label: 'Surligneur', hint: 'Mot-clé dans un bloc couleur',
    small: { fam: 'display', w: 800, it: false, case: 'as', size: 56 }, key: { fam: 'display', w: 900, it: false, case: 'as', size: 130, color: 'white', fx: 'box' },
    line: { size: 74, w: 800, keyScale: 1.05 }, comps: { line: 4, stack: 2 }, ghost: false, density: [18, 3],
  },
  minimal: {
    label: 'Minimal', hint: 'Propre, les mots s’allument',
    small: { fam: 'font', w: 500, it: false, case: 'as', size: 58 }, key: { fam: 'font', w: 700, it: false, case: 'as', size: 58, color: 'white', fx: 'none' },
    line: { size: 58, w: 500, keyScale: 1 }, comps: { line: 1 }, ghost: true, density: [28, 5],
  },
  karaoke: {
    label: 'Karaoké', hint: 'Le mot prononcé s’allume',
    small: { fam: 'display', w: 900, it: false, case: 'upper', size: 76 }, key: { fam: 'display', w: 900, it: false, case: 'upper', size: 76, color: 'white', fx: 'none' },
    line: { size: 76, w: 900, keyScale: 1, stroke: 13, active: true, activeScale: 1.1 }, comps: { line: 1 }, ghost: true, density: [16, 3],
  },
  banner: {
    label: 'Bandeau', hint: 'Blocs pleins, idéal en écran partagé',
    small: { fam: 'display', w: 800, it: false, case: 'upper', size: 54 }, key: { fam: 'display', w: 900, it: false, case: 'upper', size: 54, color: 'primary', fx: 'none' },
    line: { size: 54, w: 800, keyScale: 1, lineBox: true }, comps: { line: 1 }, ghost: false, density: [24, 4],
  },
};
Object.assign(PRESETS, {
  lime: {
    label: 'Lime glow', hint: 'Vert lime lumineux, mots en escalier',
    small: { fam: 'font', w: 700, it: false, case: 'as', size: 44 }, key: { fam: 'display', w: 900, it: false, case: 'as', size: 170, color: '#C8FF3D', fx: 'glow' },
    line: { size: 70, w: 800, keyScale: 1.3 }, comps: { stair: 4, stack: 2, behind: 2, line: 1 }, ghost: false, density: [26, 5],
  },
  violet: {
    label: 'Violet néon', hint: 'Majuscules italiques violettes qui brillent',
    small: { fam: 'font', w: 400, it: false, case: 'as', size: 50 }, key: { fam: 'caps', w: 900, it: true, case: 'upper', size: 160, color: '#B26BFF', fx: 'neon' },
    line: { size: 70, w: 500, keyScale: 1.4 }, comps: { stack: 4, number: 4, line: 2 }, ghost: false, density: [26, 5],
  },
  podcast: {
    label: 'Podcast', hint: 'Petite ligne italique + titre condensé orange',
    small: { fam: 'caps', w: 700, it: true, case: 'upper', size: 46, ls: .02 }, key: { fam: 'caps', w: 900, it: true, case: 'upper', size: 140, ls: 0, color: '#FF8A1F', fx: 'none' },
    line: { size: 76, w: 800, keyScale: 1.3 }, comps: { stack: 4, line: 2, number: 2 }, ghost: false, density: [24, 5],
  },
  hormozi: {
    label: 'Hormozi', hint: 'Gros caractères, contour noir, mot actif en couleur',
    small: { fam: 'caps', w: 900, it: true, case: 'upper', size: 70, ls: 0 }, key: { fam: 'caps', w: 900, it: true, case: 'upper', size: 120, ls: 0, color: 'accent', fx: 'none' },
    line: { size: 88, w: 900, keyScale: 1.2, stroke: 11, active: true, activeScale: 1.08 }, comps: { line: 1 }, ghost: false, density: [16, 3],
  },
  mixserif: {
    label: 'Serif doré', hint: 'Grand serif italique doré + sans gras',
    small: { fam: 'display', w: 800, it: false, case: 'as', size: 52 }, key: { fam: 'serif', w: 400, it: true, case: 'as', size: 170, color: '#F1C76B', fx: 'gradient' },
    line: { size: 66, w: 800, keyScale: 1.5 }, comps: { stack: 4, corner: 2, number: 3, shoulder: 1 }, ghost: false, density: [24, 5],
  },
  softline: {
    label: 'Doux souligné', hint: 'Texte propre, mot-clé lavande souligné',
    small: { fam: 'font', w: 500, it: false, case: 'as', size: 56 }, key: { fam: 'display', w: 800, it: false, case: 'as', size: 64, color: '#B9A2FF', fx: 'underline' },
    line: { size: 56, w: 500, keyScale: 1.12 }, comps: { line: 1 }, ghost: true, density: [26, 5],
  },
  redbox: {
    label: 'Bloc rouge', hint: 'Mot-clé serif sur bloc rouge',
    small: { fam: 'font', w: 700, it: false, case: 'as', size: 56 }, key: { fam: 'serif', w: 400, it: true, case: 'as', size: 110, color: 'white', fx: 'box', box: '#E3262E' },
    line: { size: 62, w: 700, keyScale: 1.25 }, comps: { line: 3, stack: 2 }, ghost: false, density: [20, 4],
  },
  bluebox: {
    label: 'Bloc bleu', hint: 'Mot-clé blanc sur bloc bleu électrique',
    small: { fam: 'display', w: 800, it: false, case: 'as', size: 56 }, key: { fam: 'display', w: 900, it: false, case: 'as', size: 110, color: 'white', fx: 'box', box: '#2433FF' },
    line: { size: 76, w: 800, keyScale: 1.05 }, comps: { line: 4, stack: 1 }, ghost: false, density: [18, 3],
  },
  smallcenter: {
    label: 'Discret', hint: 'Petit texte centré, élégant',
    small: { fam: 'font', w: 600, it: false, case: 'as', size: 44 }, key: { fam: 'font', w: 800, it: false, case: 'as', size: 44, color: 'white', fx: 'none' },
    line: { size: 44, w: 600, keyScale: 1 }, comps: { line: 1 }, ghost: false, density: [30, 6],
  },
});
/* "Tendance" pack: one-click looks in the spirit of the popular caption plugins (own designs, real Google fonts) */
const R_ = (family, w, it, kase, size, extra = {}) => ({ fam: 'display', family, w, it, case: kase, size, ...extra });
Object.assign(PRESETS, {
  akira: { label: 'Akira bleu', hint: 'Titre large et carré, mot-clé bleu électrique',
    small: R_('Inter', 800, false, 'upper', 44, { ls: .04 }), key: R_('Unbounded', 900, false, 'upper', 128, { color: '#3D7BFF', fx: 'neon' }),
    line: { size: 70, w: 900, keyScale: 1.2 }, comps: { stack: 5, line: 1 }, ghost: false, density: [20, 4] },
  redscript: { label: 'Script rouge', hint: 'Condensé blanc + mot-clé manuscrit rouge',
    small: R_('Anton', 400, false, 'upper', 62), key: R_('Permanent Marker', 400, false, 'as', 132, { color: '#FF2D3D', fx: 'glow' }),
    line: { size: 76, w: 400, keyScale: 1.3 }, comps: { stack: 5, stair: 2 }, ghost: false, density: [20, 4] },
  neonpink: { label: 'Néon rose', hint: 'Lueur rose néon, très lumineux',
    small: R_('Syne', 700, false, 'as', 50), key: R_('Syne', 800, false, 'upper', 140, { color: '#FF3DCB', fx: 'neon' }),
    line: { size: 70, w: 800, keyScale: 1.3 }, comps: { stack: 4, stair: 3, line: 1 }, ghost: false, density: [24, 5] },
  blueimpact: { label: 'Impact bleu', hint: 'Bloc empilé, condensé blanc et bleu',
    small: R_('Anton', 400, false, 'upper', 78, { ls: .01 }), key: R_('Anton', 400, false, 'upper', 150, { color: '#2F6BFF', fx: 'none' }),
    line: { size: 92, w: 400, keyScale: 1.25, stroke: 8 }, comps: { stack: 5, line: 2 }, ghost: false, density: [16, 3] },
  greenglow: { label: 'Vert glow', hint: 'Lettres rondes vert fluo qui brillent',
    small: R_('Inter', 800, false, 'upper', 46), key: R_('Bowlby One', 400, false, 'upper', 120, { color: '#39FF6A', fx: 'glow' }),
    line: { size: 70, w: 800, keyScale: 1.2 }, comps: { stack: 4, stair: 2 }, ghost: false, density: [20, 4] },
  serifscript: { label: 'Serif + script', hint: 'Majuscules serif + mot-clé manuscrit rouge',
    small: R_('Playfair Display', 700, false, 'upper', 46, { ls: .08 }), key: R_('Caveat', 700, false, 'as', 150, { color: '#FF3B3B', fx: 'none' }),
    line: { size: 64, w: 700, keyScale: 1.4 }, comps: { stack: 5, shoulder: 1 }, ghost: false, density: [22, 4] },
  orangescript: { label: 'Script orange', hint: 'Condensé + manuscrit orange chaleureux',
    small: R_('Big Shoulders Display', 800, false, 'upper', 64), key: R_('Permanent Marker', 400, false, 'as', 128, { color: '#FF8A1F', fx: 'glow' }),
    line: { size: 78, w: 800, keyScale: 1.3 }, comps: { stack: 4, stair: 3 }, ghost: false, density: [20, 4] },
  duoblue: { label: 'Duo bleu', hint: 'Condensé blanc + script bleu lumineux',
    small: R_('Bebas Neue', 400, false, 'upper', 76), key: R_('Caveat', 700, false, 'as', 140, { color: '#4DA3FF', fx: 'glow' }),
    line: { size: 84, w: 400, keyScale: 1.3 }, comps: { stack: 4, stair: 3 }, ghost: false, density: [20, 4] },
  magenta: { label: 'Impact magenta', hint: 'Mot-clé blanc sur bloc magenta',
    small: R_('Archivo Black', 400, false, 'upper', 54), key: R_('Archivo Black', 400, false, 'upper', 104, { color: 'white', fx: 'box', box: '#E6179C' }),
    line: { size: 72, w: 400, keyScale: 1.05 }, comps: { line: 4, stack: 2 }, ghost: false, density: [18, 3] },
  redwhite: { label: 'Rouge & blanc', hint: 'Gros condensé, le mot prononcé passe en rouge',
    small: R_('Anton', 400, false, 'upper', 86), key: R_('Anton', 400, false, 'upper', 110, { color: '#FF2D2D', fx: 'none' }),
    line: { size: 96, w: 400, keyScale: 1.15, stroke: 12, active: true, activeScale: 1.08 }, comps: { line: 1 }, ghost: false, density: [14, 3] },
  yellowred: { label: 'Jaune & rouge', hint: 'Texte jaune, mot-clé rouge, très percutant',
    small: R_('Anton', 400, false, 'upper', 74, { color: '#FFD43B' }), key: R_('Anton', 400, false, 'upper', 140, { color: '#FF3030', fx: 'none' }),
    line: { size: 90, w: 400, keyScale: 1.25, stroke: 10 }, comps: { stack: 4, line: 2 }, ghost: false, density: [16, 3] },
  goldserif: { label: 'Or luxe', hint: 'Serif dramatique doré en dégradé',
    small: R_('Inter', 600, false, 'upper', 34, { ls: .2 }), key: R_('Abril Fatface', 400, false, 'as', 150, { color: '#F4C542', fx: 'gradient' }),
    line: { size: 62, w: 600, keyScale: 1.4 }, comps: { stack: 5, corner: 2 }, ghost: false, density: [24, 5] },
  cyber: { label: 'Cyber', hint: 'Néon cyan arrondi, ambiance tech',
    small: R_('Space Grotesk', 600, false, 'as', 48), key: R_('Righteous', 400, false, 'upper', 130, { color: '#00E5FF', fx: 'neon' }),
    line: { size: 70, w: 600, keyScale: 1.3 }, comps: { stair: 4, stack: 3 }, ghost: false, density: [24, 5] },
  cartoon: { label: 'Cartoon', hint: 'Lettres rondes jaunes, gros contour',
    small: R_('Lilita One', 400, false, 'upper', 80), key: R_('Lilita One', 400, false, 'upper', 104, { color: '#FFE14D', fx: 'none' }),
    line: { size: 88, w: 400, keyScale: 1.15, stroke: 14, active: true, activeScale: 1.1 }, comps: { line: 1 }, ghost: false, density: [14, 3] },
});
Object.assign(PRESETS, {
  ember: { label: 'Braise', hint: 'Mot-clé orange lumineux + point, mots qui apparaissent dans le flou',
    small: R_('Poppins', 700, false, 'lower', 112, { fx: 'studio' }), key: R_('Poppins', 800, false, 'lower', 156, { color: '#FF6A1A', fx: 'studio' }),
    line: { size: 70, w: 800, keyScale: 1.2 }, comps: { stack: 5 }, ghost: true, blurIn: true, dot: true, noGrow: true, tight: .8, altItalic: true, density: [20, 4] },
  emberscript: { label: 'Braise script', hint: 'Petite ligne blanche + mot-clé italique orange qui brille',
    small: R_('Poppins', 700, false, 'lower', 78), key: R_('Instrument Serif', 400, true, 'as', 150, { color: '#FF7A2E', fx: 'studio' }),
    line: { size: 70, w: 800, keyScale: 1.3 }, comps: { stack: 5 }, ghost: false, blurIn: true, density: [20, 4] },
  emberframe: { label: 'Braise cadre', hint: 'Phrase dans un cadre fin qui se dessine, mot-clé orange',
    small: R_('Poppins', 700, false, 'lower', 104, { fx: 'studio' }), key: R_('Poppins', 800, false, 'lower', 146, { color: '#FF6A1A', fx: 'studio' }),
    line: { size: 70, w: 800, keyScale: 1.2 }, comps: { stack: 5 }, ghost: false, blurIn: true, frame: true, noGrow: true, tight: .8, altItalic: true, density: [18, 4] },
  emberwhite: { label: 'Braise blanc', hint: 'Mot-clé blanc géant, point orange',
    small: R_('Poppins', 700, false, 'lower', 112, { fx: 'studio' }), key: R_('Poppins', 800, false, 'lower', 160, { color: 'white', fx: 'studio' }),
    line: { size: 70, w: 800, keyScale: 1.2 }, comps: { stack: 5 }, ghost: true, blurIn: true, dot: true, noGrow: true, tight: .8, dotColor: '#FF6A1A', density: [20, 4] },
  lavande: { label: 'Lavande', hint: 'Texte fin élégant, mot-clé violet, barre de progression',
    small: R_('Montserrat', 500, false, 'as', 62), key: R_('Montserrat', 700, false, 'as', 96, { color: '#9B6BFF', fx: 'gradient' }),
    line: { size: 56, w: 500, keyScale: 1.2 }, comps: { stack: 5 }, ghost: false, blurIn: true, slider: true, density: [22, 4] },
  lavandeline: { label: 'Lavande ligne', hint: 'Une ligne propre, le mot-clé passe en violet',
    small: R_('Montserrat', 500, false, 'as', 54), key: R_('Montserrat', 700, false, 'as', 62, { color: '#9B6BFF', fx: 'none' }),
    line: { size: 54, w: 500, keyScale: 1.1 }, comps: { line: 1 }, ghost: true, density: [26, 5] },
});
for (const k of ['ember', 'emberscript', 'emberframe', 'emberwhite', 'lavande', 'lavandeline']) PRESETS[k].cat = 'Motion pro';
/* the Braise look in other colours (same typography, same Studio effect) */
for (const [id, label, col] of [['emberviolet', 'Braise violet', '#9B5CFF'], ['emberblue', 'Braise bleu', '#2F7BFF'], ['embercyan', 'Braise cyan', '#14C8F0'], ['embergreen', 'Braise vert', '#2BD96B'], ['emberyellow', 'Braise jaune', '#FFC21A'], ['emberpink', 'Braise rose', '#FF3D9A'], ['emberred', 'Braise rouge', '#FF2E3B'], ['emberbrand', 'Braise marque', 'accent']]) {
  PRESETS[id] = { ...PRESETS.ember, label, hint: 'Style Braise, mot-clé ' + label.split(' ')[1], key: { ...PRESETS.ember.key, color: col }, cat: 'Motion pro' };
}
for (const k of ['akira', 'redscript', 'neonpink', 'blueimpact', 'greenglow', 'serifscript', 'orangescript', 'duoblue', 'magenta', 'redwhite', 'yellowred', 'goldserif', 'cyber', 'cartoon']) PRESETS[k].cat = 'Tendance';
/* curation: near-duplicates are hidden from the galleries (still used by the reference templates and old projects) */
const HIDDEN = ['embercyan', 'emberred', 'impact', 'lime', 'violet', 'mixserif', 'softline', 'bluebox', 'smallcenter', 'orangescript', 'duoblue', 'neonpink', 'yellowred', 'greenglow', 'magenta'];
for (const id of HIDDEN) if (PRESETS[id]) PRESETS[id].hidden = true;
export const PRESET_FONTS = [...new Set(Object.values(PRESETS).flatMap(p => [p.small.family, p.key.family]).filter(Boolean))];
const CAT = { neon: 'Créateurs', lime: 'Créateurs', violet: 'Créateurs', createur: 'Créateurs', podcast: 'Créateurs', hormozi: 'Créateurs', impact: 'Créateurs',
  editorial: 'Éditorial', serif: 'Éditorial', mixserif: 'Éditorial', softline: 'Éditorial',
  highlight: 'Blocs', redbox: 'Blocs', bluebox: 'Blocs', banner: 'Blocs', minimal: 'Éditorial', smallcenter: 'Éditorial', karaoke: 'Créateurs' };
for (const [k, c] of Object.entries(CAT)) PRESETS[k].cat = c;
export const PRESET_CATS = ['Motion pro', 'Tendance', 'Créateurs', 'Éditorial', 'Blocs'];
/* legacy ids from v1 projects */
const ALIAS = { serifmix: 'serif', neonglow: 'neon' };

/** preset + user customisation (settings.typo) -> resolved style */
export function resolveStyle(id, typo = {}) {
  const p = PRESETS[ALIAS[id] || id] || PRESETS.neon;
  const st = { id, ...p, small: { ...p.small, ...(typo.small || {}) }, key: { ...p.key, ...(typo.key || {}) }, line: { ...p.line } };
  if (typo.comps) { st.comps = {}; for (const [k, on] of Object.entries(typo.comps)) if (on) st.comps[k] = p.comps[k] || 2; if (!Object.keys(st.comps).length) st.comps = { line: 1 }; }
  if (typo.ghost !== undefined) st.ghost = typo.ghost;
  if (typo.giant) st.giant = typo.giant;
  st.keyScale = typo.keyScale ?? 1;
  st.smallScale = typo.smallScale ?? 1;
  return st;
}
export const isLineOnly = st => Object.keys(st.comps).length === 1 && st.comps.line;

/* ---------------------------------------------------------------- helpers */
const shape = (s, c) => c === 'upper' ? s.toLocaleUpperCase('fr') : c === 'lower' ? s.toLocaleLowerCase('fr') : s;
function roleFont(r, b, size) { const fam = r.family || FAM[r.fam]?.(b) || b.font; return { fam, w: realWeight(fam, r.w), it: !!r.it, size, ls: r.ls ?? (r.fam === 'serif' ? -.01 : r.case === 'upper' ? .01 : -.03) }; }
function colorOf(c, b) { if (typeof c === 'string' && c[0] === '#') return c; return c === 'accent' ? keyCol(b) : c === 'primary' ? (lum(b.primary) < .08 ? keyCol(b) : b.primary) : c === 'ink' ? b.ink : '#FFFFFF'; }
const NEG = /^(pas|jamais|rien|plus|faux|erreur|erreurs|échec|not|never|no)$/i;
const SH = { color: 'rgba(0,0,0,.5)', blur: 26, y: 4 };

/* ---------------------------------------------------------------- composition choice (called by the director) */
export function assignComps(groups, st, { behind = false, layout = 'full', seed = 0, faceY = .33 } = {}) {
  const R = rng(1234 + seed * 7);
  let prev = '', lastBehind = -99, lastCorner = -9, side = 1;
  groups.forEach((g, i) => {
    g.side = side;
    if (layout === 'split' || layout === 'motion') { g.comp = 'line'; return; }
    const kw = g.key >= 0 ? cleanWord(g.words[g.key].w, '') : '';
    const hasNum = g.key >= 0 && /\d/.test(kw);
    const w = {};
    for (const [c, wt] of Object.entries(st.comps)) w[c] = wt;
    if (g.key < 0) { g.comp = w.line ? 'line' : (w.shoulder ? 'shoulder' : 'stack'); prev = g.comp; return; }
    if (!hasNum) delete w.number; else if (w.number) w.number *= 4;
    if (!(behind && w.behind && kw.length >= 3 && kw.length <= 11 && g.s - lastBehind > 5 && g.end - g.s > .5)) delete w.behind; else w.behind *= 1.6;
    if (w.corner && i - lastCorner < 3) delete w.corner;
    if (w.shoulder && g.words.length > 4) delete w.shoulder;
    if (w.stair && g.words.length < 2) delete w.stair;
    if (prev && w[prev] && Object.keys(w).length > 1) w[prev] *= .25;
    const tot = Object.values(w).reduce((a, b) => a + b, 0);
    let r = R() * tot, pick = 'line';
    for (const [c, wt] of Object.entries(w)) { if ((r -= wt) <= 0) { pick = c; break; } }
    if (!tot) pick = st.comps.line ? 'line' : 'stack';
    g.comp = pick; prev = pick;
    if (pick === 'behind') lastBehind = g.s;
    if (pick === 'corner' || pick === 'shoulder') { lastCorner = i; side = -side; }
  });
}

/* ---------------------------------------------------------------- layout */
const cache = new Map();
export function clearCaptionCache() { cache.clear(); }
onFormat(() => cache.clear());

function mkItem(w, j, role, st, b, size) {
  const r = role === 'key' ? st.key : st.small;
  let s = cleanWord(w.w, role === 'key' ? '%€$+?!' : '?!%€$+');
  s = shape(s, r.case);
  const f = roleFont(r, b, size);
  return { s, f, w: measure(s, f), word: w, j, role };
}
function wrapLines(items, maxW, gap) {
  const lines = []; let cur = [], cw = 0;
  for (const it of items) { const add = (cur.length ? gap : 0) + it.w; if (cur.length && cw + add > maxW) { lines.push({ items: cur, w: cw }); cur = []; cw = 0; } cur.push(it); cw += (cur.length > 1 ? gap : 0) + it.w; }
  if (cur.length) lines.push({ items: cur, w: cw });
  return lines;
}
/* place lines: align 'left' at x, 'right' ending at x, 'center' around x; top y */
function placeLines(lines, x, y, align, gap, lh) {
  let yy = y;
  for (const ln of lines) {
    const h = Math.max(...ln.items.map(i => i.f.size)) * lh;
    let xx = align === 'left' ? x : align === 'right' ? x - ln.w : x - ln.w / 2;
    for (const it of ln.items) { it.x = xx; it.y = yy + h / 2; xx += it.w + gap; }
    yy += h;
  }
  return yy;
}
const linesH = (lines, lh) => lines.reduce((a, ln) => a + Math.max(...ln.items.map(i => i.f.size)) * lh, 0);

function layoutBig(group, st, b, o) {
  const comp = group.comp, scale = o.scale || 1, side = group.side || 1;
  const k = group.key >= 0 ? group.key : group.words.reduce((bi, w, i, a) => cleanWord(w.w, '').length > cleanWord(a[bi].w, '').length ? i : bi, 0);
  // vary the hierarchy like the references: keyword on top sometimes, companion words not always tiny
  const vr = (hash(String(group.id ?? group.s) + (group.text || '')) % 100) / 100;
  const variant = st.noGrow ? (vr < .2 ? 'keyTop' : 'classic') : comp === 'stack' || comp === 'stair' ? (vr < .34 ? 'keyTop' : vr < .64 ? 'bigPair' : 'classic') : 'classic';
  const ss = st.small.size * scale * st.smallScale * (comp === 'shoulder' ? 1.15 : 1) * (variant === 'bigPair' ? 1.75 : variant === 'keyTop' && !st.noGrow ? 1.3 : 1);
  const pre = group.words.slice(0, k).map((w, j) => mkItem(w, j, 'small', st, b, ss));
  const post = group.words.slice(k + 1).map((w, j) => mkItem(w, k + 1 + j, 'small', st, b, ss));
  if (st.altItalic && vr > .5) for (const it of [...pre, ...post]) { it.f = { ...it.f, it: true }; it.w = measure(it.s, it.f); }
  const gap = ss * .3, lh = 1.12;
  let ks = st.key.size * scale * st.keyScale;
  const key = mkItem(group.words[k], k, 'key', st, b, ks);
  const maxKW = comp === 'behind' ? W * .95 : comp === 'corner' ? W * .8 : comp === 'shoulder' ? W * .42 : comp === 'number' ? W * .62 : W * .86;
  if (comp === 'behind') { key.s = shape(key.s, 'upper'); key.f = { ...key.f, w: realWeight(key.f.fam, 900), it: st.key.fam === 'serif' ? key.f.it : false, ls: st.key.fam === 'serif' ? -.01 : -.035 }; ks = Math.min(470, fitSize(key.s, key.f, maxKW, 470, 120)); }
  else if (comp === 'shoulder') ks = Math.min(ss * 2.1, ks);
  else {
    // hero word: grow short words until they fill most of the width (like the references), within limits
    const target = comp === 'corner' ? W * .72 : comp === 'number' ? W * .5 : W * .8;
    if (!st.noGrow) ks = clamp(fitSize(key.s, key.f, target, ks * 1.9, 30), ks * .7, ks * 1.9);
  }
  ks = Math.min(ks, fitSize(key.s, key.f, maxKW, ks, 30));
  key.f = { ...key.f, size: ks }; key.w = measure(key.s, key.f); key.giant = comp === 'behind';
  const items = [...pre, key, ...post];
  const fy = o.faceY ?? .33, capY = o.capY ?? .7;

  if (comp === 'behind') {
    const cy = H * (fy - .02), kx = W / 2 - key.w / 2;
    key.x = kx; key.y = cy; key.layer = 'back';
    // tiny words hooked to the giant word: before -> above-left, after -> below-right
    const pl = wrapLines(pre, W * .6, gap), ql = wrapLines(post, W * .6, gap);
    placeLines(pl, kx + ks * .04, cy - ks * .5 - linesH(pl, lh) - ss * .1, 'left', gap, lh);
    placeLines(ql, kx + key.w - ks * .04, cy + ks * .48 + ss * .1, 'right', gap, lh);
    return { items, comp };
  }
  if (comp === 'number') {
    const others = [...pre, ...post], ol = others.map(i => [i]).map(a => ({ items: a, w: a[0].w }));
    const colW = Math.max(0, ...others.map(i => i.w)), right = key.w + ss * .6 + colW <= W * .86;
    const cy = H * (capY - .06);
    if (right) {
      const x0 = W / 2 - (key.w + ss * .6 + colW) / 2; key.x = x0; key.y = cy;
      placeLines(ol, x0 + key.w + ss * .6, cy - linesH(ol, 1.05) / 2, 'left', gap, 1.05);
    } else {
      key.x = W / 2 - key.w / 2; key.y = cy;
      const ln = wrapLines(others, W * .8, gap); placeLines(ln, W / 2, cy + ks * .55, 'center', gap, lh);
    }
    key.count = true;
    return { items, comp };
  }
  if (comp === 'corner') {
    const left = side > 0, x = left ? 72 : W - 72, top = H * .12;
    const pl = wrapLines(pre, W * .7, gap), ql = wrapLines(post, W * .7, gap);
    let y = placeLines(pl, x, top, left ? 'left' : 'right', gap, lh);
    key.x = left ? x - ks * .03 : x - key.w + ks * .03; key.y = y + ks * .5; y += ks * .98;
    placeLines(ql, x, y, left ? 'left' : 'right', gap, lh);
    return { items, comp };
  }
  if (comp === 'shoulder') {
    const left = side > 0, x = left ? W * .08 : W * .92;
    const lines = [];
    let cur = [];
    for (const it of items) { if (it.role === 'key') { if (cur.length) lines.push(cur); lines.push([it]); cur = []; continue; } cur.push(it); if (cur.length === 2) { lines.push(cur); cur = []; } }
    if (cur.length) lines.push(cur);
    const L = lines.map(a => ({ items: a, w: a.reduce((s, i) => s + i.w, 0) + gap * (a.length - 1) }));
    const tot = linesH(L, 1.08);
    placeLines(L, x, H * (fy + .1) - tot / 2, left ? 'left' : 'right', gap, 1.08);
    return { items, comp };
  }
  /* keyword on top, the rest of the phrase below in a smaller (not tiny) size */
  if (variant === 'keyTop' && (pre.length || post.length)) {
    const rest = wrapLines([...pre, ...post], W * .8, gap), hT = ks * .9 + linesH(rest, .95);
    let y = H * capY - hT / 2;
    key.x = W / 2 - key.w / 2; key.y = y + ks * .46; y += ks * .86;
    placeLines(rest, W / 2, y, 'center', gap, .95);
    return { items, comp: 'stack' };
  }
  /* two strong lines that overlap slightly (tight leading) */
  const tight = st.tight || (variant === 'bigPair' ? .86 : lh);
  /* stack / stair (chest height) */
  const pl = wrapLines(pre, W * .82, gap), ql = wrapLines(post, W * .82, gap);
  const hTot = linesH(pl, lh) + ks * .98 + linesH(ql, lh);
  let y = H * capY - hTot / 2 - ss * .4;
  const kx = W / 2 - key.w / 2;
  if (comp === 'stair' && (!pl.length || pl[0].w < key.w * .9) && (!ql.length || ql[ql.length - 1].w < key.w * .9)) {
    y = placeLines(pl, kx + ks * .06, y, 'left', gap, lh);
    key.x = kx; key.y = y + ks * .49; y += ks * .98;
    placeLines(ql, kx + key.w - ks * .04, y, 'right', gap, lh);
  } else {
    y = placeLines(pl, W / 2, y, 'center', gap, tight);
    if (variant === 'bigPair') y -= ks * .12;
    if (st.tight) y -= ss * .26;
    key.x = kx; key.y = y + ks * .49; y += ks * (variant === 'bigPair' || st.tight ? .86 : .98);
    placeLines(ql, W / 2, y, 'center', gap, tight);
  }
  return { items, comp: comp === 'stair' ? 'stair' : 'stack' };
}

function layoutLine(group, st, b, o) {
  const scale = o.scale || 1, L = st.line;
  const bs = L.size * scale * st.smallScale;
  const items = group.words.map((w, j) => {
    const isKey = !!w.key;
    const it = mkItem(w, j, isKey ? 'key' : 'small', st, b, isKey ? bs * L.keyScale : bs);
    if (!isKey) { it.f = { ...it.f, w: realWeight(it.f.fam, st.small.wLine ?? L.w) }; it.w = measure(it.s, it.f); }
    return it;
  }).filter(i => i.s);
  let gap = bs * .28, lines = wrapLines(items, o.maxW || 920, gap), sc = 1;
  while (lines.length > (L.lines || 2) && sc > .62) { sc *= .88; for (const it of items) { it.f = { ...it.f, size: it.f.size * .88 }; it.w = measure(it.s, it.f); } gap *= .88; lines = wrapLines(items, o.maxW || 920, gap); }
  const lh = L.lineBox ? 1.42 : 1.06, tot = linesH(lines, lh);
  placeLines(lines, o.cx ?? W / 2, (o.cy ?? H * (o.capY ?? .7)) - tot / 2, 'center', gap, lh);
  return { items, comp: 'line', lines, lh };
}

function getLayout(group, st, b, o) {
  const k = `${st.id}|${JSON.stringify(st.small)}|${JSON.stringify(st.key)}|${st.keyScale}|${st.smallScale}|${b.font}|${b.display}|${b.serif}|${b.caps}|${group.id}|${group.comp}|${group.side}|${group.text}|${group.words.map(w => +w.key).join('')}|${o.scale}|${o.capY}|${o.faceY}|${o.cy}`;
  let L = cache.get(k);
  if (!L) { L = group.comp && group.comp !== 'line' ? layoutBig(group, st, b, o) : layoutLine(group, st, b, o); if (cache.size > 4000) cache.clear(); cache.set(k, L); }
  return L;
}

/* ---------------------------------------------------------------- drawing */
/* "Studio" look (After Effects stack): tight drop shadow + blurred echo copy ("double stroke")
   + soft colour glow + vertical gradient fill + gloss + a light flash sweeping across on reveal */
/* brighter, more saturated version of a colour (keeps its hue: orange -> hot orange, violet -> bright violet) */
function hotOf(hex, dl = .16) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, gg = (n >> 8 & 255) / 255, bb = (n & 255) / 255;
  const mx = Math.max(r, gg, bb), mn = Math.min(r, gg, bb), l = (mx + mn) / 2, d = mx - mn;
  let h = 0; if (d) h = mx === r ? ((gg - bb) / d + (gg < bb ? 6 : 0)) : mx === gg ? (bb - r) / d + 2 : (r - gg) / d + 4; h /= 6;
  const L = Math.min(.64, l + dl), S = 1, q = L < .5 ? L * (1 + S) : L + S - L * S, p2 = 2 * L - q;
  const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p2 + (q - p2) * 6 * t : t < .5 ? q : t < 2 / 3 ? p2 + (q - p2) * (2 / 3 - t) * 6 : p2; };
  const h2 = x => Math.round(x * 255).toString(16).padStart(2, '0');
  return '#' + h2(f(h + 1 / 3)) + h2(f(h)) + h2(f(h - 1 / 3));
}
const tintA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
const SC = document.createElement('canvas'); SC.width = 1600; SC.height = 700; const sg = SC.getContext('2d');
function studioText(g, s, x, y, f, color, alpha, blur, bloom, hold = 0) {
  if (alpha <= .003 || !s) return;
  const fs = f.size, font = `${f.it ? 'italic ' : ''}${f.w} ${fs}px "${f.fam}"`, ls = `${(f.ls ?? -.02) * fs}px`;
  sg.font = font; sg.letterSpacing = ls; const tw = sg.measureText(s).width;
  const pad = fs * .9, cw = Math.min(SC.width, Math.ceil(tw + pad * 2)), ch = Math.min(SC.height, Math.ceil(fs * 2.6)), ox = pad, oy = ch / 2;
  sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, cw + 2, ch + 2);
  sg.font = font; sg.letterSpacing = ls; sg.textAlign = 'left'; sg.textBaseline = 'middle';
  const white = color.toUpperCase() === '#FFFFFF', glowCol = white ? 'rgba(255,255,255,.35)' : rgba(color, .6);
  const echo = 1.03 + .08 * bloom, cx = ox + tw / 2;
  // 1) echo copy, slightly bigger and blurred, behind
  sg.save(); sg.globalAlpha = .5 * bloom; sg.filter = `blur(${(fs * (.045 + .06 * bloom)).toFixed(1)}px)`; sg.translate(cx, oy - fs * .035); sg.scale(echo, echo); sg.translate(-cx, -oy);
  sg.fillStyle = white ? '#FFFFFF' : hotOf(color, .1); sg.fillText(s, ox, oy); sg.restore();
  // 2) tight, reduced drop shadow + 3) colour glow
  sg.save(); sg.shadowColor = 'rgba(0,0,0,.8)'; sg.shadowBlur = fs * .1; sg.shadowOffsetY = fs * .045; sg.fillStyle = '#000'; sg.fillText(s, ox, oy); sg.restore();
  if (!white && bloom > .05) { sg.save(); sg.globalAlpha = .55 * bloom; sg.shadowColor = glowCol; sg.shadowBlur = fs * .14 * bloom; sg.fillStyle = color; sg.fillText(s, ox, oy); sg.restore(); }
  // 4) gradient fill: light top, full colour middle, deeper bottom
  const gr = sg.createLinearGradient(0, oy - fs * .45, 0, oy + fs * .42);
  gr.addColorStop(0, white ? '#FFFFFF' : hotOf(color, .06)); gr.addColorStop(.45, white ? '#FFFFFF' : mixHex(color, '#000000', .12)); gr.addColorStop(1, mixHex(color, '#000000', white ? .12 : .32));
  sg.fillStyle = gr; sg.fillText(s, ox, oy);
  // 5) gloss on the upper half + 6) flash sweeping across the letters during the reveal (kept inside the glyphs)
  sg.save(); sg.globalCompositeOperation = 'source-atop';
  const hot = white ? '#FFFFFF' : hotOf(color, .18), gl = sg.createLinearGradient(0, oy - fs * .5, 0, oy); gl.addColorStop(0, tintA(hot, white ? .2 : .25)); gl.addColorStop(1, tintA(hot, 0)); sg.fillStyle = gl; sg.fillRect(0, 0, cw, oy);
  if (bloom > .02 || hold > 0) {
    // arrival flash: the whole word lights up white-gold, then settles into its colour
    const fl = Math.max(Math.pow(bloom, 1.6), hold * .3);
    const fg = sg.createLinearGradient(0, oy - fs * .5, 0, oy + fs * .5);
    fg.addColorStop(0, `rgba(255,246,222,${(.95 * fl).toFixed(3)})`); fg.addColorStop(.55, `rgba(255,212,128,${(.85 * fl).toFixed(3)})`); fg.addColorStop(1, `rgba(238,168,70,${(.7 * fl).toFixed(3)})`);
    sg.fillStyle = fg; sg.fillRect(0, 0, cw, ch);
    // plus a gold light streak crossing the letters
    {
    const sd = hash(s) % 1000 / 1000, from = [-.15, 1.15, .5, .2, .85][hash(s) % 5], rest = .25 + .5 * sd;
    const pos = lerp(from, rest, eOut(1 - bloom)), px = ox + tw * pos, sk = (hash(s) % 2 ? -.35 : .35);
    const a1 = Math.max(.9 * bloom, hold * 1.7), wid = fs * (.45 + .35 * (1 - bloom));
    const band = sg.createLinearGradient(px - wid, 0, px + wid, 0);
    band.addColorStop(0, 'rgba(255,236,190,0)'); band.addColorStop(.5, `rgba(255,242,208,${Math.min(.85, a1).toFixed(3)})`); band.addColorStop(1, 'rgba(255,236,190,0)');
    sg.setTransform(1, 0, sk, 1, -sk * oy, 0); sg.fillStyle = band; sg.fillRect(-fs, 0, cw + fs * 2, ch);
    }
  }
  sg.restore();
  if (bloom > .02 || hold > 0) { // warm gold halo while the flash is on
    sg.save(); sg.globalCompositeOperation = 'destination-over'; sg.globalAlpha = .7 * Math.max(Math.pow(bloom, 1.6), hold * .35); sg.shadowColor = 'rgba(255,214,140,.9)'; sg.shadowBlur = fs * .3; sg.fillStyle = 'rgba(255,220,150,.6)'; sg.fillText(s, ox, oy); sg.restore();
  }
  g.save(); g.globalAlpha *= alpha; if (blur > .4) g.filter = `blur(${blur.toFixed(1)}px)`;
  g.drawImage(SC, 0, 0, cw, ch, x - ox, y - oy, cw, ch); g.restore();
}
function fxText(g, s, x, y, f, color, fx, b, alpha, blur, bloom = 0, extra = {}) {
  const colored = typeof color === 'string' && color[0] === '#' && lum(color) < .9 && lum(color) > .06;
  const isWhite = typeof color === 'string' && (color === 'white' || color.toUpperCase() === '#FFFFFF');
  if (isWhite && !extra.flat && (fx || 'none') === 'none') return studioText(g, s, x, y, f, '#FFFFFF', alpha, blur, clamp(bloom));
  if (fx === 'studio' || (colored && !extra.flat && ['none', 'glow', 'neon', 'gradient'].includes(fx || 'none'))) return studioText(g, s, x, y, f, color === 'white' ? '#FFFFFF' : color, alpha, blur, clamp(bloom), colored ? (extra.hold || 0) : 0);
  const o = { color, alpha, blur, align: 'left', ...extra };
  if (fx === 'glow' || fx === 'neon') o.glow = { color: rgba(color === '#FFFFFF' ? keyCol(b) : color, .7), blur: f.size * (.16 + bloom * .34) };
  if (fx === 'gradient' || fx === 'neon') o.gradient = [mixHex(color, '#FFFFFF', .55), color];
  if (!o.glow && !extra.noShadow) o.shadow = SH;
  if (fx === 'outline') { g.save(); g.globalAlpha *= alpha; if (blur > .4) g.filter = `blur(${blur.toFixed(1)}px)`; g.font = `${f.it ? 'italic ' : ''}${f.w} ${f.size}px "${f.fam}"`; g.letterSpacing = `${(f.ls ?? -.02) * f.size}px`; g.textBaseline = 'middle'; g.lineWidth = Math.max(2, f.size * .028); g.strokeStyle = color; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 12; g.strokeText(s, x, y); g.restore(); return; }
  text(g, s, x, y, f, o);
  if (fx === 'neon' || fx === 'glow') { const o2 = { ...o, glow: null, shadow: null, alpha: alpha * .9 }; text(g, s, x, y, f, o2); }
}

/* per-letter reveal: letters rise out of a blur, staggered */
function letters(g, it, t, t0, color, fx, b, A, o = {}) {
  const ch = [...it.s], f = it.f, ls = (f.ls ?? -.02) * f.size;
  const fl = { ...f, ls: 0 };
  let x = it.x; const step = o.step ?? Math.min(.035, .3 / Math.max(1, ch.length));
  const bloom = 1 - P(t, t0 + .1, t0 + .7);
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i], cw = measure(c, fl);
    const p = P(t, t0 + i * step, t0 + i * step + (o.dur ?? .42));
    if (p > 0 && c !== ' ') {
      const e = eExpo(p);
      if (o.mask) { // slide up from behind a line (giant words)
        g.save(); g.beginPath(); g.rect(x - 40, it.y - f.size * .7, cw + 80, f.size * 1.08); g.clip();
        fxText(g, c, x, it.y + (1 - e) * f.size * 1.05, fl, color, fx, b, A * clamp(p * 3), 0, bloom, o.extra);
        g.restore();
      } else fxText(g, c, x, it.y + (1 - e) * f.size * .32, fl, color, fx, b, A * clamp(p * 2.4), (1 - eOut(p)) * 16, bloom, o.extra);
    }
    x += cw + ls;
  }
}

function giantColor(st, b, it) {
  const mode = st.giant || 'solid';
  if (mode === 'accent') return { color: keyCol(b), extra: {} };
  if (mode === 'fade') return { color: '#FFFFFF', extra: { gradient: ['rgba(255,255,255,.98)', 'rgba(255,255,255,.18)'], noShadow: true } };
  if (mode === 'outline') return { color: '#FFFFFF', fx: 'outline', extra: {} };
  return { color: '#FFFFFF', extra: { noShadow: false } };
}

/**
 * Draw a caption group.
 * opts: {layer:'front'|'back'|'all', scale, capY, faceY, cx, cy, maxW, noExit, alpha}
 */
/* each phrase enters from its own direction (left, right, below, above, zoom, diagonal) so the edit never feels repetitive */
const ENTRIES = [[-1, 0, 1], [1, 0, 1], [0, 1, 1], [0, -1, 1], [0, 0, 1.35], [-.7, .6, 1], [.7, .6, 1]];
const entryOf = group => ENTRIES[hash(String(group.id ?? group.s) + '|' + (group.text || '')) % ENTRIES.length];
function entered(g, ent, p, size, fn) {
  const q = 1 - eOut(clamp(p)); if (q <= .001) return fn();
  g.save(); g.translate(ent[0] * q * size * .9, ent[1] * q * size * .7);
  if (ent[2] !== 1) { const sc = 1 + (ent[2] - 1) * q; g.translate(W / 2, H * .6); g.scale(sc, sc); g.translate(-W / 2, -H * .6); }
  fn(); g.restore();
}
export function drawCaption(g, group, t, st, b, opts = {}) {
  if (typeof st === 'string') st = resolveStyle(st);
  const L = getLayout(group, st, b, opts);
  const layer = opts.layer || 'all';
  const exitP = opts.noExit ? 0 : eIn(P(t, group.end - .03, group.end + (L.comp === 'behind' ? .28 : .14)));
  if (exitP >= 1) return;
  const A0 = (opts.alpha ?? 1) * (1 - exitP);

  const avoidDy = faceShift(L, opts.face);
  if (avoidDy) { g.save(); g.translate(0, avoidDy); }
  try {
  if (L.comp === 'line') { if (layer !== 'back') drawLine(g, L, group, t, st, b, A0, exitP); return; }

  /* gentle drift of the whole block (keeps it alive) */
  const drift = 1 + .025 * P(t, group.s, group.end + .3);
  const cx = W / 2, cy = L.items.find(i => i.role === 'key')?.y ?? H / 2;
  g.save(); g.translate(cx, cy); g.scale(drift, drift); g.translate(-cx, -cy - exitP * 14);
  const neg = group.words.some(w => NEG.test(cleanWord(w.w, '')));
  for (const it of L.items) {
    const back = it.layer === 'back';
    if ((layer === 'front' && back) || (layer === 'back' && !back)) continue;
    const ws = it.word.s, we = it.word.e;
    if (it.role === 'key') {
      const t0 = ws - .1;
      if (t < t0 && !(st.ghost)) continue;
      if (it.giant) {
        const gc = giantColor(st, b, it);
        letters(g, it, t, t0 - .05, gc.color, gc.fx || (st.key.fx === 'glow' || st.key.fx === 'neon' ? st.key.fx : 'none'), b, A0 * .97, { mask: true, step: .045, dur: .55, extra: gc.extra });
        continue;
      }
      let col = colorOf(st.key.color, b), fx = st.key.fx;
      if (fx === 'box') {
        const kp = eExpo(P(t, ws - .08, ws + .2)), pad = it.f.size * .16, bh = it.f.size * 1.08;
        if (kp > 0) { g.save(); g.globalAlpha *= A0; g.translate(it.x - pad, it.y); g.rotate(-.04); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 24; g.shadowOffsetY = 8; rr(g, 0, -bh / 2, (it.w + pad * 2) * kp, bh, it.f.size * .14); g.fillStyle = colorOf(st.key.box || 'primary', b); g.fill(); g.restore(); }
        col = onColor(colorOf(st.key.box || 'primary', b)); fx = 'none';
      }
      const ent = entryOf(group);
      entered(g, ent, P(t, t0, t0 + .38), it.f.size, () => {
      if (it.count) { drawCount(g, it, t, t0, col, fx, b, A0); }
      else if (st.blurIn) {
        const q = P(t, t0, t0 + .32), e = eOut(q), up = t < t0;
        withT(g, it.x + it.w / 2, it.y, 1.12 - .12 * e, 0, () => fxText(g, it.s, it.x, it.y, it.f, col, fx, b, A0 * (up ? .3 : Math.max(.3, clamp(q * 2.5))), up ? 16 : (1 - e) * 22, up ? 0 : 1 - P(t, t0 + .12, t0 + .7), up ? {} : { hold: .42 }));
      }
      else letters(g, it, t, t0, col, fx, b, A0, { extra: { hold: .42 } });
      });
      if (st.dot && t >= t0 + .12) { const dp = eBack(P(t, t0 + .12, t0 + .4), 2.4), df = { ...it.f, it: false }; withT(g, it.x + it.w + it.f.size * .1, it.y, Math.max(.01, dp), 0, () => fxText(g, '.', it.x + it.w + it.f.size * .04, it.y, df, colorOf(st.dotColor || st.key.color, b), 'glow', b, A0 * clamp(dp), 0)); }
      if (fx === 'underline' || (st.key.fx === 'underline')) underline(g, it, P(t, ws + .25, ws + .7), keyCol(b));
      if (neg && it.role === 'key' && st.key.fx !== 'box') strike(g, it, P(t, ws + .3, ws + .6));
      continue;
    }
    /* small words */
    const ghost = st.ghost ? .3 : 0, p = P(t, ws - .08, ws + .26);
    if (p <= 0 && !ghost) continue;
    const alpha = A0 * Math.max(ghost, clamp(p * 2)), e = eExpo(p);
    const ent2 = entryOf(group);
    if (st.blurIn) { entered(g, ent2, p, it.f.size, () => fxText(g, it.s, it.x, it.y, it.f, colorOf(st.small.color || 'white', b), st.small.fx || 'none', b, alpha, (1 - eOut(p)) * 18)); continue; }
    entered(g, ghost ? [0, 0, 1] : ent2, p, it.f.size * .6, () => fxText(g, it.s, it.x, it.y, it.f, colorOf(st.small.color || 'white', b), st.small.fx || 'none', b, alpha, ghost ? 0 : (1 - eOut(p)) * 10));
  }
  if ((st.frame || st.slider) && layer !== 'back') decorate(g, L.items, group, t, st, b, A0);
  g.restore();
  } finally { if (avoidDy) g.restore(); }
}
/* "forbidden zone": if the caption block would cover the face, move it just below the face (or above if no room) */
function faceShift(L, face) {
  if (!face || L.comp === 'behind' || L.comp === 'corner' || L.comp === 'shoulder' || !L.items?.length) return 0;
  const ys0 = Math.min(...L.items.map(i => i.y - i.f.size * .6)), ys1 = Math.max(...L.items.map(i => i.y + i.f.size * .6));
  const xs0 = Math.min(...L.items.map(i => i.x)), xs1 = Math.max(...L.items.map(i => i.x + i.w));
  const f0 = face.y0 * H, f1 = face.y1 * H, fx0 = face.x0 * W, fx1 = face.x1 * W, pad = 26;
  if (ys1 < f0 - pad || ys0 > f1 + pad || xs1 < fx0 || xs0 > fx1) return 0;
  const down = f1 + pad - ys0;
  if (ys1 + down < H * .9) return down;
  const up = f0 - pad - ys1;
  return ys0 + up > H * .08 ? up : 0;
}
/* thin outlined frame around the phrase, and/or a progress slider under it */
function decorate(g, items, group, t, st, b, A) {
  if (!items.length) return;
  const x0 = Math.min(...items.map(i => i.x)), x1 = Math.max(...items.map(i => i.x + i.w));
  const y0 = Math.min(...items.map(i => i.y - i.f.size * .55)), y1 = Math.max(...items.map(i => i.y + i.f.size * .55));
  const p = eOut(P(t, group.s - .05, group.s + .35)); if (p <= 0) return;
  const col = colorOf(st.key.color, b);
  if (st.frame) {
    const pad = 34, w = (x1 - x0) + pad * 2, h = (y1 - y0) + pad * 1.2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    g.save(); g.globalAlpha = A * p * .9; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3;
    const per = 2 * (w + h); g.setLineDash([per * p, per]); rr(g, cx - w / 2, cy - h / 2, w, h, 10); g.stroke(); g.restore();
  }
  if (st.slider) {
    const y = y1 + 34, wid = Math.max(340, x1 - x0), sx = (x0 + x1) / 2 - wid / 2, prog = clamp((t - group.s) / Math.max(.3, group.end - group.s));
    g.save(); g.globalAlpha = A * p; g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 6; g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + wid * p, y); g.stroke();
    const kx = sx + wid * prog; const gr = g.createLinearGradient(sx, 0, kx, 0); gr.addColorStop(0, mixHex(col, '#FFFFFF', .5)); gr.addColorStop(1, col);
    g.strokeStyle = gr; g.lineWidth = 6; g.beginPath(); g.moveTo(sx, y); g.lineTo(kx, y); g.stroke();
    g.fillStyle = '#FFFFFF'; g.shadowColor = rgba(col, .8); g.shadowBlur = 18; g.beginPath(); g.arc(kx, y, 13, 0, 7); g.fill(); g.restore();
  }
}

function underline(g, it, p, color) {
  if (p <= 0) return;
  const y = it.y + it.f.size * .5, w = it.w; g.save(); g.strokeStyle = color; g.lineWidth = Math.max(6, it.f.size * .055); g.lineCap = 'round';
  const len = w * 1.2; g.setLineDash([len, len]); g.lineDashOffset = len * (1 - eOut(p));
  g.beginPath(); g.moveTo(it.x, y + 4); g.bezierCurveTo(it.x + w * .3, y - 8, it.x + w * .65, y + 14, it.x + w, y - 2); g.stroke(); g.restore();
}
function strike(g, it, p) {
  if (p <= 0) return;
  const y = it.y + it.f.size * .02; g.save(); g.strokeStyle = '#FF3B3B'; g.lineWidth = Math.max(6, it.f.size * .07); g.lineCap = 'round'; g.shadowColor = 'rgba(255,40,40,.6)'; g.shadowBlur = 16;
  g.beginPath(); g.moveTo(it.x - 10, y + 6); g.lineTo(it.x - 10 + (it.w + 20) * eOut(p), y - 6); g.stroke(); g.restore();
}
function drawCount(g, it, t, t0, col, fx, b, A) {
  const raw = it.s, m = raw.match(/[\d][\d\s.,]*/);
  if (!m) return letters(g, it, t, t0, col, fx, b, A);
  const numStr = m[0].trim(), target = parseFloat(numStr.replace(/[\s.]/g, '').replace(',', '.')) || 0;
  const p = eOut(P(t, t0, t0 + .75)), year = /^(19|20)\d\d$/.test(numStr);
  let v = year ? Math.round(lerp(target - 25, target, p)) : Math.round(target * p);
  const sep = numStr.includes('.') && !numStr.includes(',') ? '.' : ' ';
  const s = raw.replace(m[0], (year ? String(v) : v.toLocaleString('fr-FR').replace(/ |\s/g, sep)) + (/\s$/.test(m[0]) ? ' ' : ''));
  const a = clamp(P(t, t0, t0 + .15) * 3);
  withT(g, it.x + it.w / 2, it.y, .9 + .1 * eBack(P(t, t0, t0 + .4)), 0, () => fxText(g, s, it.x, it.y, it.f, col, fx, b, A * a, (1 - a) * 12, 1 - P(t, t0 + .5, t0 + 1.2)));
}

/* ---------- classic centred lines (karaoke / minimal / banner / impact…) ---------- */
function drawLine(g, L, group, t, st, b, A, exitP) {
  const Ls = st.line, lift = -exitP * 16;
  const lineFill = lum(b.accent) > .55 ? b.accent : '#FFFFFF';
  if (Ls.lineBox) for (const ln of L.lines) {
    const first = ln.items[0].word, p = eBack(P(t, first.s - .1, first.s + .16), 1.4);
    if (p <= 0) continue;
    const h = Math.max(...ln.items.map(i => i.f.size)), bh = h * 1.1, x0 = ln.items[0].x - h * .3, y = ln.items[0].y - bh / 2 + lift;
    withT(g, x0 + (ln.w + h * .6) / 2, y + bh / 2, .7 + .3 * p, -.012, () => { g.save(); g.globalAlpha *= A * clamp(p * 2); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 24; g.shadowOffsetY = 8; rr(g, x0, y, ln.w + h * .6, bh, 10); g.fillStyle = lineFill; g.fill(); g.restore(); });
  }
  for (const it of L.items) {
    const ws = it.word.s, we = it.word.e;
    const tIn = st.ghost ? group.s - .05 + it.j * .03 : ws - .07;
    const p = P(t, tIn, tIn + .24);
    if (p <= 0) continue;
    const spoken = t >= ws - .04, active = spoken && t < Math.max(we, ws + .14) + .03;
    let sc = .5 + .5 * eBack(p, 2.2), alpha = clamp(p * 3), dy = (1 - eOut(p)) * it.f.size * .16, blur = 0;
    if (st.id === 'minimal' || st.ghost && !Ls.stroke) { sc = 1.1 - .1 * eOut(p); blur = (1 - eOut(p)) * 14; dy = 0; }
    if (st.ghost && !spoken) alpha *= Ls.stroke ? 1 : .32;
    if (active && Ls.activeScale) sc *= 1 + (Ls.activeScale - 1) * eOut(P(t, ws - .04, ws + .08));
    alpha *= A; blur += exitP * 10;
    let color = it.role === 'key' ? colorOf(st.key.color, b) : colorOf(st.small.color || 'white', b);
    if (Ls.lineBox) color = it.role === 'key' && lum(lineFill) > .45 && lum(b.primary) < .45 ? b.primary : onColor(lineFill);
    if (Ls.active && active) color = keyCol(b);
    const ent = entryOf(group), q = 1 - eOut(p), lx = it.x + ent[0] * q * it.f.size * .5; const cxw = it.x + it.w / 2 + ent[0] * q * it.f.size * .5, y = it.y + (ent[0] || ent[1] ? ent[1] * q * it.f.size * .45 : dy) + lift;
    withT(g, cxw, y, sc, 0, () => {
      let fx = it.role === 'key' ? st.key.fx : (st.small.fx || 'none');
      if (fx === 'box' && it.role === 'key') {
        const kp = eExpo(P(t, ws - .06, ws + .2)), pad = it.f.size * .2, bh = it.f.size * 1.12;
        if (kp > 0) { g.save(); g.globalAlpha *= alpha; g.translate(cxw, y); g.rotate(-.045); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 22; g.shadowOffsetY = 6; rr(g, -(it.w / 2 + pad), -bh / 2, (it.w + pad * 2) * kp, bh, 12); g.fillStyle = colorOf(st.key.box || 'primary', b); g.fill(); g.restore(); color = onColor(colorOf(st.key.box || 'primary', b)); }
        fx = 'none';
      }
      if (Ls.stroke) text(g, it.s, lx, y, it.f, { color, alpha, blur, align: 'left', stroke: ['#000', Ls.stroke], shadow: SH });
      else if (Ls.lineBox) text(g, it.s, lx, y, it.f, { color, alpha, blur, align: 'left' });
      else fxText(g, it.s, lx, y, it.f, color, fx, b, alpha, blur);
    });
  }
}

/* has this group a part to draw behind the person? */
export const hasBack = g => g?.comp === 'behind';

/* sample for the style picker */
export function sampleGroup(comp = 'stack', words = ['Ton', 'contenu', 'mérite', 'MIEUX'], keyIdx = 1) {
  const ws = words.map((w, i) => ({ w, s: i * .1, e: i * .1 + .1, key: i === keyIdx, i }));
  return { id: 'sample-' + comp + words.join('-'), words: ws, s: 0, e: 1, end: 999, key: keyIdx, text: words.join(' '), comp, side: 1 };
}
