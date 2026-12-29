/**
 * Cinematic Video Card — the scanned card becomes a slim glass-framed
 * display. Poster with the logo first; tap to play the film on the card.
 */
import * as THREE from 'three';
import {
  getStudioEnv, makeLogoMask, tintLogo, canvasTexture, makeCanvas,
  makeRadialCanvas, roundRectPath, roundedRectShape, drawSpacedText,
  easeOutCubic, damp, disposeTree,
} from './premiumKit.js?v=1';

export const DESIGN_META = {
  id: 'video',
  title: 'Cinematic Video Card',
  hint: 'Tap to play or pause the film',
};

const VIDEO_W = 0.89;
const VIDEO_H = 0.5006; // 16:9 inside the 0.94 × 0.56 plate

function drawBackdrop() {
  const W = 1024, H = 574;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  roundRectPath(ctx, 0, 0, W, H, 62);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0d0e13');
  g.addColorStop(0.55, '#08090c');
  g.addColorStop(1, '#040507');
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, 0, 0, W, H, 62);
  ctx.clip();
  const rg = ctx.createRadialGradient(W / 2, H * 0.42, 20, W / 2, H * 0.42, W * 0.55);
  rg.addColorStop(0, 'rgba(255,232,196,0.07)');
  rg.addColorStop(1, 'rgba(255,232,196,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  roundRectPath(ctx, 2.5, 2.5, W - 5, H - 5, 60);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.stroke();
  return c;
}

function drawPoster(canvas, logo) {
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#16181f');
  g.addColorStop(0.55, '#0d0e13');
  g.addColorStop(1, '#07080b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const rg = ctx.createRadialGradient(W / 2, 0, 10, W / 2, 0, W * 0.55);
  rg.addColorStop(0, 'rgba(255,232,196,0.11)');
  rg.addColorStop(1, 'rgba(255,232,196,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.65);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = '600 16px "Segoe UI", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  drawSpacedText(ctx, 'OMI COSMETICS', 50, 54, 5, 'left');
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,232,190,0.52)';
  ctx.fillText('FILM', W - 50, 54);
  ctx.textAlign = 'left';

  if (logo) {
    ctx.drawImage(logo, W / 2 - 150, 122, 300, 300);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244,239,230,0.92)';
    ctx.font = '500 84px Georgia, "Times New Roman", serif';
    ctx.fillText('OMI', W / 2, 250);
    ctx.textAlign = 'left';
  }

  // Play badge
  const cx = W / 2, cy = 452;
  ctx.beginPath();
  ctx.arc(cx, cy, 25, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(214,178,106,0.92)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 10);
  ctx.lineTo(cx + 11, cy);
  ctx.lineTo(cx - 6, cy + 10);
  ctx.closePath();
  ctx.fillStyle = 'rgba(244,239,230,0.96)';
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.font = '600 18px "Segoe UI", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.64)';
  drawSpacedText(ctx, 'TAP TO PLAY', W / 2, 506, 6, 'center');
  ctx.textAlign = 'left';
}

function drawBezel() {
  const W = 1024, H = 610; // matches the 0.94 × 0.56 plate
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Outer rim highlight
  roundRectPath(ctx, 9, 9, W - 18, H - 18, 28);
  ctx.lineWidth = 5;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, 'rgba(255,255,255,0.6)');
  bg.addColorStop(0.45, 'rgba(255,255,255,0.16)');
  bg.addColorStop(1, 'rgba(255,226,180,0.42)');
  ctx.strokeStyle = bg;
  ctx.stroke();

  // Inner window edge around the video
  const ix = (W - (VIDEO_W / 0.94) * W) / 2;
  const iy = (H - (VIDEO_H / 0.56) * H) / 2;
  roundRectPath(ctx, ix, iy, W - ix * 2, H - iy * 2, 14);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.stroke();
  return c;
}

