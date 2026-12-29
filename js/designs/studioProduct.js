/**
 * Studio Product Reveal — luxury cosmetic serum on a lit studio podium.
 * Drag to rotate the bottle, tap the numbered markers for formula details.
 */
import * as THREE from 'three';
import {
  getStudioEnv, makeLogoMask, tintLogo, canvasTexture, makeCanvas,
  makeRadialCanvas, roundRectPath, drawSpacedText,
  easeOutCubic, damp, disposeTree,
} from './premiumKit.js?v=1';

export const DESIGN_META = {
  id: 'product',
  title: 'Studio Product Reveal',
  hint: 'Drag to rotate · tap markers for details',
};

const PRODUCT_X = -0.155;
const PODIUM_TOP_Y = -0.112;
const STAGE_TILT = 0.3;

const MARKERS = [
  { n: '1', pos: [PRODUCT_X + 0.100, 0.088, 0.14] },
  { n: '2', pos: [PRODUCT_X - 0.135, -0.035, 0.14] },
  { n: '3', pos: [PRODUCT_X + 0.125, -0.122, 0.14] },
];

const PANELS = [
  {
    tag: 'SIGNATURE COLLECTION',
    title: '24K Gold Serum',
    lines: ['Tap a numbered marker', 'to explore the formula.', 'Drag to rotate the bottle.'],
    hint: 'TAP A MARKER  ·  DRAG TO ROTATE',
  },
  {
    tag: 'KEY INGREDIENT',
    title: '24K Gold Complex',
    lines: ['Colloidal gold helps brighten', 'and even the skin tone.'],
    hint: 'DETAIL 01',
  },
  {
    tag: 'HYDRATION',
    title: 'Deep Hydration',
    lines: ['Hyaluronic acid with', 'botanical oils, weightless.'],
    hint: 'DETAIL 02',
  },
  {
    tag: 'HOW TO USE',
    title: 'The Ritual',
    lines: ['Two drops, morning and night.', 'Silky, fast-absorbing finish.'],
    hint: 'DETAIL 03',
  },
];

