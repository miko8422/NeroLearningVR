import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { createDeskPlatforms } from './scene/deskPlatforms.js';
import { createVRMAvatarManager } from './avatar/vrmAvatar.js';
import { createExpressionController } from './avatar/expressionController.js';
import { createAnimationController, AVATAR_STATE } from './avatar/animationController.js';
import { createTouchController } from './interaction/touchController.js';

/**
 * ============================================================================
 * TENDŌ KEI — VRM 1.0 ANIMATED AVATAR & SURFACE INTERACTION STUDIO
 * ============================================================================
 * Core Architecture:
 *   1. Auto-loads `kei_v1.0.vrm` (41 Japanese facial shape keys, 54 humanoid + 30 finger bones,
 *      11 SpringBone hair/ribbon chains, MToon shader; falls back to `avatar.vrm` on public clones).
 *   2. `THREE.AnimationMixer` cross-fading 13 motion-captured `.vrma` animations + 4 Kei CG spline poses.
 *   3. Dynamic foot-bone & hip-seat ground locking so Kei never sinks into any surface.
 *   4. Surface click-to-walk, head-rubbing pet streaks, poke protest, and collar-lift dragging across 5 platforms.
 */

const canvas = document.getElementById('xr-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x101726, 1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.xr.enabled = true;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.04, 50);

const DEFAULT_CAM_POS = new THREE.Vector3(0, 1.07, 0.28);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0.96, -0.32);
camera.position.copy(DEFAULT_CAM_POS);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(DEFAULT_CAM_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.18;
controls.maxDistance = 2.4;
controls.minPolarAngle = 0.18;
controls.maxPolarAngle = Math.PI * 0.56;
controls.update();

// ============================================================================
// SUBSYSTEMS
// ============================================================================
const deskPlatforms = createDeskPlatforms();
scene.add(deskPlatforms.group);

const avatarManager = createVRMAvatarManager(scene);
const expressionController = createExpressionController();

// UI Elements
const hud = document.getElementById('hud');
const modelBadge = document.getElementById('model-badge');
const stateDot = document.getElementById('state-dot');
const stateLabel = document.getElementById('state-label');
const platformLabel = document.getElementById('platform-label');
const chibiBtn = document.getElementById('chibi-btn');
const roamBtn = document.getElementById('roam-btn');
const colliderBtn = document.getElementById('collider-btn');
const vrmFileInput = document.getElementById('vrm-file-input');
const dropOverlay = document.getElementById('drop-overlay');
const xrBtn = document.getElementById('xr-btn');
const walkBtn = document.getElementById('walk-btn');
const sitBtn = document.getElementById('sit-btn');
const poseBtns = Array.from(document.querySelectorAll('.pose-btn'));
const faceBtns = Array.from(document.querySelectorAll('.face-btn'));

function syncFaceButtons() {
  const activeFace = expressionController.getPreset();
  for (const btn of faceBtns) {
    btn.classList.toggle('active', btn.dataset.face === activeFace);
  }
}

function updateStudioStatus(state, poseId = null) {
  stateDot.className = 'dot';

  const POSE_LABELS = {
    cg_lean: 'CG 1 · SHY SUNSET LEAN-IN',
    cg_eartuck: 'CG 2 · EAR-TUCK BLUSH',
    cg_flustered: 'CG 3 · FLUSTERED PROTEST (えー)',
    cg_donut: 'CG 4 · MUNCHING DONUT 🍩',
    cg_heart: 'CG 6 · TWO-HAND HEART 💖',
    wave: 'EMOTE · WAVING HELLO 👋',
    peace: 'EMOTE · PEACE SIGN ✌️',
    blush: 'EMOTE · SHY BLUSH',
  };

  const STATE_LABELS = {
    [AVATAR_STATE.IDLE]: 'IDLE · COOL GAZE (じと目)',
    [AVATAR_STATE.WALK]: 'WALKING ON SURFACE',
    [AVATAR_STATE.SIT]: 'SITTING COMFY',
    [AVATAR_STATE.STAND_UP]: 'STANDING UP',
    [AVATAR_STATE.PETTED]: poseId === 'cg_heart' ? 'LOVING HEADPATS · HEART 💖' : 'BEING PETTED ♥',
    [AVATAR_STATE.POKED]: 'POKED! FLUSTERED (>︿<)',
    [AVATAR_STATE.DRAGGED]: 'COLLAR LIFTED · DROP ON SURFACE',
    [AVATAR_STATE.POSE]: POSE_LABELS[poseId] || 'CG SHOWCASE POSE',
  };

  stateLabel.textContent = STATE_LABELS[state] || state;

  if (state === AVATAR_STATE.PETTED || poseId === 'cg_heart' || poseId === 'cg_donut') {
    stateDot.classList.add('love');
  } else if (state === AVATAR_STATE.DRAGGED || state === AVATAR_STATE.POKED) {
    stateDot.classList.add('drag');
  }

  for (const btn of poseBtns) {
    btn.classList.toggle('active', state === AVATAR_STATE.POSE && btn.dataset.pose === poseId);
  }
  sitBtn.classList.toggle('active', state === AVATAR_STATE.SIT);
  syncFaceButtons();
}

const animController = createAnimationController({
  avatarManager,
  expressionController,
  onStateChange: updateStudioStatus,
});

const touchController = createTouchController({
  canvas,
  camera,
  controls,
  avatarManager,
  animController,
  deskPlatforms,
  onPlatformChanged: (plat) => {
    platformLabel.textContent = plat.name;
  },
});

// ============================================================================
// BOOT KEI VRM 1.0 + 13 MOTION-CAPTURED .VRMA CLIPS + 4 CG SPLINE POSES
// ============================================================================
async function bootAvatar(primaryUrl = '/models/kei_v1.0.vrm') {
  try {
    stateLabel.textContent = 'LOADING KEI VRM 1.0 & VRMA...';
    const { vrm, loadedUrl } = await avatarManager.loadVRMWithFallback(primaryUrl, '/models/avatar.vrm');

    const isKei = loadedUrl.includes('kei') || primaryUrl.startsWith('blob:');
    modelBadge.textContent = isKei ? 'kei_v1.0.vrm · 41 Shape Keys' : 'Fallback VRM 1.0';

    if (!animController.getCurrentPlatform()) {
      animController.setPlatform(deskPlatforms.spawnPlatform, true);
      avatarManager.resetSpringBones();
      platformLabel.textContent = deskPlatforms.spawnPlatform.name;
    }

    expressionController.bindVRM(vrm);
    await animController.bindVRM(vrm);
    if (vrm.lookAt) {
      vrm.lookAt.target = camera;
      vrm.lookAt.autoUpdate = true;
    }
    syncFaceButtons();
  } catch (err) {
    console.error('Failed to load VRM:', err);
    stateLabel.textContent = 'VRM LOAD ERROR';
  }
}

bootAvatar();

// ============================================================================
// STUDIO DOCK & TOP CONTROLS
// ============================================================================
let collidersVisible = false;

function toggleColliders() {
  collidersVisible = !collidersVisible;
  avatarManager.setColliderDebug(collidersVisible);
  deskPlatforms.setDebugVisible(collidersVisible);
  colliderBtn.classList.toggle('active', collidersVisible);
  colliderBtn.textContent = `🎯 Colliders: ${collidersVisible ? 'ON' : 'OFF'}`;
}

function resetCamera() {
  const anchorPos = avatarManager.anchor.position;
  controls.target.set(anchorPos.x, anchorPos.y + 0.21, anchorPos.z);
  camera.position.set(anchorPos.x, anchorPos.y + 0.31, anchorPos.z + 0.60);
  controls.update();
}

chibiBtn.addEventListener('click', () => {
  const next = !avatarManager.isChibiMode();
  avatarManager.setChibiMode(next);
  chibiBtn.classList.toggle('active', next);
  chibiBtn.textContent = `✨ Cafe Chibi: ${next ? 'ON' : 'OFF'}`;
});

roamBtn.addEventListener('click', () => {
  const next = !animController.isAutoRoam();
  animController.setAutoRoam(next);
  roamBtn.classList.toggle('active', next);
  roamBtn.textContent = `🧭 Auto-Roam: ${next ? 'ON' : 'OFF'}`;
});

colliderBtn.addEventListener('click', toggleColliders);

walkBtn.addEventListener('click', () => {
  animController.startRoamToRandomPoint();
});

sitBtn.addEventListener('click', () => {
  animController.toggleSit();
});

for (const btn of poseBtns) {
  btn.addEventListener('click', () => {
    animController.playShowcasePose(btn.dataset.pose);
  });
}

for (const btn of faceBtns) {
  btn.addEventListener('click', () => {
    expressionController.setPreset(btn.dataset.face);
    syncFaceButtons();
  });
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyC') toggleColliders();
  if (e.code === 'KeyR') resetCamera();
});

