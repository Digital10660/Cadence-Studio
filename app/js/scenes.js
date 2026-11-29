/* Cadence — motion-design scenes: backgrounds, kinetic-typography templates, icon badges, end card.
   A scene draws into an area {x, y, w, h}; words are revealed exactly when they are spoken. */
import { W, H, clamp, lerp, P, eOut, eIn, eInOut, eExpo, eBack, eQuint, rr, withT, text, measure, fitSize, cleanWord, realWeight, rgba, onColor, lum, mixHex, sparkle, rng, hash, grain } from './core.js';
import { drawIcon, hasIcon, iconFor } from './icons.js';

/* ---------- palettes ---------- */
export function palette(bg, b) {
  if (bg === 'brand') return { bg: b.primary, ink: onColor(b.primary, b.ink, '#FFFFFF'), soft: rgba(onColor(b.primary, b.ink, '#FFFFFF'), .72), key: lum(b.primary) > .45 ? b.ink : (lum(b.accent) > .55 ? b.accent : '#FFFFFF'), box: onColor(b.primary, b.ink, '#FFFFFF'), boxInk: b.primary, blob1: mixHex(b.primary, '#FFFFFF', .25), blob2: mixHex(b.primary, '#000000', .25), grid: rgba(onColor(b.primary), .07) };
  if (bg === 'blur') return { bg: '#111', ink: '#FFFFFF', soft: 'rgba(255,255,255,.72)', key: lum(b.accent) > .8 ? b.primary : b.accent, box: b.primary, boxInk: onColor(b.primary), blob1: b.primary, blob2: b.accent, grid: 'rgba(0,0,0,0)', dark: true };
  if (bg === 'dark') return { bg: '#0B0B0E', ink: '#FFFFFF', soft: 'rgba(255,255,255,.66)', key: lum(b.accent) > .8 ? b.primary : b.accent, box: b.primary, boxInk: onColor(b.primary), blob1: b.primary, blob2: mixHex(b.accent, b.primary, .5), grid: 'rgba(255,255,255,.05)', dark: true };
  return { bg: b.light || '#F6F4F0', ink: b.ink || '#0E0E10', soft: rgba(b.ink || '#0E0E10', .62), key: b.primary, box: b.primary, boxInk: onColor(b.primary), blob1: b.primary, blob2: lum(b.accent) > .85 ? mixHex(b.primary, '#FFFFFF', .5) : b.accent, grid: rgba(b.ink || '#000', .055) };
}

