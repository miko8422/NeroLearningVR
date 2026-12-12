import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { createDesktopRoom } from './scene/desktopRoom.js';
import { createARRoomScanner } from './scene/arRoomScanner.js';
import { createHyperspaceWarp } from './scene/hyperspaceWarp.js';
import { createDomainBarrier } from './scene/domainBarrier.js';
import { createUnlimitedVoid } from './scene/unlimitedVoid.js';
import { DomainAudio } from './audio/domainAudio.js';
import { setupTriggerController } from './input/triggerController.js';
import { createHandTracker } from './input/handTracker.js';

/**
 * ============================================================================
 * UNLIMITED VOID — 3D GARGANTUA + FLOATING INK SPLASH EDITION
 * ============================================================================
 * Beat 1 (WARP_PULLBACK, 2.5s):
 *   Room cleanly recedes & shrinks into a tiny pinpoint dot in pure black space
 *   (zero artificial room glow) while anime speed-lines multiply & thicken into
 *   dense overlapping pure-white light beams that organically flood the screen!
 * Beat 2 (BEAM_UNVEIL, 1.05s):
 *   The white light beams rush past & part radially to unveil infinite black
 *   space + the real 3D Interstellar/Gargantua-style White-Accretion Black Hole!
 * Beat 3 (INK_SPLASH, 1.65s):
 *   6 floating curved 3D sumi-e calligraphy ink splashes grow outward from one
 *   end & unfurl via a directional brush mask across 3D space around you!
 * ACTIVE:
 *   Living infinite black space, swirling 3D white-accretion black hole,
 *   gently undulating floating 3D ink ribbons, stars, and cosmic wave floor!
 * RELEASING:
 *   Voronoi glass shatter cracks the Domain back into your restored room!
 */

// 1. RENDERER (alpha: true preserves WebXR `immersive-ar` passthrough!)
const canvas = document.getElementById('xr-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x020307, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.xr.enabled = true;

// 2. SCENE & CAMERA (1 unit = 1 meter; eye height = 1.6m; strictly Y-up anchored!)
const BASE_FOV = 68;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.05, 220);
camera.up.set(0, 1, 0);
camera.position.set(0, 1.6, 0.6);

// Desktop mouse-look controls — Y-axis anchored so camera never rolls sideways or flips!
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2.0, -4.0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minPolarAngle = 0.2;
controls.maxPolarAngle = Math.PI - 0.25;
controls.minDistance = 0.4;
controls.maxDistance = 6.0;
controls.update();

// 3. POST-PROCESSING BLOOM (Keeps room calm; gives Gargantua white disk & beams cinematic glow!)
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.08,
  0.48,
  0.84
);
const outputPass = new OutputPass();
composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(outputPass);

// 4. LOAD TEXTURES & BUILD 3D LAYERS
const textureLoader = new THREE.TextureLoader();
const desktopRoom = createDesktopRoom();
const arRoomScanner = createARRoomScanner();
const hyperspaceWarp = createHyperspaceWarp();
const unlimitedVoid = createUnlimitedVoid(textureLoader);
const domainBarrier = createDomainBarrier(textureLoader); // Voronoi glass-shatter release
const audio = new DomainAudio();

scene.add(desktopRoom.group);
scene.add(arRoomScanner.group);
scene.add(hyperspaceWarp.root);
scene.add(unlimitedVoid.root);
scene.add(domainBarrier.mesh);

// ============================================================================
// 5. CINEMATIC STATE MACHINE (~5.2s Total — Smooth VR-Comfortable Pacing)
// ============================================================================
const STATE = {
  REALITY: 'REALITY',
  WARP_PULLBACK: 'WARP_PULLBACK', // Beat 1: Room shrinks to a dot -> white beams multiply & flood
  BEAM_UNVEIL: 'BEAM_UNVEIL',     // Beat 2: White beams part -> 3D Gargantua Black Hole opens!
  INK_SPLASH: 'INK_SPLASH',       // Beat 3: Floating 3D ink ribbons grow & sweep across space!
  ACTIVE: 'ACTIVE',               // Living Unlimited Void
  RELEASING: 'RELEASING',         // Voronoi glass shatter back to Reality
};

