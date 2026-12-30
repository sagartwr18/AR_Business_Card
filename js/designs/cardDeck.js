/**
 * Services Card Deck — the printed card lies on the table and a hologram
 * deck of four enamel service cards floats above it, always facing the
 * phone. Swipe/drag to shuffle, tap the front card to flip it, tap a side
 * card to bring it forward, tap the background to advance.
 *
 * Smoothness notes (real-phone tuning):
 *  - The stage is anchored to a one-euro filtered copy of the tracked card
 *    centre (screen x/y lightly, depth harder) so pose jitter doesn't shake
 *    or slide the deck, while deliberate phone moves stay tight.
 *  - Tracking spikes are speed-clamped; jumping to a new place (re-found)
 *    is handled by snapping the filter and replaying the reveal.
 *  - Deck position / flip use lightly damped springs and flicks carry
 *    velocity, so swipes, snaps and flips settle softly.
 *  - The body material is a plain dark basic material and all card textures
 *    are uploaded at init, so the first reveal doesn't hitch on phones.
 *
 * Intro: every time the card is scanned, the colourful KIVAS logo builds
 * itself layer by layer above the card (indigo K → blue ribbon → KIVAS
 * letters → glow). Tapping the logo opens the card deck; the logo then
 * shrinks to a small badge pinned above the fan and stays there as
 * branding. Tapping outside the logo nudges it. When the card leaves view
 * (and the scan hint returns), the next scan replays the whole intro.
 *
 * Card 01 is the company card: the colourful KIVAS logo on the front and a
 * landing-page style back (starry space + blue particle wave, "EXPERIENCE"
 * heading, rotating Impact / Art / Tech word, subtitle and two pills:
 * "START A PROJECT" → https://kivastech.com/ and "OUR WORK" → the site's
 * work section). Cards 02–04 are the service cards and are drawn as before.
 */
import * as THREE from 'three';
import {
  canvasTexture, makeCanvas, makeRadialCanvas, loadImage,
  roundRectPath, roundedRectShape, drawSpacedText,
  easeOutCubic, smoothstep, clamp01, disposeTree,
} from './premiumKit.js?v=1';

export const DESIGN_META = {
  id: 'deck',
  title: 'Services Card Deck',
  hint: 'Swipe to browse · tap a card to flip',
};

const COUNT = 4;
const CW = 0.84;             // front card width above the printed card
const FW = 640;              // card-face texture size (GPU-friendly)
const FH = 900;
const LW = 720;              // logical layout units the faces are drawn in
const LH = 1013;
const CH = (CW * FH) / FW;
const FACE_Z = 0.0068;       // face planes sit just above the bevelled body
const LIFT = 0.86;           // hologram height above the card centre (camera-up)
const PUSH = 0.42;           // hologram shift toward the camera
const LEAN = 0.10;           // whole fan leans back slightly (rad)
const DX = 0.42;             // lateral offset of each neighbour step
const DZ = 0.22;             // depth falloff of each neighbour step
const ANG = 0.52;            // yaw of each neighbour step (rad)
const SIDE_SCALE = 0.16;     // scale lost per neighbour step

// Tracking filter (card widths / seconds). Screen-plane x/y stay responsive;
// depth is smoothed harder because it drives both height and perspective size.
const TRACK_XY = { min: 1.4, beta: 2.2 };
const TRACK_Z = { min: 0.6, beta: 0.8 };
const TRACK_MAX_SPEED = 12;  // card widths / s — clamps single-frame pose spikes
const TRACK_SNAP_JUMP = 1.5; // card widths in one frame → treat as a jump, snap

// Motion feel
const INTRO_TIME = 1.15;     // first-reveal rise duration (s)
const APPEAR_TIME = 0.32;    // soft (re)appear duration (s)
const POS_OMEGA = 15;        // snap spring stiffness
const POS_DRAG_OMEGA = 26;   // follow spring stiffness while dragging
const POS_ZETA = 1.0;        // critically damped
const FLIP_OMEGA = 13;
const FLIP_ZETA = 0.86;      // just a hint of settle bounce
const DRAG_START_PX = 8;
const FLICK_WINDOW = 0.11;   // seconds of release velocity added to a long drag
const FLICK_VMAX = 2200;     // px/s cap on flick speed
const FLICK_MIN = 2.2;       // cards / s — above this a release counts as a flick

// Logo stage (stage-local units = card widths, same as LIFT / DX ...)
const LOGO_W = 0.62;             // big logo width while forming / inviting a tap
const LOGO_H = LOGO_W * (762 / 720);  // layer crop aspect (see LOGO_TW / LOGO_TH)
const LOGO_Y = -LIFT + CH / 2 + 0.07 + LOGO_H / 2;  // clear above the card top edge
const LOGO_RISE = 0.24;          // starts this much lower and floats up
const LOGO_FORM_TIME = 2.0;      // layer-by-layer assembly duration (s)
const LOGO_TAP_READY = 0.5;      // tappable from 1.0 s (K + ribbon mostly formed)
const LOGO_OPEN_TIME = 0.62;     // fly-to-badge + deck fan-open duration (s)
const NUDGE_TIME = 0.42;         // "tap outside" pulse decay (s)
const BADGE_SIZE = 0.13;         // width of the resting brand badge
const BADGE_Y = CH / 2 + 0.105;  // floats just clear of the open fan's top edge

// Card 01 is the company card: KIVAS logo on the front and a landing-page
// style back (rotating serif word, particle wave, two pills) adapted from
// the reference clip. Both buttons open the website in the same tab.
const CTA_URL = 'https://kivastech.com/';
const CTA_WORK_URL = 'https://kivastech.com/#work';
// Back layout in logical face units (LW x LH). The pills are shared by the
// 2D drawing and the 3D tap targets, so visuals and hit areas never drift.
const CTA_BACK = {
  radius: 62,
  words: ['Impact', 'Art', 'Tech'],
  wordSlot: 2.0,           // seconds each word holds (matches the reference)
  wordFadeIn: 0.42,
  wordFadeOut: 0.38,
  heading: { text: 'EXPERIENCE', cx: 360, cy: 188, maxW: 648, spacing: 3 },
  word: { cx: 360, cy: 380, maxW: 556, maxSize: 168 },
  subtitle: ['Designed to upgrade your vision', 'Built to fast-track your success'],
  subCx: 360,
  subYs: [548, 594],
  subSize: 27,
  wave: { cy: 378, amp1: 26, amp2: 14, amp3: 8, half: 82 },
};
const CTA_BTNS = [
  { x: 52, y: 702, w: 352, h: 98, r: 49, label: 'START A PROJECT', url: CTA_URL, primary: true },
  { x: 424, y: 702, w: 244, h: 98, r: 49, label: 'OUR WORK', url: CTA_WORK_URL, primary: false },
];

const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const IVORY = 'rgba(249,245,238,';
const GOLD = 'rgba(234,207,152,';

const CARDS = [
  {
    // Card 01 is the company CTA card (KIVAS logo → "Start a Project" button).
    // Its service copy is kept as a fallback in case the logo cannot load.
    cta: true,
    n: '01',
    tag: 'IDENTITY',
    title: ['Brand', 'Identity'],
    body: ['Logos, typography and visual', 'systems built to endure.'],
    meta: 'STRATEGY  ·  LOGO  ·  GUIDELINES',
  },
  {
    n: '02',
    tag: 'DIGITAL',
    title: ['Web', 'Experiences'],
    body: ['Fast, expressive websites with', 'motion that means something.'],
    meta: 'DESIGN  ·  WEBGL  ·  MOTION',
  },
  {
    n: '03',
    tag: 'IMMERSIVE',
    title: ['Augmented', 'Reality'],
    body: ['Marker and surface AR that places', 'the product in the room.'],
    meta: 'WEBAR  ·  3D  ·  FILTERS',
  },
  {
    n: '04',
    tag: 'FILM',
    title: ['Product', 'Film'],
    body: ['Cinematic launches and social', 'edits, finished end to end.'],
    meta: 'DIRECTION  ·  EDIT  ·  GRADE',
  },
];

// ── Small math helpers ──────────────────────────────────────────────────────

