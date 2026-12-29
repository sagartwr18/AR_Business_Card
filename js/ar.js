/**
 * ═══════════════════════════════════════════════════════════════════
 *  AR Living Business Card  —  ar.js
 *  Stack : MindAR.js 1.2.5  +  Three.js r160
 *  Author: Sagar  |  kivastech.com
 * ═══════════════════════════════════════════════════════════════════
 */

import * as THREE from 'three';
import { MindARThree } from 'mindar-image-three';
import { createDroneLogoDesign } from './designs/droneLogo.js?v=5';

// Optional premium designs, selected with ?design=1…5 on ar.html.
// Literal import specifiers only — the query value never reaches a path.
const DESIGN_LOADERS = {
  '1': () => import('./designs/glassCard.js?v=1'),
  '2': () => import('./designs/studioProduct.js?v=1'),
  '3': () => import('./designs/chromeLogo.js?v=1'),
  '4': () => import('./designs/cinematicVideo.js?v=1'),
  '5': () => import('./designs/cardDeck.js?v=1'),
};
const DESIGN_FACTORIES = {
  '1': 'createGlassCardDesign',
  '2': 'createStudioProductDesign',
  '3': 'createChromeLogoDesign',
  '4': 'createCinematicVideoDesign',
  '5': 'createCardDeckDesign',
};

/** Whitelisted ?design= key, or null for the default Drone-Show design. */
function getRequestedDesign() {
  try {
    const key = new URLSearchParams(window.location.search).get('design');
    return key && Object.prototype.hasOwnProperty.call(DESIGN_LOADERS, key) ? key : null;
  } catch {
    return null;
  }
}

const CONFIG = {
  mindFile: './assets/card.mind',
  logoFile: './assets/Logo.png',

  // ── Tracking stability ───────────────────────────────────────────────────
  // MindAR defaults (filterMinCF 0.001, filterBeta 1000) let almost all
  // per-frame pose noise through — that is what makes the logo shiver.
  // Lower = smoother, higher = less lag:
  //   filterMinCF ↓ → steadier while the card is held still
  //   filterBeta  ↓ → steadier while the card/phone is moving
  // If the logo feels "floaty" while moving the phone, raise filterBeta in
  // small steps (1 → 3 → 10).
  filterMinCF: 0.0001,
  filterBeta: 1,

  // Stay "found" through brief tracking hiccups instead of flashing between
  // found and lost (MindAR default missTolerance is 5 frames).
  warmupTolerance: 5,
  missTolerance: 10,

  // Cap render resolution on high-DPR phones (3×–4× screens). Rendering the
  // particle scene at full native resolution starves the GPU and makes the
  // animation itself judder.
  maxPixelRatio: 1.5,
};

const $loading    = document.getElementById('loading-screen');
const $hint       = document.getElementById('scan-hint');
const $promoVideo = document.getElementById('promo-video');

async function init() {
  // ── 1. MindAR Setup ──────────────────────────────────────────────────────
  const mindarThree = new MindARThree({
    container:       document.querySelector('#ar-container'),
    imageTargetSrc:  CONFIG.mindFile,
    maxTrack:        1,
    uiLoading:       'no',
    uiScanning:      'no',
    uiError:         'no',
    filterMinCF:     CONFIG.filterMinCF,
    filterBeta:      CONFIG.filterBeta,
    warmupTolerance: CONFIG.warmupTolerance,
    missTolerance:   CONFIG.missTolerance,
  });

  const { renderer, scene, camera } = mindarThree;
  renderer.setClearColor(0x000000, 0);
  // MindAR sets the renderer to window.devicePixelRatio (3–4 on phones).
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.maxPixelRatio));

  // ── 2. Anchor & Design ───────────────────────────────────────────────────
  // Default: Drone-Show Logo + In-Card Video (no ?design param).
  // ?design=1…5 swaps in one of the premium designs instead.
  const anchor = mindarThree.addAnchor(0);
  const designOptions = {
    logoUrl: CONFIG.logoFile,
    renderer,
    camera,
    videoEl: $promoVideo,
  };

  let factory = createDroneLogoDesign;
  const designKey = getRequestedDesign();
  if (designKey) {
    try {
      const mod = await DESIGN_LOADERS[designKey]();
      const fn = mod[DESIGN_FACTORIES[designKey]];
      if (typeof fn === 'function') factory = fn;
    } catch (err) {
      console.warn(`Design ${designKey} failed to load — using the default design.`, err);
    }
  }

  let design;
  try {
    design = factory(anchor.group, designOptions);
  } catch (err) {
    if (factory === createDroneLogoDesign) throw err;
    console.warn(`Design ${designKey} failed to start — using the default design.`, err);
    design = createDroneLogoDesign(anchor.group, designOptions);
  }

  // ── 3. Tap Handling (deduplicate touch + click) ──────────────────────────
  let lastTouchAt = 0;
  window.addEventListener('touchend', (e) => {
    lastTouchAt = Date.now();
    if (design.onTap) design.onTap(e);
  });
  window.addEventListener('click', (e) => {
    if (Date.now() - lastTouchAt < 500) return;
    if (design.onTap) design.onTap(e);
  });

  // ── 4. Card Found / Lost Events ──────────────────────────────────────────
  anchor.onTargetFound = () => {
    $hint.classList.add('hidden');
    if (design.onFound) design.onFound();
  };

  anchor.onTargetLost = () => {
    $hint.classList.remove('hidden');
    if (design.onLost) design.onLost();
  };

  // ── 5. Start AR & Render Loop ────────────────────────────────────────────
  await mindarThree.start();
  $loading.classList.add('hidden');
  $hint.classList.remove('hidden');

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t  = clock.getElapsedTime();

    if (design.update) design.update(t, dt);
    renderer.render(scene, camera);
  });
}

init().catch((err) => {
  console.error('AR init failed:', err);

  // Build the error state with textContent (never innerHTML) so no message
  // content can be interpreted as markup.
  $loading.classList.remove('hidden');
  $loading.replaceChildren();

  const box   = document.createElement('div');
  const title = document.createElement('p');
  const msg   = document.createElement('p');
  const hint  = document.createElement('p');

  box.className   = 'load-error';
  title.className = 'load-error-title';
  msg.className   = 'load-error-msg';
  hint.className  = 'load-error-hint';

  title.textContent = '⚠️ AR failed to start';
  msg.textContent   = (err && err.message) ? err.message : 'Unknown error';
  hint.textContent  = 'Make sure you are on HTTPS and camera access is allowed.';

  box.append(title, msg, hint);
  $loading.appendChild(box);
});
