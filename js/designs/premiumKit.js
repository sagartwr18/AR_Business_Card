/**
 * premiumKit.js — shared helpers for the premium AR designs.
 * (studio environment, logo mask/tint/normal extraction, canvas helpers, easing)
 */
import * as THREE from 'three';

// ── Math helpers ────────────────────────────────────────────────────────────
export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (t) => {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
};
export const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
export const wrapAngle = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};

// ── Studio environment (PMREM from a tiny procedural softbox scene) ─────────
const envCache = new WeakMap();

export function getStudioEnv(renderer) {
  if (!renderer) return null;
  if (envCache.has(renderer)) return envCache.get(renderer);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x0b0c10);

  const addPanel = (rgb, w, h, pos) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(rgb[0], rgb[1], rgb[2]),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(0, 0, 0);
    env.add(mesh);
  };

  // Room shell
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(20, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0x101216, side: THREE.BackSide })
  );
  env.add(shell);

  // Key softbox (upper-left-front)
  addPanel([9, 9, 9.5], 7, 4.5, [-5, 4.5, 4]);
  // Vertical strip light (right)
  addPanel([4.5, 4.7, 5.2], 1.1, 7, [5.5, 1.5, 2.5]);
  // Warm champagne strip (low-left)
  addPanel([4.2, 3.0, 1.8], 4, 0.7, [-3.5, -3.5, 4.5]);
  // Cool top-back fill
  addPanel([2.2, 2.6, 3.2], 3, 3, [1, 7, -2]);
  // Small kicker highlight
  addPanel([6, 6, 6.4], 0.8, 1.8, [2.5, 3.5, 5]);

  const tex = pmrem.fromScene(env, 0.035).texture;
  env.traverse((o) => {
    if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); }
  });
  pmrem.dispose();

  envCache.set(renderer, tex);
  return tex;
}

// ── Canvas helpers ──────────────────────────────────────────────────────────
export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Letter-spaced text (ctx.letterSpacing is not universal on mobile). */
export function drawSpacedText(ctx, text, x, y, spacing = 0, align = 'center') {
  const chars = [...text];
  let total = 0;
  for (const ch of chars) total += ctx.measureText(ch).width + spacing;
  total -= spacing;
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const ch of chars) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  ctx.textAlign = prevAlign;
  return total;
}