// Hot-swap any custom .vrm via file picker OR drag-and-drop!
vrmFileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const blobUrl = URL.createObjectURL(file);
  bootAvatar(blobUrl);
});

window.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropOverlay.classList.remove('hidden');
});
window.addEventListener('dragleave', (e) => {
  if (e.relatedTarget === null) dropOverlay.classList.add('hidden');
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dropOverlay.classList.add('hidden');
  const file = e.dataTransfer?.files?.[0];
  if (file && (file.name.endsWith('.vrm') || file.name.endsWith('.glb'))) {
    const blobUrl = URL.createObjectURL(file);
    bootAvatar(blobUrl);
  }
});

// ============================================================================
// WEBXR AR PASSTHROUGH HOOK (PICO Space Pro Ready)
// ============================================================================
async function initWebXR() {
  if (!('xr' in navigator)) return;
  let arOk = false;
  let vrOk = false;
  try {
    arOk = await navigator.xr.isSessionSupported('immersive-ar');
  } catch {
    arOk = false;
  }
  try {
    vrOk = await navigator.xr.isSessionSupported('immersive-vr');
  } catch {
    vrOk = false;
  }
  if (!arOk && !vrOk) return;

  const mode = arOk ? 'immersive-ar' : 'immersive-vr';
  xrBtn.disabled = false;
  xrBtn.classList.add('active');
  xrBtn.textContent = arOk ? '🥽 Enter PICO AR' : '🥽 Enter VR';

  let session = null;
  xrBtn.addEventListener('click', async () => {
    if (session) {
      await session.end();
      return;
    }
    session = await navigator.xr.requestSession(mode, {
      optionalFeatures: ['local-floor', 'hand-tracking', 'passthrough', 'plane-detection', 'hit-test'],
    });
    if (arOk) {
      deskPlatforms.setRoomBackdropVisible(false);
      renderer.setClearColor(0x000000, 0);
    }
    hud.style.display = 'none';

    session.addEventListener('end', () => {
      session = null;
      deskPlatforms.setRoomBackdropVisible(true);
      renderer.setClearColor(0x101726, 1);
      hud.style.display = '';
    });

    await renderer.xr.setSession(session);
  });
}

