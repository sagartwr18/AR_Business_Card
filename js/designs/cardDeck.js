/**
 * Services Card Deck — a fanned carousel of four enamel service cards
 * floating above the scanned card: the active card sits front and centre
 * while its neighbours wait at an angle on either side.
 * Drag to shuffle, tap the front card to flip it, tap a side card to bring
 * it forward, tap the background to advance.
 */
import * as THREE from 'three';
import {
  getStudioEnv, canvasTexture, makeCanvas, makeRadialCanvas,
  roundRectPath, roundedRectShape, drawSpacedText,
  easeOutCubic, damp, smoothstep, disposeTree,
} from './premiumKit.js?v=1';

export const DESIGN_META = {
  id: 'deck',
  title: 'Services Card Deck',
  hint: 'Drag to browse · tap a card to flip',
};

const COUNT = 4;
const CW = 0.35;
const CH = 0.493;
const FW = 540;
const FH = 760;
const FACE_Z = 0.0054;
const DECK_Z = 0.42;          // distance of the front card in front of the anchor
const DX = 0.27;              // lateral offset of each neighbour step
const DZ = 0.17;              // depth falloff of each neighbour step
const ANG = 0.62;             // yaw of each neighbour step (rad)
const DRAG_PX_PER_STEP = 150; // horizontal drag that shuffles one card

const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const GOLD = 'rgba(221,186,120,';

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

function paintBase(ctx, W, H, r) {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, r);
  ctx.clip();

  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, '#191b22');
  g.addColorStop(0.5, '#0c0d12');
  g.addColorStop(1, '#06070a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const rg = ctx.createRadialGradient(W * 0.15, 0, 10, W * 0.15, 0, W * 0.95);
  rg.addColorStop(0, GOLD + '0.13)');
  rg.addColorStop(0.5, GOLD + '0.03)');
  rg.addColorStop(1, GOLD + '0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  const vg = ctx.createLinearGradient(0, H * 0.6, 0, H);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Fine rim light around the enamel face
  roundRectPath(ctx, 2, 2, W - 4, H - 4, r - 2);
  ctx.lineWidth = 3;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, 'rgba(255,255,255,0.36)');
  bg.addColorStop(0.4, 'rgba(255,255,255,0.06)');
  bg.addColorStop(1, GOLD + '0.38)');
  ctx.strokeStyle = bg;
  ctx.stroke();
}