export function canvasTexture(canvas, { srgb = true, mipmaps = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  if (!mipmaps) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
  }
  tex.needsUpdate = true;
  return tex;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Radial glow texture (for additive planes / soft shadows). */
export function makeRadialCanvas(size, stops) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

// ── Logo processing (extract the white mark from assets/Logo.png) ───────────
export function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Returns a square canvas: white logo strokes on black (usable as a mask). */
export async function makeLogoMask(url, size = 512) {
  const img = await loadImage(url);
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  if (!img) return canvas;

  const tmp = makeCanvas(size, size);
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  const pad = Math.round(size * 0.04);
  const scale = Math.min((size - pad * 2) / img.width, (size - pad * 2) / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  tctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);

  const src = tctx.getImageData(0, 0, size, size).data;
  const out = ctx.getImageData(0, 0, size, size);
  const d = out.data;

  // Sample the corners of the drawn image itself (the padded canvas margin is
  // always transparent, so sampling canvas corners would misread every logo
  // as having a transparent background).
  const x0 = Math.round((size - dw) / 2);
  const y0 = Math.round((size - dh) / 2);
  const x1 = Math.max(x0, Math.round((size + dw) / 2) - 3);
  const y1 = Math.max(y0, Math.round((size + dh) / 2) - 3);
  const px = (x, y) => (y * size + x) * 4;
  const corners = [
    px(x0 + 2, y0 + 2),
    px(x1, y0 + 2),
    px(x0 + 2, y1),
    px(x1, y1),
  ];
  const transparentBg = corners.some((k) => src[k + 3] < 100);

  let bgR = 0, bgG = 0, bgB = 0;
  if (!transparentBg) {
    for (const k of corners) {
      bgR += src[k];
      bgG += src[k + 1];
      bgB += src[k + 2];
    }
    bgR /= corners.length; bgG /= corners.length; bgB /= corners.length;
  }

  for (let i = 0; i < size * size; i++) {
    const k = i * 4;
    let m;
    if (transparentBg) {
      m = src[k + 3] / 255;
    } else {
      const dr = src[k] - bgR;
      const dg = src[k + 1] - bgG;
      const db = src[k + 2] - bgB;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db) / 441.67;
      m = smoothstep(0.07, 0.22, dist) * (src[k + 3] / 255);
    }
    const v = Math.round(m * 255);
    d[k] = v; d[k + 1] = v; d[k + 2] = v; d[k + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

const cssColorCache = new Map();
function parseCssColor(css) {
  if (cssColorCache.has(css)) return cssColorCache.get(css);
  const c = makeCanvas(1, 1);
  const ctx = c.getContext('2d');
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const px = ctx.getImageData(0, 0, 1, 1).data;
  const rgb = { r: px[0], g: px[1], b: px[2] };
  cssColorCache.set(css, rgb);
  return rgb;
}

/** Colour a mask canvas (vertical gradient between two CSS colours). RGBA out. */
export function tintLogo(maskCanvas, colorTop = '#ffffff', colorBottom = colorTop) {
  const size = maskCanvas.width;
  const src = maskCanvas.getContext('2d').getImageData(0, 0, size, size).data;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(size, size);
  const d = out.data;
  const top = parseCssColor(colorTop);
  const bot = parseCssColor(colorBottom);
  for (let y = 0; y < size; y++) {
    const f = y / Math.max(1, size - 1);
    const r = Math.round(top.r + (bot.r - top.r) * f);
    const g = Math.round(top.g + (bot.g - top.g) * f);
    const b = Math.round(top.b + (bot.b - top.b) * f);
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      const m = src[k];
      d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = m;
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

/** Sobel height-to-normal map from a mask canvas → embossed bevel normals. */
export function makeNormalCanvas(maskCanvas, strength = 2.0) {
  const size = maskCanvas.width;
  const src = maskCanvas.getContext('2d').getImageData(0, 0, size, size).data;
  let h = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) h[i] = src[i * 4] / 255;

  // Two separable box-blur passes to soften the bevel.
  const rad = Math.max(1, Math.round(size / 256));
  const tmp = new Float32Array(size * size);
  const div = rad * 2 + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < size; y++) {
      const row = y * size;
      let sum = 0;
      for (let x = -rad; x <= rad; x++) sum += h[row + Math.min(size - 1, Math.max(0, x))];
      for (let x = 0; x < size; x++) {
        tmp[row + x] = sum / div;
        sum += h[row + Math.min(size - 1, x + rad + 1)] - h[row + Math.max(0, x - rad)];
      }
    }
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let y = -rad; y <= rad; y++) sum += tmp[Math.min(size - 1, Math.max(0, y)) * size + x];
      for (let y = 0; y < size; y++) {
        h[y * size + x] = sum / div;
        sum += tmp[Math.min(size - 1, y + rad + 1) * size + x] - tmp[Math.max(0, y - rad) * size + x];
      }
    }
  }

  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(size, size);
  const d = out.data;
  const at = (x, y) =>
    h[Math.min(size - 1, Math.max(0, y)) * size + Math.min(size - 1, Math.max(0, x))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength * 4.0;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength * 4.0;
      let nx = -dx;
      let ny = dy;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const k = (y * size + x) * 4;
      d[k] = Math.round((nx * 0.5 + 0.5) * 255);
      d[k + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[k + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

/** Recursively dispose geometries/materials/textures under root (keeps shared env). */
export function disposeTree(root, keep = []) {
  const keepSet = new Set(keep);
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const key of ['map', 'alphaMap', 'normalMap', 'envMap', 'emissiveMap']) {
        const t = m[key];
        if (t && !keepSet.has(t)) t.dispose();
      }
      m.dispose();
    }
  });
}
