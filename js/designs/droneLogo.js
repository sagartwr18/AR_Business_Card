/**
 * ═══════════════════════════════════════════════════════════════════
 *  DRONE-SHOW LOGO REVEAL + IN-CARD VIDEO (AR)
 *  1. Turns the scanned business card completely pitch black (#000000)
 *  2. Launches crisp pure-white glowing dots off the black card
 *  3. Forms & spins a 3D white-dot Fibonacci sphere
 *  4. Bursts & morphs cleanly into the white dot-matrix business logo
 *  5. Tap the formed logo → plays Video.mp4 directly ON the card!
 * ═══════════════════════════════════════════════════════════════════
 */

import * as THREE from 'three';

const DRONE_COUNT = 1950;
const FIREWORK_BURSTS = 4;
const SPARKS_PER_BURST = 40;
const FIREWORK_TOTAL = FIREWORK_BURSTS * SPARKS_PER_BURST;

// Choreography timestamps (seconds after card detected / tap replay)
const T_BLACKOUT_END = 0.60; // Card turns solid black first
const T_LAUNCH_START = 0.55; // White dots ignite right as blackout finishes
const T_LAUNCH_END   = 2.20;
const T_SPHERE_END   = 5.00;
const T_BURST_END    = 5.75;

const DRONE_VERT = /* glsl */ `
  attribute float aWorldSize;
  attribute float aPhase;
  attribute vec3  aColor;

  uniform float uTime;
  uniform float uViewportHeight;
  uniform float uBrightness;

  varying vec3  vColor;
  varying float vTwinkle;

  void main() {
    vColor = aColor;
    vTwinkle = (0.85 + 0.15 * sin(uTime * 3.8 + aPhase)) * uBrightness;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(0.35, -mvPosition.z);

    float pxSize = aWorldSize * (uViewportHeight * 0.5 * projectionMatrix[1][1]) / dist;
    gl_PointSize = clamp(pxSize, 4.5, 42.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const DRONE_FRAG = /* glsl */ `
  varying vec3  vColor;
  varying float vTwinkle;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float core = smoothstep(0.28, 0.0, d);
    float halo = smoothstep(0.49, 0.15, d);
    float alpha = max(core, halo * 0.55) * vTwinkle;

    vec3 col = mix(vColor, vec3(1.0), core);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createDroneLogoDesign(parentGroup, options = {}) {
  const logoUrl  = options.logoUrl || './assets/Logo.png';
  const renderer = options.renderer || null;
  const camera   = options.camera || null;
  const videoEl  = options.videoEl || null;

  const root = new THREE.Group();
  root.visible = false;
  parentGroup.add(root);

  // ── 1. Full Black Business Card Cover (turns whole card #000000) ────────
  const blackCardTex = createBlackCardTexture();
  const blackCardMat = new THREE.MeshBasicMaterial({
    map: blackCardTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const blackCardMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.59), blackCardMat);
  blackCardMesh.position.set(0, 0, 0.004);
  blackCardMesh.renderOrder = 1;
  root.add(blackCardMesh);

  // ── 2. In-Card 3D Video Plane (matches 16:9 ratio on the black card) ────
  let videoTexture = null;
  let videoMat = null;
  let videoMesh = null;
  let videoBorder = null;
  let videoBorderMat = null;

  if (videoEl) {
    videoTexture = new THREE.VideoTexture(videoEl);
    videoTexture.colorSpace = THREE.SRGBColorSpace;
    videoTexture.minFilter = THREE.LinearFilter;
    videoTexture.magFilter = THREE.LinearFilter;
    videoTexture.generateMipmaps = false;

    videoMat = new THREE.MeshBasicMaterial({
      map: videoTexture,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    videoMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.551), videoMat);
    videoMesh.position.set(0, 0, 0.016);
    videoMesh.renderOrder = 3;
    videoMesh.visible = false;
    root.add(videoMesh);

    videoBorderMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
    });
    videoBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.986, 0.557)),
      videoBorderMat
    );
    videoBorder.position.set(0, 0, 0.002);
    videoBorder.renderOrder = 4;
    videoMesh.add(videoBorder);
  }

  // Stage floats cleanly over the black card so dots stay framed against black
  const stage = new THREE.Group();
  stage.position.set(0, 0, 0.09);
  root.add(stage);

  // ── 3. Target Position Arrays ───────────────────────────────────────────
  const LOGO_SIZE = 0.52;
  const SPHERE_RADIUS = 0.20;

  const launchStarts  = buildLaunchStartTargets(DRONE_COUNT);
  const launchApex    = buildLaunchApexTargets(DRONE_COUNT);
  const sphereTargets = buildFibonacciSphereTargets(SPHERE_RADIUS, DRONE_COUNT);
  const burstOffsets  = buildBurstOffsets(DRONE_COUNT);
  let   logoTargets   = buildFallbackLogoTargets(LOGO_SIZE, DRONE_COUNT);

  loadLogoTargets(logoUrl, LOGO_SIZE, DRONE_COUNT).then((pts) => {
    if (pts) logoTargets = pts;
  });

  // ── 4. White Dot Cloud Geometry & Shader ────────────────────────────────
  const positions  = new Float32Array(DRONE_COUNT * 3);
  const colors     = new Float32Array(DRONE_COUNT * 3);
  const worldSizes = new Float32Array(DRONE_COUNT);
  const phases     = new Float32Array(DRONE_COUNT);
  const delays     = new Float32Array(DRONE_COUNT);

  const whitePalette = [
    new THREE.Color(0xffffff),
    new THREE.Color(0xf8fafc),
    new THREE.Color(0xf4f4f5),
  ];

  for (let i = 0; i < DRONE_COUNT; i++) {
    const ix = i * 3;
    positions[ix]     = launchStarts[ix];
    positions[ix + 1] = launchStarts[ix + 1];
    positions[ix + 2] = launchStarts[ix + 2];

    const c = whitePalette[i % whitePalette.length];
    colors[ix]     = c.r;
    colors[ix + 1] = c.g;
    colors[ix + 2] = c.b;

    worldSizes[i] = 0.0085 + (i % 4) * 0.001;
    phases[i]     = (i * 1.6180339) % (Math.PI * 2);
    delays[i]     = ((i * 73) % 100) / 100 * 0.48;
  }

  const droneGeo = new THREE.BufferGeometry();
  droneGeo.setAttribute('position',   new THREE.BufferAttribute(positions, 3));
  droneGeo.setAttribute('aColor',     new THREE.BufferAttribute(colors, 3));
  droneGeo.setAttribute('aWorldSize', new THREE.BufferAttribute(worldSizes, 1));
  droneGeo.setAttribute('aPhase',     new THREE.BufferAttribute(phases, 1));

  const droneMat = new THREE.ShaderMaterial({
    vertexShader:   DRONE_VERT,
    fragmentShader: DRONE_FRAG,
    uniforms: {
      uTime:           { value: 0 },
      uViewportHeight: { value: getViewportHeight(renderer) },
      uBrightness:     { value: 0.0 },
    },
    transparent: true,
    blending:    THREE.NormalBlending,
    depthWrite:  false,
  });

  const droneCloud = new THREE.Points(droneGeo, droneMat);
  droneCloud.renderOrder = 2;
  stage.add(droneCloud);

  // Invisible hit target aligned with the formed logo for raycast click detection
  const logoHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const logoHitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(LOGO_SIZE * 1.25, LOGO_SIZE * 1.25),
    logoHitMat
  );
  logoHitMesh.position.set(0, 0, 0.01);
  droneCloud.add(logoHitMesh);

  const raycaster = new THREE.Raycaster();
  const tapNdc = new THREE.Vector2();

  // ── 5. Subtle White Perimeter Sparks ────────────────────────────────────
  const fw = createFireworksSystem(stage, renderer);

  // ── 6. State, Video Mode & Interactions ─────────────────────────────────
  let active = false;
  let mode = 'intro'; // 'intro' | 'video'
  let showTime = 0;
  let videoFade = 0;
  let lostAt = 0;
  let sphereRotY = 0;
  let userRotX = 0;
  let userRotY = 0;
  let isDragging = false;
  let didDrag = false;
  let dragDistance = 0;
  let prevX = 0;
  let prevY = 0;
  const DRAG_THRESHOLD_PX = 6; // ignore finger tremor until the drag really starts

  function stopVideo() {
    if (!videoEl) return;
    videoEl.pause();
    videoEl.currentTime = 0;
    if (videoMesh) {
      videoMesh.visible = false;
      videoMat.opacity = 0;
      videoBorderMat.opacity = 0;
    }
  }

  function startVideoOnCard() {
    if (!videoEl || !videoMesh) return;
    mode = 'video';
    videoFade = 0;
    videoMesh.visible = true;
    videoEl.muted = false;
    videoEl.currentTime = 0;
    const p = videoEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        videoEl.muted = true;
        videoEl.play().catch(() => {});
      });
    }
  }

  function returnToLogoFromVideo() {
    stopVideo();
    mode = 'intro';
    showTime = T_BURST_END + 0.1;
    droneCloud.visible = true;
    droneMat.uniforms.uBrightness.value = 1;
    fw.setVisible(true);
  }

  const onVideoEnded = () => {
    if (mode === 'video') {
      returnToLogoFromVideo();
    }
  };
  if (videoEl) {
    videoEl.addEventListener('ended', onVideoEnded);
  }

  function resetShow() {
    stopVideo();
    mode = 'intro';
    showTime = 0;
    videoFade = 0;
    sphereRotY = 0;
    blackCardMat.opacity = 0;
    droneCloud.visible = true;
    droneMat.uniforms.uBrightness.value = 0;
    const posArr = droneGeo.attributes.position.array;
    for (let i = 0; i < DRONE_COUNT * 3; i++) {
      posArr[i] = launchStarts[i];
    }
    droneGeo.attributes.position.needsUpdate = true;
    fw.setVisible(true);
    fw.reset();
  }

  const getXY = (e) => {
    const pt = e.touches ? e.touches[0] : (e.changedTouches ? e.changedTouches[0] : e);
    return { x: pt.clientX, y: pt.clientY };
  };

  const onDown = (e) => {
    if (!active) return;
    isDragging = true;
    didDrag = false;
    dragDistance = 0;
    const { x, y } = getXY(e);
    prevX = x;
    prevY = y;
  };

  const onMove = (e) => {
    if (!active || !isDragging) return;
    const { x, y } = getXY(e);
    const dx = x - prevX;
    const dy = y - prevY;
    prevX = x;
    prevY = y;

    // A tap with a 1–3 px finger wobble must not rotate (and twitch) the logo,
    // so total movement has to pass a small threshold before a drag begins.
    dragDistance += Math.abs(dx) + Math.abs(dy);
    if (!didDrag && dragDistance < DRAG_THRESHOLD_PX) return;
    didDrag = true;

    userRotY = THREE.MathUtils.clamp(userRotY + dx * 0.008, -0.75, 0.75);
    userRotX = THREE.MathUtils.clamp(userRotX + dy * 0.006, -0.55, 0.55);
  };

  const onUp = () => {
    isDragging = false;
  };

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
      userRotX = 0;
      userRotY = 0;

      // Resume seamlessly if tracking flickered briefly during video playback
      if (mode === 'video' && videoEl && (performance.now() - lostAt) < 2500) {
        if (videoEl.paused && !videoEl.ended) {
          videoEl.play().catch(() => {});
        }
        return;
      }

      resetShow();
    },
    onLost() {
      active = false;
      root.visible = false;
      isDragging = false;
      lostAt = performance.now();
      if (mode === 'video' && videoEl && !videoEl.paused) {
        videoEl.pause();
      }
    },
    onTap(e) {
      if (!active || didDrag) {
        didDrag = false;
        return;
      }

      // If video is playing on the card, tapping the video toggles play/pause
      if (mode === 'video' && videoEl && videoMesh && camera && e) {
        const pt = (e.changedTouches && e.changedTouches[0])
          || (e.touches && e.touches[0])
          || e;
        if (typeof pt.clientX === 'number' && typeof pt.clientY === 'number') {
          const rect = (renderer && renderer.domElement)
            ? renderer.domElement.getBoundingClientRect()
            : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

          tapNdc.x = ((pt.clientX - rect.left) / rect.width) * 2 - 1;
          tapNdc.y = -((pt.clientY - rect.top) / rect.height) * 2 + 1;

          videoMesh.updateMatrixWorld(true);
          raycaster.setFromCamera(tapNdc, camera);
          if (raycaster.intersectObject(videoMesh, false).length > 0) {
            if (videoEl.paused) {
              videoEl.play().catch(() => {});
            } else {
              videoEl.pause();
            }
          }
        }
        return;
      }

      // Wait until the intro drone-show finishes forming the logo
      if (showTime < T_BURST_END) return;

      if (camera && e) {
        const pt = (e.changedTouches && e.changedTouches[0])
          || (e.touches && e.touches[0])
          || e;
        if (typeof pt.clientX === 'number' && typeof pt.clientY === 'number') {
          const rect = (renderer && renderer.domElement)
            ? renderer.domElement.getBoundingClientRect()
            : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

          tapNdc.x = ((pt.clientX - rect.left) / rect.width) * 2 - 1;
          tapNdc.y = -((pt.clientY - rect.top) / rect.height) * 2 + 1;

          logoHitMesh.updateMatrixWorld(true);
          raycaster.setFromCamera(tapNdc, camera);
          if (raycaster.intersectObject(logoHitMesh, false).length > 0) {
            startVideoOnCard();
            return;
          }
        }
      }
    },
    update(t, dt) {
      if (!active) return;

      droneMat.uniforms.uTime.value = t;
      droneMat.uniforms.uViewportHeight.value = getViewportHeight(renderer);

      if (mode === 'video') {
        blackCardMat.opacity = 1;
        videoFade = Math.min(1, videoFade + dt * 3.0);
        if (videoMat) {
          videoMat.opacity = videoFade;
          videoBorderMat.opacity = videoFade * 0.45;
        }

        const dotsLeft = Math.max(0, 1 - videoFade * 1.8);
        droneMat.uniforms.uBrightness.value = dotsLeft;
        droneCloud.visible = dotsLeft > 0.01;
        fw.setVisible(false);

        if (videoTexture && videoEl && videoEl.readyState >= videoEl.HAVE_CURRENT_DATA) {
          videoTexture.needsUpdate = true;
        }
        return;
      }

      showTime += dt;

      // Step 1: Smoothly turn the entire business card solid black first
      const blackP = THREE.MathUtils.clamp(showTime / T_BLACKOUT_END, 0, 1);
      blackCardMat.opacity = 1 - Math.pow(1 - blackP, 2.2);

      // Step 2: Fade in white dots once the card is black
      const dotFade = THREE.MathUtils.clamp((showTime - T_LAUNCH_START) / 0.35, 0, 1);
      droneMat.uniforms.uBrightness.value = dotFade;

      if (!isDragging) {
        userRotX *= Math.pow(0.25, dt);
        userRotY *= Math.pow(0.25, dt);
      }

      if (showTime < T_LAUNCH_START) {
        return;
      }

      const posArr = droneGeo.attributes.position.array;

      if (showTime < T_LAUNCH_END) {
        droneCloud.rotation.set(userRotX, userRotY, 0);
        const launchElapsed = showTime - T_LAUNCH_START;
        const launchSpan = T_LAUNCH_END - T_LAUNCH_START;

        for (let i = 0; i < DRONE_COUNT; i++) {
          const ix = i * 3;
          const localP = THREE.MathUtils.clamp((launchElapsed - delays[i]) / (launchSpan - delays[i]), 0, 1);
          const ease = 1 - Math.pow(1 - localP, 2.4);
          const swirl = Math.sin(localP * Math.PI) * 0.035;
          const angle = phases[i] + showTime * 2.4;

          posArr[ix]     = THREE.MathUtils.lerp(launchStarts[ix],     launchApex[ix],     ease) + Math.cos(angle) * swirl;
          posArr[ix + 1] = THREE.MathUtils.lerp(launchStarts[ix + 1], launchApex[ix + 1], ease);
          posArr[ix + 2] = THREE.MathUtils.lerp(launchStarts[ix + 2], launchApex[ix + 2], ease) + Math.sin(angle) * swirl;
        }
      } else if (showTime < T_SPHERE_END) {
        sphereRotY += dt * 0.95;
        droneCloud.rotation.set(userRotX + 0.14, userRotY + sphereRotY, 0);

        const pull = Math.min(1, dt * 4.8);
        for (let i = 0; i < DRONE_COUNT * 3; i++) {
          posArr[i] += (sphereTargets[i] - posArr[i]) * pull;
        }
      } else if (showTime < T_BURST_END) {
        sphereRotY = dampAngleToZero(sphereRotY, dt * 5.0);
        droneCloud.rotation.set(userRotX, userRotY + sphereRotY, 0);

        const burstP = (showTime - T_SPHERE_END) / (T_BURST_END - T_SPHERE_END);
        const pull = Math.min(1, dt * 3.8);
        const burstAmp = Math.sin(burstP * Math.PI);

        for (let i = 0; i < DRONE_COUNT * 3; i++) {
          const midTarget = sphereTargets[i] + burstOffsets[i] * burstAmp;
          const blended = THREE.MathUtils.lerp(midTarget, logoTargets[i], burstP * 0.55);
          posArr[i] += (blended - posArr[i]) * pull;
        }
      } else {
        sphereRotY = dampAngleToZero(sphereRotY, dt * 5.5);
        const idleSwayY = Math.sin((showTime - T_BURST_END) * 0.7) * 0.05;
        const idleSwayX = Math.cos((showTime - T_BURST_END) * 0.5) * 0.025;
        droneCloud.rotation.set(userRotX + idleSwayX, userRotY + sphereRotY + idleSwayY, 0);

        const pull = Math.min(1, dt * 5.4);
        const settled = Math.min(1, (showTime - T_BURST_END) / 1.2);
        const hoverAmp = 0.0014 * settled;

        for (let i = 0; i < DRONE_COUNT; i++) {
          const ix = i * 3;
          const ph = phases[i];
          const hx = Math.sin(t * 1.7 + ph) * hoverAmp;
          const hy = Math.cos(t * 2.1 + ph * 1.3) * hoverAmp;
          const hz = Math.sin(t * 1.4 + ph * 0.7) * hoverAmp * 1.3;

          posArr[ix]     += (logoTargets[ix]     + hx - posArr[ix])     * pull;
          posArr[ix + 1] += (logoTargets[ix + 1] + hy - posArr[ix + 1]) * pull;
          posArr[ix + 2] += (logoTargets[ix + 2] + hz - posArr[ix + 2]) * pull;
        }

        fw.update(dt);
      }

      droneGeo.attributes.position.needsUpdate = true;
    },
    dispose() {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchstart', onDown);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
      if (videoEl) {
        videoEl.removeEventListener('ended', onVideoEnded);
        videoEl.pause();
      }
      if (videoMesh) {
        videoMesh.geometry.dispose();
        videoMat.dispose();
        videoTexture.dispose();
        videoBorder.geometry.dispose();
        videoBorderMat.dispose();
      }
      blackCardMesh.geometry.dispose();
      blackCardTex.dispose();
      blackCardMat.dispose();
      logoHitMesh.geometry.dispose();
      logoHitMat.dispose();
      droneGeo.dispose();
      droneMat.dispose();
      fw.dispose();
      parentGroup.remove(root);
    },
  };
}

