/**
 * Living Glass Card — premium AR business card.
 * A frosted-glass slab floats above the scanned card with the logo embossed
 * in pearl/champagne, then flips on tap to reveal the brand face.
 */
import * as THREE from 'three';
import {
  getStudioEnv, makeLogoMask, tintLogo, canvasTexture, makeCanvas,
  makeRadialCanvas, roundRectPath, roundedRectShape, drawSpacedText,
  easeOutCubic, damp, disposeTree,
} from './premiumKit.js?v=1';

export const DESIGN_META = {
  id: 'glass',
  title: 'Living Glass Card',
  hint: 'Tap to flip the card',
};

const SLAB_W = 0.74;
const SLAB_H = 0.42;
const FW = 1024;
const FH = Math.round((FW * SLAB_H) / SLAB_W); // 582

export function createGlassCardDesign(parentGroup, options = {}) {
  const logoUrl = options.logoUrl || './assets/Logo.png';
  const renderer = options.renderer || null;
  const env = getStudioEnv(renderer);
  const envKeep = env ? [env] : [];

  const root = new THREE.Group();
  root.visible = false;
  parentGroup.add(root);

  // Lights for the physical glass body (env map supplies reflections)
  root.add(new THREE.AmbientLight(0xffffff, 0.55));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
  keyLight.position.set(-1.5, 2, 3);
  root.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xbfd0ff, 1.0);
  rimLight.position.set(2, -1.2, 2);
  root.add(rimLight);

  // ── Underlay: dims the printed card so the glass slab reads clearly ──────
  const underCanvas = makeCanvas(1024, 578);
  {
    const ctx = underCanvas.getContext('2d');
    const W = 1024, H = 578;
    roundRectPath(ctx, 0, 0, W, H, 64);
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0d0e13');
    g.addColorStop(0.55, '#090a0e');
    g.addColorStop(1, '#050608');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    roundRectPath(ctx, 0, 0, W, H, 64);
    ctx.clip();
    const rg = ctx.createRadialGradient(W * 0.25, H * 0.15, 10, W * 0.25, H * 0.15, W * 0.55);
    rg.addColorStop(0, 'rgba(200,190,255,0.10)');
    rg.addColorStop(1, 'rgba(200,190,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    roundRectPath(ctx, 2.5, 2.5, W - 5, H - 5, 62);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.stroke();
  }
  const underMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(underCanvas), transparent: true, opacity: 0, depthWrite: false,
  });
  const underlay = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.585), underMat);
  underlay.position.z = 0.0015;
  underlay.renderOrder = 0;
  root.add(underlay);

  // Soft shadow pool directly under the floating slab
  const shadowCanvas = makeRadialCanvas(256, [
    [0, 'rgba(0,0,0,0.72)'],
    [0.5, 'rgba(0,0,0,0.32)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(shadowCanvas), transparent: true, opacity: 0, depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.64), shadowMat);
  shadow.position.z = 0.004;
  shadow.renderOrder = 1;
  root.add(shadow);

  // ── Floating glass slab ──────────────────────────────────────────────────
  const slab = new THREE.Group();
  root.add(slab);

  // Glass body (bevelled rounded plate, no transmission pass for phone perf)
  const bodyGeo = new THREE.ExtrudeGeometry(roundedRectShape(SLAB_W, SLAB_H, 0.034), {
    depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004,
    bevelSegments: 3, curveSegments: 10,
  });
  bodyGeo.translate(0, 0, -0.006);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xcfd9ec, metalness: 0, roughness: 0.06,
    transparent: true, opacity: 0.24,
    envMap: env, envMapIntensity: 1.5,
    clearcoat: 1, clearcoatRoughness: 0.06, reflectivity: 1,
    depthWrite: false, side: THREE.FrontSide,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.renderOrder = 2;
  slab.add(bodyMesh);

  // Face canvases
  const frontCanvas = makeCanvas(FW, FH);
  const backCanvas = makeCanvas(FW, FH);
  const frontTexture = canvasTexture(frontCanvas);
  const backTexture = canvasTexture(backCanvas);
  let frontLogo = null;

  const paintGlassTint = (ctx) => {
    ctx.save();
    roundRectPath(ctx, 0, 0, FW, FH, 54);
    ctx.clip();
    const g = ctx.createLinearGradient(0, 0, FW, FH);
    g.addColorStop(0, 'rgba(255,255,255,0.13)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.02)');
    g.addColorStop(1, 'rgba(255,255,255,0.07)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FW, FH);
    const rg = ctx.createRadialGradient(FW * 0.2, 0, 10, FW * 0.2, 0, FW * 0.6);
    rg.addColorStop(0, 'rgba(255,255,255,0.14)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, FW, FH);
    ctx.restore();
  };

  const strokeGlassEdge = (ctx) => {
    roundRectPath(ctx, 2.5, 2.5, FW - 5, FH - 5, 52.5);
    ctx.lineWidth = 4;
    const bg = ctx.createLinearGradient(0, 0, FW, FH);
    bg.addColorStop(0, 'rgba(255,255,255,0.62)');
    bg.addColorStop(0.45, 'rgba(255,255,255,0.16)');
    bg.addColorStop(1, 'rgba(255,226,180,0.4)');
    ctx.strokeStyle = bg;
    ctx.stroke();
  };

  const drawFront = () => {
    const ctx = frontCanvas.getContext('2d');
    ctx.clearRect(0, 0, FW, FH);
    paintGlassTint(ctx);

    ctx.save();
    roundRectPath(ctx, 0, 0, FW, FH, 54);
    ctx.clip();
    ctx.textBaseline = 'middle';

    // Header
    ctx.font = '600 17px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    drawSpacedText(ctx, 'AR BUSINESS CARD', 60, 62, 5, 'left');
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,232,190,0.62)';
    ctx.font = '500 16px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillText('N\u00B0 01', FW - 60, 62);
    ctx.textAlign = 'left';

    // Logo
    if (frontLogo) {
      ctx.drawImage(frontLogo, FW / 2 - 160, 132, 320, 320);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '500 62px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.fillText('OMI', FW / 2, 292);
      ctx.textAlign = 'left';
    }

    // Hairline divider
    const lg = ctx.createLinearGradient(FW / 2 - 160, 0, FW / 2 + 160, 0);
    lg.addColorStop(0, 'rgba(255,232,190,0)');
    lg.addColorStop(0.5, 'rgba(255,232,190,0.72)');
    lg.addColorStop(1, 'rgba(255,232,190,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(FW / 2 - 160, 486, 320, 1.5);

    // Footer
    ctx.font = '600 16px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    drawSpacedText(ctx, 'TAP TO FLIP', FW / 2, 528, 5, 'center');
    ctx.restore();

    strokeGlassEdge(ctx);
    frontTexture.needsUpdate = true;
  };

  const drawBack = () => {
    const ctx = backCanvas.getContext('2d');
    ctx.clearRect(0, 0, FW, FH);
    paintGlassTint(ctx);

    ctx.save();
    roundRectPath(ctx, 0, 0, FW, FH, 54);
    ctx.clip();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const rg = ctx.createRadialGradient(FW / 2, FH * 0.32, 10, FW / 2, FH * 0.32, FW * 0.55);
    rg.addColorStop(0, 'rgba(255,224,178,0.08)');
    rg.addColorStop(1, 'rgba(255,224,178,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, FW, FH);

    ctx.fillStyle = '#f4efe6';
    ctx.font = '500 78px Georgia, "Times New Roman", serif';
    ctx.fillText('OMI Cosmetics', FW / 2, 206);

    const lg = ctx.createLinearGradient(FW / 2 - 110, 0, FW / 2 + 110, 0);
    lg.addColorStop(0, 'rgba(201,164,92,0)');
    lg.addColorStop(0.5, 'rgba(214,178,106,0.9)');
    lg.addColorStop(1, 'rgba(201,164,92,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(FW / 2 - 110, 268, 220, 1.5);

    ctx.font = '600 18px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(255,232,190,0.8)';
    drawSpacedText(ctx, 'AUGMENTED BUSINESS CARD', FW / 2, 312, 6, 'center');

    ctx.font = '400 27px Georgia, "Times New Roman", serif';
    ctx.fillStyle = 'rgba(255,255,255,0.74)';
    ctx.fillText('Products  \u00B7  Studio  \u00B7  AR', FW / 2, 386);

    ctx.font = '600 21px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    drawSpacedText(ctx, 'kivastech.com', FW / 2, 462, 4, 'center');

    ctx.font = '600 15px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    drawSpacedText(ctx, 'TAP TO FLIP', FW / 2, 534, 5, 'center');
    ctx.restore();

    strokeGlassEdge(ctx);
    backTexture.needsUpdate = true;
  };

  drawFront();
  drawBack();

  const faceGeo = new THREE.PlaneGeometry(SLAB_W, SLAB_H);
  const frontMesh = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({
    map: frontTexture, transparent: true, depthWrite: false,
  }));
  frontMesh.position.z = 0.0108;
  frontMesh.renderOrder = 3;
  slab.add(frontMesh);

  const backMesh = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({
    map: backTexture, transparent: true, depthWrite: false,
  }));
  backMesh.position.z = -0.0108;
  backMesh.rotation.y = Math.PI;
  backMesh.renderOrder = 3;
  slab.add(backMesh);

  // Diagonal light sweep shared by both faces
  const sweepCanvas = makeCanvas(512, 512);
  {
    const ctx = sweepCanvas.getContext('2d');
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(-Math.PI / 6);
    const g = ctx.createLinearGradient(-420, 0, 420, 0);
    g.addColorStop(0.0, 'rgba(255,255,255,0)');
    g.addColorStop(0.4, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.6, 'rgba(255,255,255,0)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-420, -520, 840, 1040);
    ctx.restore();
  }
  const sweepTex = canvasTexture(sweepCanvas);
  sweepTex.wrapS = THREE.RepeatWrapping;

  const makeSweepMat = () => new THREE.MeshBasicMaterial({
    map: sweepTex, transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const sweepFront = new THREE.Mesh(faceGeo, makeSweepMat());
  sweepFront.position.z = 0.0115;
  sweepFront.renderOrder = 4;
  slab.add(sweepFront);
  const sweepBack = new THREE.Mesh(faceGeo, makeSweepMat());
  sweepBack.position.z = -0.0115;
  sweepBack.rotation.y = Math.PI;
  sweepBack.renderOrder = 4;
  slab.add(sweepBack);

  // Async logo mask (white mark from the brand logo)
  let disposed = false;
  makeLogoMask(logoUrl, 512).then((mask) => {
    if (disposed) return;
    frontLogo = tintLogo(mask, '#ffffff', '#e8d2a8');
    drawFront();
  });

  // ── State & lifecycle ────────────────────────────────────────────────────
  let active = false;
  let intro = 0;
  let flipTarget = 0;
  let flipCur = 0;
  let sweepClock = 0;
  let sweepBoost = 0;

  return {
    onFound() {
      active = true;
      root.visible = true;
      intro = 0;
      flipTarget = 0;
      flipCur = 0;
      sweepClock = 0;
      sweepBoost = 0;
      underMat.opacity = 0;
      shadowMat.opacity = 0;
      slab.scale.setScalar(0.9);
      slab.rotation.set(0, 0, 0);
    },
    onLost() {
      active = false;
      root.visible = false;
    },
    onTap() {
      if (!active || intro < 0.45) return;
      flipTarget = flipTarget > 0.5 ? 0 : 1;
      sweepBoost = 1;
    },
    update(t, dt) {
      if (!active) return;

      intro = Math.min(1, intro + dt / 1.05);
      const e = easeOutCubic(intro);
      underMat.opacity = 0.95 * easeOutCubic(Math.min(1, intro * 1.4));
      shadowMat.opacity = 0.85 * e;

      flipCur = damp(flipCur, flipTarget, 5.5, dt);

      const baseZ = 0.03 + 0.14 * e;
      slab.position.set(
        Math.sin(t * 0.55) * 0.006,
        Math.sin(t * 1.05) * 0.012,
        baseZ + Math.sin(t * 0.8 + 0.7) * 0.007
      );
      slab.rotation.set(
        (1 - e) * -0.5 + Math.sin(t * 0.65) * 0.045,
        flipCur * Math.PI + flipCur * Math.sin(t * 0.55) * 0.05,
        Math.sin(t * 0.5) * 0.02
      );
      slab.scale.setScalar(0.9 + 0.1 * e);

      sweepClock += dt * (0.28 + sweepBoost * 1.7);
      sweepBoost = Math.max(0, sweepBoost - dt * 1.8);
      sweepTex.offset.x = -(sweepClock % 1);
    },
    dispose() {
      disposed = true;
      parentGroup.remove(root);
      disposeTree(root, envKeep);
    },
  };
}