function drawFront(canvas, c) {
  const W = FW, H = FH;
  const ctx = canvas.getContext('2d');
  paintBase(ctx, W, H, 46);

  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, 46);
  ctx.clip();
  ctx.textBaseline = 'middle';

  // Oversized ghost numeral in the lower corner
  ctx.font = `500 380px ${SERIF}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.032)';
  ctx.fillText(c.n, W - 6, 606);
  ctx.textAlign = 'left';

  // Top row: numeral, hairline, category
  ctx.font = `500 34px ${SERIF}`;
  ctx.fillStyle = GOLD + '0.96)';
  ctx.fillText(c.n, 44, 68);

  const hg = ctx.createLinearGradient(124, 0, W - 44, 0);
  hg.addColorStop(0, GOLD + '0.55)');
  hg.addColorStop(1, GOLD + '0.06)');
  ctx.fillStyle = hg;
  ctx.fillRect(124, 67, W - 168, 2);

  ctx.font = `600 17px ${SANS}`;
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  drawSpacedText(ctx, c.tag, 46, 130, 5, 'left');

  // Serif headline
  ctx.font = `500 72px ${SERIF}`;
  ctx.fillStyle = '#f5f0e7';
  ctx.fillText(c.title[0], 42, 214);
  ctx.fillText(c.title[1], 42, 294);

  const rgd = ctx.createLinearGradient(46, 0, 152, 0);
  rgd.addColorStop(0, GOLD + '0.95)');
  rgd.addColorStop(1, GOLD + '0)');
  ctx.fillStyle = rgd;
  ctx.fillRect(46, 348, 106, 3);

  // Description
  ctx.font = `400 27px ${SANS}`;
  ctx.fillStyle = 'rgba(244,240,232,0.78)';
  c.body.forEach((line, i) => ctx.fillText(line, 44, 410 + i * 44));

  // Capability list
  ctx.font = `600 16px ${SANS}`;
  ctx.fillStyle = GOLD + '0.82)';
  drawSpacedText(ctx, c.meta, 46, 560, 3, 'left');

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fillRect(44, 664, W - 88, 2);
  ctx.font = `600 17px ${SANS}`;
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  drawSpacedText(ctx, 'TAP TO FLIP', 46, 704, 5, 'left');
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.font = `500 22px ${SERIF}`;
  ctx.fillText(`${c.n} / 04`, W - 46, 703);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawBack(canvas, c) {
  const W = FW, H = FH;
  const ctx = canvas.getContext('2d');
  paintBase(ctx, W, H, 46);

  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, 46);
  ctx.clip();
  ctx.textBaseline = 'middle';

  const rg = ctx.createRadialGradient(W * 0.5, H * 0.34, 10, W * 0.5, H * 0.34, W * 0.8);
  rg.addColorStop(0, GOLD + '0.12)');
  rg.addColorStop(1, GOLD + '0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  // Top row
  ctx.font = `600 16px ${SANS}`;
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  drawSpacedText(ctx, 'OMI COSMETICS', 46, 70, 5, 'left');
  ctx.textAlign = 'right';
  ctx.fillStyle = GOLD + '0.9)';
  ctx.font = `500 28px ${SERIF}`;
  ctx.fillText(c.n, W - 46, 66);
  ctx.textAlign = 'left';

  // Monogram seal
  const cx = W / 2, cy = 266;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = GOLD + '0.75)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = GOLD + '0.28)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `500 64px ${SERIF}`;
  ctx.fillStyle = '#f5f0e7';
  ctx.fillText('OMI', cx, cy + 4);

  // Serif invitation
  ctx.font = `500 50px ${SERIF}`;
  ctx.fillStyle = '#f5f0e7';
  ctx.fillText("Let's build", cx, 434);
  ctx.fillText('something rare.', cx, 498);

  const lg = ctx.createLinearGradient(cx - 110, 0, cx + 110, 0);
  lg.addColorStop(0, GOLD + '0)');
  lg.addColorStop(0.5, GOLD + '0.85)');
  lg.addColorStop(1, GOLD + '0)');
  ctx.fillStyle = lg;
  ctx.fillRect(cx - 110, 550, 220, 2);

  ctx.font = `600 18px ${SANS}`;
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  drawSpacedText(ctx, 'KIVASTECH.COM', cx, 598, 6, 'center');

  ctx.font = `600 15px ${SANS}`;
  ctx.fillStyle = 'rgba(255,255,255,0.36)';
  drawSpacedText(ctx, 'TAP TO RETURN', cx, 706, 5, 'center');

  ctx.textAlign = 'left';
  ctx.restore();
}

function drawCover() {
  const W = 1024, H = 574;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, 62);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0d0e13');
  g.addColorStop(0.55, '#08090d');
  g.addColorStop(1, '#040507');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(W * 0.5, H * 0.44, 20, W * 0.5, H * 0.44, W * 0.5);
  rg.addColorStop(0, GOLD + '0.09)');
  rg.addColorStop(1, GOLD + '0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  roundRectPath(ctx, 2.5, 2.5, W - 5, H - 5, 60);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.stroke();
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

export function createCardDeckDesign(parentGroup, options = {}) {
  const renderer = options.renderer || null;
  const camera = options.camera || null;
  const env = getStudioEnv(renderer);
  const envKeep = env ? [env] : [];

  const root = new THREE.Group();
  root.visible = false;
  parentGroup.add(root);

  // ── Dimmed stage over the printed card ───────────────────────────────────
  const coverMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(drawCover()), transparent: true, opacity: 0, depthWrite: false,
  });
  // Slightly larger than the printed card so the rounded plaque reads as a
  // deliberate dark stage and hides the card underneath.
  const cover = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.617), coverMat);
  cover.position.z = 0.0015;
  cover.renderOrder = 0;
  root.add(cover);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(makeRadialCanvas(256, [
      [0, 'rgba(0,0,0,0.72)'],
      [0.5, 'rgba(0,0,0,0.34)'],
      [1, 'rgba(0,0,0,0)'],
    ])),
    transparent: true, opacity: 0, depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6), shadowMat);
  shadow.position.set(0, -0.07, 0.003);
  shadow.renderOrder = 1;
  root.add(shadow);

  // ── Fanned card deck ─────────────────────────────────────────────────────
  const deck = new THREE.Group();
  deck.position.z = DECK_Z;
  root.add(deck);

  // Shared card body material + geometry
  const bodyGeo = new THREE.ExtrudeGeometry(roundedRectShape(CW, CH, 0.028), {
    depth: 0.006, bevelEnabled: true, bevelThickness: 0.0016, bevelSize: 0.0016,
    bevelSegments: 2, curveSegments: 8,
  });
  bodyGeo.translate(0, 0, -0.003);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x14161c, metalness: 0.7, roughness: 0.3, envMap: env, envMapIntensity: 0.95,
    clearcoat: 0.6, clearcoatRoughness: 0.22,
  });

  const faceGeo = new THREE.PlaneGeometry(CW - 0.012, CH - 0.012);
  const hitGeo = new THREE.PlaneGeometry(CW + 0.03, CH + 0.03);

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

  // ── State, drag & tap ────────────────────────────────────────────────────
  // posCur/posTarget are a continuous "front card" index; every card takes a
  // wrapped offset d ∈ [-2, 2) from the current position and is laid out as a
  // cover-flow fan: d = 0 front & centre, d = ±1 the two angled neighbours.
  let active = false;
  let intro = 0;
  let posTarget = 0;
  let posCur = 0;
  let lastFront = 0;

  const wrapStep = (d) => ((((d + 2) % COUNT) + COUNT) % COUNT) - 2;
  const frontIndex = () => ((Math.round(posTarget) % COUNT) + COUNT) % COUNT;

  let isDragging = false, didDrag = false, dragDistance = 0;
  let prevX = 0, dragStartX = 0, dragStartPos = 0;

  const getXY = (e) => {
    const pt = e.touches && e.touches.length
      ? e.touches[0]
      : (e.changedTouches && e.changedTouches.length ? e.changedTouches[0] : e);
    return { x: pt.clientX, y: pt.clientY };
  };
  const onDown = (e) => {
    if (!active || intro < 0.4) return;
    if (e.type === 'mousedown' && e.button !== 0) return;
    isDragging = true;
    didDrag = false;
    dragDistance = 0;
    const p = getXY(e);
    prevX = p.x;
    dragStartX = p.x;
    dragStartPos = posTarget;
  };
  const onMove = (e) => {
    if (!active || !isDragging) return;
    const p = getXY(e);
    const dx = p.x - prevX;
    prevX = p.x;
    dragDistance += Math.abs(dx);
    if (!didDrag) {
      if (Math.abs(p.x - dragStartX) < 6) return;
      didDrag = true;
    }
    // Drag right → cards slide right and the previous card comes forward.
    posTarget = dragStartPos - (p.x - dragStartX) / DRAG_PX_PER_STEP;
  };
  const onUp = () => {
    if (!isDragging) return;
    isDragging = false;
    if (didDrag) posTarget = Math.round(posTarget);
  };

  window.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  window.addEventListener('touchstart', onDown, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: true });
  window.addEventListener('touchend', onUp);

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  return {
    onFound() {
      active = true;
      root.visible = true;
      intro = 0;
      posTarget = 0;
      posCur = 0;
      lastFront = 0;
      for (let i = 0; i < COUNT; i++) { flipTarget[i] = 0; flipCur[i] = 0; }
      isDragging = false;
      didDrag = false;
      coverMat.opacity = 0;
      shadowMat.opacity = 0;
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

      intro = Math.min(1, intro + dt / 1.0);
      const e = easeOutCubic(intro);
      coverMat.opacity = 0.95 * easeOutCubic(Math.min(1, intro * 1.4));
      shadowMat.opacity = 0.8 * e;

      posCur = damp(posCur, posTarget, 11, dt);
      // Opening: the fan starts folded in and spreads to full width.
      const spread = 0.52 + 0.48 * e;

      deck.position.set(0, Math.sin(t * 0.8) * 0.008 * e, DECK_Z - 0.05 * (1 - e));
      deck.rotation.x = Math.sin(t * 0.55) * 0.03 * e;
      deck.rotation.y = Math.sin(t * 0.47) * 0.028 * e;
      deck.rotation.z = Math.sin(t * 0.4) * 0.01 * e;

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

        const dAnim = d * spread;
        const a = Math.abs(dAnim);

        holder.position.set(
          dAnim * DX,
          Math.sin(t * 1.05 + i * 1.4) * 0.006,
          -a * DZ
        );
        holder.rotation.y = -dAnim * ANG;
        holder.scale.setScalar((1.06 - 0.15 * a) * fade * (0.88 + 0.12 * e));

        flipCur[i] = damp(flipCur[i], flipTarget[i], 5.2, dt);
        flippers[i].rotation.y = flipCur[i] * Math.PI;
        flippers[i].position.z = Math.sin(flipCur[i] * Math.PI) * 0.035;
      }

      sweepTex.offset.x = -((t * 0.07) % 1);
    },
    dispose() {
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