function getViewportHeight(renderer) {
  if (renderer && renderer.domElement && renderer.domElement.height > 0) {
    return renderer.domElement.height;
  }
  return (window.innerHeight || 800) * Math.min(window.devicePixelRatio || 1, 2);
}

function createBlackCardTexture() {
  const w = 512;
  const h = 288;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.roundRect(2, 2, w - 4, h - 4, 22);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── Target Builders ─────────────────────────────────────────────────────────

function buildLaunchStartTargets(count) {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    out[i * 3]     = (Math.random() - 0.5) * 0.84;
    out[i * 3 + 1] = -0.25 + Math.random() * 0.14;
    out[i * 3 + 2] = -0.06 + Math.random() * 0.03;
  }
  return out;
}

function buildLaunchApexTargets(count) {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.pow(Math.random(), 0.6) * 0.22;
    out[i * 3]     = Math.cos(angle) * rad;
    out[i * 3 + 1] = (Math.random() - 0.5) * 0.20;
    out[i * 3 + 2] = Math.sin(angle) * rad * 0.5 + (Math.random() - 0.5) * 0.08;
  }
  return out;
}

function buildFibonacciSphereTargets(radius, count) {
  const out = new Float32Array(count * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    out[i * 3]     = Math.cos(theta) * r * radius;
    out[i * 3 + 1] = y * radius;
    out[i * 3 + 2] = Math.sin(theta) * r * radius;
  }
  return out;
}

