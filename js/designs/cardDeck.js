/**
 * Services Card Deck — the printed card lies on the table and a hologram
 * deck of four enamel service cards floats above it, always facing the
 * phone. Swipe/drag to shuffle, tap the front card to flip it, tap a side
 * card to bring it forward, tap the background to advance.
 */
import * as THREE from 'three';
import {
  getStudioEnv, canvasTexture, makeCanvas,
  roundRectPath, roundedRectShape, drawSpacedText,
  easeOutCubic, damp, smoothstep, clamp01, disposeTree,
} from './premiumKit.js?v=1';

export const DESIGN_META = {
  id: 'deck',
  title: 'Services Card Deck',
  hint: 'Swipe to browse · tap a card to flip',
};

const COUNT = 4;
const CW = 0.84;             // front card width above the printed card
const FW = 720;              // card-face canvas (crisp when large on screen)
const FH = 1013;
const CH = (CW * FH) / FW;
const FACE_Z = 0.0068;       // face planes sit just above the bevelled body
const LIFT = 0.86;           // hologram height above the card centre (camera-up)
const PUSH = 0.42;           // hologram shift toward the camera
const LEAN = 0.10;           // whole fan leans back slightly (rad)
const DX = 0.42;             // lateral offset of each neighbour step
const DZ = 0.22;             // depth falloff of each neighbour step
const ANG = 0.52;            // yaw of each neighbour step (rad)
const SIDE_SCALE = 0.16;     // scale lost per neighbour step

const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const IVORY = 'rgba(249,245,238,';
const GOLD = 'rgba(234,207,152,';