const TIMING = {
  WARP_SEC: 2.15,
  UNVEIL_SEC: 0.44,       // Sudden MAPPA sakuga snap cut into the Black Hole!
  INK_SPLASH_SEC: 1.08,   // Rapid-fire calligraphy brush whips across the sky!
  RELEASE_SEC: 1.25,
};

let currentState = STATE.REALITY;
let stateElapsed = 0;

// Normalized animation channels [0..1]
let roomPullback = 0;
let warpProgress = 0;
let whiteFlood = 0;
let beamClear = 0;
let blackHoleReveal = 0;
let blackHoleShock = 0;
let inkSplashProgress = 0;
let shatterProgress = 0;
let voidVisible = false;

// Subtle desktop-only impact micro-shake (disabled in VR!)
let shakeIntensity = 0;
const shakeOffset = new THREE.Vector3();

// Session flags
let isInXR = false;
let isPassthroughAR = false;

// ============================================================================
// 6. DOM / HUD REFERENCES
// ============================================================================
const hud = document.getElementById('hud');
const expandBtn = document.getElementById('expand-btn');
const expandBtnText = document.getElementById('expand-btn-text');
const xrBtn = document.getElementById('xr-btn');
const stateLabel = document.getElementById('state-label');
const stateDot = document.getElementById('state-dot');
const audioBtn = document.getElementById('audio-btn');
const audioIcon = document.getElementById('audio-icon');
const debugBtn = document.getElementById('debug-btn');
const inspector = document.getElementById('inspector');

const dbgState = document.getElementById('dbg-state');
const dbgBarrier = document.getElementById('dbg-barrier');
const dbgVoid = document.getElementById('dbg-void');
const dbgFps = document.getElementById('dbg-fps');
const dbgXr = document.getElementById('dbg-xr');

function setState(nextState) {
  currentState = nextState;
  stateElapsed = 0;

  switch (nextState) {
    case STATE.WARP_PULLBACK:
      shakeIntensity = 0.018;
      audio.playWarpPullback(TIMING.WARP_SEC);
      break;
    case STATE.BEAM_UNVEIL:
      shakeIntensity = 0.025;
      audio.playBlackHoleOpen();
      break;
    case STATE.INK_SPLASH:
      shakeIntensity = 0.024;
      audio.playInkSplash();
      break;
    case STATE.RELEASING:
      shakeIntensity = 0.022;
      audio.playRelease();
      break;
    case STATE.REALITY:
      desktopRoom.setPullback(0);
      break;
  }

  updateHUD();
}

function toggleDomain(source) {
  console.log(`[Trigger] Domain toggle from: ${source} (current: ${currentState})`);
  if (currentState === STATE.REALITY) {
    setState(STATE.WARP_PULLBACK);
  } else if (currentState !== STATE.RELEASING) {
    setState(STATE.RELEASING);
  }
}

function updateHUD() {
  stateDot.className = 'dot';
  expandBtn.classList.remove('void-active');

  switch (currentState) {
    case STATE.REALITY:
      stateLabel.textContent = isPassthroughAR ? 'REALITY (PASSTHROUGH)' : 'REALITY (PASSTHROUGH PREVIEW)';
      expandBtnText.textContent = 'Domain Expansion';
      break;
    case STATE.WARP_PULLBACK:
      stateDot.classList.add('charging');
      stateLabel.textContent = 'BEAT 1 // REALITY PULLBACK & WHITE BEAMS';
      expandBtnText.textContent = 'Release Domain';
      break;
    case STATE.BEAM_UNVEIL:
      stateDot.classList.add('active');
      stateLabel.textContent = 'BEAT 2 // BLACK HOLE EVENT HORIZON';
      expandBtnText.textContent = 'Release Domain';
      expandBtn.classList.add('void-active');
      break;
    case STATE.INK_SPLASH:
      stateDot.classList.add('active');
      stateLabel.textContent = 'BEAT 3 // FLOATING 3D INK SPLASH';
      expandBtnText.textContent = 'Release Domain';
      expandBtn.classList.add('void-active');
      break;
    case STATE.ACTIVE:
      stateDot.classList.add('active');
      stateLabel.textContent = 'UNLIMITED VOID // 無量空処';
      expandBtnText.textContent = 'Release Domain';
      expandBtn.classList.add('void-active');
      break;
    case STATE.RELEASING:
      stateLabel.textContent = 'SHATTERING DOMAIN...';
      expandBtnText.textContent = 'Returning to Reality...';
      break;
  }
}

