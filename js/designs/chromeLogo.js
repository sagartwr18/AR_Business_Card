/**
 * Kinetic Chrome Logo — the brand mark pours in as liquid chrome,
 * settles into a polished embossed emblem, and cycles finishes on tap.
 */
import * as THREE from 'three';
import {
  getStudioEnv, makeLogoMask, makeNormalCanvas, canvasTexture, makeCanvas,
  makeRadialCanvas, roundRectPath, smoothstep, clamp01, easeOutCubic, damp, disposeTree,
} from './premiumKit.js?v=1';

export const DESIGN_META = {
  id: 'chrome',
  title: 'Kinetic Chrome Logo',
  hint: 'Tap to change the metal finish',
};

const TINTS = [
  { name: 'Silver', rgb: [1.0, 1.0, 1.0] },
  { name: 'Champagne', rgb: [1.0, 0.82, 0.56] },
  { name: 'Rose Gold', rgb: [1.0, 0.73, 0.64] },
  { name: 'Graphite', rgb: [0.52, 0.55, 0.62] },
];

const DROPLET_COUNT = 24;
const REVEAL_SPAN = 0.95;
const INTRO_REVEAL_FROM = 0.55;
const INTRO_DROPLET_END = 1.75;

const CHROME_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vT;
  varying vec3 vB;
  void main() {
    vUv = uv;
    vN = normalize(normalMatrix * normal);
    vT = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
    vB = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CHROME_FRAG = /* glsl */ `
  uniform sampler2D tMask;
  uniform sampler2D tNormal;
  uniform sampler2D tMatcap;
  uniform float uTime;
  uniform float uReveal;
  uniform float uFlash;
  uniform float uStrength;
  uniform vec3 uTint;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vT;
  varying vec3 vB;

  void main() {
    float mask = texture2D(tMask, vUv).r;
    if (mask < 0.5) discard;

    // Liquid pour reveal: a wobbling front rises from bottom to top.
    float wob = 0.030 * sin(vUv.x * 24.0 + uTime * 5.5) + 0.015 * sin(vUv.x * 53.0 - uTime * 3.7);
    float edge = uReveal * 1.25 - 0.12;
    float level = vUv.y + wob;
    if (level > edge) discard;
    float front = smoothstep(0.06, 0.0, edge - level);

    // Embossed bevel normal from the logo mask, blended into a softly domed
    // "liquid metal" normal so the mark sweeps across the whole matcap
    // (a flat normal would only ever sample its darkest centre).
    vec3 tn = texture2D(tNormal, vUv).xyz * 2.0 - 1.0;
    vec3 dome = vec3((vUv.x - 0.5) * 2.0, (vUv.y - 0.5) * 2.0 + 0.25, 1.15);
    vec3 n = normalize(vec3(dome.xy + tn.xy * uStrength * 0.42, dome.z));
    vec2 muv = clamp(n.xy * 0.5 + 0.5, 0.02, 0.98);
    vec3 col = texture2D(tMatcap, muv).rgb * uTint;

    // Fresnel rim + studio sheen.
    float fres = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.2);
    col += uTint * fres * 0.34;

    // Slow diagonal light sweep.
    float sx = fract(uTime * 0.10) * 2.4 - 0.7;
    float sweep = smoothstep(0.16, 0.0, abs((vUv.x + vUv.y * 0.5) - sx));
    col += sweep * 0.42 * vec3(1.0, 0.96, 0.88);

    // Liquid front glow + tap flash.
    col += front * 0.85 * uTint;
    col += uFlash * 0.18;

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

function makeChromeMatcap() {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');

  const base = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.05, S * 0.5, S * 0.5, S * 0.72);
  base.addColorStop(0, '#3d424d');
  base.addColorStop(0.55, '#1b1e25');
  base.addColorStop(1, '#07080b');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);

  const blob = (cx, cy, r, stops) => {
    const rg = ctx.createRadialGradient(cx * S, cy * S, 0, cx * S, cy * S, r * S);
    for (const [o, col] of stops) rg.addColorStop(o, col);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, S, S);
  };

  // Key softbox (upper-left)
  blob(0.36, 0.28, 0.42, [
    [0, 'rgba(255,255,255,0.96)'], [0.35, 'rgba(255,255,255,0.6)'],
    [0.7, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)'],
  ]);
  // Crisp secondary highlight (upper-right)
  blob(0.68, 0.34, 0.2, [
    [0, 'rgba(240,246,255,0.92)'], [0.6, 'rgba(220,232,255,0.3)'], [1, 'rgba(220,232,255,0)'],
  ]);
  // Cool strip (right)
  blob(0.86, 0.62, 0.26, [[0, 'rgba(180,205,255,0.5)'], [1, 'rgba(180,205,255,0)']]);
  // Champagne bounce (lower-left)
  blob(0.3, 0.82, 0.4, [
    [0, 'rgba(255,208,148,0.6)'], [0.5, 'rgba(255,208,148,0.2)'], [1, 'rgba(255,208,148,0)'],
  ]);
  // Cool floor bounce
  blob(0.62, 0.95, 0.34, [[0, 'rgba(130,145,175,0.35)'], [1, 'rgba(130,145,175,0)']]);

  // Horizon dark band
  const hg = ctx.createLinearGradient(0, S * 0.44, 0, S * 0.58);
  hg.addColorStop(0, 'rgba(0,0,0,0)');
  hg.addColorStop(0.5, 'rgba(0,0,0,0.5)');
  hg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, S * 0.44, S, S * 0.14);

  // Edge vignette
  const vg = ctx.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, S, S);
  return c;
}

const rand = (a, b) => a + Math.random() * (b - a);

function discPoint(cx, cy, cz, radius) {
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * radius;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz];
}

export function createChromeLogoDesign(parentGroup, options = {}) {
  const logoUrl = options.logoUrl || './assets/Logo.png';
  const renderer = options.renderer || null;
  const env = getStudioEnv(renderer);
  const envKeep = env ? [env] : [];

  const root = new THREE.Group();
  root.visible = false;
  parentGroup.add(root);

  root.add(new THREE.AmbientLight(0xffffff, 0.5));
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
  keyLight.position.set(-1.5, 2, 3);
  root.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xbfd0ff, 0.8);
  rimLight.position.set(2, -1, 2);
  root.add(rimLight);

  // ── Blackened card cover ─────────────────────────────────────────────────
  const coverCanvas = makeCanvas(1024, 574);
  {
    const ctx = coverCanvas.getContext('2d');
    roundRectPath(ctx, 0, 0, 1024, 574, 64);
    const g = ctx.createLinearGradient(0, 0, 0, 574);
    g.addColorStop(0, '#0b0c10');
    g.addColorStop(0.5, '#050608');
    g.addColorStop(1, '#020203');
    ctx.fillStyle = g;
    ctx.fill();
    roundRectPath(ctx, 2.5, 2.5, 1019, 569, 62);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.stroke();
  }
  const coverMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(coverCanvas), transparent: true, opacity: 0, depthWrite: false,
  });
  const cover = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.583), coverMat);
  cover.position.z = 0.0015;
  cover.renderOrder = 0;
  root.add(cover);

  const glowMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(makeRadialCanvas(256, [
      [0, 'rgba(255,236,208,0.30)'],
      [0.55, 'rgba(210,220,245,0.10)'],
      [1, 'rgba(210,220,245,0)'],
    ])),
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.56), glowMat);
  floorGlow.position.z = 0.004;
  floorGlow.renderOrder = 1;
  root.add(floorGlow);

  // ── Chrome emblem ────────────────────────────────────────────────────────
  const maskCanvas = makeCanvas(512, 512);
  {
    const ctx = maskCanvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 512, 512);
  }
  const maskTex = canvasTexture(maskCanvas, { srgb: false, mipmaps: false });

  const normalCanvas = makeCanvas(512, 512);
  {
    const ctx = normalCanvas.getContext('2d');
    ctx.fillStyle = 'rgb(128,128,255)';
    ctx.fillRect(0, 0, 512, 512);
  }
  const normalTex = canvasTexture(normalCanvas, { srgb: false, mipmaps: false });
  const matcapTex = canvasTexture(makeChromeMatcap());

  const chromeMat = new THREE.ShaderMaterial({
    vertexShader: CHROME_VERT,
    fragmentShader: CHROME_FRAG,
    uniforms: {
      tMask: { value: maskTex },
      tNormal: { value: normalTex },
      tMatcap: { value: matcapTex },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uFlash: { value: 0 },
      uStrength: { value: 1.7 },
      uTint: { value: new THREE.Vector3(1, 1, 1) },
    },
  });

  const emblemGroup = new THREE.Group();
  emblemGroup.position.set(0, 0.005, 0.14);
  root.add(emblemGroup);
  const emblem = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), chromeMat);
  emblemGroup.add(emblem);

  // ── Chrome droplets ──────────────────────────────────────────────────────
  const dropletGeo = new THREE.SphereGeometry(1, 20, 14);
  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2f4f8, metalness: 1, roughness: 0.06, envMap: env, envMapIntensity: 1.6,
  });
  const droplets = [];
  const EMBLEM_CENTER = [0, 0.005, 0.14];

  for (let i = 0; i < DROPLET_COUNT; i++) {
    const mesh = new THREE.Mesh(dropletGeo, dropletMat);
    mesh.visible = false;
    root.add(mesh);

    const end = discPoint(EMBLEM_CENTER[0], EMBLEM_CENTER[1], EMBLEM_CENTER[2], 0.22);
    const start = [rand(-0.44, 0.44), rand(-0.27, 0.10), rand(0.015, 0.07)];
    const ctrl = [
      (start[0] + end[0]) / 2 + rand(-0.07, 0.07),
      (start[1] + end[1]) / 2 + rand(0.04, 0.12),
      (start[2] + end[2]) / 2 + rand(0.05, 0.12),
    ];
    droplets.push({
      mesh,
      intro: {
        start, ctrl, end,
        delay: rand(0, 0.45),
        dur: rand(0.6, 1.0),
        size: rand(0.008, 0.017),
      },
      burst: null,
    });
  }

  let burstActive = false;
  let burstStart = 0;

  const startBurst = (now) => {
    burstActive = true;
    burstStart = now;
    for (const d of droplets) {
      const a = Math.random() * Math.PI * 2;
      const up = rand(0.15, 0.6);
      let dx = Math.cos(a);
      let dy = Math.sin(a);
      let dz = up;
      const len = Math.hypot(dx, dy, dz) || 1;
      dx /= len; dy /= len; dz /= len;
      d.burst = {
        start: discPoint(EMBLEM_CENTER[0], EMBLEM_CENTER[1], EMBLEM_CENTER[2], 0.24),
        dir: [dx, dy, dz],
        dist: rand(0.14, 0.34),
        delay: rand(0, 0.12),
        dur: rand(0.55, 0.85),
        size: rand(0.006, 0.016),
      };
    }
  };

  // ── Async logo mask + normal map ─────────────────────────────────────────
  let disposed = false;
  let maskReady = false;
  makeLogoMask(logoUrl, 512).then((mask) => {
    if (disposed) return;
    maskCanvas.getContext('2d').drawImage(mask, 0, 0);
    maskTex.needsUpdate = true;
    const normal = makeNormalCanvas(mask, 2.0);
    normalCanvas.getContext('2d').drawImage(normal, 0, 0);
    normalTex.needsUpdate = true;
    maskReady = true;
  });

  // ── State ────────────────────────────────────────────────────────────────
  let active = false;
  let tDesign = 0;
  let revealFrom = INTRO_REVEAL_FROM;
  let flash = 0;
  let finishIndex = 0;
  let tintCur = TINTS[0].rgb.slice();
  let tintTarget = TINTS[0].rgb.slice();

  const hideDroplets = () => {
    for (const d of droplets) d.mesh.visible = false;
  };

  return {
    onFound() {
      active = true;
      root.visible = true;
      tDesign = 0;
      revealFrom = INTRO_REVEAL_FROM;
      flash = 0;
      finishIndex = 0;
      tintCur = TINTS[0].rgb.slice();
      tintTarget = TINTS[0].rgb.slice();
      burstActive = false;
      coverMat.opacity = 0;
      glowMat.opacity = 0;
      chromeMat.uniforms.uReveal.value = 0;
      chromeMat.uniforms.uFlash.value = 0;
      chromeMat.uniforms.uTint.value.set(tintCur[0], tintCur[1], tintCur[2]);
      emblemGroup.position.z = EMBLEM_CENTER[2];
      emblemGroup.rotation.set(0, 0, 0);
      hideDroplets();
    },
    onLost() {
      active = false;
      root.visible = false;
      burstActive = false;
      hideDroplets();
    },
    onTap() {
      if (!active || tDesign < INTRO_DROPLET_END) return;
      finishIndex = (finishIndex + 1) % TINTS.length;
      tintTarget = TINTS[finishIndex].rgb;
      flash = 1;
      revealFrom = tDesign;
      startBurst(tDesign);
    },
    update(t, dt) {
      if (!active) return;
      if (maskReady) tDesign += dt;
      const tt = tDesign;

      const introFade = smoothstep(0, 0.5, tt);
      coverMat.opacity = 0.97 * introFade;
      glowMat.opacity = 0.13 * introFade;

      const reveal = smoothstep(revealFrom, revealFrom + REVEAL_SPAN, tt);
      chromeMat.uniforms.uReveal.value = reveal;
      chromeMat.uniforms.uTime.value = tt;

      flash = Math.max(0, flash - dt * 2.4);
      chromeMat.uniforms.uFlash.value = flash;

      tintCur[0] = damp(tintCur[0], tintTarget[0], 5, dt);
      tintCur[1] = damp(tintCur[1], tintTarget[1], 5, dt);
      tintCur[2] = damp(tintCur[2], tintTarget[2], 5, dt);
      chromeMat.uniforms.uTint.value.set(tintCur[0], tintCur[1], tintCur[2]);

      const settle = smoothstep(0.4, 1.6, tt);
      emblemGroup.position.z = EMBLEM_CENTER[2] + Math.sin(tt * 1.05) * 0.008 * settle;
      emblemGroup.rotation.y = Math.sin(tt * 0.55) * 0.11 * settle;
      emblemGroup.rotation.x = Math.sin(tt * 0.42) * 0.05 * settle;
      emblemGroup.rotation.z = Math.sin(tt * 0.33) * 0.018 * settle;

      if (tt < INTRO_DROPLET_END) {
        for (const d of droplets) {
          const p = d.intro;
          const tau = clamp01((tt - p.delay) / p.dur);
          const m = d.mesh;
          if (tau <= 0 || tau >= 1) { m.visible = false; continue; }
          const u = 1 - tau;
          m.position.set(
            u * u * p.start[0] + 2 * u * tau * p.ctrl[0] + tau * tau * p.end[0],
            u * u * p.start[1] + 2 * u * tau * p.ctrl[1] + tau * tau * p.end[1],
            u * u * p.start[2] + 2 * u * tau * p.ctrl[2] + tau * tau * p.end[2]
          );
          m.scale.setScalar(p.size * Math.sin(Math.PI * tau));
          m.visible = true;
        }
      } else if (burstActive) {
        const bt = tt - burstStart;
        let alive = false;
        for (const d of droplets) {
          const b = d.burst;
          const m = d.mesh;
          if (!b) { m.visible = false; continue; }
          const tau = (bt - b.delay) / b.dur;
          if (tau <= 0 || tau >= 1) { m.visible = false; continue; }
          alive = true;
          const e = easeOutCubic(tau);
          m.position.set(
            b.start[0] + b.dir[0] * b.dist * e,
            b.start[1] + b.dir[1] * b.dist * e,
            b.start[2] + b.dir[2] * b.dist * e - 0.02 * tau * tau
          );
          m.scale.setScalar(b.size * (1 - tau));
          m.visible = true;
        }
        if (!alive || bt > 1.3) {
          burstActive = false;
          hideDroplets();
        }
      } else {
        hideDroplets();
      }
    },
    dispose() {
      disposed = true;
      parentGroup.remove(root);
      disposeTree(root, envKeep);
    },
  };
}