function buildBurstOffsets(count) {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const force = 0.14 + Math.random() * 0.20;
    out[i * 3]     = Math.sin(phi) * Math.cos(theta) * force;
    out[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * force;
    out[i * 3 + 2] = Math.cos(phi) * force * 0.6;
  }
  return out;
}

function buildFallbackLogoTargets(size, count) {
  const canvas = document.createElement('canvas');
  const S = 144;
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 50, -Math.PI * 0.92, -Math.PI * 0.08);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 50, Math.PI * 0.08, Math.PI * 0.92);
  ctx.stroke();

  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OMI COSMETICS', S / 2, S / 2);

  return extractHalftonePoints(ctx.getImageData(0, 0, S, S), size, count);
}

function loadLogoTargets(url, size, count) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const S = 144;
      const canvas = document.createElement('canvas');
      canvas.width = S;
      canvas.height = S;
      const ctx = canvas.getContext('2d');

      const scale = Math.min(S / img.width, S / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = (S - dw) / 2;
      const dy = (S - dh) / 2;

      ctx.clearRect(0, 0, S, S);
      ctx.drawImage(img, dx, dy, dw, dh);
      const imgData = ctx.getImageData(0, 0, S, S);
      resolve(extractHalftonePoints(imgData, size, count));
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function extractHalftonePoints(imgData, size, count) {
  const { width, height, data } = imgData;

  const bgR = data[0];
  const bgG = data[1];
  const bgB = data[2];
  const bgA = data[3];
  const hasSolidBg = bgA > 128;

  const pts = [];

  for (let row = 0; row < height; row++) {
    const xShift = (row % 2 === 1) ? 0.5 : 0;
    for (let col = 0; col < width; col++) {
      const sx = Math.min(width - 1, Math.round(col + xShift));
      const idx = (row * width + sx) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      let isForeground = false;
      if (a > 90) {
        if (!hasSolidBg) {
          isForeground = true;
        } else {
          const colorDist = Math.hypot(r - bgR, g - bgG, b - bgB);
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
          isForeground = colorDist > 65 || Math.abs(lum - bgLum) > 55;
        }
      }

      if (isForeground) {
        const px = ((col + xShift) / width - 0.5) * size;
        const py = (0.5 - row / height) * size;
        pts.push([px, py]);
      }
    }
  }

  if (pts.length === 0) {
    return buildFibonacciSphereTargets(0.20, count);
  }

  for (let i = pts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pts[i];
    pts[i] = pts[j];
    pts[j] = tmp;
  }

  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const p = pts[i % pts.length];
    const isExtra = i >= pts.length;
    out[i * 3]     = p[0] + (isExtra ? (Math.random() - 0.5) * 0.004 : 0);
    out[i * 3 + 1] = p[1] + (isExtra ? (Math.random() - 0.5) * 0.004 : 0);
    out[i * 3 + 2] = (Math.random() - 0.5) * 0.010;
  }
  return out;
}