function resetCamera() {
  camera.up.set(0, 1, 0);
  camera.position.set(0, 1.6, 0.6);
  controls.target.set(0, 2.0, -4.0);
  controls.update();
}

function toggleMute() {
  audio.setMuted(!audio.muted);
  audioIcon.textContent = audio.muted ? '🔇' : '🔊';
}

function toggleInspector() {
  inspector.classList.toggle('hidden');
}

audioBtn.addEventListener('click', toggleMute);
debugBtn.addEventListener('click', toggleInspector);

const handTracker = createHandTracker({
  renderer,
  scene,
  onTriggerDomain: toggleDomain,
});

const { controllers } = setupTriggerController({
  renderer,
  expandBtn,
  onToggleDomain: toggleDomain,
  onResetCamera: resetCamera,
  onToggleMute: toggleMute,
  onToggleInspector: toggleInspector,
  onXRSelectNotify: () => handTracker.notifyExternalTrigger(),
});
controllers.forEach((ctrl) => scene.add(ctrl));

// ============================================================================
// 7. WEBXR SESSION SETUP (PICO Space `immersive-ar` Passthrough + VR Fallback)
// ============================================================================
async function initWebXRButton() {
  if (!('xr' in navigator)) {
    xrBtn.textContent = 'Desktop Preview (No Headset)';
    xrBtn.disabled = true;
    return;
  }

  let arSupported = false;
  let vrSupported = false;
  try {
    arSupported = await navigator.xr.isSessionSupported('immersive-ar');
  } catch {
    arSupported = false;
  }
  try {
    vrSupported = await navigator.xr.isSessionSupported('immersive-vr');
  } catch {
    vrSupported = false;
  }

  if (!arSupported && !vrSupported) {
    xrBtn.textContent = 'Desktop Preview (No Headset)';
    xrBtn.disabled = true;
    return;
  }

  const mode = arSupported ? 'immersive-ar' : 'immersive-vr';
  xrBtn.disabled = false;
  xrBtn.classList.add('xr-ready');
  xrBtn.textContent = arSupported ? '🥽 Enter PICO AR (Pinch Here)' : '🥽 Enter PICO VR (Pinch Here)';

  let activeSession = null;

  xrBtn.addEventListener('click', async () => {
    if (activeSession) {
      await activeSession.end();
      return;
    }

    try {
      const sessionInit = {
        optionalFeatures: [
          'local-floor',
          'bounded-floor',
          'hand-tracking',
          'passthrough',
          'plane-detection',
          'mesh-detection',
        ],
      };
      activeSession = await navigator.xr.requestSession(mode, sessionInit);
      isInXR = true;
      isPassthroughAR = mode === 'immersive-ar';

      if (isPassthroughAR) {
        desktopRoom.setVisible(false);
        renderer.setClearColor(0x000000, 0);
      }

      hud.style.display = 'none';
      dbgXr.textContent = isPassthroughAR ? 'PICO AR Passthrough' : 'Immersive VR';

      activeSession.addEventListener('end', () => {
        activeSession = null;
        isInXR = false;
        isPassthroughAR = false;
        arRoomScanner.clearCapturedPlanes();
        renderer.setClearColor(0x020307, 1);
        hud.style.display = '';
        dbgXr.textContent = 'Desktop Preview';
        updateHUD();
      });

      await renderer.xr.setSession(activeSession);
      updateHUD();
    } catch (err) {
      console.error('Failed to start WebXR session:', err);
    }
  });
}

