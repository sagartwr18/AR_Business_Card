/**
 * ═══════════════════════════════════════════════════════════════════
 *  AR Living Business Card  —  ar.js
 *  Stack : MindAR.js 1.2.5  +  Three.js r160
 *  Author: Sagar  |  kivastech.com
 * ═══════════════════════════════════════════════════════════════════
 */

import * as THREE from 'three';
import { MindARThree } from 'mindar-image-three';
import { createDroneLogoDesign } from './designs/droneLogo.js?v=4';

const CONFIG = {
  mindFile: './assets/card.mind',
  logoFile: './assets/Logo.png',
};

const $loading    = document.getElementById('loading-screen');
const $hint       = document.getElementById('scan-hint');
const $promoVideo = document.getElementById('promo-video');

async function init() {
  // ── 1. MindAR Setup ──────────────────────────────────────────────────────
  const mindarThree = new MindARThree({
    container:      document.querySelector('#ar-container'),
    imageTargetSrc: CONFIG.mindFile,
    maxTrack:       1,
    uiLoading:      'no',
    uiScanning:     'no',
    uiError:        'no',
  });

  const { renderer, scene, camera } = mindarThree;
  renderer.setClearColor(0x000000, 0);

  // ── 2. Anchor & Drone-Show Logo + In-Card Video ──────────────────────────
  const anchor = mindarThree.addAnchor(0);
  const droneShow = createDroneLogoDesign(anchor.group, {
    logoUrl: CONFIG.logoFile,
    renderer,
    camera,
    videoEl: $promoVideo,
  });

  // ── 3. Tap Logo to Play Video on Card (deduplicate touch + click) ────────
  let lastTouchAt = 0;
  window.addEventListener('touchend', (e) => {
    lastTouchAt = Date.now();
    if (droneShow.onTap) droneShow.onTap(e);
  });
  window.addEventListener('click', (e) => {
    if (Date.now() - lastTouchAt < 500) return;
    if (droneShow.onTap) droneShow.onTap(e);
  });

  // ── 4. Card Found / Lost Events ──────────────────────────────────────────
  anchor.onTargetFound = () => {
    $hint.classList.add('hidden');
    if (droneShow.onFound) droneShow.onFound();
  };

  anchor.onTargetLost = () => {
    $hint.classList.remove('hidden');
    if (droneShow.onLost) droneShow.onLost();
  };

  // ── 5. Start AR & Render Loop ────────────────────────────────────────────
  await mindarThree.start();
  $loading.classList.add('hidden');
  $hint.classList.remove('hidden');

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t  = clock.getElapsedTime();

    if (droneShow.update) droneShow.update(t, dt);
    renderer.render(scene, camera);
  });
}

init().catch((err) => {
  console.error('AR init failed:', err);
  $loading.innerHTML =
    `<p style="color:#f87171;padding:24px;text-align:center">
      ⚠️ AR failed to start.<br><small>${err.message}</small><br><br>
      Make sure you are on <strong>HTTPS</strong> and camera is allowed.
    </p>`;
});