const CARDS = [
  {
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
  const W = FW, H = FH, R = 62;
  const ctx = canvas.getContext('2d');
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

function drawBack(canvas, c) {
  const W = FW, H = FH, R = 62;
  const ctx = canvas.getContext('2d');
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

function drawRipple() {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.28, S / 2, S / 2, S * 0.5);
  g.addColorStop(0.0, GOLD + '0)');
  g.addColorStop(0.56, GOLD + '0)');
  g.addColorStop(0.72, GOLD + '0.85)');
  g.addColorStop(0.86, 'rgba(255,238,204,0.28)');
  g.addColorStop(1.0, GOLD + '0)');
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
  const env = getStudioEnv(renderer);
  const envKeep = env ? [env] : [];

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
  const rippleTex = canvasTexture(drawRipple());
  const ripples = [0, 0.5].map((phase) => {
    const mat = new THREE.MeshBasicMaterial({
      map: rippleTex, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), mat);
    mesh.renderOrder = 0;
    mesh.userData.phase = phase;
    groundFx.add(mesh);
    return mesh;
  });

  // ── Fanned card deck ─────────────────────────────────────────────────────
  const deck = new THREE.Group();
  root.add(deck);

  // Shared card body material + geometry
  const bodyGeo = new THREE.ExtrudeGeometry(roundedRectShape(CW, CH, 0.038), {
    depth: 0.008, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002,
    bevelSegments: 2, curveSegments: 10,
  });
  bodyGeo.translate(0, 0, -0.004);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x14161c, metalness: 0.7, roughness: 0.3, envMap: env, envMapIntensity: 0.95,
    clearcoat: 0.6, clearcoatRoughness: 0.22,
  });

  const faceGeo = new THREE.PlaneGeometry(CW - 0.024, CH - 0.024);
  const hitGeo = new THREE.PlaneGeometry(CW + 0.04, CH + 0.04);

  const sweepTex = canvasTexture(drawSweep());
  sweepTex.wrapS = THREE.RepeatWrapping;
  const sweepMat = new THREE.MeshBasicMaterial({
    map: sweepTex, transparent: true, opacity: 0.13,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });

  const holders = [];
  const flippers = [];
  const hitTargets = [];
  const flipTarget = new Array(COUNT).fill(0);
  const flipCur = new Array(COUNT).fill(0);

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
    drawFront(frontCanvas, card);
    drawBack(backCanvas, card);

    const frontMat = new THREE.MeshBasicMaterial({
      map: canvasTexture(frontCanvas), transparent: true, depthWrite: true, side: THREE.FrontSide,
    });
    const front = new THREE.Mesh(faceGeo, frontMat);
    front.position.z = FACE_Z;
    front.renderOrder = 1;
    flipper.add(front);

    const backMat = new THREE.MeshBasicMaterial({
      map: canvasTexture(backCanvas), transparent: true, depthWrite: true, side: THREE.FrontSide,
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

    const sweepBack = new THREE.Mesh(faceGeo, sweepMat);
    sweepBack.position.z = -FACE_Z - 0.0008;
    sweepBack.rotation.y = Math.PI;
    sweepBack.renderOrder = 2;
    flipper.add(sweepBack);

    // Stable invisible tap target (does not flip with the card)
    const hit = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, depthWrite: false, colorWrite: false, side: THREE.DoubleSide,
    }));
    hit.userData.idx = i;
    holder.add(hit);
    hitTargets.push(hit);
  });

  // ── Stage maths scratch objects ──────────────────────────────────────────
  const _camQ = new THREE.Quaternion();
  const _stageQ = new THREE.Quaternion();
  const _leanQ = new THREE.Quaternion();
  const _axisX = new THREE.Vector3(1, 0, 0);
  const _up = new THREE.Vector3();
  const _toCam = new THREE.Vector3();
  const _cardPos = new THREE.Vector3();
  const _stagePos = new THREE.Vector3();
  const _anchorScale = new THREE.Vector3();
  const _stageScale = new THREE.Vector3();
  const _anchorQuat = new THREE.Quaternion();
  const _anchorWorld = new THREE.Matrix4();
  const _invAnchor = new THREE.Matrix4();
  const _stageM = new THREE.Matrix4();
  const _localM = new THREE.Matrix4();

  // ── State, drag & tap ────────────────────────────────────────────────────
  // posCur/posTarget are a continuous "front card" index; every card takes a
  // wrapped offset d ∈ [-2, 2) from the current position and is laid out as a
  // cover-flow fan: d = 0 front & centre, d = ±1 the two angled neighbours.
  let active = false;
  let hasShown = false;
  let intro = 0;
  let posTarget = 0;
  let posCur = 0;
  let lastFront = 0;

  const wrapStep = (d) => ((((d + 2) % COUNT) + COUNT) % COUNT) - 2;
  const frontIndex = () => ((Math.round(posTarget) % COUNT) + COUNT) % COUNT;

  let isDragging = false, didDrag = false, activePointer = null;
  let dragStartX = 0, dragStartPos = 0, dragStepPx = 110;

  const dragStep = () => Math.max(84, Math.min(window.innerWidth * 0.26, 420));

  const onDown = (e) => {
    if (!active || intro < 0.4) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.isPrimary === false || activePointer !== null) return;
    activePointer = e.pointerId;
    isDragging = true;
    didDrag = false;
    dragStartX = e.clientX;
    dragStartPos = posTarget;
    dragStepPx = dragStep();
  };
  const onMove = (e) => {
    if (!isDragging || e.pointerId !== activePointer) return;
    if (!didDrag) {
      if (Math.abs(e.clientX - dragStartX) < 8) return;
      didDrag = true;
    }
    // Drag right → cards slide right and the previous card comes forward.
    posTarget = dragStartPos - (e.clientX - dragStartX) / dragStepPx;
  };
  const onUp = (e) => {
    if (!isDragging || (e.pointerId !== undefined && e.pointerId !== activePointer)) return;
    isDragging = false;
    activePointer = null;
    if (didDrag) posTarget = Math.round(posTarget);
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
      active = true;
      root.visible = true;
      groundFx.visible = true;
      isDragging = false;
      activePointer = null;
      didDrag = false;
      if (!hasShown) {
        // First time the card is seen: open the fan from scratch.
        hasShown = true;
        intro = 0;
        posTarget = 0;
        posCur = 0;
        lastFront = 0;
        for (let i = 0; i < COUNT; i++) { flipTarget[i] = 0; flipCur[i] = 0; }
      } else {
        // Re-found after a brief tracking drop: resume where the user was.
        intro = 1;
      }
    },
    onLost() {
      active = false;
      root.visible = false;
      groundFx.visible = false;
      isDragging = false;
      activePointer = null;
    },
    onTap(e) {
      if (!active || intro < 0.55) { didDrag = false; return; }
      if (didDrag) { didDrag = false; return; }

      let hitIdx = -1;
      if (camera && renderer && renderer.domElement && e) {
        const pt = getXY(e);
        if (pt && typeof pt.x === 'number' && typeof pt.y === 'number') {
          root.updateMatrixWorld(true);
          const rect = renderer.domElement.getBoundingClientRect();
          ndc.x = ((pt.x - rect.left) / rect.width) * 2 - 1;
          ndc.y = -((pt.y - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(ndc, camera);
          const hits = raycaster.intersectObjects(hitTargets, false);
          // Only cards currently in the fan can be tapped (raycasting ignores
          // visibility, so the wrapped-away fourth card is filtered out here).
          const hit = hits.find((h) => holders[h.object.userData.idx].visible);
          if (hit) hitIdx = hit.object.userData.idx;
        }
      }

      const front = frontIndex();
      const base = Math.round(posTarget);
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

      if (intro < 1) intro = Math.min(1, intro + dt / 1.05);
      const e = easeOutCubic(intro);

      // ── Floating stage ────────────────────────────────────────────────
      // Anchor the hologram above the printed card in the camera's frame:
      // up the screen, a little toward the viewer, always facing the phone.
      camera.getWorldQuaternion(_camQ);
      parentGroup.updateWorldMatrix(true, false);
      _anchorWorld.copy(parentGroup.matrixWorld);
      // MindAR scales the anchor group by the target image width from the
      // .mind file, so the printed card is hundreds of world units wide on a
      // real phone (anchor-local units are card widths, world units are not).
      // Measure that card width from the anchor matrix and express every
      // stage offset / the stage scale in it — the deck then keeps the same
      // size and height above the card at any anchor scale (including the
      // harness's unit scale).
      _anchorWorld.decompose(_cardPos, _anchorQuat, _anchorScale);
      const cardW = Math.max(Math.abs(_anchorScale.x), Math.abs(_anchorScale.y), 1e-6);
      _up.set(0, 1, 0).applyQuaternion(_camQ);
      _toCam.set(0, 0, 1).applyQuaternion(_camQ);
      _stagePos.copy(_cardPos)
        .addScaledVector(_up, LIFT * cardW * e)
        .addScaledVector(_toCam, PUSH * cardW * e);
      _leanQ.setFromAxisAngle(_axisX, -LEAN);
      _stageQ.copy(_camQ).multiply(_leanQ);
      _stageM.compose(_stagePos, _stageQ, _stageScale.setScalar(cardW));
      _localM.multiplyMatrices(_invAnchor.copy(_anchorWorld).invert(), _stageM);
      _localM.decompose(root.position, root.quaternion, root.scale);

      // Gold ripples spreading across the printed card.
      const rpBase = (t * 0.34) % 1;
      for (let i = 0; i < ripples.length; i++) {
        const m = ripples[i];
        const p = (rpBase + i * 0.5) % 1;
        const s = 0.42 + 0.58 * p;
        m.scale.set(s, s, 1);
        m.material.opacity = 0.26 * Math.sin(Math.PI * p) * e;
      }

      // ── Deck motion ───────────────────────────────────────────────────
      posCur = damp(posCur, posTarget, 11, dt);
      // Opening: the fan starts folded in and spreads to full width.
      const spread = 0.50 + 0.50 * e;

      deck.position.set(0, Math.sin(t * 0.8) * 0.014 * e, 0);
      deck.rotation.x = Math.sin(t * 0.55) * 0.024 * e;
      deck.rotation.y = Math.sin(t * 0.47) * 0.032 * e;
      deck.rotation.z = Math.sin(t * 0.4) * 0.012 * e;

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
        const rise = easeOutCubic(clamp01((intro - (0.08 + ad * 0.10)) / 0.74));
        const dAnim = d * spread;
        const a = Math.abs(dAnim);

        holder.position.set(
          dAnim * DX,
          Math.sin(t * 1.05 + i * 1.4) * 0.012 - (1 - rise) * 0.34,
          -a * DZ
        );
        holder.rotation.y = -dAnim * ANG;
        holder.scale.setScalar((1 - SIDE_SCALE * a) * fade * (0.86 + 0.14 * rise));

        flipCur[i] = damp(flipCur[i], flipTarget[i], 5.2, dt);
        flippers[i].rotation.y = flipCur[i] * Math.PI;
        flippers[i].position.z = Math.sin(flipCur[i] * Math.PI) * 0.06;
      }

      sweepTex.offset.x = -((t * 0.07) % 1);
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
      disposeTree(root, envKeep);
      disposeTree(groundFx, envKeep);
    },
  };
}