const easeInOutCubic = (t) => {
  t = clamp01(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

/**
 * One-euro low-pass filter (scalar). Smooths hard when the input is nearly
 * still and opens up as it moves faster — removes tracking jitter without
 * adding visible lag to deliberate phone movement.
 */
function createOneEuro(minCutoff, beta, dCutoff = 1) {
  let xPrev = 0, dxPrev = 0, y = 0;
  return {
    reset(v) {
      xPrev = v; dxPrev = 0; y = v;
    },
    filter(v, dt) {
      if (!(dt > 0)) return y;
      const aD = 1 / (1 + (1 / (2 * Math.PI * dCutoff)) / dt);
      const dx = (v - xPrev) / dt;
      dxPrev += aD * (dx - dxPrev);
      const cutoff = minCutoff + beta * Math.abs(dxPrev);
      const a = 1 / (1 + (1 / (2 * Math.PI * cutoff)) / dt);
      y += a * (v - y);
      xPrev = v;
      return y;
    },
  };
}

/**
 * Semi-implicit spring step on { v, vel } toward `target`.
 * Sub-stepped so large frames (or 30 Hz camera updates on a 120 Hz screen)
 * stay stable and land in the same place.
 */
function springTo(s, target, omega, zeta, dt) {
  if (!(dt > 0)) return;
  const steps = Math.min(8, Math.max(1, Math.ceil(dt * omega * 2)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const acc = omega * omega * (target - s.v) - 2 * zeta * omega * s.vel;
    s.vel += acc * h;
    s.v += s.vel * h;
  }
}

// ── KIVAS logo layers ───────────────────────────────────────────────────────
// The artwork is the full-colour KIVAS logo on a white disc. At load time
// every pixel is matched against the three brand inks (blue, indigo, muted
// indigo) so the white disc and its anti-aliased fringe drop out cleanly,
// leaving three transparent layers that can be revealed one after another:
// mark (indigo K + half-disc), blue ribbon, and the KIVAS letters.
const LOGO_URL = new URL('../../assets/kivas-logo.png', import.meta.url).href;
const LOGO_TW = 720;
const LOGO_TH = Math.round((LOGO_TW * 1562) / 1475);  // crop aspect → 762
const LOGO_ASPECT = LOGO_TH / LOGO_TW;
const LOGO_CROP = {
  x: 388 / 2225, y: 305 / 2225, w: 1475 / 2225, h: 1562 / 2225,
  cut: (1698 - 305) / 1562,    // rows below this fraction are the KIVAS letters
};
const LOGO_INKS = [
  { rgb: [21, 92, 242], layer: 'ribbon', letters: true },   // brand blue
  { rgb: [29, 0, 155], layer: 'mark', letters: true },      // deep indigo
  { rgb: [45, 46, 139], layer: 'mark', letters: false },    // muted indigo half-disc
];

function buildKivasLayers(img) {
  const TW = LOGO_TW, TH = LOGO_TH;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const tmp = makeCanvas(TW, TH);
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    LOGO_CROP.x * iw, LOGO_CROP.y * ih, LOGO_CROP.w * iw, LOGO_CROP.h * ih,
    0, 0, TW, TH,
  );
  const src = ctx.getImageData(0, 0, TW, TH).data;

  const out = {
    mark: new Uint8ClampedArray(TW * TH * 4),
    ribbon: new Uint8ClampedArray(TW * TH * 4),
    letters: new Uint8ClampedArray(TW * TH * 4),
  };
  // Each ink defines a line from pure ink (t = 0) to white (t = 1); every
  // anti-aliased edge pixel sits on that line, so t gives its coverage.
  const inks = LOGO_INKS.map((ink) => {
    const d = [255 - ink.rgb[0], 255 - ink.rgb[1], 255 - ink.rgb[2]];
    return { rgb: ink.rgb, layer: ink.layer, letters: ink.letters, d, denom: d[0] * d[0] + d[1] * d[1] + d[2] * d[2] };
  });

  for (let y = 0; y < TH; y++) {
    const inLetters = (y + 0.5) / TH > LOGO_CROP.cut;
    for (let x = 0; x < TW; x++) {
      const k = (y * TW + x) * 4;
      const a = src[k + 3];
      if (a < 8) continue;
      const r = src[k], g = src[k + 1], b = src[k + 2];
      let bestErr = 1e9, bestCov = 0, best = -1;
      for (let i = 0; i < inks.length; i++) {
        const ink = inks[i];
        // t = 0 on the pure ink, 1 on white.
        const t = ((r - ink.rgb[0]) * ink.d[0] + (g - ink.rgb[1]) * ink.d[1] + (b - ink.rgb[2]) * ink.d[2]) / ink.denom;
        const tc = t < 0 ? 0 : t > 1 ? 1 : t;
        const er = r - (ink.rgb[0] + tc * ink.d[0]);
        const eg = g - (ink.rgb[1] + tc * ink.d[1]);
        const eb = b - (ink.rgb[2] + tc * ink.d[2]);
        const err = er * er + eg * eg + eb * eb;
        if (err < bestErr) {
          bestErr = err;
          best = i;
          bestCov = (1 - tc) * (a / 255);
        }
      }
      // err < 60 (in RGB distance) and coverage > 0.035: rejects the white
      // disc, shadows and stray fringes; keeps smooth anti-aliased edges.
      if (best < 0 || bestCov <= 0.035 || bestErr >= 3600) continue;
      const ink = inks[best];
      const layer = inLetters ? (ink.letters ? 'letters' : null) : ink.layer;
      if (!layer) continue;
      const dst = out[layer];
      dst[k] = ink.rgb[0];
      dst[k + 1] = ink.rgb[1];
      dst[k + 2] = ink.rgb[2];
      dst[k + 3] = Math.round(Math.min(1, bestCov) * 255);
    }
  }

  const layers = {};
  for (const key of Object.keys(out)) {
    const c = makeCanvas(TW, TH);
    const cctx = c.getContext('2d');
    const id = cctx.createImageData(TW, TH);
    id.data.set(out[key]);
    cctx.putImageData(id, 0, 0);
    layers[key] = c;
  }
  return layers;
}

// Brightened, single-canvas version of the three layers for the card face.
// Same colour lift as the hologram logo shader, so the deep brand indigo and
// blue stay vivid on the dark enamel card.
const KIVAS_FACE_LIFT = {
  mark: [1.22, 1.27, 1.34, 0.035, 0.055, 0.11],
  ribbon: [1.05, 1.10, 1.16, 0.0, 0.025, 0.06],
  letters: [1.24, 1.29, 1.36, 0.04, 0.06, 0.12],
};
function buildKivasFace() {
  const TW = LOGO_TW, TH = LOGO_TH;
  const c = makeCanvas(TW, TH);
  const ctx = c.getContext('2d');
  const out = ctx.createImageData(TW, TH);
  const data = out.data;
  for (const key of Object.keys(KIVAS_FACE_LIFT)) {
    const src = KIVAS_LAYERS[key].getContext('2d').getImageData(0, 0, TW, TH).data;
    const [tr, tg, tb, ar, ag, ab] = KIVAS_FACE_LIFT[key];
    const or = ar * 255, og = ag * 255, ob = ab * 255;
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (!a) continue;
      data[i] = Math.min(255, src[i] * tr + or);
      data[i + 1] = Math.min(255, src[i + 1] * tg + og);
      data[i + 2] = Math.min(255, src[i + 2] * tb + ob);
      data[i + 3] = a;
    }
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

// Loaded once per page (module scope). If the asset is missing the deck
// simply falls back to opening straight away, as it did before.
let KIVAS_LAYERS = null;
let KIVAS_FACE = null;
try {
  const kivasImg = await loadImage(LOGO_URL);
  if (kivasImg) {
    KIVAS_LAYERS = buildKivasLayers(kivasImg);
    KIVAS_FACE = buildKivasFace();
  }
} catch (err) {
  console.warn('KIVAS logo layers unavailable — card deck opens directly.', err);
  KIVAS_LAYERS = null;
}

const LOGO_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// One logo layer with a soft directional wipe and a cool glint on the edge.
const LOGO_FRAG = /* glsl */`
  uniform sampler2D uMap;
  uniform float uReveal;
  uniform float uDir;
  uniform float uSoft;
  uniform float uGlint;
  uniform float uOpacity;
  uniform vec3 uTint;
  uniform vec3 uAdd;
  varying vec2 vUv;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.004) discard;

    // Wipe: K assembles bottom → top, ribbon and letters sweep left → right.
    float coord = mix(vUv.y, vUv.x, uDir);
    float edge = uReveal * (1.0 + uSoft) - uSoft;
    float mask = 1.0 - smoothstep(edge - 0.002, edge + uSoft, coord);
    if (mask < 0.003) discard;

    vec3 col = tex.rgb * uTint + uAdd;
    // Cool highlight travelling with the leading edge while it forms.
    float b = (coord - edge) / (uSoft * 0.55 + 0.02);
    col += vec3(0.45, 0.68, 1.0) * exp(-b * b) * uGlint;

    gl_FragColor = vec4(col, tex.a * mask * uOpacity);
  }
`;

// ── Card painting ───────────────────────────────────────────────────────────

function fitFont(ctx, lines, weight, family, startSize, maxWidth, minSize = 18) {
  let size = startSize;
  for (; size > minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (lines.every((line) => ctx.measureText(line).width <= maxWidth)) break;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  return size;
}

function fitSpaced(ctx, text, weight, family, startSize, spacing, maxWidth, minSize = 14) {
  const chars = [...text];
  let size = startSize;
  for (; size > minSize; size -= 1) {
    ctx.font = `${weight} ${size}px ${family}`;
    let w = -spacing;
    for (const ch of chars) w += ctx.measureText(ch).width + spacing;
    if (w <= maxWidth) break;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  return size;
}

// Faces are drawn in 720×1013 logical units, then mapped onto the smaller FW×FH
// canvas so the texture stays crisp on phones without wasting GPU memory.
function faceContext(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(FW / LW, 0, 0, FH / LH, 0, 0);
  return ctx;
}

function paintBase(ctx, W, H, R) {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, R);
  ctx.clip();

  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, '#1b1d25');
  g.addColorStop(0.5, '#0d0e13');
  g.addColorStop(1, '#06070a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const rg = ctx.createRadialGradient(W * 0.15, 0, 12, W * 0.15, 0, W * 0.98);
  rg.addColorStop(0, GOLD + '0.15)');
  rg.addColorStop(0.5, GOLD + '0.035)');
  rg.addColorStop(1, GOLD + '0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  const vg = ctx.createLinearGradient(0, H * 0.6, 0, H);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Fine rim light around the enamel face
  roundRectPath(ctx, 3, 3, W - 6, H - 6, R - 3);
  ctx.lineWidth = 4;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, 'rgba(255,255,255,0.42)');
  bg.addColorStop(0.4, 'rgba(255,255,255,0.08)');
  bg.addColorStop(1, GOLD + '0.46)');
  ctx.strokeStyle = bg;
  ctx.stroke();
}

function drawFront(canvas, c) {
  const W = LW, H = LH, R = 62;
  const ctx = faceContext(canvas);
  paintBase(ctx, W, H, R);

  const M = 58, RIGHT = W - M, MAXW = W - M * 2;

  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, R);
  ctx.clip();
  ctx.textBaseline = 'middle';

  // Oversized ghost numeral in the lower corner
  ctx.font = `700 520px ${SERIF}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fillText(c.n, W - 2, 858);
  ctx.textAlign = 'left';

  // Top row: numeral, hairline
  ctx.font = `700 46px ${SERIF}`;
  ctx.fillStyle = GOLD + '0.98)';
  ctx.fillText(c.n, M, 92);

  const hg = ctx.createLinearGradient(M + 78, 0, RIGHT, 0);
  hg.addColorStop(0, GOLD + '0.65)');
  hg.addColorStop(1, GOLD + '0.08)');
  ctx.fillStyle = hg;
  ctx.fillRect(M + 78, 91, RIGHT - M - 78, 3);

  // Category tag
  fitSpaced(ctx, c.tag, 700, SANS, 28, 4, MAXW);
  ctx.fillStyle = IVORY + '0.84)';
  drawSpacedText(ctx, c.tag, M + 2, 178, 4, 'left');

  // Serif headline
  const titleSize = fitFont(ctx, c.title, 700, SERIF, 104, MAXW);
  ctx.fillStyle = '#faf6ef';
  const titleY = 300;
  const titleLead = Math.round(titleSize * 1.0);
  c.title.forEach((line, i) => ctx.fillText(line, M - 4, titleY + i * titleLead));

  // Gold accent rule
  const ruleY = titleY + titleLead + 58;
  const rgd = ctx.createLinearGradient(M, 0, M + 160, 0);
  rgd.addColorStop(0, GOLD + '0.98)');
  rgd.addColorStop(1, GOLD + '0)');
  ctx.fillStyle = rgd;
  ctx.fillRect(M, ruleY, 150, 4);

  // Description
  const bodySize = fitFont(ctx, c.body, 600, SANS, 36, MAXW);
  ctx.fillStyle = IVORY + '0.96)';
  const bodyY = ruleY + 92;
  const bodyLead = Math.round(bodySize * 1.48);
  c.body.forEach((line, i) => ctx.fillText(line, M, bodyY + i * bodyLead));

  // Capability strip
  fitSpaced(ctx, c.meta, 700, SANS, 25, 3, MAXW);
  ctx.fillStyle = GOLD + '0.97)';
  drawSpacedText(ctx, c.meta, M + 2, 760, 3, 'left');

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(M, 876, MAXW, 2.5);

  fitSpaced(ctx, 'TAP TO FLIP', 700, SANS, 25, 4, MAXW - 150);
  ctx.fillStyle = IVORY + '0.9)';
  drawSpacedText(ctx, 'TAP TO FLIP', M + 2, 928, 4, 'left');

  ctx.textAlign = 'right';
  ctx.font = `700 36px ${SERIF}`;
  ctx.fillStyle = GOLD + '0.94)';
  ctx.fillText(`${c.n} / 0${COUNT}`, RIGHT, 926);
  ctx.textAlign = 'left';
  ctx.restore();
}

// Card 01 front: the clean colourful KIVAS logo alone on the dark enamel.
function drawLogoFront(canvas) {
  const W = LW, H = LH, R = 62;
  const ctx = faceContext(canvas);
  paintBase(ctx, W, H, R);

  const cx = W / 2, cy = H / 2;
  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, R);
  ctx.clip();

  const glow = ctx.createRadialGradient(cx, cy, 20, cx, cy, 340);
  glow.addColorStop(0, 'rgba(72, 122, 255, 0.30)');
  glow.addColorStop(0.45, 'rgba(40, 80, 240, 0.13)');
  glow.addColorStop(1, 'rgba(20, 40, 200, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const lw = 520, lh = lw * (LOGO_TH / LOGO_TW);
  ctx.drawImage(KIVAS_FACE, cx - lw / 2, cy - lh / 2, lw, lh);
  ctx.restore();
}

// Small deterministic PRNG for the starfield / particle layout so the card
// looks identical on every scan.
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const TAU = Math.PI * 2;

// Card 01 back, after the reference landing page: dark starry space with a
// blue particle wave, a bold white "EXPERIENCE" heading, an italic serif word
// that cycles through Impact / Art / Tech, two grey subtitle lines and two
// pills (filled "START A PROJECT" + outlined "OUR WORK"). Everything is
// re-laid out for the portrait card. The static layers are painted once; the
// wave, twinkling stars and rotating word are drawn per frame (throttled).
function buildCtaBack() {
  const W = LW, H = LH, R = CTA_BACK.radius;
  const rnd = makeRng(0x51a7c0de);

  // ── static backdrop: near-black space, blue haze, stars ─────────────────
  const base = makeCanvas(FW, FH);
  const bctx = faceContext(base);
  bctx.save();
  roundRectPath(bctx, 0, 0, W, H, R);
  bctx.clip();

  const bg = bctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#05070d');
  bg.addColorStop(0.42, '#03040a');
  bg.addColorStop(1, '#020304');
  bctx.fillStyle = bg;
  bctx.fillRect(0, 0, W, H);

  const haze = bctx.createRadialGradient(W * 0.5, CTA_BACK.wave.cy, 20, W * 0.5, CTA_BACK.wave.cy, W * 0.86);
  haze.addColorStop(0, 'rgba(34, 50, 150, 0.22)');
  haze.addColorStop(0.5, 'rgba(16, 24, 80, 0.08)');
  haze.addColorStop(1, 'rgba(0, 0, 0, 0)');
  bctx.fillStyle = haze;
  bctx.fillRect(0, 0, W, H);

  const STAR_TINTS = ['255,255,255', '202,216,255', '170,182,255'];
  const twinklers = [];
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 0.45 + rnd() * rnd() * 1.25;
    const a = 0.12 + rnd() * 0.5;
    const tint = STAR_TINTS[(rnd() * STAR_TINTS.length) | 0];
    bctx.fillStyle = `rgba(${tint},${a.toFixed(3)})`;
    bctx.beginPath();
    bctx.arc(x, y, r, 0, TAU);
    bctx.fill();
    if (i < 28) {
      twinklers.push({ x, y, r: r + 0.3, a: 0.35 + rnd() * 0.4, ph: rnd() * TAU, sp: 0.8 + rnd() * 1.6 });
    }
  }
  bctx.restore();

  // Cool rim light so the face reads as an enamel card like the other faces.
  roundRectPath(bctx, 3, 3, W - 6, H - 6, R - 3);
  bctx.lineWidth = 4;
  const rim = bctx.createLinearGradient(0, 0, W, H);
  rim.addColorStop(0, 'rgba(180,196,255,0.32)');
  rim.addColorStop(0.45, 'rgba(120,140,255,0.08)');
  rim.addColorStop(1, 'rgba(90,110,255,0.22)');
  bctx.strokeStyle = rim;
  bctx.stroke();

  // ── static foreground: heading, subtitle, pills ──────────────────────────
  const fg = makeCanvas(FW, FH);
  const fctx = faceContext(fg);
  fctx.save();
  roundRectPath(fctx, 0, 0, W, H, R);
  fctx.clip();
  fctx.textBaseline = 'middle';

  const Hd = CTA_BACK.heading;
  const headSize = fitSpaced(fctx, Hd.text, 800, SANS, 118, Hd.spacing, Hd.maxW);
  fctx.font = `800 ${headSize}px ${SANS}`;
  fctx.fillStyle = '#ffffff';
  fctx.textAlign = 'left';
  drawSpacedText(fctx, Hd.text, Hd.cx, Hd.cy, Hd.spacing, 'center');

  fctx.font = `400 ${CTA_BACK.subSize}px ${SANS}`;
  fctx.fillStyle = 'rgba(190, 192, 202, 0.86)';
  fctx.textAlign = 'center';
  for (let i = 0; i < CTA_BACK.subtitle.length; i++) {
    fctx.fillText(CTA_BACK.subtitle[i], CTA_BACK.subCx, CTA_BACK.subYs[i]);
  }

  for (const B of CTA_BTNS) {
    const cx = B.x + B.w / 2, cy = B.y + B.h / 2;
    if (B.primary) {
      roundRectPath(fctx, B.x, B.y, B.w, B.h, B.r);
      fctx.fillStyle = '#ffffff';
      fctx.fill();
      fctx.fillStyle = '#07090f';
    } else {
      roundRectPath(fctx, B.x, B.y, B.w, B.h, B.r);
      fctx.fillStyle = 'rgba(255,255,255,0.035)';
      fctx.fill();
      roundRectPath(fctx, B.x + 1, B.y + 1, B.w - 2, B.h - 2, B.r - 1);
      fctx.lineWidth = 2;
      fctx.strokeStyle = 'rgba(255,255,255,0.26)';
      fctx.stroke();
      fctx.fillStyle = '#ffffff';
    }
    const labelSize = fitSpaced(fctx, B.label, 700, SANS, 29, 2, B.w - 64, 16);
    fctx.font = `700 ${labelSize}px ${SANS}`;
    fctx.textAlign = 'left';
    fctx.textBaseline = 'middle';
    drawSpacedText(fctx, B.label, cx, cy + 1.5, 2, 'center');
  }
  fctx.restore();

  // One serif size for all three words, fitted on the longest ("Impact").
  let wordSize = CTA_BACK.word.maxSize;
  for (; wordSize > 96; wordSize -= 2) {
    fctx.font = `italic 700 ${wordSize}px ${SERIF}`;
    if (fctx.measureText(CTA_BACK.words[0]).width <= CTA_BACK.word.maxW) break;
  }

  // Reusable glow sprites stamped along the wave crest.
  const glowWide = makeRadialCanvas(128, [
    [0, 'rgba(44, 64, 255, 0.30)'],
    [0.45, 'rgba(34, 52, 230, 0.13)'],
    [1, 'rgba(10, 20, 120, 0)'],
  ]);
  const glowCore = makeRadialCanvas(128, [
    [0, 'rgba(120, 140, 255, 0.42)'],
    [0.4, 'rgba(70, 92, 255, 0.20)'],
    [1, 'rgba(30, 46, 220, 0)'],
  ]);

  // Wave particles: dense along the crest, sparse toward the edges.
  const wv = CTA_BACK.wave;
  const PARTICLE_COLS = ['92,108,255', '64,82,255', '122,134,255', '50,68,235', '178,186,255', '156,166,255'];
  const particles = [];
  for (let i = 0; i < 520; i++) {
    const cluster = (rnd() + rnd() + rnd() - 1.5) / 1.5;  // -1..1, densest at 0
    const major = rnd() < 0.14;
    particles.push({
      u: rnd(),
      g: cluster * 1.22,
      ph: rnd() * TAU,
      sp: 0.55 + rnd() * 0.9,
      s: major ? 2.2 + rnd() * 1.5 : 0.85 + rnd() * rnd() * 1.6,
      a: major ? 0.5 + rnd() * 0.45 : 0.3 + rnd() * 0.62,
      col: PARTICLE_COLS[(rnd() * PARTICLE_COLS.length) | 0],
    });
  }

  // Wave centre line across the card (logical units).
  function waveY(u, t) {
    return wv.cy
      + wv.amp1 * Math.sin(u * 5.8 + t * 0.62)
      + wv.amp2 * Math.sin(u * 10.7 - t * 0.44 + 1.3)
      + wv.amp3 * Math.sin(u * 16.9 + t * 0.82 + 0.6);
  }

  function draw(ctx, t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, FW, FH);
    ctx.drawImage(base, 0, 0);

    // Dynamic layers are clipped to the rounded card.
    ctx.setTransform(FW / LW, 0, 0, FH / LH, 0, 0);
    ctx.save();
    roundRectPath(ctx, 0, 0, W, H, R);
    ctx.clip();

    // Twinkling stars.
    for (const s of twinklers) {
      const a = s.a * (0.45 + 0.55 * Math.sin(t * s.sp + s.ph));
      if (a <= 0.02) continue;
      ctx.fillStyle = `rgba(214, 224, 255, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }

    // Blue glow along the wave.
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i <= 17; i++) {
      const u = i / 17;
      const x = u * W;
      const y = waveY(u, t);
      const pulse = 0.75 + 0.25 * Math.sin(u * 9 - t * 0.7);
      ctx.globalAlpha = 0.6 * pulse;
      ctx.drawImage(glowWide, x - 165, y - 95, 330, 190);
      ctx.globalAlpha = 0.52 * pulse;
      ctx.drawImage(glowCore, x - 95, y - 60, 190, 120);
    }
    ctx.globalAlpha = 1;

    // Particle wave.
    for (const p of particles) {
      const uu = p.u + Math.sin(t * 0.16 * p.sp + p.ph) * 0.012;
      const x = uu * W;
      const y = waveY(uu, t) + p.g * wv.half + Math.sin(t * 0.7 * p.sp + p.ph) * 9;
      const a = p.a * (0.62 + 0.38 * Math.sin(t * 1.7 * p.sp + p.ph * 1.7));
      if (a <= 0.02) continue;
      ctx.fillStyle = `rgba(${p.col},${a.toFixed(3)})`;
      const s = p.s;
      if (s < 1.5) {
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      } else {
        ctx.beginPath();
        ctx.arc(x, y, s * 0.5, 0, TAU);
        ctx.fill();
      }
    }

    // Rotating italic word: fades up into place, drifts up while fading out.
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const cycle = CTA_BACK.wordSlot * CTA_BACK.words.length;
    const u = ((t % cycle) + cycle) % cycle;
    const outStart = CTA_BACK.wordSlot - 0.16;
    const outEnd = outStart + CTA_BACK.wordFadeOut;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `italic 700 ${wordSize}px ${SERIF}`;
    for (let i = 0; i < CTA_BACK.words.length; i++) {
      let local = u - i * CTA_BACK.wordSlot;
      if (local < 0) local += cycle;
      if (local >= outEnd) continue;
      const alpha = smoothstep(0, CTA_BACK.wordFadeIn, local) * (1 - smoothstep(outStart, outEnd, local));
      if (alpha <= 0.01) continue;
      const rise = 1 - easeOutCubic(clamp01(local / CTA_BACK.wordFadeIn));
      const leave = easeOutCubic(clamp01((local - outStart) / (outEnd - outStart)));
      const dy = rise * 18 - leave * 16;
      const text = CTA_BACK.words[i];
      const tw = ctx.measureText(text).width;
      const grad = ctx.createLinearGradient(CTA_BACK.word.cx - tw / 2, 0, CTA_BACK.word.cx + tw / 2, 0);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.36, '#ffffff');
      grad.addColorStop(0.56, '#dfe6ff');
      grad.addColorStop(0.76, '#aab3f6');
      grad.addColorStop(1, '#979cea');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = grad;
      ctx.fillText(text, CTA_BACK.word.cx, CTA_BACK.word.cy + dy);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Foreground text/pills always on top, crisp.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(fg, 0, 0);
  }

  return { draw, initialTime: CTA_BACK.wordFadeIn };
}

function drawBack(canvas, c) {
  const W = LW, H = LH, R = 62;
  const ctx = faceContext(canvas);
  paintBase(ctx, W, H, R);

  const M = 58, RIGHT = W - M, MAXW = W - M * 2, cx = W / 2;

  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, R);
  ctx.clip();
  ctx.textBaseline = 'middle';

  const rg = ctx.createRadialGradient(cx, H * 0.35, 12, cx, H * 0.35, W * 0.82);
  rg.addColorStop(0, GOLD + '0.14)');
  rg.addColorStop(1, GOLD + '0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  // Top row
  ctx.font = `700 25px ${SANS}`;
  ctx.fillStyle = IVORY + '0.82)';
  drawSpacedText(ctx, 'OMI COSMETICS', M + 2, 94, 5, 'left');
  ctx.textAlign = 'right';
  ctx.fillStyle = GOLD + '0.95)';
  ctx.font = `700 40px ${SERIF}`;
  ctx.fillText(c.n, RIGHT, 92);
  ctx.textAlign = 'left';

  // Monogram seal
  const cy = 358;
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, Math.PI * 2);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = GOLD + '0.85)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 105, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = GOLD + '0.35)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `700 92px ${SERIF}`;
  ctx.fillStyle = '#faf6ef';
  ctx.fillText('OMI', cx, cy + 6);

  // Serif invitation
  const invite = ["Let's build", 'something rare.'];
  const inviteSize = fitFont(ctx, invite, 700, SERIF, 70, MAXW);
  ctx.fillStyle = '#faf6ef';
  ctx.fillText(invite[0], cx, 590);
  ctx.fillText(invite[1], cx, 590 + Math.round(inviteSize * 1.24));

  // Gold divider
  const lg = ctx.createLinearGradient(cx - 160, 0, cx + 160, 0);
  lg.addColorStop(0, GOLD + '0)');
  lg.addColorStop(0.5, GOLD + '0.9)');
  lg.addColorStop(1, GOLD + '0)');
  ctx.fillStyle = lg;
  ctx.fillRect(cx - 160, 756, 320, 3.5);

  // Website
  fitSpaced(ctx, 'KIVASTECH.COM', 700, SANS, 29, 7, MAXW);
  ctx.fillStyle = IVORY + '0.9)';
  drawSpacedText(ctx, 'KIVASTECH.COM', cx, 826, 7, 'center');

  // Footer hint
  ctx.font = `700 23px ${SANS}`;
  ctx.fillStyle = IVORY + '0.68)';
  drawSpacedText(ctx, 'TAP TO RETURN', cx, 934, 5, 'center');

  ctx.textAlign = 'left';
  ctx.restore();
}