initWebXRButton();

// ============================================================================
// 8. EASING HELPERS
// ============================================================================
function easeOutExpo(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.pow(2, -16 * t);
}

function easeInQuart(t) {
  return t * t * t * t;
}

// ============================================================================
// 9. THE MAIN GAME LOOP
// ============================================================================
let lastTimeMs = performance.now();
let fpsFrames = 0;
let fpsLastReport = performance.now();

renderer.setAnimationLoop((nowMs, xrFrame) => {
  const dt = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
  lastTimeMs = nowMs;
  const elapsedSec = nowMs / 1000;

  stateElapsed += dt;

  let shatterMode = 0;

  // --- Update State Machine ---
  switch (currentState) {
    case STATE.REALITY:
      roomPullback = 0;
      warpProgress = 0;
      whiteFlood = 0;
      beamClear = 0;
      blackHoleReveal = 0;
      blackHoleShock = 0;
      inkSplashProgress = 0;
      shatterProgress = 0;
      voidVisible = false;
      break;

    case STATE.WARP_PULLBACK: {
      // Beat 1: Room accelerates into a tiny dot while speed-lines explode into white beams!
      const t = Math.min(stateElapsed / TIMING.WARP_SEC, 1);
      roomPullback = Math.min(1, t / 0.72);
      warpProgress = t;
      // Explosive quartic surge at the end so white beams slam into full saturation suddenly!
      whiteFlood = t > 0.44 ? easeInQuart((t - 0.44) / 0.56) : 0;
      beamClear = 0;
      blackHoleReveal = 0;
      blackHoleShock = 0;
      inkSplashProgress = 0;
      voidVisible = false;
      if (t >= 1) setState(STATE.BEAM_UNVEIL);
      break;
    }

    case STATE.BEAM_UNVEIL: {
      // Beat 2: SUDDEN ANIME SAKUGA SNAP!
      // Brief 45ms impact flash hold -> white beams SNAP clear & Black Hole SLAMS open!
      const t = Math.min(stateElapsed / TIMING.UNVEIL_SEC, 1);
      const snapT = Math.max(0, (t - 0.08) / 0.92);
      roomPullback = 1;
      warpProgress = 1;
      whiteFlood = 1;
      beamClear = easeOutExpo(snapT);
      voidVisible = true;
      blackHoleReveal = easeOutExpo(snapT);
      blackHoleShock = snapT > 0 ? Math.exp(-snapT * 7.5) : 0;
      inkSplashProgress = 0;
      if (t >= 1) setState(STATE.INK_SPLASH);
      break;
    }

    case STATE.INK_SPLASH: {
      // Beat 3: Rapid-fire calligraphy brush strokes whip across the 360° sky!
      const t = Math.min(stateElapsed / TIMING.INK_SPLASH_SEC, 1);
      roomPullback = 1;
      warpProgress = 0;
      whiteFlood = 0;
      beamClear = 1;
      voidVisible = true;
      blackHoleReveal = 1;
      blackHoleShock = 0;
      inkSplashProgress = t;
      if (t >= 1) setState(STATE.ACTIVE);
      break;
    }

    case STATE.ACTIVE:
      roomPullback = 1;
      warpProgress = 0;
      whiteFlood = 0;
      beamClear = 1;
      voidVisible = true;
      blackHoleReveal = 1;
      blackHoleShock = 0;
      inkSplashProgress = 1;
      break;

    case STATE.RELEASING: {
      // Voronoi Glass Shatter Release back to Reality
      const t = Math.min(stateElapsed / TIMING.RELEASE_SEC, 1);
      shatterMode = 1;
      shatterProgress = t;
      warpProgress = 0;
      whiteFlood = 0;
      beamClear = 1;
      roomPullback = 0;
      voidVisible = t < 0.24;
      blackHoleReveal = Math.max(0, 1 - t * 4.5);
      blackHoleShock = 0;
      inkSplashProgress = Math.max(0, 1 - t * 3.5);
      if (t >= 1) setState(STATE.REALITY);
      break;
    }
  }

  // Room visibility & clean shrinking pullback (disappears once shrunk to a tiny dot!)
  if (!isPassthroughAR) {
    const showRoom =
      currentState === STATE.REALITY ||
      (currentState === STATE.WARP_PULLBACK && roomPullback < 0.99) ||
      (currentState === STATE.RELEASING && shatterProgress > 0.16);
    desktopRoom.setVisible(showRoom);
    desktopRoom.setPullback(currentState === STATE.WARP_PULLBACK ? roomPullback : 0);
  }

  // Gentle desktop-only FOV kick during pullback (strictly disabled in VR!)
  if (!isInXR) {
    const targetFov = currentState === STATE.WARP_PULLBACK ? BASE_FOV + 10 * warpProgress : BASE_FOV;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5.0);
      camera.updateProjectionMatrix();
    }
  }

  // Update visual subsystems, AR real-room plane scanner & 25-joint bare-hand PICO tracker
  const refSpace = isInXR ? renderer.xr.getReferenceSpace() : null;
  arRoomScanner.update(
    isPassthroughAR,
    currentState === STATE.WARP_PULLBACK,
    roomPullback,
    xrFrame,
    refSpace,
    camera.position
  );
  handTracker.update(elapsedSec, dt, isInXR, camera);
  hyperspaceWarp.update(dt, warpProgress, whiteFlood, beamClear, camera.position);
  unlimitedVoid.update(elapsedSec, voidVisible, blackHoleReveal, blackHoleShock, inkSplashProgress, camera);

  domainBarrier.mesh.position.copy(camera.position);
  domainBarrier.update(elapsedSec, 0, 0, shatterMode, shatterProgress);

  // Dynamic Bloom: ZERO glow on leaving room; bright during white beam flood; crisp clean glow in Void!
  const targetBloom =
    currentState === STATE.REALITY
      ? 0.0
      : currentState === STATE.WARP_PULLBACK
        ? whiteFlood * 0.95
        : currentState === STATE.BEAM_UNVEIL
          ? 0.36 + (1 - beamClear) * 0.55
          : currentState === STATE.INK_SPLASH || currentState === STATE.ACTIVE
            ? 0.32
            : 0.25;
  bloomPass.strength += (targetBloom - bloomPass.strength) * Math.min(1, dt * 6.0);

  if (!isInXR) {
    controls.update();

    if (shakeIntensity > 0.0005) {
      shakeOffset.set(
        (Math.random() - 0.5) * shakeIntensity,
        (Math.random() - 0.5) * shakeIntensity,
        0
      );
      camera.position.add(shakeOffset);
      composer.render();
      camera.position.sub(shakeOffset);
      shakeIntensity *= Math.pow(0.025, dt);
    } else {
      composer.render();
    }
  } else {
    renderer.render(scene, camera);
  }

  // Update Game Loop Inspector
  fpsFrames += 1;
  if (nowMs - fpsLastReport >= 350) {
    const fps = Math.round((fpsFrames * 1000) / (nowMs - fpsLastReport));
    fpsFrames = 0;
    fpsLastReport = nowMs;

    dbgState.textContent = currentState;
    dbgBarrier.textContent =
      currentState === STATE.WARP_PULLBACK
        ? `Pull ${roomPullback.toFixed(2)} / Beams ${whiteFlood.toFixed(2)}`
        : currentState === STATE.BEAM_UNVEIL
          ? `Unveil ${beamClear.toFixed(2)}`
          : currentState === STATE.INK_SPLASH
            ? `Ink ${inkSplashProgress.toFixed(2)}`
            : shatterMode > 0.5
              ? `Shatter ${shatterProgress.toFixed(2)}`
              : 'Ready';
    dbgVoid.textContent = voidVisible ? `BH ${blackHoleReveal.toFixed(2)}` : '0.00';
    dbgFps.textContent = `${fps}`;
  }
});

// Handle browser window resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

updateHUD();
