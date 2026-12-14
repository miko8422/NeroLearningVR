import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { createDeskPlatforms } from './scene/deskPlatforms.js';
import { createVRMAvatarManager } from './avatar/vrmAvatar.js';
import { createExpressionController } from './avatar/expressionController.js';
import { createAnimationController, AVATAR_STATE } from './avatar/animationController.js';
import { createTouchController } from './interaction/touchController.js';
import { createSpeechEngine } from './speech/speechEngine.js';
import { createCoSpeechDirector, CO_SPEECH_GESTURE_BANK } from './speech/coSpeechDirector.js';
import { createXRSpatialController } from './xr/xrSpatialController.js';

/**
 * ============================================================================
 * TENDŌ KEI — VRM 1.0 AVATAR, VISEME SPEECH & 36-CLIP CO-SPEECH GESTURE STUDIO
 * ============================================================================
 * Exposes `window.keiSpeech` for direct plug-in of custom TTS backends:
 *   - `window.keiSpeech.speakAudioUrl(url, { text, emotion })`
 *   - `window.keiSpeech.speakAudioBuffer(arrayBuffer, { text, emotion })`
 *   - `window.keiSpeech.pushPCMChunk(pcm16OrFloat32, sampleRate, { text, emotion })`
 *   - `window.keiSpeech.connectMediaStream(webrtcStream)`
 *   - `window.keiSpeech.speakText(text, { emotion })`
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
// CORE SUBSYSTEMS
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
const picoArHeroBtn = document.getElementById('pico-ar-hero-btn');
const walkBtn = document.getElementById('walk-btn');
const sitBtn = document.getElementById('sit-btn');
const poseBtns = Array.from(document.querySelectorAll('.pose-btn'));
const faceBtns = Array.from(document.querySelectorAll('.face-btn'));

// Speech & Co-Speech Workbench DOM Elements
const bankCountPill = document.getElementById('bank-count-pill');
const gestureLabel = document.getElementById('gesture-label');
const speechForm = document.getElementById('speech-form');
const speechInput = document.getElementById('speech-input');
const speechStopBtn = document.getElementById('speech-stop-btn');
const ttsAudioInput = document.getElementById('tts-audio-input');
const micPuppetBtn = document.getElementById('mic-puppet-btn');
const gestureSelect = document.getElementById('gesture-select');
const scriptBtns = Array.from(document.querySelectorAll('.script-btn[data-script]'));
const visemeBars = {
  aa: document.getElementById('v-aa'),
  ih: document.getElementById('v-ih'),
  ou: document.getElementById('v-ou'),
  ee: document.getElementById('v-ee'),
  oh: document.getElementById('v-oh'),
  rms: document.getElementById('v-rms'),
};

let lastSyncedFace = null;
function syncFaceButtons() {
  const activeFace = expressionController.getPreset();
  lastSyncedFace = activeFace;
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

// ============================================================================
// SPEECH ENGINE + 36-CLIP CO-SPEECH GESTURE DIRECTOR
// ============================================================================
const coSpeechDirector = createCoSpeechDirector({
  onTriggerGesture: (payload) => {
    animController.playCoSpeechOverlay(payload);
    syncFaceButtons();
  },
  onGestureLabelChange: (label) => {
    gestureLabel.textContent = label || 'Idle · Ready';
  },
  onSpeechComplete: () => {
    expressionController.returnToBase();
    syncFaceButtons();
  },
});

const speechEngine = createSpeechEngine({
  onSpeechStart: (meta) => {
    stateLabel.textContent = 'SPEAKING · CO-SPEECH ACTIVE';
    stateDot.className = 'dot love';
    // Always default to Warm Smile (`cg_sunset_smile`) while speaking!
    expressionController.setSpeakingMode(true);
    syncFaceButtons();
    coSpeechDirector.notifySpeechStart(meta);
  },
  onSpeechEnd: () => {
    coSpeechDirector.notifySpeechEnd();
    animController.clearCoSpeechOverlay(0.42);
    expressionController.setSpeakingMode(false);
    syncFaceButtons();
    micPuppetBtn.classList.toggle('active', speechEngine.isMicActive());
    updateStudioStatus(animController.getState(), animController.getActivePose());
  },
});

// Populate 40-Clip Co-Speech Inspector Dropdown grouped by linguistic category
bankCountPill.textContent = `${CO_SPEECH_GESTURE_BANK.length} Gestures`;
const CATEGORY_TITLES = {
  head_prosody: 'Head, Gaze & Stance (13 Isolated Mocap)',
  beat: 'Prosodic Hand Beats (4 Palm-Supinated)',
  discourse: 'Discourse & Phrasing Flow (4 Clips)',
  deictic_iconic: 'Deictic, Counting & Framing (8 Clips)',
  epistemic: 'Thinking & Epistemic Shrugs (5 Clips)',
  affective: 'Affective & Persona Emblems (6 Clips)',
};
for (const [catKey, catTitle] of Object.entries(CATEGORY_TITLES)) {
  const optGroup = document.createElement('optgroup');
  optGroup.label = catTitle;
  for (const g of CO_SPEECH_GESTURE_BANK.filter((x) => x.category === catKey)) {
    const opt = document.createElement('option');
    opt.value = g.id;
    opt.textContent = `${g.label} (${g.id}) [${g.source}]`;
    optGroup.appendChild(opt);
  }
  gestureSelect.appendChild(optGroup);
}

gestureSelect.addEventListener('change', () => {
  const id = gestureSelect.value;
  if (!id) return;
  coSpeechDirector.fireGesture(id, 'manual_preview', 0.6);
  gestureSelect.value = '';
});

const DEMO_SCRIPTS = {
  explain:
    "Hello! Let me think about how our co-speech pipeline works. First, look at this upper-body gesture layer, because prosody modulates every beat while my feet stay grounded. Maybe we won't even need an end-to-end neural network yet?",
  japanese:
    'こんにちは、ミレニアムのケイです！もちろん音声モデルの接続は任せてください。えっと…たぶん大丈夫だと思いますけど、あまりジロジロ見られると少し恥ずかしいですね。',
  tsundere:
    'No, that parameter setting is completely wrong! Honestly... phew, fine, I am Kei after all, so leave it to me and watch closely!',
};

for (const btn of scriptBtns) {
  btn.addEventListener('click', () => {
    const text = DEMO_SCRIPTS[btn.dataset.script];
    if (text) {
      speechInput.value = text;
      speechEngine.speakTextDemo(text);
    }
  });
}

speechForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = speechInput.value.trim();
  if (!val) return;
  speechEngine.speakTextDemo(val);
});

speechStopBtn.addEventListener('click', () => {
  speechEngine.stopAll();
  coSpeechDirector.notifySpeechEnd();
  animController.clearCoSpeechOverlay(0.3);
  expressionController.setSpeakingMode(false);
  syncFaceButtons();
  micPuppetBtn.classList.remove('active');
  updateStudioStatus(animController.getState(), animController.getActivePose());
});

ttsAudioInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const arrayBuf = await file.arrayBuffer();
  await speechEngine.speakAudioBuffer(arrayBuf, { text: speechInput.value.trim() });
  ttsAudioInput.value = '';
});

micPuppetBtn.addEventListener('click', async () => {
  if (speechEngine.isMicActive()) {
    speechEngine.stopMicInput();
    micPuppetBtn.classList.remove('active');
  } else {
    try {
      await speechEngine.startMicInput();
      micPuppetBtn.classList.add('active');
    } catch (err) {
      console.warn('Microphone access declined or unavailable:', err);
    }
  }
});

// Expose clean global `window.keiSpeech` API for plugging in external TTS / GPT-Live streams!
window.keiSpeech = {
  speakAudioUrl: (url, opts) => speechEngine.speakAudioUrl(url, opts),
  speakAudioBuffer: (buf, opts) => speechEngine.speakAudioBuffer(buf, opts),
  pushPCMChunk: (pcm, sr, opts) => speechEngine.pushPCMChunk(pcm, sr, opts),
  connectMediaStream: (stream, opts) => speechEngine.connectMediaStream(stream, opts),
  speakText: (text, opts) => speechEngine.speakTextDemo(text, opts),
  triggerGesture: (id, alpha = 0.68) => coSpeechDirector.fireGesture(id, 'api', alpha),
  triggerFace: (faceKey, holdSec = 2.5) => expressionController.setTemporaryPreset(faceKey, holdSec),
  stop: () => speechStopBtn.click(),
  getGestureBank: () => CO_SPEECH_GESTURE_BANK,
};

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

const xrSpatialController = createXRSpatialController({
  renderer,
  scene,
  avatarManager,
  animController,
  expressionController,
  deskPlatforms,
  speechEngine,
  demoScripts: DEMO_SCRIPTS,
  onPlatformChanged: (plat) => {
    platformLabel.textContent = plat.name;
  },
});

// ============================================================================
// BOOT KEI VRM 1.0 + 43 MOTION-CAPTURED .VRMA CLIPS + 36 CO-SPEECH OVERLAYS
// ============================================================================
async function bootAvatar(primaryUrl = '/models/kei_v1.0.vrm') {
  try {
    stateLabel.textContent = 'LOADING KEI VRM & 36 GESTURES...';
    const { vrm, loadedUrl } = await avatarManager.loadVRMWithFallback(primaryUrl, '/models/avatar.vrm');

    const isKei = loadedUrl.includes('kei') || primaryUrl.startsWith('blob:');
    modelBadge.textContent = isKei ? 'kei_v1.0.vrm · 40 Co-Speech Clips' : 'Fallback VRM 1.0';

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
    if (speechEngine.isSpeaking()) {
      // While speaking, clicking a KEI FACES button triggers it temporarily, then returns to Warm Smile!
      expressionController.setTemporaryPreset(btn.dataset.face, 2.8);
    } else {
      expressionController.setPreset(btn.dataset.face, true);
    }
    syncFaceButtons();
  });
}

window.addEventListener('keydown', (e) => {
  if (document.activeElement === speechInput) return;
  if (e.code === 'KeyC') toggleColliders();
  if (e.code === 'KeyR') resetCamera();
});

// Hot-swap .vrm OR drop .wav/.mp3 TTS audio files directly onto the window!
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
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dropOverlay.classList.add('hidden');
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.vrm') || lower.endsWith('.glb')) {
    bootAvatar(URL.createObjectURL(file));
  } else if (file.type.startsWith('audio/') || /\.(wav|mp3|ogg|m4a|flac)$/.test(lower)) {
    const buf = await file.arrayBuffer();
    await speechEngine.speakAudioBuffer(buf, { text: speechInput.value.trim() });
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
  xrBtn.textContent = arOk ? '🥽 Enter PICO AR (Place in Room)' : '🥽 Enter VR';

  if (picoArHeroBtn) {
    picoArHeroBtn.classList.remove('hidden');
    picoArHeroBtn.textContent = arOk
      ? '🥽 PINCH HERE TO PLACE KEI IN PICO AR ROOM'
      : '🥽 PINCH HERE TO ENTER XR';
  }

  let session = null;
  async function launchOrExitXR() {
    if (session) {
      await session.end();
      return;
    }
    session = await navigator.xr.requestSession(mode, {
      optionalFeatures: [
        'local-floor',
        'bounded-floor',
        'hand-tracking',
        'passthrough',
        'plane-detection',
        'mesh-detection',
        'hit-test',
      ],
    });
    if (arOk) {
      deskPlatforms.setARMode(true, false);
      renderer.setClearColor(0x000000, 0);
    } else {
      deskPlatforms.setARMode(true, true);
    }
    hud.style.display = 'none';

    session.addEventListener('end', () => {
      session = null;
      xrSpatialController.detachSession(camera);
      deskPlatforms.setARMode(false);
      renderer.setClearColor(0x101726, 1);
      hud.style.display = '';
    });

    await renderer.xr.setSession(session);
    await xrSpatialController.attachSession(session);
  }

  xrBtn.addEventListener('click', launchOrExitXR);
  if (picoArHeroBtn) {
    picoArHeroBtn.addEventListener('click', launchOrExitXR);
  }
}

initWebXR();

// ============================================================================
// MAIN 60–90 FPS RENDER LOOP (4-STAGE VRM + SPEECH + CO-SPEECH PIPELINE!)
// ============================================================================
let lastMs = performance.now();
let isInXR = false;
renderer.xr.addEventListener('sessionstart', () => {
  isInXR = true;
});
renderer.xr.addEventListener('sessionend', () => {
  isInXR = false;
});

renderer.setAnimationLoop((nowMs, xrFrame) => {
  const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
  lastMs = nowMs;
  const elapsedSec = nowMs / 1000;

  if (isInXR) {
    xrSpatialController.update(elapsedSec, dt, xrFrame);
  }
  const activeViewerPos = isInXR ? xrSpatialController.getEyeTargetPosition() : camera.position;

  // STAGE 0: Update Acoustic/Phoneme Visemes (`あ/い/う/え/お`) + Live Prosody & Co-Speech Director
  const { visemes, prosody } = speechEngine.update(dt);
  coSpeechDirector.update(dt, prosody);

  // Update real-time UI Viseme & Prosody telemetry bars (desktop HUD)
  if (!isInXR) {
    visemeBars.aa.style.height = `${Math.max(2, Math.round(visemes['あ'] * 100))}%`;
    visemeBars.ih.style.height = `${Math.max(2, Math.round(visemes['い'] * 100))}%`;
    visemeBars.ou.style.height = `${Math.max(2, Math.round(visemes['う'] * 100))}%`;
    visemeBars.ee.style.height = `${Math.max(2, Math.round(visemes['え'] * 100))}%`;
    visemeBars.oh.style.height = `${Math.max(2, Math.round(visemes['お'] * 100))}%`;
    visemeBars.rms.style.height = `${Math.max(2, Math.round(prosody.rms * 100))}%`;
  }

  // STAGE 1: Advance THREE.AnimationMixer (Base Layer + 40-Clip Upper-Body Co-Speech Layer)
  const animState = animController.update(elapsedSec, dt, activeViewerPos);

  // STAGE 2: Step VRM 1.0 (`vrm.update(dt)` -> normalized-to-raw bones + 22 SpringBone chains + zero-sink foot lock + props)
  avatarManager.update(elapsedSec, dt, animState);

  // STAGE 3: Apply Kei's 41 Japanese facial shape keys + real-time Speech Visemes AFTER `vrm.update(dt)`!
  expressionController.update(elapsedSec, dt, avatarManager.getVRM(), activeViewerPos, visemes);
  if (!isInXR && expressionController.getPreset() !== lastSyncedFace) {
    syncFaceButtons();
  }
  if (!isInXR && !prosody.speaking && !animController.getActiveCoSpeechGesture() && gestureLabel.textContent !== 'Idle · Ready') {
    gestureLabel.textContent = 'Idle · Ready';
  }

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