// Gold ripples for the card deck; cool blue ones while the KIVAS logo is up.
function drawRipple(tint) {
  const S = 512;
  const blue = tint === 'blue';
  const ring = blue ? 'rgba(86,140,255,' : GOLD;
  const core = blue ? 'rgba(196,220,255,' : 'rgba(255,238,204,';
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.28, S / 2, S / 2, S * 0.5);
  g.addColorStop(0.0, ring + '0)');
  g.addColorStop(0.56, ring + '0)');
  g.addColorStop(0.72, ring + (blue ? '0.9)' : '0.85)'));
  g.addColorStop(0.86, core + '0.28)');
  g.addColorStop(1.0, ring + '0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return c;
}

function drawSweep() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate(-Math.PI / 6);
  const g = ctx.createLinearGradient(-420, 0, 420, 0);
  g.addColorStop(0.0, 'rgba(255,255,255,0)');
  g.addColorStop(0.4, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.8)');
  g.addColorStop(0.6, 'rgba(255,255,255,0)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-420, -520, 840, 1040);
  ctx.restore();
  return c;
}

// ── Design ──────────────────────────────────────────────────────────────────

export function createCardDeckDesign(parentGroup, options = {}) {
  const renderer = options.renderer || null;
  const camera = options.camera || null;

  // Swiping must never scroll the page or trigger the browser's edge/back
  // gesture while the deck is on screen. The canvas container ignores pointer
  // events, so the touches land on <body> — lock both.
  const canvasEl = renderer && renderer.domElement ? renderer.domElement : null;
  const bodyEl = typeof document !== 'undefined' ? document.body : null;
  const prevTouchAction = canvasEl ? canvasEl.style.touchAction : '';
  const prevBodyTouchAction = bodyEl ? bodyEl.style.touchAction : '';
  if (canvasEl) canvasEl.style.touchAction = 'none';
  if (bodyEl) bodyEl.style.touchAction = 'none';

  // ── Hologram stage (billboarded above the card each frame) ───────────────
  const root = new THREE.Group();
  root.visible = false;
  parentGroup.add(root);

  // Soft gold ripples on the card surface — the hologram's "emitter".
  const groundFx = new THREE.Group();
  groundFx.position.z = 0.003;
  groundFx.visible = false;
  parentGroup.add(groundFx);
  const rippleTexGold = canvasTexture(drawRipple('gold'));
  const rippleTexBlue = canvasTexture(drawRipple('blue'));
  // Two gold ripples (card deck) + two blue ones (KIVAS logo) that cross-fade
  // when the logo opens the deck; only the active colour pair is drawn.
  const ripples = [
    { phase: 0, blue: false }, { phase: 0.5, blue: false },
    { phase: 0, blue: true }, { phase: 0.5, blue: true },
  ].map(({ phase, blue }) => {
    const mat = new THREE.MeshBasicMaterial({
      map: blue ? rippleTexBlue : rippleTexGold, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), mat);
    mesh.renderOrder = 0;
    mesh.userData.phase = phase;
    mesh.userData.blue = blue;
    mesh.visible = false;
    groundFx.add(mesh);
    return mesh;
  });

  // ── Fanned card deck ─────────────────────────────────────────────────────
  const deck = new THREE.Group();
  root.add(deck);

  // Shared card body material + geometry. Only the thin rim/edge of the body
  // is ever visible around the face texture, so a plain dark basic material
  // gives the same look as the old clearcoat/env-map shader at a fraction of
  // the GPU cost — this matters for steady frame pacing on phones.
  const bodyGeo = new THREE.ExtrudeGeometry(roundedRectShape(CW, CH, 0.038), {
    depth: 0.008, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002,
    bevelSegments: 2, curveSegments: 10,
  });
  bodyGeo.translate(0, 0, -0.004);
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x14161c });

  const faceGeo = new THREE.PlaneGeometry(CW - 0.024, CH - 0.024);
  const hitGeo = new THREE.PlaneGeometry(CW + 0.04, CH + 0.04);
  // Raycasting ignores `visible`, so the tap planes never need to be drawn.
  const hitMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

  const sweepTex = canvasTexture(drawSweep());
  sweepTex.wrapS = THREE.RepeatWrapping;
  const sweepMat = new THREE.MeshBasicMaterial({
    map: sweepTex, transparent: true, opacity: 0.13,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });

  const texturesToWarm = [rippleTexGold, rippleTexBlue, sweepTex];
  const holders = [];
  const flippers = [];
  const hitTargets = [];
  const flipTarget = new Array(COUNT).fill(0);
  const flips = Array.from({ length: COUNT }, () => ({ v: 0, vel: 0 }));
  const ctaHits = [];  // invisible button tap targets on card 01's back
  let ctaBack = null;  // animated painter for card 01's back
  let ctaBackCtx = null;
  let ctaBackTex = null;
  let ctaAnimTime = 0;
  let ctaDrawnAt = -1;

  CARDS.forEach((card, i) => {
    const holder = new THREE.Group();
    deck.add(holder);
    holders.push(holder);

    const flipper = new THREE.Group();
    holder.add(flipper);
    flippers.push(flipper);

    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.renderOrder = 0;
    flipper.add(body);

    const frontCanvas = makeCanvas(FW, FH);
    const backCanvas = makeCanvas(FW, FH);
    if (card.cta && KIVAS_FACE) {
      drawLogoFront(frontCanvas, card);
      ctaBack = buildCtaBack();
      ctaBackCtx = backCanvas.getContext('2d');
      ctaBack.draw(ctaBackCtx, ctaBack.initialTime);
    } else {
      drawFront(frontCanvas, card);
      drawBack(backCanvas, card);
    }

    const frontTex = canvasTexture(frontCanvas);
    const backTex = canvasTexture(backCanvas);
    texturesToWarm.push(frontTex, backTex);
    if (card.cta && KIVAS_FACE) ctaBackTex = backTex;

    // Alpha-tested (not alpha-blended) faces: opaque render path, no sorting
    // or blending cost, and the dark body sits behind the rounded corners.
    const frontMat = new THREE.MeshBasicMaterial({
      map: frontTex, alphaTest: 0.5, depthWrite: true, side: THREE.FrontSide,
    });
    const front = new THREE.Mesh(faceGeo, frontMat);
    front.position.z = FACE_Z;
    front.renderOrder = 1;
    flipper.add(front);

    const backMat = new THREE.MeshBasicMaterial({
      map: backTex, alphaTest: 0.5, depthWrite: true, side: THREE.FrontSide,
    });
    const back = new THREE.Mesh(faceGeo, backMat);
    back.position.z = -FACE_Z;
    back.rotation.y = Math.PI;
    back.renderOrder = 1;
    flipper.add(back);

    const sweepFront = new THREE.Mesh(faceGeo, sweepMat);
    sweepFront.position.z = FACE_Z + 0.0008;
    sweepFront.renderOrder = 2;
    flipper.add(sweepFront);

    // Stable invisible tap target (does not flip with the card)
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.visible = false;
    hit.userData.idx = i;
    holder.add(hit);
    hitTargets.push(hit);

    // Card 01 back: invisible tap targets matching the two drawn pills. They
    // live on the flipper, so they mirror the back face as the card turns.
    if (card.cta && KIVAS_FACE) {
      const faceW = CW - 0.024, faceH = CH - 0.024;
      const pad = 14;  // logical-unit touch slop around each pill
      for (const B of CTA_BTNS) {
        const bw = ((B.w + pad) / LW) * faceW;
        const bh = ((B.h + pad) / LH) * faceH;
        // The back face is mirrored by its 180° Y turn, so a logical x maps
        // to the opposite flipper-local x for the hit pill as well.
        const bx = (0.5 - (B.x + B.w / 2) / LW) * faceW;
        const by = (0.5 - (B.y + B.h / 2) / LH) * faceH;
        const hit = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), hitMat);
        hit.position.set(bx, by, -FACE_Z - 0.002);
        hit.rotation.y = Math.PI;
        hit.visible = false;
        hit.userData.cta = true;
        hit.userData.ctaUrl = B.url;
        flipper.add(hit);
        ctaHits.push(hit);
      }
    }
  });

  // ── KIVAS logo (forms above the card, then pins as a badge) ──────────────
  let logoGroup = null, logoGlowMat = null, logoHit = null;
  const logoMats = [];
  const logoTextures = [];
  if (KIVAS_LAYERS) {
    logoGroup = new THREE.Group();
    logoGroup.visible = false;
    root.add(logoGroup);

    const glowTex = canvasTexture(makeRadialCanvas(256, [
      [0.0, 'rgba(130,178,255,0.60)'],
      [0.26, 'rgba(74,126,255,0.36)'],
      [0.52, 'rgba(40,80,240,0.13)'],
      [0.78, 'rgba(24,48,200,0.03)'],
      [1.0, 'rgba(0,0,0,0)'],
    ]));
    logoTextures.push(glowTex);
    logoGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    });
    const glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), logoGlowMat);
    glowMesh.position.z = -0.08;
    glowMesh.renderOrder = 5;
    logoGroup.add(glowMesh);

    const layerGeo = new THREE.PlaneGeometry(1, LOGO_ASPECT);
    // Assembly order and wipe direction: K (bottom → top), blue ribbon and
    // KIVAS letters (left → right). Colours are lifted so the deep brand
    // inks stay vivid over the dark enamel cards and any camera background.
    const LAYERS = [
      { key: 'mark', dir: 0, soft: 0.14, start: 0.06, dur: 0.38, order: 6, z: 0,
        tint: [1.22, 1.27, 1.34], add: [0.035, 0.055, 0.11] },
      { key: 'ribbon', dir: 1, soft: 0.16, start: 0.26, dur: 0.42, order: 7, z: 0.02,
        tint: [1.05, 1.10, 1.16], add: [0.0, 0.025, 0.06] },
      { key: 'letters', dir: 1, soft: 0.12, start: 0.50, dur: 0.34, order: 8, z: 0.04,
        tint: [1.24, 1.29, 1.36], add: [0.04, 0.06, 0.12] },
    ];
    for (const L of LAYERS) {
      const tex = canvasTexture(KIVAS_LAYERS[L.key], { srgb: false });
      logoTextures.push(tex);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: tex },
          uReveal: { value: 0 },
          uDir: { value: L.dir },
          uSoft: { value: L.soft },
          uGlint: { value: 0 },
          uOpacity: { value: 0 },
          uTint: { value: new THREE.Vector3(L.tint[0], L.tint[1], L.tint[2]) },
          uAdd: { value: new THREE.Vector3(L.add[0], L.add[1], L.add[2]) },
        },
        vertexShader: LOGO_VERT,
        fragmentShader: LOGO_FRAG,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(layerGeo, mat);
      mesh.position.z = L.z;
      mesh.renderOrder = L.order;
      logoGroup.add(mesh);
      logoMats.push({ mat, start: L.start, dur: L.dur });
    }

    // Invisible tap target over the mark (raycasting ignores visibility).
    logoHit = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 1.04 * LOGO_ASPECT), hitMat);
    logoHit.visible = false;
    logoHit.userData.logo = true;
    logoGroup.add(logoHit);

    texturesToWarm.push(...logoTextures);
  }

  // Warm the GPU with every texture while the loading screen is still up, so
  // the first reveal (and its intro) never stalls uploading 8 card faces.
  if (renderer && typeof renderer.initTexture === 'function') {
    for (const tex of texturesToWarm) {
      try { renderer.initTexture(tex); } catch (err) { /* non-fatal */ }
    }
  }

  // ── Stage maths scratch objects ──────────────────────────────────────────
  const _camQ = new THREE.Quaternion();
  const _camPos = new THREE.Vector3();
  const _stageQ = new THREE.Quaternion();
  const _leanQ = new THREE.Quaternion();
  const _axisX = new THREE.Vector3(1, 0, 0);
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _toCam = new THREE.Vector3();
  const _rel = new THREE.Vector3();
  const _cardPos = new THREE.Vector3();
  const _stagePos = new THREE.Vector3();
  const _anchorScale = new THREE.Vector3();
  const _stageScale = new THREE.Vector3();
  const _anchorQuat = new THREE.Quaternion();
  const _anchorWorld = new THREE.Matrix4();
  const _invAnchor = new THREE.Matrix4();
  const _stageM = new THREE.Matrix4();
  const _localM = new THREE.Matrix4();

  // Tracking stabilisers
  const fx = createOneEuro(TRACK_XY.min, TRACK_XY.beta);
  const fy = createOneEuro(TRACK_XY.min, TRACK_XY.beta);
  const fz = createOneEuro(TRACK_Z.min, TRACK_Z.beta);
  let filterSnap = true;
  let _rawX = 0, _rawY = 0, _rawZ = 0;

  // ── State, drag & tap ────────────────────────────────────────────────────
  // posTarget is the continuous "front card" index the user is aiming at;
  // posSpring follows it with a soft spring. Every card takes a wrapped
  // offset d ∈ [-2, 2) from posSpring.v and is laid out as a cover-flow fan:
  // d = 0 front & centre, d = ±1 the two angled neighbours.
  const posSpring = { v: 0, vel: 0 };
  let active = false;
  let intro = 0;
  let appear = 1;
  let posTarget = 0;
  let lastFront = 0;

  // Logo intro state: 'logo' → the KIVAS mark is forming / waiting for a tap;
  // 'cards' → the fan is open and the mark rests as a small badge above it.
  let phase = 'cards';
  let logoForm = 1;     // 0 → 1 over LOGO_FORM_TIME (layer wipes + settle pop)
  let logoTap = 0;      // 0 → 1 over LOGO_OPEN_TIME (big logo → badge)
  let nudge = 0;        // 1 → 0 pulse after a tap outside / before the logo is ready

  const wrapStep = (d) => ((((d + 2) % COUNT) + COUNT) % COUNT) - 2;
  const frontIndex = () => ((Math.round(posTarget) % COUNT) + COUNT) % COUNT;

  const openCards = () => {
    phase = 'cards';
    intro = 0;
    appear = 0;
    logoTap = 0;
    nudge = 0;
    posSpring.vel = 0;
    posTarget = Math.round(posTarget);
    for (let i = 0; i < COUNT; i++) flips[i].vel = 0;
  };

  let isDragging = false, didDrag = false, activePointer = null;
  let dragStartX = 0, dragStartPos = 0, dragStepPx = 180;
  let dragPrevX = 0, dragPrevT = 0, dragVelX = 0, dragLastMoveT = 0;

  // One comfortable thumb swipe ≈ one card. A flick adds a little projected
  // distance on release; a slow short drag snaps back.
  const dragStep = () => Math.max(132, Math.min(window.innerWidth * 0.46, 520));

  const onDown = (e) => {
    if (!active || intro < 0.45) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.isPrimary === false || activePointer !== null) return;
    activePointer = e.pointerId;
    isDragging = true;
    didDrag = false;
    dragStartX = dragPrevX = e.clientX;
    dragStartPos = posTarget;
    dragStepPx = dragStep();
    dragPrevT = dragLastMoveT = performance.now();
    dragVelX = 0;
  };

  const trackMove = (x, tMove) => {
    if (!didDrag) {
      if (Math.abs(x - dragStartX) < DRAG_START_PX) {
        dragPrevX = x;
        dragPrevT = tMove;
        return;
      }
      didDrag = true;
    }
    const dtm = Math.max(1, tMove - dragPrevT) / 1000;
    const v = (x - dragPrevX) / dtm;         // px / s
    dragVelX = dragVelX * 0.65 + v * 0.35;
    dragPrevX = x;
    dragPrevT = tMove;
    dragLastMoveT = tMove;
    // Drag right → cards slide right and the previous card comes forward.
    posTarget = dragStartPos - (x - dragStartX) / dragStepPx;
  };

  const onMove = (e) => {
    if (!isDragging || e.pointerId !== activePointer) return;
    const now = performance.now();
    const coalesced = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    const evs = coalesced && coalesced.length ? coalesced : [e];
    for (const ev of evs) {
      const ts = typeof ev.timeStamp === 'number' && ev.timeStamp > 0 ? ev.timeStamp : now;
      trackMove(ev.clientX, ts);
    }
  };

  const onUp = (e) => {
    if (!isDragging || (e.pointerId !== undefined && e.pointerId !== activePointer)) return;
    isDragging = false;
    activePointer = null;
    if (!didDrag) return;

    // A quick flick always moves exactly one card in the flick direction (even
    // if the finger barely travelled); a slow drag follows the finger and
    // snaps to the nearest card; a long fast drag can carry up to two cards.
    const paused = performance.now() - dragLastMoveT > 90;
    const v = paused ? 0 : Math.max(-FLICK_VMAX, Math.min(FLICK_VMAX, dragVelX));
    const xEnd = typeof e.clientX === 'number' ? e.clientX : dragPrevX;
    const dragSteps = -(xEnd - dragStartX) / dragStepPx;   // + = next card
    const flickSteps = -v / dragStepPx;                    // + = flick toward next
    let delta;
    if (Math.abs(flickSteps) > FLICK_MIN && Math.abs(dragSteps) < 1.5) {
      delta = Math.sign(flickSteps);
    } else {
      const carry = Math.max(-0.6, Math.min(0.6, flickSteps * FLICK_WINDOW));
      delta = Math.round(Math.max(-1.99, Math.min(1.99, dragSteps + carry)));
    }
    posTarget = Math.round(dragStartPos) + delta;
  };

  window.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  const getXY = (e) => {
    const pt = e.touches && e.touches.length
      ? e.touches[0]
      : (e.changedTouches && e.changedTouches.length ? e.changedTouches[0] : e);
    return { x: pt.clientX, y: pt.clientY };
  };

  return {
    onFound() {
      // Every scan starts fresh: the KIVAS logo forms again above the card
      // (even if an earlier scan already opened the deck), and tapping it
      // opens the deck from the first card. Brief tracking hiccups do not
      // trigger this because MindAR's missTolerance keeps the target found.
      active = true;
      root.visible = true;
      groundFx.visible = true;
      isDragging = false;
      activePointer = null;
      didDrag = false;
      filterSnap = true;
      appear = 0;
      posTarget = 0;
      posSpring.v = 0;
      posSpring.vel = 0;
      lastFront = 0;
      for (let i = 0; i < COUNT; i++) {
        flipTarget[i] = 0;
        flips[i].v = 0;
        flips[i].vel = 0;
      }
      if (KIVAS_LAYERS) {
        phase = 'logo';
        logoForm = 0;
        logoTap = 0;
        nudge = 0;
        intro = 0;
      } else {
        // Logo asset unavailable: open the fan from scratch, as before.
        phase = 'cards';
        logoForm = 1;
        logoTap = 1;
        nudge = 0;
        intro = 0;
      }
    },
    onLost() {
      active = false;
      root.visible = false;
      groundFx.visible = false;
      isDragging = false;
      activePointer = null;
      didDrag = false;
      // Never leave the fan resting between two cards if tracking drops mid-drag.
      if (posTarget !== Math.round(posTarget)) posTarget = Math.round(posTarget);
    },
    onTap(e) {
      if (!active) { didDrag = false; return; }

      // Logo phase: the only interactive element is the KIVAS mark. A tap on
      // it (once formed enough) opens the card deck; any other tap nudges it.
      if (phase === 'logo' && logoGroup) {
        didDrag = false;
        if (appear < 0.35) return;
        let hitLogo = false;
        if (camera && renderer && renderer.domElement && e) {
          const pt = getXY(e);
          if (pt && typeof pt.x === 'number' && typeof pt.y === 'number') {
            root.updateMatrixWorld(true);
            const rect = renderer.domElement.getBoundingClientRect();
            ndc.x = ((pt.x - rect.left) / rect.width) * 2 - 1;
            ndc.y = -((pt.y - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(ndc, camera);
            hitLogo = raycaster.intersectObject(logoHit, false).length > 0;
          }
        }
        if (hitLogo && logoForm >= LOGO_TAP_READY) openCards();
        else nudge = 1;
        return;
      }

      if (intro < 0.55) { didDrag = false; return; }
      if (didDrag) { didDrag = false; return; }

      let hitIdx = -1;
      let tapped = false;
      if (camera && renderer && renderer.domElement && e) {
        const pt = getXY(e);
        if (pt && typeof pt.x === 'number' && typeof pt.y === 'number') {
          root.updateMatrixWorld(true);
          const rect = renderer.domElement.getBoundingClientRect();
          ndc.x = ((pt.x - rect.left) / rect.width) * 2 - 1;
          ndc.y = -((pt.y - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(ndc, camera);
          tapped = true;
          const hits = raycaster.intersectObjects(hitTargets, false);
          // Only cards currently in the fan can be tapped (raycasting ignores
          // visibility, so the wrapped-away fourth card is filtered out here).
          const hit = hits.find((h) => holders[h.object.userData.idx].visible);
          if (hit) hitIdx = hit.object.userData.idx;
        }
      }

      const front = frontIndex();
      const base = Math.round(posTarget);

      // Card 01 back: the two pills open the KIVAS website. Only live once
      // the back is settled and facing the camera, so tapping the logo side
      // keeps its normal flip behaviour.
      if (hitIdx === 0 && front === 0 && ctaHits.length && tapped && flipTarget[0] === 1 && flips[0].v > 0.85) {
        const btn = raycaster.intersectObjects(ctaHits, false)[0];
        if (btn) {
          window.location.href = btn.object.userData.ctaUrl;
          return;
        }
      }

      if (hitIdx === front) {
        flipTarget[front] = flipTarget[front] > 0.5 ? 0 : 1;
      } else if (hitIdx >= 0) {
        // Bring the tapped neighbour forward along the shortest way round.
        posTarget = base + wrapStep(hitIdx - base);
      } else {
        // Empty background — advance to the next service card.
        posTarget = base + 1;
      }
    },
    update(t, dt) {
      if (!active) return;
      if (!camera) return;
      if (dt > 0.1) dt = 0.1;

      const logoPhase = phase === 'logo' && !!logoGroup;
      // The logo keeps forming even if it is tapped early, so it never ends
      // up half-drawn when it lands as the badge.
      if (logoForm < 1) logoForm = Math.min(1, logoForm + dt / LOGO_FORM_TIME);
      if (phase === 'cards') {
        if (intro < 1) intro = Math.min(1, intro + dt / INTRO_TIME);
        if (logoTap < 1) logoTap = Math.min(1, logoTap + dt / LOGO_OPEN_TIME);
      }
      if (appear < 1) appear = Math.min(1, appear + dt / APPEAR_TIME);
      if (nudge > 0) nudge = Math.max(0, nudge - dt / NUDGE_TIME);
      const e = easeInOutCubic(intro);
      const appearE = easeOutCubic(appear);
      const nudgePulse = nudge > 0 ? Math.sin(Math.PI * nudge) : 0;

      // ── Floating stage ────────────────────────────────────────────────
      // Anchor the hologram above the printed card in the camera's frame:
      // up the screen, a little toward the viewer, always facing the phone.
      // MindAR scales the anchor group by the target image width from the
      // .mind file, so the printed card is hundreds of world units wide on a
      // real phone (anchor-local units are card widths, world units are not).
      // Measure that card width from the anchor matrix and express every
      // stage offset / the stage scale in it.
      camera.getWorldQuaternion(_camQ);
      camera.getWorldPosition(_camPos);
      parentGroup.updateWorldMatrix(true, false);
      _anchorWorld.copy(parentGroup.matrixWorld);
      _anchorWorld.decompose(_cardPos, _anchorQuat, _anchorScale);
      const cardW = Math.max(Math.abs(_anchorScale.x), Math.abs(_anchorScale.y), 1e-6);

      _right.set(1, 0, 0).applyQuaternion(_camQ);
      _up.set(0, 1, 0).applyQuaternion(_camQ);
      _toCam.set(0, 0, 1).applyQuaternion(_camQ);
      _rel.subVectors(_cardPos, _camPos);
      const rawX = _rel.dot(_right) / cardW;
      const rawY = _rel.dot(_up) / cardW;
      const rawZ = _rel.dot(_toCam) / cardW;

      // Glitch guard: one bad tracked frame can't drag the deck along; a jump
      // too large to be real motion is treated as a fresh lock and snapped.
      let snap = filterSnap;
      if (!snap) {
        const jx = rawX - _rawX, jy = rawY - _rawY, jz = rawZ - _rawZ;
        if (jx * jx + jy * jy + jz * jz > TRACK_SNAP_JUMP * TRACK_SNAP_JUMP) snap = true;
      }
      const maxStep = TRACK_MAX_SPEED * dt;
      const tx = snap ? rawX : _rawX + clamp01((rawX - _rawX) / (2 * maxStep) + 0.5) * 2 * maxStep - maxStep;
      const ty = snap ? rawY : _rawY + clamp01((rawY - _rawY) / (2 * maxStep) + 0.5) * 2 * maxStep - maxStep;
      const tz = snap ? rawZ : _rawZ + clamp01((rawZ - _rawZ) / (2 * maxStep) + 0.5) * 2 * maxStep - maxStep;
      _rawX = tx; _rawY = ty; _rawZ = tz;
      if (snap) {
        fx.reset(tx); fy.reset(ty); fz.reset(tz);
        filterSnap = false;
      }
      const sx = fx.filter(tx, dt) * cardW;
      const sy = fy.filter(ty, dt) * cardW;
      const sz = fz.filter(tz, dt) * cardW;
      _cardPos.copy(_camPos)
        .addScaledVector(_right, sx)
        .addScaledVector(_up, sy)
        .addScaledVector(_toCam, sz);

      // The stage height is fixed (not tied to the deck intro) so the logo
      // does not jump when the cards take over from it.
      _stagePos.copy(_cardPos)
        .addScaledVector(_up, LIFT * cardW)
        .addScaledVector(_toCam, PUSH * cardW);
      _leanQ.setFromAxisAngle(_axisX, -LEAN);
      _stageQ.copy(_camQ).multiply(_leanQ);
      _stageM.compose(_stagePos, _stageQ, _stageScale.setScalar(cardW));
      _localM.multiplyMatrices(_invAnchor.copy(_anchorWorld).invert(), _stageM);
      _localM.decompose(root.position, root.quaternion, root.scale);

      // Ripples spreading across the printed card: cool blue while the KIVAS
      // logo is up, then cross-fading to the gold ones as the deck opens.
      const rpBase = (t * 0.34) % 1;
      const ripplePower = logoPhase
        ? easeOutCubic(clamp01(logoForm / 0.26)) * (1 + 0.55 * nudgePulse)
        : e;
      const blueMix = logoPhase ? 1 : 1 - easeInOutCubic(clamp01(logoTap / 0.85));
      for (let i = 0; i < ripples.length; i++) {
        const m = ripples[i];
        const p = (rpBase + m.userData.phase) % 1;
        const rs = 0.42 + 0.58 * p;
        const mix = m.userData.blue ? blueMix : 1 - blueMix;
        m.visible = mix > 0.003;
        m.scale.set(rs, rs, 1);
        m.material.opacity = 0.26 * Math.sin(Math.PI * p) * ripplePower * appearE * mix;
      }

      // ── Deck motion ───────────────────────────────────────────────────
      const showDeck = phase === 'cards';
      deck.visible = showDeck;
      if (showDeck) {
        const dragging = isDragging && didDrag;
        springTo(posSpring, posTarget, dragging ? POS_DRAG_OMEGA : POS_OMEGA, POS_ZETA, dt);
        const posCur = posSpring.v;
        // Opening: the fan starts folded in and spreads to full width.
        const spread = 0.5 + 0.5 * e;
        const lag = Math.max(-0.6, Math.min(0.6, posTarget - posCur));
        const appearDip = 1 - appearE;

        deck.position.set(
          0,
          Math.sin(t * 0.8) * 0.012 * e - appearDip * 0.08,
          Math.min(0.06, Math.abs(lag)) * 0.04
        );
        deck.rotation.x = Math.sin(t * 0.55) * 0.022 * e;
        deck.rotation.y = Math.sin(t * 0.47) * 0.03 * e + lag * 0.16;
        deck.rotation.z = Math.sin(t * 0.4) * 0.011 * e;
        deck.scale.setScalar(0.9 + 0.1 * appearE);

        const front = frontIndex();
        if (front !== lastFront) {
          for (let i = 0; i < COUNT; i++) flipTarget[i] = 0;
          lastFront = front;
        }

        for (let i = 0; i < COUNT; i++) {
          const d = wrapStep(i - posCur);
          const ad = Math.abs(d);
          const holder = holders[i];

          // The wrapped-away card melts into the background rather than
          // flashing past the fan edge.
          const fade = 1 - smoothstep(1.1, 1.56, ad);
          holder.visible = fade > 0.004;
          if (!holder.visible) continue;

          // Cards rise out of the card one after another on first reveal.
          const rise = easeInOutCubic(clamp01((intro - (0.06 + ad * 0.08)) / 0.74));
          const dAnim = d * spread;
          const a = Math.abs(dAnim);

          holder.position.set(
            dAnim * DX,
            Math.sin(t * 1.05 + i * 1.4) * 0.012 - (1 - rise) * 0.36,
            -a * DZ
          );
          holder.rotation.y = -dAnim * ANG;
          holder.scale.setScalar((1 - SIDE_SCALE * a) * fade * (0.86 + 0.14 * rise));

          springTo(flips[i], flipTarget[i], FLIP_OMEGA, FLIP_ZETA, dt);
          const fv = flips[i].v;
          flippers[i].rotation.y = fv * Math.PI;
          flippers[i].position.z = Math.max(0, Math.sin(clamp01(fv) * Math.PI)) * 0.06;
        }

        sweepTex.offset.x = -((t * 0.07) % 1);
      }

      // Card 01 back animation: only while its back is actually showing, at
      // ~30 fps, so a hidden/face-down card costs nothing. Flipping away and
      // back restarts the word cycle on "Impact".
      if (ctaBack) {
        const backShowing = showDeck && holders[0].visible && flips[0].v > 0.02;
        if (backShowing) {
          ctaAnimTime += dt;
          if (ctaDrawnAt < 0 || ctaAnimTime - ctaDrawnAt >= 1 / 30 - 0.004) {
            ctaBack.draw(ctaBackCtx, ctaBack.initialTime + ctaAnimTime);
            ctaBackTex.needsUpdate = true;
            ctaDrawnAt = ctaAnimTime;
          }
        } else {
          ctaAnimTime = 0;
          ctaDrawnAt = -1;
        }
      }

      // ── KIVAS logo: forms above the card, then pins as a badge ─────────
      if (logoGroup) {
        const logoAlpha = logoPhase ? appearE : 1;
        logoGroup.visible = logoAlpha > 0.003;

        for (let i = 0; i < logoMats.length; i++) {
          const L = logoMats[i];
          const rv = clamp01((logoForm - L.start) / L.dur);
          L.mat.uniforms.uReveal.value = rv;
          L.mat.uniforms.uGlint.value = Math.sin(Math.PI * rv) * 0.9;
          L.mat.uniforms.uOpacity.value = logoAlpha;
        }

        const breath = Math.sin(t * 1.6);
        const rise = easeOutCubic(clamp01(logoForm / 0.30));
        const settle = easeOutCubic(clamp01((logoForm - 0.26) / 0.5));
        const pop = Math.sin(Math.PI * clamp01((logoForm - 0.76) / 0.24));

        // Big form floating above the card.
        const bigScale = LOGO_W * (0.86 + 0.14 * rise)
          * (1 + 0.012 * breath * settle) * (1 + 0.06 * pop + 0.05 * nudgePulse);
        const bigY = LOGO_Y - LOGO_RISE * (1 - rise) + Math.sin(t * 1.3) * 0.012 * rise;
        const bigRotX = Math.sin(t * 0.7 + 0.6) * 0.022 * settle + 0.03 * nudgePulse;
        const bigRotY = Math.sin(t * 0.9) * 0.045 * settle + 0.06 * nudgePulse;

        // Small badge resting just above the open fan.
        const badgeScale = BADGE_SIZE * (1 + 0.018 * breath);
        const badgeY = BADGE_Y + Math.sin(t * 1.3) * 0.005;

        const tapT = clamp01(logoTap / 0.9);
        const toBadge = logoPhase ? 0 : easeInOutCubic(tapT);
        const launch = Math.sin(Math.PI * tapT);
        logoGroup.position.set(0, bigY + (badgeY - bigY) * toBadge, 0);
        logoGroup.scale.setScalar(
          (bigScale + (badgeScale - bigScale) * toBadge) * (1 + 0.07 * launch)
        );
        logoGroup.rotation.set(bigRotX * (1 - toBadge), bigRotY * (1 - toBadge), 0);

        const bigGlow = settle * (0.36 + 0.05 * breath) + 0.40 * pop + 0.16 * nudgePulse;
        const badgeGlow = 0.38 + 0.05 * breath;
        logoGlowMat.opacity = (bigGlow + (badgeGlow - bigGlow) * toBadge) * logoAlpha;
      }
    },
    dispose() {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (canvasEl) canvasEl.style.touchAction = prevTouchAction;
      if (bodyEl) bodyEl.style.touchAction = prevBodyTouchAction;
      parentGroup.remove(root);
      parentGroup.remove(groundFx);
      disposeTree(root);
      disposeTree(groundFx);
      // Logo layer textures live in ShaderMaterial uniforms, so disposeTree
      // does not see them.
      for (const tex of logoTextures) tex.dispose();
    },
  };
}