initWebXR();

// ============================================================================
// MAIN 60–90 FPS RENDER LOOP (STRICT 3-STAGE VRM 1.0 ORDER!)
// ============================================================================
let lastMs = performance.now();
let isInXR = false;
renderer.xr.addEventListener('sessionstart', () => {
  isInXR = true;
});
renderer.xr.addEventListener('sessionend', () => {
  isInXR = false;
});

renderer.setAnimationLoop((nowMs) => {
  const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
  lastMs = nowMs;
  const elapsedSec = nowMs / 1000;

  // STAGE 1: Advance THREE.AnimationMixer (13 .vrma clips + 4 CG spline clips), walking & collar-drag pendulum
  const animState = animController.update(elapsedSec, dt, camera.position);

  // STAGE 2: Step VRM 1.0 (`vrm.update(dt)` -> normalized-to-raw bones + 11 SpringBone hair chains + zero-sink foot lock + props)
  avatarManager.update(elapsedSec, dt, animState);

  // STAGE 3: Apply Kei's 41 Japanese facial morph targets & eye-bone gaze AFTER `vrm.update(dt)`!
  expressionController.update(elapsedSec, dt, avatarManager.getVRM(), camera.position);

  // Update surface drop & click-to-walk destination rings
  touchController.update(elapsedSec, animState);

  if (!isInXR && controls.enabled) {
    controls.update();
  }

  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
