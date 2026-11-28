/* Cadence — person segmentation (MediaPipe selfie segmenter, runs in the browser).
   Used to put giant words BEHIND the speaker: background -> giant text -> person cut-out on top. */
import { W, H, onFormat } from './core.js';

const VER = '0.10.14';
let seg = null, faceDet = null, state = 'idle';
export const segReady = () => state === 'ready';

export async function initSeg() {
  if (state !== 'idle') return state === 'ready';
  state = 'loading';
  try {
    const vision = await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/vision_bundle.mjs`);
    const files = await vision.FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`);
    const opts = d => ({ baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite', delegate: d }, runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true });
    try { seg = await vision.ImageSegmenter.createFromOptions(files, opts('GPU')); } catch { seg = await vision.ImageSegmenter.createFromOptions(files, opts('CPU')); }
    // face detector: used to keep captions off the speaker's face
    const fopts = d => ({ baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite', delegate: d }, runningMode: 'IMAGE', minDetectionConfidence: .45 });
    try { faceDet = await vision.FaceDetector.createFromOptions(files, fopts('GPU')); } catch { try { faceDet = await vision.FaceDetector.createFromOptions(files, fopts('CPU')); } catch (e) { console.warn('détection de visage indisponible', e); } }
    state = 'ready';
    return true;
  } catch (e) { console.warn('segmentation indisponible', e); state = 'failed'; return false; }
}

let SW = 288, SH = 512;
const small = document.createElement('canvas'); small.width = SW; small.height = SH; const sg = small.getContext('2d', { willReadFrequently: true });
const maskC = document.createElement('canvas'); maskC.width = SW; maskC.height = SH; const mg = maskC.getContext('2d');
const person = document.createElement('canvas'); person.width = W; person.height = H; const pg = person.getContext('2d');
let maskData = null;

let prev = null, lastKey = null, lastTop = null;
/** normalised y of the top of the head in the last cut-out (null if nobody) */
export const headTop = () => lastTop;

/** Returns a W×H canvas holding only the person from `frame` (a W×H canvas), or null. */
export function cutPerson(frame, key) {
  if (!seg) return null;
  if (key !== undefined && key === lastKey) return person;
  sg.drawImage(frame, 0, 0, SW, SH);
  let conf = null;
  try {
    const res = seg.segment(small);
    const m = res.confidenceMasks?.[0];
    if (m) { conf = m.getAsFloat32Array().slice(); }
    res.close?.();
  } catch (e) { console.warn(e); return null; }
  if (!conf || conf.length !== SW * SH) return null;
  // light temporal smoothing + soft threshold for a clean edge
  if (prev && prev.length === conf.length) for (let i = 0; i < conf.length; i++) conf[i] = conf[i] * .7 + prev[i] * .3;
  prev = conf;
  // top of the head (first row with enough "person"), normalised 0..1
  lastTop = null;
  for (let y = 0; y < SH; y++) { let n = 0; for (let x = 0; x < SW; x++) if (conf[y * SW + x] > .55) n++; if (n > SW * .04) { lastTop = y / SH; break; } }
  if (!maskData || maskData.width !== SW || maskData.height !== SH) maskData = mg.createImageData(SW, SH);
  const d = maskData.data;
  for (let i = 0; i < conf.length; i++) { let a = (conf[i] - .35) / .3; a = a < 0 ? 0 : a > 1 ? 1 : a * a * (3 - 2 * a); d[i * 4 + 3] = a * 255; }
  mg.putImageData(maskData, 0, 0);
  pg.save(); pg.clearRect(0, 0, W, H); pg.drawImage(frame, 0, 0, W, H);
  pg.globalCompositeOperation = 'destination-in'; pg.imageSmoothingQuality = 'high'; pg.drawImage(maskC, 0, 0, W, H); pg.restore();
  lastKey = key;
  return person;
}
export function resetSegHistory() { prev = null; lastKey = null; }

/* face box of the main speaker in a W×H frame, normalised {x0, y0, x1, y1} (null if none / detector unavailable).
   The box is widened to cover hair and chin, so captions keep clear of the whole head. */
const fcan = document.createElement('canvas'); fcan.width = 360; fcan.height = 640; const fctx = fcan.getContext('2d');
onFormat((w, h) => {
  const land = w > h; SW = land ? 512 : 288; SH = land ? 288 : 512; small.width = maskC.width = SW; small.height = maskC.height = SH; maskData = null;
  person.width = w; person.height = h; fcan.width = land ? 640 : 360; fcan.height = land ? 360 : 640; prev = null; lastKey = null;
});
export function detectFace(frame) {
  if (!faceDet) return null;
  try {
    const FW = fcan.width, FH = fcan.height; fctx.drawImage(frame, 0, 0, FW, FH);
    const r = faceDet.detect(fcan);
    const best = (r.detections || []).map(d => d.boundingBox).filter(Boolean).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!best) return null;
    const x0 = best.originX / FW, y0 = best.originY / FH, x1 = (best.originX + best.width) / FW, y1 = (best.originY + best.height) / FH, h = y1 - y0;
    return { x0: Math.max(0, x0 - .04), y0: Math.max(0, y0 - h * .45), x1: Math.min(1, x1 + .04), y1: Math.min(1, y1 + h * .18) };
  } catch (e) { return null; }
}