/* Light paper with soft gaussian colour blobs + a fine grid (the look the user favours). */
export function drawBg(g, kind, t, b, a = { x: 0, y: 0, w: W, h: H }, seed = 1) {
  const pal = palette(kind, b), R = rng(seed);
  g.save(); g.beginPath(); g.rect(a.x, a.y, a.w, a.h); g.clip();
  g.fillStyle = pal.bg; g.fillRect(a.x, a.y, a.w, a.h);
  const blobs = [[.15 + R() * .2, .12 + R() * .2, .55, pal.blob1, kind === 'light' ? .26 : .5], [.75 + R() * .15, .82 + R() * .1, .6, pal.blob2, kind === 'light' ? .22 : .4], [.85, .2, .35, pal.blob1, kind === 'light' ? .12 : .25]];
  for (const [bx, by, br, col, al] of blobs) {
    const x = a.x + a.w * (bx + Math.sin(t * .35 + bx * 9) * .04), y = a.y + a.h * (by + Math.cos(t * .3 + by * 7) * .03), r = Math.max(a.w, a.h) * br;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(col, al)); gr.addColorStop(.55, rgba(col, al * .35)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(a.x, a.y, a.w, a.h);
  }
  if (kind === 'dark') { // corner light leak, like the dark references
    const x = a.x + a.w * .1, y = a.y + a.h * .05, gr = g.createRadialGradient(x, y, 0, x, y, a.h * .6); gr.addColorStop(0, rgba(b.primary, .55)); gr.addColorStop(1, rgba(b.primary, 0)); g.fillStyle = gr; g.fillRect(a.x, a.y, a.w, a.h);
    const v = g.createRadialGradient(a.x + a.w / 2, a.y + a.h / 2, a.h * .2, a.x + a.w / 2, a.y + a.h / 2, a.h * .75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = v; g.fillRect(a.x, a.y, a.w, a.h);
  }
  g.restore();
  return pal;
}

/* ---------- helpers ---------- */
const disp = w => cleanWord(w.w, '?!%€$+');
const reveal = (t, w, d = .42) => P(t, w.s - .1, w.s - .1 + d);

/* word that rises out of a blur */
function riseWord(g, s, x, y, f, color, p, o = {}) {
  if (p <= 0) return;
  const e = eExpo(p);
  text(g, s, x, y + (1 - e) * f.size * .55, f, { color, alpha: clamp(p * 2.2) * (o.alpha ?? 1), blur: (1 - eOut(p)) * 16, align: o.align || 'center', shadow: o.shadow, glow: o.glow });
}
/* per-letter stagger (titles) */
function letters(g, s, cx, y, f, color, t, t0, o = {}) {
  const ch = [...s], ws = ch.map(c => measure(c, { ...f, ls: 0 })), tot = ws.reduce((a, b) => a + b, 0) + (f.ls ?? -0.02) * f.size * (ch.length - 1);
  let x = (o.align === 'left' ? cx : cx - tot / 2);
  ch.forEach((c, i) => {
    const p = P(t, t0 + i * (o.step ?? .028), t0 + i * (o.step ?? .028) + .5);
    if (p > 0 && c !== ' ') { const e = eExpo(p); text(g, c, x + ws[i] / 2, y + (1 - e) * f.size * .45, { ...f, ls: 0 }, { color, alpha: clamp(p * 2.5) * (o.alpha ?? 1), blur: (1 - eOut(p)) * 18, glow: o.glow, shadow: o.shadow }); }
    x += ws[i] + (f.ls ?? -0.02) * f.size;
  });
}
/* hand-drawn underline swoosh */
function swoosh(g, x, y, w, color, p, lw = 12) {
  if (p <= 0) return;
  g.save(); g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round';
  const len = w * 1.15; g.setLineDash([len, len]); g.lineDashOffset = len * (1 - eOut(p));
  g.beginPath(); g.moveTo(x - w / 2, y + 6); g.bezierCurveTo(x - w / 6, y - 10, x + w / 5, y + 18, x + w / 2, y - 4); g.stroke(); g.restore();
}
/* glossy badge with a line icon */
export function badge(g, name, cx, cy, r, col1, col2, p, rot = 0) {
  if (p <= 0) return;
  const s = eBack(p, 2.2);
  withT(g, cx, cy, s, rot * (1 - eOut(p)), () => {
    g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = r * .6; g.shadowOffsetY = r * .18;
    const gr = g.createRadialGradient(cx - r * .35, cy - r * .4, r * .1, cx, cy, r); gr.addColorStop(0, col1); gr.addColorStop(1, col2);
    g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = gr; g.fill(); g.restore();
    const hl = g.createRadialGradient(cx - r * .35, cy - r * .5, 0, cx - r * .35, cy - r * .5, r * .75); hl.addColorStop(0, 'rgba(255,255,255,.55)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = hl; g.fill();
    drawIcon(g, name, cx, cy, r * 1.0, onColor(col2), clamp(p * 1.4), 2);
  });
}

function fam(b, kind) { return kind === 'serif' ? b.serif : kind === 'caps' ? b.caps : kind === 'font' ? b.font : b.display; }
const F = (b, kind, w, size, it = false, ls) => { const f = fam(b, kind); return { fam: f, w: realWeight(f, w), size, it, ls: ls ?? (kind === 'serif' ? -.01 : -.035) }; };

/* ---------- templates ---------- */
function tplGiant(g, ev, t, b, pal, a) {
  const ws = ev.words, k = Math.max(0, ev.key), kw = ws[k];
  const before = ws.slice(0, k), after = ws.slice(k + 1);
  const ks = disp(kw).toUpperCase();
  const kf = F(b, 'display', 900, 0, false, -.04); kf.size = fitSize(ks, kf, a.w * .86, a.h * .2, 60);
  const sf = F(b, 'serif', 400, Math.min(84, a.w * .075), true);
  const cy = a.y + a.h * .5;
  const line = (arr, y) => { const items = arr.map(w => ({ w, s: disp(w), m: measure(disp(w), sf) })); const gap = sf.size * .28, tot = items.reduce((x, i) => x + i.m, 0) + gap * (items.length - 1); let x = a.x + a.w / 2 - tot / 2; for (const it of items) { riseWord(g, it.s, x + it.m / 2, y, sf, pal.soft, reveal(t, it.w)); x += it.m + gap; } };
  if (before.length) line(before, cy - kf.size * .78);
  letters(g, ks, a.x + a.w / 2, cy, kf, pal.key, t, kw.s - .12, { glow: pal.dark ? { color: pal.key, blur: 40 } : null });
  swoosh(g, a.x + a.w / 2, cy + kf.size * .55, measure(ks, kf) * .8, pal.dark ? '#FFFFFF' : (pal.key === b.primary ? (lum(b.accent) > .85 ? b.ink : b.accent) : b.primary), P(t, kw.s + .25, kw.s + .75), Math.max(8, kf.size * .06));
  if (after.length) line(after, cy + kf.size * .95);
  // floating sparkles
  const R = rng(ev.n * 7 + 3);
  for (let i = 0; i < 3; i++) { const p = eBack(P(t, kw.s + .1 + i * .08, kw.s + .5 + i * .08)); const sx = a.x + a.w * (.18 + R() * .64), sy = cy + (R() > .5 ? -1 : 1) * kf.size * (.75 + R() * .5); sparkle(g, sx + Math.sin(t * 2 + i) * 6, sy + Math.cos(t * 1.7 + i) * 6, 14 + R() * 12, i % 2 ? pal.key : (pal.dark ? '#fff' : b.primary), clamp(p) * .9, t * .6 + i); }
}

function tplStack(g, ev, t, b, pal, a) {
  // biggest size that keeps the phrase on 3 lines max (short phrases get huge type)
  let f, kf, items, gap, lines; const maxW = a.w * .84;
  for (const size of [Math.min(168, a.h * .13), 148, 130, 116, 104, 92, 80]) {
    f = F(b, 'display', 800, size, false, -.04); kf = F(b, 'serif', 400, size * 1.12, true, -.01);
    items = ev.words.map((w, i) => { const isK = i === ev.key; const s = disp(w); const ff = isK ? kf : f; return { w, s, f: ff, m: measure(s, ff), isK }; });
    gap = f.size * .26; lines = []; let cur = [], cw = 0;
    for (const it of items) { if (cur.length && cw + gap + it.m > maxW) { lines.push(cur); cur = []; cw = 0; } cur.push(it); cw += (cur.length > 1 ? gap : 0) + it.m; }
    if (cur.length) lines.push(cur);
    if (lines.length <= 3 && Math.max(...items.map(i => i.m)) <= maxW) break;
  }
  const lh = f.size * 1.08, tot = lines.length * lh, x0 = a.x + a.w * .08;
  lines.forEach((ln, li) => {
    let x = x0; const y = a.y + a.h / 2 - tot / 2 + lh * (li + .5);
    for (const it of ln) {
      const p = reveal(t, it.w);
      if (it.isK) {
        const kp = eExpo(P(t, it.w.s - .05, it.w.s + .3));
        if (kp > 0) { g.save(); rr(g, x - 14, y - it.f.size * .6, (it.m + 28) * kp, it.f.size * 1.2, 16); g.fillStyle = pal.box; g.fill(); g.restore(); }
        riseWord(g, it.s, x + it.m / 2, y, it.f, pal.boxInk, p);
      } else riseWord(g, it.s, x + it.m / 2, y, it.f, pal.ink, p);
      x += it.m + gap;
    }
  });
  // dashed label in the corner
  const lp = eOut(P(t, ev.s + .1, ev.s + .5));
  if (lp > 0) { g.save(); g.globalAlpha = lp; g.setLineDash([10, 8]); g.strokeStyle = pal.soft; g.lineWidth = 2.5; rr(g, x0, a.y + a.h / 2 - tot / 2 - 120, 150, 54, 27); g.stroke(); g.restore(); text(g, String(ev.n + 1).padStart(2, '0'), x0 + 75, a.y + a.h / 2 - tot / 2 - 93, F(b, 'font', 700, 28, false, .05), { color: pal.soft, alpha: lp }); }
}

function tplNumber(g, ev, t, b, pal, a) {
  const all = ev.words.map(disp).join(' ');
  const m = all.match(/(\d[\d\s.,]*)(\s*(%|€|\$|k|m|fcfa|francs?|euros?|ans|jours|heures|minutes|clients|vues|personnes)?)/i);
  const numStr = m ? m[1].trim() : '0', unit = m && m[2] ? m[2].trim() : '';
  const target = parseFloat(numStr.replace(/\s/g, '').replace(',', '.')) || 0;
  const isYear = /^(19|20)\d\d$/.test(numStr.replace(/\s/g, ''));
  const numWord = ev.words.find(w => /\d/.test(w.w)) || ev.words[0];
  const cp = eQuint(P(t, numWord.s - .1, numWord.s + .75));
  const from = isYear ? target - 30 : 0, v = lerp(from, target, cp);
  const decimals = (numStr.split(/[.,]/)[1] || '').length;
  let s = decimals ? v.toFixed(decimals).replace('.', ',') : Math.round(v).toLocaleString('fr-FR').replace(/ /g, ' ');
  if (isYear) s = String(Math.round(v));
  const nf = F(b, 'display', 900, 0, false, -.05); nf.size = fitSize(s + (unit.length <= 2 ? unit : ''), nf, a.w * .82, a.h * .24, 80);
  const cy = a.y + a.h * .44, ap = clamp(P(t, numWord.s - .15, numWord.s + .1) * 1.5);
  withT(g, a.x + a.w / 2, cy, .85 + .15 * eBack(ap), 0, () => text(g, s + (unit.length <= 2 ? unit : ''), a.x + a.w / 2, cy, nf, { color: pal.key, alpha: ap, blur: (1 - ap) * 14, glow: pal.dark ? { color: pal.key, blur: 50 } : null }));
  // remaining words keep their spoken order; a long unit ("jours", "clients") is shown in caps
  const sf = F(b, 'display', 700, Math.min(66, a.w * .062), false, -.03);
  const isUnit = w => unit.length > 2 && cleanWord(w.w, '').toLowerCase().startsWith(unit.toLowerCase());
  const items = ev.words.filter(w => !/\d/.test(w.w)).map(w => { const s2 = isUnit(w) ? disp(w).toUpperCase() : disp(w); return { s: s2, m: measure(s2, sf), w }; });
  const gap = sf.size * .28; let lines = [[]], lw = [0];
  for (const it of items) { const L = lines.length - 1; if (lines[L].length && lw[L] + gap + it.m > a.w * .82) { lines.push([]); lw.push(0); } lines[lines.length - 1].push(it); lw[lw.length - 1] += (lines[lines.length - 1].length > 1 ? gap : 0) + it.m; }
  lines.forEach((ln, li) => { let x = a.x + a.w / 2 - lw[li] / 2; const y = cy + nf.size * .72 + li * sf.size * 1.15; for (const it of ln) { riseWord(g, it.s, x + it.m / 2, y, sf, pal.ink, reveal(t, it.w)); x += it.m + gap; } });
  // ticker bars
  const bp = eOut(P(t, numWord.s, numWord.s + .8));
  for (let i = 0; i < 5; i++) { const bh = (40 + i * 34) * bp, bx = a.x + a.w / 2 - 150 + i * 64; g.save(); g.globalAlpha = .9; rr(g, bx, cy - nf.size * .62 - bh - 30, 40, bh, 10); g.fillStyle = i === 4 ? pal.key : rgba(pal.ink, .16); g.fill(); g.restore(); }
}

function tplIcon(g, ev, t, b, pal, a) {
  const k = Math.max(0, ev.key), kw = ev.words[k], name = iconFor(cleanWord(kw.w, '').toLowerCase().replace(/^(l|d|j|qu|n|s|m|t|c)['’]/, '')) || 'sparkles';
  const cy = a.y + a.h * .4, r = Math.min(a.w, a.h) * .16;
  if (hasIcon(name)) {
    // orbit ring
    const op = eOut(P(t, kw.s - .3, kw.s + .4));
    if (op > 0) { g.save(); g.globalAlpha = op * .8; g.strokeStyle = pal.key; g.lineWidth = 3; g.setLineDash([8, 14]); g.lineDashOffset = -t * 40; g.beginPath(); g.arc(a.x + a.w / 2, cy, r * 1.55 * (.8 + .2 * op), 0, 7); g.stroke(); g.restore();
      g.save(); g.globalAlpha = op; g.fillStyle = pal.key; const ang = t * 1.4; g.beginPath(); g.arc(a.x + a.w / 2 + Math.cos(ang) * r * 1.55, cy + Math.sin(ang) * r * 1.55, 10, 0, 7); g.fill(); g.restore(); }
    badge(g, name, a.x + a.w / 2, cy, r, mixHex(b.primary, '#FFFFFF', .35), b.primary, P(t, kw.s - .25, kw.s + .25), -.4);
  }
  const ks = disp(kw).toUpperCase(); const kf = F(b, 'display', 900, 0, false, -.04); kf.size = fitSize(ks, kf, a.w * .8, a.h * .1, 50);
  letters(g, ks, a.x + a.w / 2, cy + r * 1.95 + kf.size * .2, kf, pal.ink, t, kw.s);
  const others = ev.words.filter((_, i) => i !== k), sf = F(b, 'serif', 400, Math.min(70, a.w * .066), true);
  const items = others.map(w => ({ w, s: disp(w), m: measure(disp(w), sf) })), gap = sf.size * .26, tot = items.reduce((x, i) => x + i.m, 0) + gap * Math.max(0, items.length - 1);
  if (tot < a.w * .9) { let x = a.x + a.w / 2 - tot / 2; for (const it of items) { riseWord(g, it.s, x + it.m / 2, cy + r * 1.95 + kf.size * 1.05, sf, pal.soft, reveal(t, it.w)); x += it.m + gap; } }
}

function tplQuote(g, ev, t, b, pal, a) {
  const f = F(b, 'serif', 400, Math.min(92, a.w * .085), true, -.01);
  const kf = F(b, 'display', 900, f.size * .92, false, -.035);
  const items = ev.words.map((w, i) => { const isK = i === ev.key; const s = isK ? disp(w).toUpperCase() : disp(w); const ff = isK ? kf : f; return { w, s, f: ff, m: measure(s, ff), isK }; });
  const gap = f.size * .26, lines = []; let cur = [], cw = 0;
  for (const it of items) { if (cur.length && cw + gap + it.m > a.w * .8) { lines.push({ it: cur, w: cw }); cur = []; cw = 0; } cur.push(it); cw += (cur.length > 1 ? gap : 0) + it.m; }
  if (cur.length) lines.push({ it: cur, w: cw });
  const lh = f.size * 1.15, tot = lines.length * lh, top = a.y + a.h / 2 - tot / 2;
  const qp = eBack(P(t, ev.s, ev.s + .45));
  if (qp > 0) text(g, '“', a.x + a.w / 2, top - f.size * .55, F(b, 'serif', 400, f.size * 2.4, false), { color: pal.key, alpha: clamp(qp), blur: (1 - clamp(qp)) * 10 });
  lines.forEach((ln, li) => { let x = a.x + a.w / 2 - ln.w / 2; const y = top + lh * (li + .5); for (const it of ln.it) { riseWord(g, it.s, x + it.m / 2, y, it.f, it.isK ? pal.key : pal.ink, reveal(t, it.w)); x += it.m + gap; } });
}

/* white checklist card: the keyword is the title, the other strong words tick in one by one as they are spoken */
const STOPL = /^(le|la|les|un|une|des|du|de|et|ou|à|au|aux|en|dans|sur|pour|avec|sans|ce|cette|ces|qui|que|est|sont|pas|plus|très|mais|donc|car|si|comme|alors|aussi|the|and|for|with|you|your|that|this|are|was)$/i;
function tplList(g, ev, t, b, pal, a) {
  const k = Math.max(0, ev.key), kw = ev.words[k];
  const items = ev.words.filter((w, i) => i !== k && !STOPL.test(disp(w)) && disp(w).length > 2).slice(0, 3);
  const cw = a.w * .62, ch = a.h * .36, cx = a.x + a.w / 2, cy = a.y + a.h * .47, x0 = cx - cw / 2, y0 = cy - ch / 2;
  const ip = eBack(P(t, ev.s, ev.s + .45), 1.3); if (ip <= 0) return;
  withT(g, cx, cy, .82 + .18 * ip, -.03 * (1 - ip), () => {
    g.save(); g.globalAlpha = clamp(ip * 2); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 60; g.shadowOffsetY = 24; rr(g, x0, y0, cw, ch, 34); g.fillStyle = '#FFFFFF'; g.fill(); g.restore();
    g.save(); rr(g, x0, y0, cw, ch, 34); g.clip(); g.globalAlpha = .1; g.fillStyle = b.primary; g.beginPath(); g.arc(x0 + cw * .95, y0 + ch * 1.02, cw * .55, 0, 7); g.fill(); g.restore();
    const title = disp(kw).charAt(0).toUpperCase() + disp(kw).slice(1);
    const tf = F(b, 'display', 800, 0, false, -.03); tf.size = fitSize(title, tf, cw * .8, ch * .2, 40);
    text(g, title, x0 + cw * .1, y0 + ch * .2, tf, { color: b.primary, align: 'left', alpha: clamp(ip * 2) });
    const lf = F(b, 'font', 500, Math.min(54, tf.size * .62), false, -.01), lh = lf.size * 1.65;
    items.forEach((w, i) => {
      const p = eOut(P(t, w.s - .15, w.s + .25)); if (p <= 0) return;
      const y = y0 + ch * .2 + tf.size * .9 + lh * (i + .6), x = x0 + cw * .1;
      g.save(); g.globalAlpha = p; g.fillStyle = b.primary; g.beginPath(); g.arc(x + lf.size * .4, y, lf.size * .4 * eBack(p, 2), 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = lf.size * .11; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x + lf.size * .22, y); g.lineTo(x + lf.size * .36, y + lf.size * .14); g.lineTo(x + lf.size * .6, y - lf.size * .14); g.stroke(); g.restore();
      text(g, disp(w).charAt(0).toUpperCase() + disp(w).slice(1), x + lf.size * 1.15 + (1 - p) * 30, y, lf, { color: '#1A1A22', align: 'left', alpha: p });
    });
  });
}

/* animated search bar: the phrase is typed into a rounded search field, keyword in colour, gradient underline + blinking caret */
function tplSearch(g, ev, t, b, pal, a) {
  const k = Math.max(0, ev.key), cx = a.x + a.w / 2, cy = a.y + a.h * .46;
  const bw = a.w * .88, bh = Math.min(200, a.h * .11), x0 = cx - bw / 2;
  const ip = eBack(P(t, ev.s, ev.s + .45), 1.2); if (ip <= 0) return;
  withT(g, cx, cy, .7 + .3 * ip, 0, () => {
    g.save(); g.globalAlpha = clamp(ip * 2); g.shadowColor = rgba(b.primary, .28); g.shadowBlur = 50; g.shadowOffsetY = 18; rr(g, x0, cy - bh / 2, bw, bh, bh / 2); g.fillStyle = '#FFFFFF'; g.fill(); g.restore();
    g.save(); g.globalAlpha = clamp(ip * 2) * .9; g.lineWidth = 3; g.strokeStyle = rgba(b.primary, .25); rr(g, x0, cy - bh / 2, bw, bh, bh / 2); g.stroke(); g.restore();
    // magnifier
    const mx = x0 + bh * .55, r = bh * .17; g.save(); g.globalAlpha = clamp(ip * 2); g.strokeStyle = b.primary; g.lineWidth = bh * .06; g.lineCap = 'round';
    g.beginPath(); g.arc(mx, cy - r * .25, r, 0, 7); g.stroke(); g.beginPath(); g.moveTo(mx + r * .7, cy + r * .45); g.lineTo(mx + r * 1.5, cy + r * 1.25); g.stroke(); g.restore();
    // typed text (characters appear as the words are spoken)
    const tx = x0 + bh * 1.05, maxW = bw - bh * 1.5;
    const sf = F(b, 'font', 600, bh * .36, false, -.01), kf = F(b, 'display', 800, bh * .44, false, -.02);
    const parts = ev.words.map((w, i) => ({ w, s: disp(w), f: i === k ? kf : sf, key: i === k }));
    let tot = parts.reduce((x, p) => x + measure(p.s + ' ', p.f), 0); const sc = Math.min(1, maxW / Math.max(1, tot));
    let x = tx, caretX = tx;
    for (const p of parts) {
      const f = { ...p.f, size: p.f.size * sc }, d = Math.max(.12, Math.min(.45, (p.w.e - p.w.s) || .3));
      const n = Math.floor([...p.s].length * clamp((t - (p.w.s - .05)) / d)); if (n <= 0) break;
      const vis = [...p.s].slice(0, n).join('');
      text(g, vis, x, cy, f, { color: p.key ? b.primary : '#2A2A33', align: 'left' });
      const wv = measure(vis, f); caretX = x + wv;
      if (p.key && n === [...p.s].length) { // gradient underline under the keyword
        const up = eOut(P(t, p.w.e, p.w.e + .35)); if (up > 0) { const ug = g.createLinearGradient(x, 0, x + wv, 0); ug.addColorStop(0, mixHex(b.primary, '#FFFFFF', .45)); ug.addColorStop(1, b.primary); g.save(); g.strokeStyle = ug; g.lineWidth = Math.max(4, f.size * .09); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, cy + f.size * .62); g.lineTo(x + wv * up, cy + f.size * .62); g.stroke(); g.restore(); }
      }
      x += measure(p.s + ' ', f);
    }
    if (Math.floor(t * 2.2) % 2 === 0) { g.save(); g.fillStyle = b.primary; g.fillRect(caretX + 4, cy - bh * .2, Math.max(3, bh * .025), bh * .4); g.restore(); }
  });
}

/* ================================================================ explainer illustrations (white background)
   Like the motion-design inserts of YouTube explainers: the speaker disappears, a clean white scene explains the idea. */
const icoOf = w => { const n = iconFor(cleanWord(w.w, '').toLowerCase().replace(/^(l|d|j|qu|n|s|m|t|c)['’]/, '')); return n && hasIcon(n) ? n : null; };
const FALLBACK_ICONS = ['sparkles', 'lightbulb', 'target', 'trending-up', 'users', 'trophy'];
const anyIcon = (w, i) => icoOf(w) || FALLBACK_ICONS.filter(hasIcon)[i % Math.max(1, FALLBACK_ICONS.filter(hasIcon).length)] || null;
const capFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
const contentWords = ev => ev.words.filter(w => !STOPL.test(disp(w)) && disp(w).length > 2);
const softFill = (b, a = .1) => rgba(b.primary, a);
function arrowPath(g, pts, p, color, lw) {
  // draws a polyline progressively, with an arrow head at the end once complete
  if (p <= 0 || pts.length < 2) return;
  let len = 0; const segs = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); len += l; }
  g.save(); g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
  g.setLineDash([len, len]); g.lineDashOffset = len * (1 - eOut(p));
  g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i]); g.stroke(); g.setLineDash([]);
  if (p > .85) {
    const [x1, y1] = pts[pts.length - 2], [x2, y2] = pts[pts.length - 1], an = Math.atan2(y2 - y1, x2 - x1), h = lw * 3.2, q = clamp((p - .85) / .15);
    g.globalAlpha *= q; g.fillStyle = color; g.beginPath(); g.moveTo(x2, y2);
    g.lineTo(x2 - h * Math.cos(an - .5), y2 - h * Math.sin(an - .5)); g.lineTo(x2 - h * Math.cos(an + .5), y2 - h * Math.sin(an + .5)); g.closePath(); g.fill();
  }
  g.restore();
}
function iconDisc(g, b, name, cx, cy, r, p, filled = false) {
  if (p <= 0) return;
  const s = eBack(clamp(p * 1.4), 1.8);
  withT(g, cx, cy, s, 0, () => {
    g.save(); g.shadowColor = rgba(b.primary, .25); g.shadowBlur = r * .5; g.shadowOffsetY = r * .12;
    g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = filled ? b.primary : '#FFFFFF'; g.fill(); g.restore();
    if (!filled) { g.save(); g.lineWidth = Math.max(3, r * .05); g.strokeStyle = softFill(b, .35); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); g.restore(); }
    if (name) drawIcon(g, name, cx, cy, r * 1.05, filled ? onColor(b.primary) : b.primary, clamp(p * 1.2 - .1), 2);
  });
}
function pill(g, b, s, cx, cy, f, p, strong = false) {
  if (p <= 0) return;
  const w = measure(s, f) + f.size * 1.2, h = f.size * 1.7, e = eBack(clamp(p * 1.5), 1.6);
  withT(g, cx, cy, e, 0, () => {
    g.save(); g.globalAlpha *= clamp(p * 2); g.shadowColor = 'rgba(0,0,0,.12)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
    rr(g, cx - w / 2, cy - h / 2, w, h, h / 2); g.fillStyle = strong ? b.primary : '#FFFFFF'; g.fill(); g.restore();
    text(g, s, cx, cy + 1, f, { color: strong ? onColor(b.primary) : (b.ink || '#111'), alpha: clamp(p * 2) });
  });
}

/* 1. concept: a big icon drawn line by line, the idea as a title, related ideas around it */
function tplConcept(g, ev, t, b, pal, a) {
  const k = Math.max(0, ev.key), kw = ev.words[k], land = a.w > a.h;
  const cx = a.x + a.w / 2, cy = a.y + a.h * (land ? .42 : .38), r = Math.min(a.w, a.h) * (land ? .17 : .2);
  const p0 = P(t, ev.s, ev.s + .5);
  // soft halo rings
  for (let i = 0; i < 3; i++) { const q = eOut(P(t, ev.s + i * .12, ev.s + .8 + i * .12)); if (q <= 0) continue; g.save(); g.globalAlpha = (.5 - i * .14) * q; g.strokeStyle = softFill(b, .5); g.lineWidth = 2; g.setLineDash([6, 10]); g.lineDashOffset = -t * 30 * (i % 2 ? 1 : -1); g.beginPath(); g.arc(cx, cy, r * (1.35 + i * .32) * (.85 + .15 * q), 0, 7); g.stroke(); g.restore(); }
  // satellites: other important words
  const sats = contentWords(ev).filter(w => w !== kw).slice(0, 3), sf = F(b, 'font', 700, Math.min(44, a.w * .042));
  sats.forEach((w, i) => {
    const an = -Math.PI / 2 + (i - (sats.length - 1) / 2) * (land ? 1.15 : .95) + Math.PI, rad = r * (land ? 2.25 : 1.95);
    const sx = cx + Math.cos(an) * rad * (land ? 1.5 : 1), sy = cy - Math.sin(an) * rad * .2 + r * (land ? .2 : 1.55) * (i % 2 ? 1 : .55);
    const q = P(t, w.s - .15, w.s + .35);
    arrowPath(g, [[cx, cy], [sx, sy]], q, softFill(b, .45), 3);
    const ic = icoOf(w);
    if (ic) iconDisc(g, b, ic, sx, sy - sf.size * 1.4, sf.size * 1.05, q);
    pill(g, b, capFirst(disp(w)), sx, sy, sf, q);
  });
  iconDisc(g, b, anyIcon(kw, ev.n), cx, cy, r, p0, true);
  const tf = F(b, 'display', 800, 0, false, -.03), ts = capFirst(disp(kw)); tf.size = fitSize(ts, tf, a.w * .8, a.h * .09, 40);
  letters(g, ts, cx, cy + r * (land ? 1.55 : 1.45) + tf.size * .4, tf, b.ink || '#111', t, kw.s - .1);
  swoosh(g, cx, cy + r * (land ? 1.55 : 1.45) + tf.size * .95, measure(ts, tf) * .7, b.primary, P(t, kw.s + .3, kw.s + .8), Math.max(6, tf.size * .07));
}

/* 2. steps: 1 → 2 → 3, an arrow draws itself between the steps as they are spoken */
function tplSteps(g, ev, t, b, pal, a) {
  const LINK = /^(d.abord|ensuite|puis|enfin|premi(è|e)rement|deuxi(è|e)mement|troisi(è|e)mement|choisir|faut|faire|comment)$/i;
  let items = contentWords(ev).filter(w => !LINK.test(cleanWord(w.w, '')) && !/\?$/.test(w.w)).slice(0, 4); if (items.length < 1) items = contentWords(ev).slice(0, 3); if (!items.length) items = ev.words.slice(-1);
  const n = items.length, land = a.w > a.h, f = F(b, 'display', 800, Math.min(56, a.w * (land ? .032 : .06)));
  const r = Math.min(a.w, a.h) * (land ? .1 : (n <= 2 ? .13 : .1));
  const pos = items.map((_, i) => land
    ? [a.x + a.w * ((i + .5) / n), a.y + a.h * .45]
    : (n === 1 ? [a.x + a.w / 2, a.y + a.h * .42] : [a.x + a.w * (i % 2 ? .66 : .34), a.y + a.h * (.22 + .56 * (i / Math.max(1, n - 1)))]));
  const tag = F(b, 'font', 800, r * .42);
  items.forEach((w, i) => {
    const q = P(t, w.s - .2, w.s + .3);
    if (i > 0) { const [x1, y1] = pos[i - 1], [x2, y2] = pos[i], d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d; arrowPath(g, [[x1 + ux * r * 1.2, y1 + uy * r * 1.2], [x2 - ux * r * 1.3, y2 - uy * r * 1.3]], P(t, w.s - .45, w.s - .05), b.primary, Math.max(4, r * .07)); }
    const [x, y] = pos[i];
    iconDisc(g, b, anyIcon(w, i), x, y, r, q, i === n - 1);
    // number badge
    if (q > 0) { const bx = x + r * .72, by = y - r * .72; withT(g, bx, by, eBack(clamp(q * 1.6), 2), 0, () => { g.save(); g.beginPath(); g.arc(bx, by, r * .34, 0, 7); g.fillStyle = b.ink || '#111'; g.fill(); g.restore(); text(g, String(i + 1), bx, by + 1, tag, { color: '#FFFFFF' }); }); }
    riseWord(g, capFirst(disp(w)), x, y + r + f.size * .9, f, b.ink || '#111', q);
  });
}

/* 3. versus: two panels face to face, a "VS" badge pops in the middle */
function tplVersus(g, ev, t, b, pal, a) {
  const txt = ev.words.map(w => cleanWord(w.w, '').toLowerCase());
  const cut = txt.findIndex(x => /^(vs|versus|contre|ou|plutôt|lieu|mais)$/.test(x));
  const cw = contentWords(ev);
  let A = cw[0], B = cw[cw.length - 1];
  if (cut > 0) { const left = ev.words.slice(0, cut).filter(w => cw.includes(w)), right = ev.words.slice(cut + 1).filter(w => cw.includes(w)); if (left.length) A = left[left.length - 1]; if (right.length) B = right[0]; }
  if (!A || !B || A === B) { A = ev.words[0]; B = ev.words[ev.words.length - 1]; }
  const land = a.w > a.h, f = F(b, 'display', 800, 0, false, -.03);
  const panels = land ? [[a.x + a.w * .04, a.y + a.h * .14, a.w * .44, a.h * .72], [a.x + a.w * .52, a.y + a.h * .14, a.w * .44, a.h * .72]]
    : [[a.x + a.w * .08, a.y + a.h * .1, a.w * .84, a.h * .38], [a.x + a.w * .08, a.y + a.h * .52, a.w * .84, a.h * .38]];
  [[A, 0], [B, 1]].forEach(([w, i]) => {
    const [x, y, pw, ph] = panels[i], q = P(t, (i ? w.s : ev.s) - .15, (i ? w.s : ev.s) + .35), e = eExpo(q);
    if (q <= 0) return;
    g.save(); g.globalAlpha = clamp(q * 2); const off = (1 - e) * (land ? (i ? 60 : -60) : (i ? 60 : -60));
    g.translate(land ? off : 0, land ? 0 : off);
    g.shadowColor = 'rgba(0,0,0,.10)'; g.shadowBlur = 40; g.shadowOffsetY = 14; rr(g, x, y, pw, ph, 34); g.fillStyle = i ? '#FFFFFF' : softFill(b, .12); g.fill(); g.restore();
    g.save(); g.translate(land ? off : 0, land ? 0 : off);
    const ic = anyIcon(w, i + 2), r = Math.min(pw, ph) * .2;
    iconDisc(g, b, ic, x + pw / 2, y + ph * .4, r, q, i === 1);
    const s = capFirst(disp(w)), ff = { ...f, size: fitSize(s, f, pw * .82, ph * .2, 30) };
    text(g, s, x + pw / 2, y + ph * .4 + r + ff.size * .9, ff, { color: b.ink || '#111', alpha: clamp(q * 2) });
    g.restore();
  });
  const vq = P(t, B.s - .35, B.s);
  if (vq > 0) { const vx = a.x + a.w / 2, vy = land ? a.y + a.h / 2 : a.y + a.h * .5, vr = Math.min(a.w, a.h) * .075; withT(g, vx, vy, eBack(clamp(vq * 1.3), 2.6), -.12 * (1 - vq), () => { g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 30; g.beginPath(); g.arc(vx, vy, vr, 0, 7); g.fillStyle = b.ink || '#111'; g.fill(); g.restore(); text(g, 'VS', vx, vy + 2, F(b, 'display', 900, vr * .8, true), { color: '#FFFFFF' }); }); }
}

/* 4. chart: bars grow (or fall), the key number counts up, a trend arrow draws over the top */
function tplChart(g, ev, t, b, pal, a) {
  const txt = ev.words.map(w => w.w).join(' '), down = /(baiss|chut|perd|diminu|moins|recul|tomb)/i.test(txt);
  const numW = ev.words.find(w => /\d/.test(w.w)), k = Math.max(0, ev.key), kw = ev.words[k];
  const land = a.w > a.h, cx = a.x + a.w / 2;
  const top = a.y + a.h * (land ? .14 : .16), chartW = a.w * (land ? .62 : .8), chartH = a.h * (land ? .5 : .36), x0 = cx - chartW / 2, base = top + a.h * (land ? .22 : .2) + chartH;
  // headline: the number (counting) or the keyword
  const hf = F(b, 'display', 900, 0, false, -.04);
  if (numW) {
    const raw = disp(numW), m = raw.match(/[\d][\d\s.,]*/), target = m ? parseFloat(m[0].replace(/[\s.]/g, '').replace(',', '.')) || 0 : 0;
    const p = eOut(P(t, Math.min(numW.s - .2, ev.s + .1), Math.min(numW.s + .35, ev.e - .5))), v = Math.round(target * p), s = m ? raw.replace(m[0], v.toLocaleString('fr-FR')) : raw;
    hf.size = fitSize(raw, hf, a.w * .7, a.h * .11, 60); text(g, s, cx, top + hf.size * .5, hf, { color: b.primary, alpha: clamp(p * 3) });
  } else { const s = capFirst(disp(kw)); hf.size = fitSize(s, hf, a.w * .8, a.h * .09, 50); letters(g, s, cx, top + hf.size * .5, hf, b.ink || '#111', t, kw.s - .1); }
  // axis
  const ap = eOut(P(t, ev.s, ev.s + .4));
  g.save(); g.strokeStyle = rgba(b.ink || '#111', .18); g.lineWidth = 3; g.beginPath(); g.moveTo(x0, base); g.lineTo(x0 + chartW * ap, base); g.stroke(); g.restore();
  const N = 6, gap = chartW * .05, bw = (chartW - gap * (N - 1)) / N, R = rng(ev.n * 11 + 7);
  const hs = Array.from({ length: N }, (_, i) => { const tr = (i + 1) / N; return clamp((down ? 1.05 - tr * .8 : .18 + tr * .82) + (R() - .5) * .12, .08, 1); });
  const tops = [];
  hs.forEach((h, i) => {
    const q = eOut(P(t, ev.s + .2 + i * .09, ev.s + .75 + i * .09)), bh = chartH * h * q, x = x0 + i * (bw + gap);
    const last = down ? i === 0 : i === N - 1;
    g.save(); rr(g, x, base - bh, bw, bh, Math.min(14, bw * .25)); g.fillStyle = last ? b.primary : softFill(b, .22 + .06 * i); g.fill(); g.restore();
    tops.push([x + bw / 2, base - chartH * h - 26]);
  });
  arrowPath(g, tops, P(t, ev.s + .8, ev.s + 1.5), b.ink || '#111', 5);
  if (!numW) return;
  const lf = F(b, 'font', 600, Math.min(40, a.w * .038)), rest = ev.words.filter(w => w !== numW).map(disp).join(' ');
  riseWord(g, rest.length > 40 ? rest.slice(0, 38) + '…' : rest, cx, base + lf.size * 1.6, lf, rgba(b.ink || '#111', .7), P(t, ev.s + .3, ev.s + .8));
}

/* 5. cause → effect: one idea leads to the next */
function tplCause(g, ev, t, b, pal, a) {
  const cw = contentWords(ev), txt = ev.words.map(w => cleanWord(w.w, '').toLowerCase());
  const cut = txt.findIndex(x => /^(donc|alors|résultat|ainsi|pour|grâce|car|parce)$/.test(x));
  let A = cw[0], B = cw[cw.length - 1];
  if (cut > 0) { const l = ev.words.slice(0, cut).filter(w => cw.includes(w)), r = ev.words.slice(cut + 1).filter(w => cw.includes(w)); if (l.length) A = l[l.length - 1]; if (r.length) B = r[r.length - 1]; }
  if (!A || !B || A === B) { A = ev.words[0]; B = ev.words[ev.words.length - 1]; }
  const land = a.w > a.h, f = F(b, 'display', 800, Math.min(60, a.w * (land ? .036 : .065)), false, -.03);
  const bw = land ? a.w * .3 : a.w * .7, bh = land ? a.h * .42 : a.h * .22;
  const P1 = land ? [a.x + a.w * .22, a.y + a.h * .5] : [a.x + a.w / 2, a.y + a.h * .27], P2 = land ? [a.x + a.w * .78, a.y + a.h * .5] : [a.x + a.w / 2, a.y + a.h * .73];
  [[A, P1, 0], [B, P2, 1]].forEach(([w, [x, y], i]) => {
    const q = P(t, (i ? w.s : ev.s) - .15, (i ? w.s : ev.s) + .35); if (q <= 0) return;
    withT(g, x, y, .9 + .1 * eBack(q), 0, () => {
      g.save(); g.globalAlpha = clamp(q * 2); g.shadowColor = 'rgba(0,0,0,.1)'; g.shadowBlur = 40; g.shadowOffsetY = 14; rr(g, x - bw / 2, y - bh / 2, bw, bh, 30); g.fillStyle = i ? b.primary : '#FFFFFF'; g.fill(); g.restore();
      const r = Math.min(bw, bh) * .2; iconDisc(g, b, anyIcon(w, i + 3), x, y - bh * .14, r, q, false);
      const s = capFirst(disp(w)), ff = { ...f, size: fitSize(s, f, bw * .84, bh * .22, 26) };
      text(g, s, x, y + bh * .27, ff, { color: i ? onColor(b.primary) : (b.ink || '#111'), alpha: clamp(q * 2) });
    });
  });
  const d = land ? [[P1[0] + bw / 2 + 20, P1[1]], [P2[0] - bw / 2 - 24, P2[1]]] : [[P1[0], P1[1] + bh / 2 + 20], [P2[0], P2[1] - bh / 2 - 24]];
  arrowPath(g, d, P(t, B.s - .5, B.s - .05), b.ink || '#111', 6);
}

const TPL = { giant: tplGiant, stack: tplStack, number: tplNumber, icon: tplIcon, quote: tplQuote, list: tplList, search: tplSearch,
  concept: tplConcept, steps: tplSteps, versus: tplVersus, chart: tplChart, cause: tplCause };
export const ILLUS = ['concept', 'steps', 'versus', 'chart', 'cause'];


/** Draw a full scene (background + template). */
export function drawScene(g, ev, t, b, a = { x: 0, y: 0, w: W, h: H }, withBg = true) {
  const pal = withBg ? drawBg(g, ev.bg, t, b, a, ev.n * 13 + 5) : palette(ev.bg, b);
  (TPL[ev.tpl] || tplGiant)(g, ev, t, b, pal, a);
  return pal;
}

/* ---------- end card ---------- */
export function drawEnd(g, ev, t, b, logoImg, settings) {
  const pal = drawBg(g, 'light', t, b, { x: 0, y: 0, w: W, h: H }, 99);
  const p = P(t, ev.s + .1, ev.s + .7);
  if (logoImg) {
    const s = eBack(p, 1.6), lw = Math.min(560, logoImg.width * (380 / logoImg.height)), lh = lw * logoImg.height / logoImg.width;
    withT(g, W / 2, H * .4, .6 + .4 * s, 0, () => { g.save(); g.globalAlpha = clamp(p * 2); g.drawImage(logoImg, W / 2 - lw / 2, H * .4 - lh / 2, lw, lh); g.restore(); });
  } else {
    const title = (settings.handle || String(b.name || '').replace(/\s*\(.*\)\s*/g, '') || 'Merci').trim();
    const tf = F(b, 'display', 900, 0, false, -.03); tf.size = fitSize(title, tf, W * .8, 130, 50);
    letters(g, title, W / 2, H * .4, tf, pal.ink, t, ev.s + .1);
  }
  const cta = settings.cta || 'Abonne-toi pour la suite';
  const cf = F(b, 'display', 800, fitSize(cta, F(b, 'display', 800, 60), W * .7, 58, 30), false, -.02);
  const bp = eBack(P(t, ev.s + .5, ev.s + .9), 1.8), bw = measure(cta, cf) + 110;
  if (bp > 0) withT(g, W / 2, H * .58, .5 + .5 * bp, 0, () => { g.save(); g.shadowColor = rgba(b.primary, .45); g.shadowBlur = 40; g.shadowOffsetY = 12; rr(g, W / 2 - bw / 2, H * .58 - 56, bw, 112, 56); g.fillStyle = b.primary; g.fill(); g.restore(); text(g, cta, W / 2, H * .58, cf, { color: onColor(b.primary) }); });
  if (settings.handle && logoImg) riseWord(g, settings.handle, W / 2, H * .66, F(b, 'font', 600, 46, false, -.01), pal.soft, P(t, ev.s + .8, ev.s + 1.3));
  for (let i = 0; i < 4; i++) sparkle(g, W / 2 + Math.cos(i * 1.7 + t) * 330, H * .4 + Math.sin(i * 2.3 + t * .8) * 260, 18 + i * 4, i % 2 ? b.primary : (lum(b.accent) > .85 ? b.ink : b.accent), eOut(P(t, ev.s + .3 + i * .1, ev.s + .8 + i * .1)), t + i);
}