// ── Ambient Perimeter Sparks ────────────────────────────────────────────────

function createFireworksSystem(parent, renderer) {
  const positions  = new Float32Array(FIREWORK_TOTAL * 3);
  const colors     = new Float32Array(FIREWORK_TOTAL * 3);
  const worldSizes = new Float32Array(FIREWORK_TOTAL);
  const phases     = new Float32Array(FIREWORK_TOTAL);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',   new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aColor',     new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aWorldSize', new THREE.BufferAttribute(worldSizes, 1));
  geo.setAttribute('aPhase',     new THREE.BufferAttribute(phases, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader:   DRONE_VERT,
    fragmentShader: DRONE_FRAG,
    uniforms: {
      uTime:           { value: 0 },
      uViewportHeight: { value: getViewportHeight(renderer) },
      uBrightness:     { value: 0.85 },
    },
    transparent: true,
    blending:    THREE.NormalBlending,
    depthWrite:  false,
  });

  const points = new THREE.Points(geo, mat);
  points.renderOrder = 2;
  parent.add(points);

  const sparkColor = new THREE.Color(0xffffff);

  const bursts = [];
  for (let b = 0; b < FIREWORK_BURSTS; b++) {
    const dirs = new Float32Array(SPARKS_PER_BURST * 3);
    for (let s = 0; s < SPARKS_PER_BURST; s++) {
      const a = (s / SPARKS_PER_BURST) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const elev = (Math.random() - 0.5) * 0.7;
      const spd = 0.055 + Math.random() * 0.065;
      dirs[s * 3]     = Math.cos(a) * Math.cos(elev) * spd;
      dirs[s * 3 + 1] = Math.sin(a) * Math.cos(elev) * spd;
      dirs[s * 3 + 2] = Math.sin(elev) * spd * 0.3;
    }
    bursts.push({
      cx: 0,
      cy: 0,
      cz: -0.02,
      age: -b * 0.9,
      life: 1.5,
      dirs,
      color: sparkColor,
    });
    respawnBurst(bursts[b], -b * 0.9);
  }

  function respawnBurst(b, startAge = 0) {
    const side = Math.random() < 0.5 ? -1 : 1;
    b.cx = side * (0.31 + Math.random() * 0.13);
    b.cy = (Math.random() - 0.5) * 0.34;
    b.cz = -0.02;
    b.age = startAge;
    b.life = 1.3 + Math.random() * 0.6;
  }

  return {
    setVisible(visible) {
      points.visible = visible;
    },
    reset() {
      for (let b = 0; b < FIREWORK_BURSTS; b++) {
        respawnBurst(bursts[b], -b * 0.6);
      }
      for (let i = 0; i < FIREWORK_TOTAL; i++) {
        worldSizes[i] = 0;
      }
      geo.attributes.aWorldSize.needsUpdate = true;
    },
    update(dt) {
      mat.uniforms.uTime.value += dt;
      mat.uniforms.uViewportHeight.value = getViewportHeight(renderer);

      for (let b = 0; b < FIREWORK_BURSTS; b++) {
        const burst = bursts[b];
        burst.age += dt;
        if (burst.age >= burst.life) {
          respawnBurst(burst, -Math.random() * 0.5);
        }

        const p = burst.age / burst.life;
        const activeSpark = burst.age >= 0;
        const fade = activeSpark ? Math.sin(p * Math.PI) : 0;
        const spread = activeSpark ? (1 - Math.pow(1 - p, 2.2)) : 0;

        for (let s = 0; s < SPARKS_PER_BURST; s++) {
          const gi = b * SPARKS_PER_BURST + s;
          const gix = gi * 3;
          const six = s * 3;

          positions[gix]     = burst.cx + burst.dirs[six]     * spread;
          positions[gix + 1] = burst.cy + burst.dirs[six + 1] * spread - spread * spread * 0.02;
          positions[gix + 2] = burst.cz + burst.dirs[six + 2] * spread;

          colors[gix]     = burst.color.r;
          colors[gix + 1] = burst.color.g;
          colors[gix + 2] = burst.color.b;

          worldSizes[gi] = activeSpark ? fade * 0.0085 : 0;
          phases[gi]     = gi * 0.73;
        }
      }

      geo.attributes.position.needsUpdate   = true;
      geo.attributes.aColor.needsUpdate     = true;
      geo.attributes.aWorldSize.needsUpdate = true;
      geo.attributes.aPhase.needsUpdate     = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      parent.remove(points);
    },
  };
}

function dampAngleToZero(angle, amount) {
  let a = ((angle % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  a *= Math.exp(-amount);
  return a;
}