function drawPanel(canvas, data) {
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, 36);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, W * 0.6, H);
  g.addColorStop(0, 'rgba(20,21,27,0.94)');
  g.addColorStop(1, 'rgba(9,10,14,0.94)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(W * 0.2, 0, 10, W * 0.2, 0, W * 0.7);
  rg.addColorStop(0, 'rgba(255,226,180,0.10)');
  rg.addColorStop(1, 'rgba(255,226,180,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  roundRectPath(ctx, 2, 2, W - 4, H - 4, 35);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(201,164,92,0.45)';
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  ctx.font = '600 17px "Segoe UI", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(214,178,106,0.92)';
  drawSpacedText(ctx, data.tag, 46, 64, 4, 'left');

  ctx.font = '500 46px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#f4efe6';
  ctx.fillText(data.title, 44, 142);

  const lg = ctx.createLinearGradient(44, 0, 170, 0);
  lg.addColorStop(0, 'rgba(214,178,106,0.9)');
  lg.addColorStop(1, 'rgba(214,178,106,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(44, 184, 126, 2);

  ctx.font = '400 25px "Segoe UI", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(244,240,232,0.82)';
  data.lines.forEach((line, i) => ctx.fillText(line, 44, 238 + i * 42));

  ctx.font = '600 14px "Segoe UI", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  drawSpacedText(ctx, data.hint, 46, H - 46, 4, 'left');
}

function drawLabel(canvas, logoDark) {
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#f1ebe0';
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(0,0,0,0.07)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(160,128,76,0.8)';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, W - 40, H - 40);
  ctx.strokeStyle = 'rgba(160,128,76,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(30, 30, W - 60, H - 60);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (logoDark) {
    ctx.drawImage(logoDark, W / 2 - 92, 52, 184, 184);
  } else {
    ctx.fillStyle = '#2a2320';
    ctx.font = '500 58px Georgia, "Times New Roman", serif';
    ctx.fillText('OMI', W / 2, 146);
  }

  ctx.fillStyle = '#2a2320';
  ctx.font = '600 34px Georgia, "Times New Roman", serif';
  ctx.fillText('24K GOLD SERUM', W / 2, 292);

  ctx.fillStyle = 'rgba(160,128,76,0.85)';
  ctx.fillRect(W / 2 - 64, 322, 128, 2);

  ctx.fillStyle = 'rgba(42,35,32,0.74)';
  ctx.font = '600 17px "Segoe UI", system-ui, -apple-system, sans-serif';
  drawSpacedText(ctx, 'BRIGHTENING FACE OIL', W / 2, 356, 4, 'center');

  ctx.fillStyle = 'rgba(42,35,32,0.6)';
  ctx.font = '500 17px "Segoe UI", system-ui, -apple-system, sans-serif';
  drawSpacedText(ctx, '30 ML  ·  1.0 FL OZ', W / 2, 468, 3, 'center');
  ctx.textAlign = 'left';
}

function drawMarkerTexture(n) {
  const S = 128;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 56, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(9,10,14,0.72)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(214,178,106,0.95)';
  ctx.stroke();
  ctx.fillStyle = '#f4efe6';
  ctx.font = '600 52px "Segoe UI", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(n, S / 2, S / 2 + 3);
  return c;
}

function drawStage() {
  const W = 1024, H = 574;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, 62);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#15161d');
  g.addColorStop(0.5, '#0c0d12');
  g.addColorStop(1, '#06070a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Warm studio spotlight falling on the product side
  const sx = W * 0.36, sy = H * 0.46;
  const spot = ctx.createRadialGradient(sx, sy, 12, sx, sy, W * 0.44);
  spot.addColorStop(0, 'rgba(255,226,184,0.20)');
  spot.addColorStop(0.5, 'rgba(255,226,184,0.06)');
  spot.addColorStop(1, 'rgba(255,226,184,0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, W, H);

  // Cool rim glow upper-right
  const cool = ctx.createRadialGradient(W * 0.86, H * 0.08, 10, W * 0.86, H * 0.08, W * 0.4);
  cool.addColorStop(0, 'rgba(160,190,255,0.10)');
  cool.addColorStop(1, 'rgba(160,190,255,0)');
  ctx.fillStyle = cool;
  ctx.fillRect(0, 0, W, H);

  // Pool of light under the podium
  const pool = ctx.createRadialGradient(sx, H * 0.68, 8, sx, H * 0.68, W * 0.26);
  pool.addColorStop(0, 'rgba(255,232,196,0.22)');
  pool.addColorStop(1, 'rgba(255,232,196,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, W, H);

  // Vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  roundRectPath(ctx, 2, 2, W - 4, H - 4, 60);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.stroke();
  return c;
}

export function createStudioProductDesign(parentGroup, options = {}) {
  const logoUrl = options.logoUrl || './assets/Logo.png';
  const renderer = options.renderer || null;
  const camera = options.camera || null;
  const env = getStudioEnv(renderer);
  const envKeep = env ? [env] : [];

  const root = new THREE.Group();
  root.visible = false;
  parentGroup.add(root);

  // Lights
  root.add(new THREE.AmbientLight(0xffffff, 0.45));
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.4);
  keyLight.position.set(-1.2, 1.8, 2.6);
  root.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xbfd0ff, 1.2);
  rimLight.position.set(1.6, -0.8, 2.2);
  root.add(rimLight);

  // ── Stage backdrop ───────────────────────────────────────────────────────
  const stageTex = canvasTexture(drawStage());
  const stageMat = new THREE.MeshBasicMaterial({ map: stageTex, transparent: true, opacity: 0, depthWrite: false });
  const stage = new THREE.Mesh(new THREE.PlaneGeometry(1.03, 0.577), stageMat);
  stage.position.z = 0.0015;
  stage.renderOrder = 0;
  root.add(stage);

  // Soft warm glow behind the product
  const glowCanvas = makeRadialCanvas(256, [
    [0, 'rgba(255,226,184,0.35)'],
    [0.55, 'rgba(255,226,184,0.10)'],
    [1, 'rgba(255,226,184,0)'],
  ]);
  const glowMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(glowCanvas), transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.56), glowMat);
  glow.position.set(PRODUCT_X, -0.01, 0.004);
  glow.renderOrder = 1;
  root.add(glow);

  // ── Tilted product stage ─────────────────────────────────────────────────
  // The bottle stands upright on a round pedestal; tilting the whole group
  // toward the camera gives a natural three-quarter tabletop view.
  const tiltGroup = new THREE.Group();
  tiltGroup.position.z = 0.02;
  tiltGroup.rotation.x = STAGE_TILT;
  root.add(tiltGroup);

  const podium = new THREE.Group();
  podium.position.set(PRODUCT_X, PODIUM_TOP_Y, 0);
  tiltGroup.add(podium);

  const metalDark = new THREE.MeshPhysicalMaterial({
    color: 0x121419, metalness: 0.85, roughness: 0.32, envMap: env, envMapIntensity: 0.95,
    clearcoat: 0.4, clearcoatRoughness: 0.3,
  });
  const satinDark = new THREE.MeshPhysicalMaterial({
    color: 0x1b1d24, metalness: 0.25, roughness: 0.42, envMap: env, envMapIntensity: 0.8,
    clearcoat: 0.5, clearcoatRoughness: 0.25,
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9a45c, metalness: 1, roughness: 0.2, envMap: env, envMapIntensity: 1.55,
    clearcoat: 0.5, clearcoatRoughness: 0.22,
  });

  const baseGeo = new THREE.CylinderGeometry(0.155, 0.165, 0.022, 64);
  const baseMesh = new THREE.Mesh(baseGeo, metalDark);
  baseMesh.position.y = -0.011;
  podium.add(baseMesh);

  const topGeo = new THREE.CylinderGeometry(0.136, 0.136, 0.004, 64);
  const topMesh = new THREE.Mesh(topGeo, satinDark);
  topMesh.position.y = -0.002;
  podium.add(topMesh);

  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.153, 0.0022, 16, 96), goldMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = 0.0015;
  podium.add(ringMesh);

  const contactCanvas = makeRadialCanvas(256, [
    [0, 'rgba(0,0,0,0.7)'],
    [0.55, 'rgba(0,0,0,0.3)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.19),
    new THREE.MeshBasicMaterial({ map: canvasTexture(contactCanvas), transparent: true, depthWrite: false, opacity: 0.8 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.0012;
  contactShadow.renderOrder = 2;
  podium.add(contactShadow);

  // ── Product (bottle standing upright along local +Y) ─────────────────────
  const pivot = new THREE.Group();
  pivot.position.set(PRODUCT_X, PODIUM_TOP_Y + 0.0015, 0);
  tiltGroup.add(pivot);

  const bottle = new THREE.Group();
  pivot.add(bottle);

  const pearlMat = new THREE.MeshPhysicalMaterial({
    color: 0xe9dfd1, metalness: 0.35, roughness: 0.16, envMap: env, envMapIntensity: 1.25,
    clearcoat: 1, clearcoatRoughness: 0.06,
  });

  const profile = [
    [0.0, 0.0], [0.036, 0.0], [0.042, 0.004], [0.0445, 0.014], [0.0445, 0.128],
    [0.042, 0.146], [0.032, 0.158], [0.021, 0.166], [0.016, 0.170], [0.016, 0.178],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const bodyGeo = new THREE.LatheGeometry(profile, 64);
  const bodyMesh = new THREE.Mesh(bodyGeo, pearlMat);
  bottle.add(bodyMesh);

  // Gold collar ring on the shoulder
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.0446, 0.0016, 12, 64), goldMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 0.128;
  bottle.add(collarRing);

  // Neck collar
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.0188, 0.0188, 0.014, 48), goldMat);
  neck.position.y = 0.175;
  bottle.add(neck);

  // Cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.0215, 0.036, 48), goldMat);
  cap.position.y = 0.200;
  bottle.add(cap);
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.021, 0.006, 48), goldMat);
  capTop.position.y = 0.221;
  bottle.add(capTop);

  // Label wrap (front sector only)
  const labelCanvas = makeCanvas(512, 524);
  drawLabel(labelCanvas, null);
  const labelTex = canvasTexture(labelCanvas);
  const labelGeo = new THREE.CylinderGeometry(0.0452, 0.0452, 0.088, 48, 1, true, -0.95, 1.9);
  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTex, roughness: 0.62, metalness: 0.02, envMap: env, envMapIntensity: 0.45,
  });
  const label = new THREE.Mesh(labelGeo, labelMat);
  label.position.y = 0.078;
  bottle.add(label);

  // ── Numbered markers ─────────────────────────────────────────────────────
  const markerMeshes = [];
  const hitTargets = [];
  const markerGeo = new THREE.PlaneGeometry(0.05, 0.05);
  const hitGeo = new THREE.PlaneGeometry(0.09, 0.09);

  MARKERS.forEach((mk, i) => {
    const tex = canvasTexture(drawMarkerTexture(mk.n));
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(markerGeo, mat);
    mesh.position.set(mk.pos[0], mk.pos[1], mk.pos[2]);
    mesh.renderOrder = 6;
    root.add(mesh);
    markerMeshes.push(mesh);

    const hit = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, depthWrite: false, colorWrite: false, side: THREE.DoubleSide,
    }));
    hit.position.set(mk.pos[0], mk.pos[1], mk.pos[2] + 0.001);
    hit.userData.idx = i;
    hit.renderOrder = 7;
    root.add(hit);
    hitTargets.push(hit);
  });

  // ── Info panel ───────────────────────────────────────────────────────────
  const panelGlowMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(makeRadialCanvas(256, [
      [0, 'rgba(255,226,184,0.16)'],
      [0.6, 'rgba(255,226,184,0.05)'],
      [1, 'rgba(255,226,184,0)'],
    ])),
    transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const panelGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), panelGlowMat);
  panelGlow.position.set(0.245, 0.0, 0.085);
  panelGlow.renderOrder = 2;
  root.add(panelGlow);

  const PW = 680, PH = 440;
  const panelTextures = PANELS.map((data) => {
    const c = makeCanvas(PW, PH);
    drawPanel(c, data);
    return canvasTexture(c);
  });
  const panelMat = new THREE.MeshBasicMaterial({
    map: panelTextures[0], transparent: true, depthWrite: false,
  });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.2265), panelMat);
  panel.position.set(0.245, 0.0, 0.10);
  panel.renderOrder = 5;
  root.add(panel);

  let selected = -1;
  let panelPulse = 0;
  const setPanel = (idx) => {
    selected = idx;
    panelMat.map = panelTextures[idx + 1];
    panelMat.needsUpdate = true;
    panelPulse = 1;
  };

  // Async logo processing → label + hidden dark tint
  let disposed = false;
  makeLogoMask(logoUrl, 512).then((mask) => {
    if (disposed) return;
    drawLabel(labelCanvas, tintLogo(mask, '#2a2320', '#2a2320'));
    labelTex.needsUpdate = true;
  });

  // ── State, drag & tap ────────────────────────────────────────────────────
  let active = false;
  let intro = 0;
  let spinCur = 0, spinTarget = 0;
  let tiltCur = 0, tiltTarget = 0;
  let isDragging = false, didDrag = false, dragDistance = 0;
  let prevX = 0, prevY = 0;
  let lastInteract = 0;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  const getXY = (e) => {
    const pt = e.touches ? e.touches[0] : (e.changedTouches ? e.changedTouches[0] : e);
    return { x: pt.clientX, y: pt.clientY };
  };
  const onDown = (e) => {
    if (!active) return;
    isDragging = true;
    didDrag = false;
    dragDistance = 0;
    const p = getXY(e);
    prevX = p.x; prevY = p.y;
  };
  const onMove = (e) => {
    if (!active || !isDragging) return;
    const p = getXY(e);
    const dx = p.x - prevX;
    const dy = p.y - prevY;
    prevX = p.x; prevY = p.y;
    dragDistance += Math.abs(dx) + Math.abs(dy);
    if (!didDrag && dragDistance < 6) return;
    didDrag = true;
    spinTarget -= dx * 0.012;
    tiltTarget = Math.max(-0.16, Math.min(0.16, tiltTarget + dy * 0.004));
    lastInteract = performance.now();
  };
  const onUp = () => { isDragging = false; };

  window.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  window.addEventListener('touchstart', onDown, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: true });
  window.addEventListener('touchend', onUp);

  return {
    onFound() {
      active = true;
      root.visible = true;
      intro = 0;
      spinCur = 0; spinTarget = 0;
      tiltCur = 0; tiltTarget = 0;
      isDragging = false; didDrag = false;
      lastInteract = performance.now();
      stageMat.opacity = 0;
      glowMat.opacity = 0;
      setPanel(-1);
    },
    onLost() {
      active = false;
      root.visible = false;
      isDragging = false;
    },
    onTap(e) {
      if (!active || intro < 0.55) { didDrag = false; return; }
      if (didDrag) { didDrag = false; return; }

      let hitIdx = -1;
      if (camera && renderer && renderer.domElement && e) {
        const pt = getXY(e);
        if (typeof pt.x === 'number' && typeof pt.y === 'number') {
          root.updateMatrixWorld(true);
          const rect = renderer.domElement.getBoundingClientRect();
          ndc.x = ((pt.x - rect.left) / rect.width) * 2 - 1;
          ndc.y = -((pt.y - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(ndc, camera);
          const hits = raycaster.intersectObjects(hitTargets, false);
          if (hits.length > 0) hitIdx = hits[0].object.userData.idx;
        }
      }

      if (hitIdx >= 0) {
        setPanel(selected === hitIdx ? -1 : hitIdx);
      } else if (selected !== -1) {
        setPanel(-1);
      }
      lastInteract = performance.now();
    },
    update(t, dt) {
      if (!active) return;

      intro = Math.min(1, intro + dt / 0.95);
      const e = easeOutCubic(intro);
      stageMat.opacity = 0.96 * easeOutCubic(Math.min(1, intro * 1.5));
      glowMat.opacity = 0.55 * e;

      if (!isDragging && performance.now() - lastInteract > 2600) {
        spinTarget += dt * 0.22;
      }
      spinCur = damp(spinCur, spinTarget, 7, dt);
      tiltCur = damp(tiltCur, tiltTarget, 8, dt);
      pivot.rotation.y = spinCur;
      pivot.scale.setScalar(0.55 + 0.45 * e);
      tiltGroup.rotation.x = STAGE_TILT + tiltCur + (1 - e) * 0.18;
      tiltGroup.position.y = Math.sin(t * 1.1) * 0.004;
      tiltGroup.position.z = 0.02 - (1 - e) * 0.03;

      markerMeshes.forEach((m, i) => {
        m.scale.setScalar(1 + Math.sin(t * 2.2 + i * 1.7) * 0.06);
      });

      panelPulse = Math.max(0, panelPulse - dt * 3.5);
      panel.scale.setScalar(1 + panelPulse * 0.045);
      panel.position.z = 0.10 + Math.sin(t * 0.9 + 0.5) * 0.0035;
      panelGlow.position.z = 0.085 + Math.sin(t * 0.9 + 0.5) * 0.0035;
    },
    dispose() {
      disposed = true;
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchstart', onDown);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
      parentGroup.remove(root);
      disposeTree(root, envKeep);
    },
  };
}
