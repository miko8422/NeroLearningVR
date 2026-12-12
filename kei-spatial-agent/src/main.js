import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { createDeskPlatforms } from './scene/deskPlatforms.js';
import { createVRMAvatarManager } from './avatar/vrmAvatar.js';
import { createAnimationController, AVATAR_STATE } from './avatar/animationController.js';
import { createTouchController } from './interaction/touchController.js';
import { createChatBubble3D } from './ui/chatBubble3D.js';
import { createKeiAgent } from './agent/keiDialogue.js';

/**
 * ============================================================================
 * KEI SPATIAL AGENT — VRM 1.0 WEBXR DESK COMPANION (MILESTONE 1)
 * ============================================================================
 * Core Game Dev Concepts Demonstrated Here:
 *   1. VRM 1.0 Skeletal Rig, Normalized Humanoid Bones, SpringBones & MToon Shading
 *   2. Bone-Attached 3D Hitbox Colliders + Raycasting (Pet, Poke, Collar-Drag!)
 *   3. Multi-Surface Platform Colliders, Downward Drop Raycast & Walkable NavBounds
 *   4. Diegetic World-Space 3D Chat Bubble + A/I/U/E/O Vowel Lip-Sync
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
renderer.toneMappingExposure = 1.05;
renderer.xr.enabled = true;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.05, 50);
camera.position.set(0, 1.18, 0.54);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.02, -0.36);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.25;
controls.maxDistance = 2.4;
controls.minPolarAngle = 0.2;
controls.maxPolarAngle = Math.PI * 0.54;
controls.update();

// ============================================================================
// BUILD MODULAR SUBSYSTEMS
// ============================================================================
const deskPlatforms = createDeskPlatforms();
scene.add(deskPlatforms.group);

const avatarManager = createVRMAvatarManager(scene);
const chatBubble = createChatBubble3D(scene);

// UI DOM References
const hud = document.getElementById('hud');
const stateDot = document.getElementById('state-dot');
const stateLabel = document.getElementById('state-label');
const platformLabel = document.getElementById('platform-label');
const chibiBtn = document.getElementById('chibi-btn');
const colliderBtn = document.getElementById('collider-btn');
const vrmFileInput = document.getElementById('vrm-file-input');
const dropOverlay = document.getElementById('drop-overlay');
const xrBtn = document.getElementById('xr-btn');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const micBtn = document.getElementById('mic-btn');

function updateStateBadge(state) {
  stateDot.className = 'dot';
  const labels = {
    [AVATAR_STATE.IDLE]: 'IDLE · WATCHING YOU',
    [AVATAR_STATE.WALK]: 'ROAMING SURFACE',
    [AVATAR_STATE.SIT]: 'SITTING COMFY',
    [AVATAR_STATE.PETTED]: 'BEING PETTED ♥',
    [AVATAR_STATE.POKED]: 'POKED! (>︿<)',
    [AVATAR_STATE.DRAGGED]: 'COLLAR LIFTED (DROP ON SURFACE)',
    [AVATAR_STATE.LANDING]: 'TOUCHDOWN!',
    [AVATAR_STATE.VRMA_CLIP]: 'PLAYING .VRMA CLIP',
  };
  stateLabel.textContent = labels[state] || state;
  if (state === AVATAR_STATE.PETTED) stateDot.classList.add('love');
  if (state === AVATAR_STATE.DRAGGED || state === AVATAR_STATE.POKED) stateDot.classList.add('drag');
}

const animController = createAnimationController({
  avatarManager,
  onStateChange: updateStateBadge,
});

const keiAgent = createKeiAgent({
  chatBubble,
  animController,
});

const touchController = createTouchController({
  canvas,
  camera,
  controls,
  avatarManager,
  animController,
  deskPlatforms,
  onPetTriggered: () => keiAgent.onPetted(),
  onPokeTriggered: () => keiAgent.onPoked(),
  onDragStart: () => keiAgent.onDragged(),
  onPlatformLanded: (plat) => {
    platformLabel.textContent = plat.name;
    keiAgent.onLanded(plat);
  },
});

// ============================================================================
// LOAD DEFAULT FREE VRM 1.0 AVATAR + OPTIONAL VRMA CLIP
// ============================================================================
async function bootAvatar(vrmUrl = '/models/avatar.vrm', isCustom = false) {
  try {
    stateLabel.textContent = 'LOADING VRM 1.0...';
    await avatarManager.loadVRM(vrmUrl);
    await avatarManager.loadVRMA('/animations/sample.vrma');

    if (!animController.getCurrentPlatform()) {
      animController.setPlatform(deskPlatforms.spawnPlatform, true);
      platformLabel.textContent = deskPlatforms.spawnPlatform.name;
    }
    animController.setState(AVATAR_STATE.IDLE, true);

    keiAgent.speakLine({
      replyText: isCustom
        ? 'Custom VRM 1.0 avatar hot-swapped! Skeleton, SpringBones, and hitboxes bound cleanly.'
        : 'Systems online! Rub my head to pet me, click to poke me, or drag me onto the books or high wall shelf!',
      mood: 'happy',
      badge: '✨ KEI // SYSTEMS READY',
      speakTTS: false,
    });
  } catch (err) {
    console.error('Failed to load VRM:', err);
    stateLabel.textContent = 'VRM LOAD ERROR';
  }
}

bootAvatar();

// ============================================================================
// UI & KEYBOARD CONTROLS (Chibi Mode, Collider Debug, Custom .VRM Hot-Swap!)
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
  camera.position.set(0, 1.18, 0.54);
  controls.target.set(0, 1.02, -0.36);
  controls.update();
}

chibiBtn.addEventListener('click', () => {
  const next = !avatarManager.isChibiMode();
  avatarManager.setChibiMode(next);
  chibiBtn.classList.toggle('active', next);
  chibiBtn.textContent = `✨ Chibi: ${next ? 'ON' : 'OFF'}`;
});

colliderBtn.addEventListener('click', toggleColliders);

window.addEventListener('keydown', (e) => {
  if (document.activeElement === chatInput) return;
  if (e.code === 'KeyC') toggleColliders();
  if (e.code === 'KeyR') resetCamera();
});

// Hot-swap any custom .vrm via file picker OR drag-and-drop!
vrmFileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const blobUrl = URL.createObjectURL(file);
  bootAvatar(blobUrl, true);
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
    bootAvatar(blobUrl, true);
  }
});

// Quick Pose & Prompt Buttons
document.querySelectorAll('.pose-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const act = btn.dataset.action;
    if (act === 'walk') animController.startRoamToRandomPoint();
    if (act === 'sit') animController.setState(AVATAR_STATE.SIT, true);
    if (act === 'vrma') animController.setState(AVATAR_STATE.VRMA_CLIP, true);
  });
});

document.querySelectorAll('.prompt-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const prompt = chip.dataset.prompt;
    if (prompt) keiAgent.askKei(prompt);
  });
});

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = chatInput.value.trim();
  if (!val) return;
  chatInput.value = '';
  keiAgent.askKei(val);
});

micBtn.addEventListener('click', () => {
  keiAgent.startMicListen({
    onListeningChange: (listening) => micBtn.classList.toggle('listening', listening),
    onTranscript: (text) => {
      chatInput.value = text;
    },
  });
});

// ============================================================================
// WEBXR AR PASSTHROUGH HOOK (Ready for PICO Space Pro Milestone 3!)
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
// MAIN 60–90 FPS GAME LOOP
// ============================================================================
let lastMs = performance.now();
let isInXR = false;
renderer.xr.addEventListener('sessionstart', () => { isInXR = true; });
renderer.xr.addEventListener('sessionend', () => { isInXR = false; });

renderer.setAnimationLoop((nowMs) => {
  const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
  lastMs = nowMs;
  const elapsedSec = nowMs / 1000;

  // IMPORTANT ORDER for `@pixiv/three-vrm`:
  // 1) Update normalized humanoid bones & expressions FIRST
  animController.update(elapsedSec, dt, camera.position);

  // 2) Update VRM internals (copies normalized->raw bones, SpringBone hair physics, morph targets & hitboxes!)
  avatarManager.update(
    dt,
    animController.getState() === AVATAR_STATE.PETTED,
    animController.getState() === AVATAR_STATE.DRAGGED
  );

  // 3) Update raycast drop indicator & floating 3D chat bubble
  touchController.update(elapsedSec, dt);
  chatBubble.update(dt, avatarManager.getHeadWorldPosition());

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