export function createCinematicVideoDesign(parentGroup, options = {}) {
  const logoUrl = options.logoUrl || './assets/Logo.png';
  const renderer = options.renderer || null;
  const videoEl = options.videoEl || null;
  const env = getStudioEnv(renderer);
  const envKeep = env ? [env] : [];

  const root = new THREE.Group();
  root.visible = false;
  parentGroup.add(root);

  root.add(new THREE.AmbientLight(0xffffff, 0.5));
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.0);
  keyLight.position.set(-1.4, 1.8, 2.6);
  root.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xbfd0ff, 1.2);
  rimLight.position.set(1.6, -1.0, 2.2);
  root.add(rimLight);

  // ── Backdrop ─────────────────────────────────────────────────────────────
  const backdropMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(drawBackdrop()), transparent: true, opacity: 0, depthWrite: false,
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.583), backdropMat);
  backdrop.position.z = 0.0015;
  backdrop.renderOrder = 0;
  root.add(backdrop);

  const glowMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(makeRadialCanvas(256, [
      [0, 'rgba(255,232,196,0.28)'],
      [0.55, 'rgba(200,215,245,0.10)'],
      [1, 'rgba(200,215,245,0)'],
    ])),
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.68), glowMat);
  glow.position.z = 0.014;
  glow.renderOrder = 1;
  root.add(glow);

  // ── Display (slim metal plate + glass face) ──────────────────────────────
  const display = new THREE.Group();
  display.position.z = 0.075;
  root.add(display);

  const plateGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.94, 0.56, 0.032), {
    depth: 0.016, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004,
    bevelSegments: 3, curveSegments: 12,
  });
  plateGeo.translate(0, 0, -0.008);
  const plateMat = new THREE.MeshPhysicalMaterial({
    color: 0x15171c, metalness: 0.9, roughness: 0.34,
    envMap: env, envMapIntensity: 1.05,
    clearcoat: 0.35, clearcoatRoughness: 0.32,
  });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  display.add(plate);

  const screenGeo = new THREE.PlaneGeometry(VIDEO_W, VIDEO_H);

  // Video plane
  let videoTexture = null;
  if (videoEl) {
    videoTexture = new THREE.VideoTexture(videoEl);
    videoTexture.colorSpace = THREE.SRGBColorSpace;
    videoTexture.minFilter = THREE.LinearFilter;
    videoTexture.magFilter = THREE.LinearFilter;
    videoTexture.generateMipmaps = false;
  }
  const videoMat = new THREE.MeshBasicMaterial({
    map: videoTexture, transparent: true, opacity: 0, toneMapped: false, depthWrite: false,
  });
  const videoMesh = new THREE.Mesh(screenGeo, videoMat);
  videoMesh.position.z = 0.0124;
  videoMesh.renderOrder = 3;
  videoMesh.visible = false;
  display.add(videoMesh);

  // Poster plane
  const posterCanvas = makeCanvas(1024, 576);
  drawPoster(posterCanvas, null);
  const posterTex = canvasTexture(posterCanvas);
  const posterMat = new THREE.MeshBasicMaterial({
    map: posterTex, transparent: true, opacity: 1, depthWrite: false,
  });
  const posterMesh = new THREE.Mesh(screenGeo, posterMat);
  posterMesh.position.z = 0.0126;
  posterMesh.renderOrder = 4;
  display.add(posterMesh);

  // Bezel frame
  const bezelMat = new THREE.MeshBasicMaterial({
    map: canvasTexture(drawBezel()), transparent: true, depthWrite: false,
  });
  const bezelGeo = new THREE.PlaneGeometry(0.94, 0.56);
  const bezel = new THREE.Mesh(bezelGeo, bezelMat);
  bezel.position.z = 0.0128;
  bezel.renderOrder = 5;
  display.add(bezel);

  // Glass sheen (animated diagonal band)
  const sheenCanvas = makeCanvas(512, 512);
  {
    const ctx = sheenCanvas.getContext('2d');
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
  }
  const sheenTex = canvasTexture(sheenCanvas);
  sheenTex.wrapS = THREE.RepeatWrapping;
  const sheenMat = new THREE.MeshBasicMaterial({
    map: sheenTex, transparent: true, opacity: 0.06,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const sheen = new THREE.Mesh(screenGeo, sheenMat);
  sheen.position.z = 0.0132;
  sheen.renderOrder = 6;
  display.add(sheen);

  // Async logo for the poster
  let disposed = false;
  makeLogoMask(logoUrl, 512).then((mask) => {
    if (disposed) return;
    drawPoster(posterCanvas, tintLogo(mask, '#fbf7ef', '#d9bf92'));
    posterTex.needsUpdate = true;
  });

  // ── State & video control ────────────────────────────────────────────────
  let active = false;
  let intro = 0;
  let started = false;
  let posterOpacity = 1;
  let videoOpacity = 0;
  let lostAt = 0;

  const stopVideo = () => {
    if (!videoEl) return;
    videoEl.pause();
    try { videoEl.currentTime = 0; } catch { /* ignore */ }
  };

  const startVideo = () => {
    if (!videoEl) return;
    started = true;
    try { videoEl.currentTime = 0; } catch { /* ignore */ }
    videoEl.muted = false;
    const p = videoEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        videoEl.muted = true;
        videoEl.play().catch(() => {});
      });
    }
  };

  const togglePlay = () => {
    if (!videoEl) return;
    if (videoEl.paused) {
      videoEl.play().catch(() => {});
    } else {
      videoEl.pause();
    }
  };

  const onEnded = () => {
    if (!active) return;
    started = false;
    try { videoEl.currentTime = 0; } catch { /* ignore */ }
  };
  if (videoEl) videoEl.addEventListener('ended', onEnded);

  return {
    onFound() {
      active = true;
      root.visible = true;

      // Resume seamlessly if tracking flickered briefly during playback
      if (started && videoEl && performance.now() - lostAt < 2500) {
        if (videoEl.paused && !videoEl.ended) videoEl.play().catch(() => {});
        intro = 1;
        return;
      }

      stopVideo();
      started = false;
      posterOpacity = 1;
      videoOpacity = 0;
      intro = 0;
      backdropMat.opacity = 0;
      glowMat.opacity = 0;
      posterMat.opacity = 1;
      posterMesh.visible = true;
      videoMat.opacity = 0;
      videoMesh.visible = false;
    },
    onLost() {
      active = false;
      root.visible = false;
      lostAt = performance.now();
      if (videoEl && !videoEl.paused) videoEl.pause();
    },
    onTap() {
      if (!active || intro < 0.5 || !videoEl) return;
      if (!started) startVideo();
      else togglePlay();
    },
    update(t, dt) {
      if (!active) return;

      intro = Math.min(1, intro + dt / 0.9);
      const e = easeOutCubic(intro);
      backdropMat.opacity = 0.95 * easeOutCubic(Math.min(1, intro * 1.4));
      glowMat.opacity = 0.14 * e;

      display.position.z = 0.02 + 0.06 * e + Math.sin(t * 0.95) * 0.006;
      display.rotation.set(
        (1 - e) * 0.38 + Math.sin(t * 0.7) * 0.022,
        Math.sin(t * 0.5) * 0.055,
        Math.sin(t * 0.4) * 0.012
      );
      display.scale.setScalar(0.9 + 0.1 * e);

      posterOpacity = damp(posterOpacity, started ? 0 : 1, 6, dt);
      videoOpacity = damp(videoOpacity, started ? 1 : 0, 6, dt);

      posterMat.opacity = posterOpacity;
      posterMesh.visible = posterOpacity > 0.01;

      videoMat.opacity = videoOpacity;
      videoMesh.visible = started && videoOpacity > 0.01;

      if (videoTexture && videoEl && started && videoEl.readyState >= 2 && !videoEl.paused) {
        videoTexture.needsUpdate = true;
      }

      sheenTex.offset.x = -((t * 0.06) % 1);
      sheenMat.opacity = 0.05 + 0.03 * videoOpacity;
    },
    dispose() {
      disposed = true;
      if (videoEl) {
        videoEl.removeEventListener('ended', onEnded);
        videoEl.pause();
      }
      parentGroup.remove(root);
      disposeTree(root, envKeep);
    },
  };
}
