import * as THREE from 'three';
import { createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { buildKeiCGClips, ensureRelaxedFingersOnClip } from './cgClips.js';
import {
  buildMicroCoSpeechClips,
  makeHeadTorsoOnlyClip,
  makeCoatProjectedGestureClip,
} from '../speech/coSpeechGestureClips.js';
import { CO_SPEECH_GESTURE_BANK } from '../speech/coSpeechDirector.js';

/**
 * Fluent Motion-Captured `.vrma` + Kei CG `THREE.AnimationMixer` Controller (`animationController.js`)
 * ----------------------------------------------------------------------------------------------------
 * Replaces stiff procedural sine-wave bone math with genuine `THREE.AnimationMixer` cross-fading across:
 *   - 13 real motion-captured `.vrma` animations (`idle_loop`, `idle_look`, `walk`, `hang`, `sit_down`,
 *     `idle_sit`, `sit_up`, `wave`, `peace`, `blush`, `angry`, `surprised`, `relax`)
 *   - 4 bespoke multi-keyframe Kei CG spline clips (`cg_lean`, `cg_eartuck`, `cg_donut`, `cg_heart`)
 *   - Surface walking (click-to-walk on any platform + toggleable autonomous roaming)
 *   - Velocity-driven collar-drag pendulum physics + shake-to-dizzy (`ぐるぐる`) detection!
 */

export const AVATAR_STATE = {
  IDLE: 'IDLE',
  WALK: 'WALK',
  SIT: 'SIT',
  STAND_UP: 'STAND_UP',
  PETTED: 'PETTED',
  POKED: 'POKED',
  DRAGGED: 'DRAGGED',
  POSE: 'POSE',
};

const VRMA_MANIFEST = {
  // Core Locomotion, Sitting, Dangling & Emotes
  idle_loop: '/animations/idle_loop.vrma',
  idle_look: '/animations/idle_look.vrma',
  walk: '/animations/walk.vrma',
  hang: '/animations/hang.vrma',
  sit_down: '/animations/sit_down.vrma',
  idle_sit: '/animations/idle_sit.vrma',
  sit_up: '/animations/sit_up.vrma',
  wave: '/animations/wave.vrma',
  peace: '/animations/peace.vrma',
  blush: '/animations/blush.vrma',
  angry: '/animations/angry.vrma',
  surprised: '/animations/surprised.vrma',
  relax: '/animations/relax.vrma',
  // Expanded Open-Source Motion-Captured Co-Speech Gesture Bank (28 conversational .vrma clips!)
  thinking: '/animations/thinking.vrma',
  clapping: '/animations/clapping.vrma',
  goodbye: '/animations/goodbye.vrma',
  lookaround: '/animations/lookaround.vrma',
  sad: '/animations/sad.vrma',
  sleepy: '/animations/sleepy.vrma',
  jump: '/animations/jump.vrma',
  talk_casual: '/animations/talk_casual.vrma',
  talk_explain: '/animations/talk_explain.vrma',
  nod_ack: '/animations/nod_ack.vrma',
  nod_yes: '/animations/nod_yes.vrma',
  nod_emphatic: '/animations/nod_emphatic.vrma',
  nod_attentive: '/animations/nod_attentive.vrma',
  nod_cool: '/animations/nod_cool.vrma',
  shake_no: '/animations/shake_no.vrma',
  shake_thoughtful: '/animations/shake_thoughtful.vrma',
  shake_tsundere: '/animations/shake_tsundere.vrma',
  look_away: '/animations/look_away.vrma',
  sigh_relieved: '/animations/sigh_relieved.vrma',
  gesture_dismiss: '/animations/gesture_dismiss.vrma',
  gesture_happy: '/animations/gesture_happy.vrma',
  gesture_emphasis: '/animations/gesture_emphasis.vrma',
  gesture_confident: '/animations/gesture_confident.vrma',
  weight_shift: '/animations/weight_shift.vrma',
  gesture_shrug: '/animations/gesture_shrug.vrma',
  gesture_point: '/animations/gesture_point.vrma',
  gesture_invite: '/animations/gesture_invite.vrma',
  gesture_greet: '/animations/gesture_greet.vrma',
  sit_talk: '/animations/sit_talk.vrma',
  sit_disapprove: '/animations/sit_disapprove.vrma',
};

/**
 * Centers any horizontal XZ root drift on `hips.position` so mocap clips never walk
 * the mesh away from `anchor.position` / hitboxes, while preserving natural vertical bounce!
 */
function sanitizeRootDrift(clip, vrm, lockHorizontal = false) {
  // Remove VRMA lookAt proxy tracks so native `vrm.lookAt.target = camera` tracks the viewer smoothly!
  clip.tracks = clip.tracks.filter((t) => !t.name.startsWith('lookAtQuaternionProxy.'));

  const hipsNode = vrm.humanoid?.getNormalizedBoneNode('hips');
  if (!hipsNode) return clip;
  const targetTrackName = `${hipsNode.name}.position`;

  for (const track of clip.tracks) {
    if (track.name === targetTrackName && track.values.length >= 3) {
      const x0 = track.values[0];
      const z0 = track.values[2];
      for (let i = 0; i < track.values.length; i += 3) {
        if (lockHorizontal) {
          track.values[i] = 0;
          track.values[i + 2] = 0;
        } else {
          const dx = Math.max(-0.045, Math.min(0.045, track.values[i] - x0));
          const dz = Math.max(-0.045, Math.min(0.045, track.values[i + 2] - z0));
          track.values[i] = dx;
          track.values[i + 2] = dz;
        }
      }
    }
  }
  return clip;
}

export function createAnimationController({ avatarManager, expressionController, onStateChange }) {
  let mixer = null;
  let actions = {};
  let overlayActions = {};
  let activeAction = null;
  let activeClipName = null;
  let activeOverlayAction = null;
  let activeOverlayId = null;
  let overlayFadeTimer = 0;
  let overlayFadingOut = false;

  const rawVrmaCache = {};
  let vrmaLoaded = false;

  let state = AVATAR_STATE.IDLE;
  let stateTime = 0;
  let activePoseId = null;
  let isSitting = false;
  let sitSubPhase = 'none'; // 'down' | 'loop' | 'up' | 'none'

  // Navigation & autonomous roaming
  let currentPlatform = null;
  let autoRoamEnabled = false; // Default OFF so user can inspect poses calmly; 1-click toggle ON!
  let idleRoamTimer = 6.5;
  let idleLookTimer = 11.0;
  const walkTarget = new THREE.Vector3();
  let hasWalkGoal = false;
  let targetFacingYaw = 0;
  let currentFacingYaw = 0;

  // Interaction counters & collar-drag pendulum physics
  let petStreak = 0;
  let petHoldTimer = 0;
  let pokeToggle = 0;

  let pendulumRoll = 0;
  let pendulumPitch = 0;
  let pendulumRollVel = 0;
  let pendulumPitchVel = 0;
  let shakeEnergy = 0;
  const prevAnchorPos = new THREE.Vector3();
  let hasPrevPos = false;

  const lookVec = new THREE.Vector3();

  function notifyState(customLabel = null) {
    if (onStateChange) onStateChange(state, customLabel || activePoseId);
  }

  async function preloadVRMAs() {
    if (vrmaLoaded) return;
    const entries = Object.entries(VRMA_MANIFEST);
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const vrma = await avatarManager.loadVRMAAnimation(url);
          if (vrma) rawVrmaCache[key] = vrma;
        } catch (err) {
          console.warn(`Optional VRMA clip failed to load (${url}):`, err);
        }
      })
    );
    vrmaLoaded = true;
  }

  async function bindVRM(vrm) {
    await preloadVRMAs();

    if (mixer) {
      mixer.stopAllAction();
    }
    mixer = new THREE.AnimationMixer(vrm.scene);
    actions = {};
    overlayActions = {};
    activeAction = null;
    activeClipName = null;
    activeOverlayAction = null;
    activeOverlayId = null;
    overlayFadeTimer = 0;
    overlayFadingOut = false;

    // 1. Build clips from the 43 real `.vrma` motion-captured files
    const fullClips = {};
    for (const [key, vrma] of Object.entries(rawVrmaCache)) {
      const clip = createVRMAnimationClip(vrma, vrm);
      clip.name = key;
      sanitizeRootDrift(clip, vrm, key === 'walk');
      ensureRelaxedFingersOnClip(clip, vrm, key === 'hang' ? 1.05 : 0.85);
      fullClips[key] = clip;
      actions[key] = mixer.clipAction(clip);
    }

    // 2. Build Kei's bespoke `kei_standby` + 4 iconic CG multi-keyframe spline clips
    const cgClips = buildKeiCGClips(vrm);
    for (const [key, clip] of Object.entries(cgClips)) {
      actions[key] = mixer.clipAction(clip);
    }

    // 3. Build the 40 Zero-Collision Co-Speech Gesture Overlay Actions:
    //    - 13 `vrma-head` clips (channel-isolated to spine/chest/neck/head -> zero arm projection bugs!)
    //    - 7  `vrma-proj` clips (coat-projected active hand mocap + stripped passive arms!)
    //    - 20 `kei-micro` clips (multi-phase, palm-supinated subtle conversational sub-clips!)
    for (const entry of CO_SPEECH_GESTURE_BANK) {
      if (entry.source === 'vrma-head' && fullClips[entry.id]) {
        const htClip = makeHeadTorsoOnlyClip(fullClips[entry.id], vrm, `cospeech_${entry.id}`);
        overlayActions[entry.id] = mixer.clipAction(htClip);
      } else if (entry.source === 'vrma-proj' && fullClips[entry.id]) {
        const projClip = makeCoatProjectedGestureClip(fullClips[entry.id], vrm, {
          newName: `cospeech_${entry.id}`,
          activeArms: entry.arms || 'both',
          fingerStyle: entry.fingers || 'open',
        });
        overlayActions[entry.id] = mixer.clipAction(projClip);
      }
    }
    const microClips = buildMicroCoSpeechClips(vrm);
    for (const [key, clip] of Object.entries(microClips)) {
      overlayActions[key] = mixer.clipAction(clip);
    }

    isSitting = false;
    sitSubPhase = 'none';
    activePoseId = null;
    state = AVATAR_STATE.IDLE;
    stateTime = 0;
    expressionController.setPreset('cool_default');
    fadeToClip(actions.kei_standby ? 'kei_standby' : 'idle_loop', 0.15, false);
    notifyState();
  }

  function fadeToClip(clipName, duration = 0.28, loopOnce = false, timeScale = 1.0) {
    if (!mixer || !actions[clipName]) return null;
    const nextAction = actions[clipName];

    if (activeAction === nextAction && !loopOnce) {
      nextAction.setEffectiveTimeScale(timeScale);
      return nextAction;
    }

    nextAction.enabled = true;
    nextAction.reset();
    nextAction.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, loopOnce ? 1 : Infinity);
    nextAction.clampWhenFinished = loopOnce;
    nextAction.setEffectiveTimeScale(timeScale);
    nextAction.setEffectiveWeight(1.0);

    if (activeAction && activeAction !== nextAction) {
      activeAction.crossFadeTo(nextAction, duration, false);
    } else {
      nextAction.fadeIn(duration);
    }
    nextAction.play();

    activeAction = nextAction;
    activeClipName = clipName;
    return nextAction;
  }

  function setPlatform(plat, snapToCenter = false) {
    currentPlatform = plat;
    if (snapToCenter && plat) {
      const cx = (plat.navBounds.minX + plat.navBounds.maxX) * 0.5;
      const cz = (plat.navBounds.minZ + plat.navBounds.maxZ) * 0.5;
      avatarManager.anchor.position.set(cx, plat.surfaceY, cz);
    }
  }

  function enterIdle() {
    state = AVATAR_STATE.IDLE;
    stateTime = 0;
    activePoseId = null;
    isSitting = false;
    sitSubPhase = 'none';
    hasWalkGoal = false;
    idleRoamTimer = 5.5 + Math.random() * 4.0;
    idleLookTimer = 10.0 + Math.random() * 5.0;
    expressionController.returnToBase();
    fadeToClip(actions.kei_standby ? 'kei_standby' : 'idle_loop', 0.32, false, 1.0);
    notifyState();
  }

  function walkToPoint(targetPoint, targetPlatform = null) {
    if (targetPlatform) {
      currentPlatform = targetPlatform;
    }
    if (!currentPlatform) return;

    const b = currentPlatform.navBounds;
    const margin = 0.025;
    const clampedX = Math.max(b.minX + margin, Math.min(b.maxX - margin, targetPoint.x));
    const clampedZ = Math.max(b.minZ + margin, Math.min(b.maxZ - margin, targetPoint.z));

    // If clicked on a different surface elevation, place cleanly onto that surface if adjacent,
    // or walk directly across the connected desk/mat plane!
    walkTarget.set(clampedX, currentPlatform.surfaceY, clampedZ);
    hasWalkGoal = true;
    isSitting = false;
    sitSubPhase = 'none';
    activePoseId = null;

    state = AVATAR_STATE.WALK;
    stateTime = 0;
    expressionController.setPreset('cool_default');
    fadeToClip('walk', 0.24, false, 1.15);
    notifyState();
  }

  function startRoamToRandomPoint() {
    if (!currentPlatform) return;
    const b = currentPlatform.navBounds;
    const spanX = b.maxX - b.minX;
    const spanZ = b.maxZ - b.minZ;
    if (spanX < 0.08 && spanZ < 0.08) return;

    const margin = 0.035;
    const pt = new THREE.Vector3(
      b.minX + margin + Math.random() * Math.max(0.02, spanX - margin * 2),
      currentPlatform.surfaceY,
      b.minZ + margin + Math.random() * Math.max(0.02, spanZ - margin * 2)
    );
    walkToPoint(pt, currentPlatform);
  }

  function toggleSit() {
    if (state === AVATAR_STATE.SIT || isSitting) {
      // Stand back up gracefully using `sit_up.vrma`!
      state = AVATAR_STATE.STAND_UP;
      stateTime = 0;
      sitSubPhase = 'up';
      activePoseId = null;
      expressionController.setPreset('cool_default');
      fadeToClip('sit_up', 0.28, true, 1.45);
      notifyState();
      return false;
    }

    state = AVATAR_STATE.SIT;
    stateTime = 0;
    isSitting = true;
    sitSubPhase = 'down';
    activePoseId = null;
    hasWalkGoal = false;
    expressionController.setPreset('cg_sunset_smile');
    fadeToClip('sit_down', 0.30, true, 1.1);
    notifyState();
    return true;
  }

  function triggerPet() {
    if (state === AVATAR_STATE.DRAGGED) return;
    petStreak += 1;
    petHoldTimer = 2.4;
    isSitting = false;
    sitSubPhase = 'none';
    hasWalkGoal = false;

    if (state !== AVATAR_STATE.PETTED) {
      state = AVATAR_STATE.PETTED;
      stateTime = 0;
    }

    // Continuous loving headpats unlock her shy Two-Hand Heart CG 6 reaction!
    if (petStreak >= 3) {
      activePoseId = 'cg_heart';
      expressionController.setPreset('cg_hand_heart');
      fadeToClip('cg_heart', 0.32, false, 1.0);
    } else {
      activePoseId = 'pet_relax';
      expressionController.setPreset('petted_bliss');
      fadeToClip('relax', 0.28, false, 1.0);
    }
    notifyState();
  }

  function triggerPoke() {
    if (state === AVATAR_STATE.DRAGGED) return;
    isSitting = false;
    sitSubPhase = 'none';
    hasWalkGoal = false;
    petStreak = 0;
    activePoseId = 'cg_flustered';

    state = AVATAR_STATE.POKED;
    stateTime = 0;
    expressionController.setPreset('cg_flustered');
    const clipKey = pokeToggle % 2 === 0 ? 'angry' : 'surprised';
    pokeToggle += 1;
    fadeToClip(clipKey, 0.20, true, 1.25);
    notifyState();
  }

  function startDrag() {
    isSitting = false;
    sitSubPhase = 'none';
    hasWalkGoal = false;
    petStreak = 0;
    activePoseId = null;
    shakeEnergy = 0;

    state = AVATAR_STATE.DRAGGED;
    stateTime = 0;
    expressionController.setPreset('collar_dangling');
    fadeToClip('hang', 0.20, false, 1.05);
    notifyState();
  }

  function endDragOnPlatform(platform) {
    if (platform) {
      currentPlatform = platform;
    }
    // If she was shaken dizzy in mid-air, keep spiral eyes briefly for cute comedic recovery!
    const wasDizzy = shakeEnergy > 1.25;
    shakeEnergy = 0;
    enterIdle();
    if (wasDizzy) {
      expressionController.setPreset('dizzy_spiral');
      setTimeout(() => {
        if (state === AVATAR_STATE.IDLE) expressionController.setPreset('cool_default');
      }, 1600);
    }
  }

  /**
   * Plays any of Kei's 6 CG Showcase poses or `.vrma` emotes on demand!
   */
  function playShowcasePose(poseId) {
    if (state === AVATAR_STATE.DRAGGED) return;

    // Clicking the already-active looping CG pose returns smoothly to IDLE!
    if (state === AVATAR_STATE.POSE && activePoseId === poseId) {
      enterIdle();
      return null;
    }

    isSitting = false;
    sitSubPhase = 'none';
    hasWalkGoal = false;
    petStreak = 0;
    state = AVATAR_STATE.POSE;
    stateTime = 0;
    activePoseId = poseId;

    const POSE_CONFIG = {
      cg_lean: { clip: 'cg_lean', face: 'cg_sunset_smile', once: false, speed: 1.0 },
      cg_eartuck: { clip: 'cg_eartuck', face: 'cg_ear_blush', once: false, speed: 1.0 },
      cg_flustered: { clip: 'angry', face: 'cg_flustered', once: false, speed: 0.95 },
      cg_donut: { clip: 'cg_donut', face: 'cg_donut_munch', once: false, speed: 1.0 },
      cg_heart: { clip: 'cg_heart', face: 'cg_hand_heart', once: false, speed: 1.0 },
      wave: { clip: 'wave', face: 'cg_sunset_smile', once: true, speed: 1.05 },
      peace: { clip: 'peace', face: 'cg_sunset_smile', once: false, speed: 1.0 },
      blush: { clip: 'blush', face: 'cg_ear_blush', once: false, speed: 1.0 },
    };

    const cfg = POSE_CONFIG[poseId];
    if (!cfg) {
      enterIdle();
      return null;
    }

    expressionController.setPreset(cfg.face);
    fadeToClip(cfg.clip, 0.30, cfg.once, cfg.speed);
    notifyState(poseId);
    return poseId;
  }

  /**
   * Layers one of the 36 Upper-Body Co-Speech Gestures smoothly on top of Kei's current
   * standing (`idle_loop`) or seated (`idle_sit`) base posture using prosody-modulated blend weights!
   */
  function playCoSpeechOverlay({ gestureId, alpha = 0.70, speed = 1.0, face = null, faceDuration = 2.0 }) {
    if (!mixer || !overlayActions[gestureId]) return false;
    if (state === AVATAR_STATE.DRAGGED || state === AVATAR_STATE.WALK) return false;

    if (state === AVATAR_STATE.POSE) {
      enterIdle();
    }

    const nextOverlay = overlayActions[gestureId];
    const clampedAlpha = Math.max(0.35, Math.min(0.86, alpha));
    const relWeight = clampedAlpha / (1.0 - clampedAlpha);

    if (activeOverlayAction && activeOverlayAction !== nextOverlay) {
      activeOverlayAction.fadeOut(0.30);
    }

    nextOverlay.enabled = true;
    nextOverlay.reset();
    nextOverlay.setLoop(THREE.LoopOnce, 1);
    nextOverlay.clampWhenFinished = true;
    nextOverlay.setEffectiveTimeScale(speed);
    nextOverlay.setEffectiveWeight(relWeight);
    nextOverlay.fadeIn(0.28);
    nextOverlay.play();

    const clipDur = nextOverlay.getClip().duration / Math.max(0.2, speed);
    const phraseDur = Math.min(3.4, clipDur);
    overlayFadeTimer = Math.max(0.25, phraseDur - 0.34);
    overlayFadingOut = false;
    activeOverlayAction = nextOverlay;
    activeOverlayId = gestureId;

    // Trigger cooperative facial expression with automatic timed return to baseline face!
    if (face) {
      expressionController.setTemporaryPreset(face, Math.min(phraseDur, faceDuration || phraseDur));
    }
    return true;
  }

  function clearCoSpeechOverlay(fadeDur = 0.40) {
    if (activeOverlayAction && !overlayFadingOut) {
      activeOverlayAction.fadeOut(fadeDur);
      overlayFadingOut = true;
    }
    activeOverlayId = null;
  }

  function update(time, dt, cameraPos) {
    const vrm = avatarManager.getVRM();
    if (!vrm || !mixer) {
      return {
        isDragged: false,
        isSitting: false,
        showHeartBadge: false,
        emitHearts: false,
        showDonut: false,
      };
    }

    stateTime += dt;
    const anchor = avatarManager.anchor;

    // -----------------------------------------------------------------------
    // 1. STATE TRANSITIONS & SURFACE NAVIGATION
    // -----------------------------------------------------------------------
    if (state === AVATAR_STATE.IDLE) {
      lookVec.subVectors(cameraPos, anchor.position);
      targetFacingYaw = Math.atan2(lookVec.x, lookVec.z);

      // Subtle natural idle glance using head/torso-isolated overlay so her hands stay 100% coat-clear!
      idleLookTimer -= dt;
      if (idleLookTimer <= 0) {
        if (!activeOverlayId && overlayActions.idle_look) {
          playCoSpeechOverlay({ gestureId: 'idle_look', alpha: 0.55, speed: 1.0, face: null });
        }
        idleLookTimer = 11.0 + Math.random() * 6.0;
      }

      if (autoRoamEnabled) {
        idleRoamTimer -= dt;
        if (idleRoamTimer <= 0) {
          startRoamToRandomPoint();
        }
      }
    } else if (state === AVATAR_STATE.WALK && currentPlatform && hasWalkGoal) {
      const dx = walkTarget.x - anchor.position.x;
      const dz = walkTarget.z - anchor.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.018 || stateTime > 7.5) {
        hasWalkGoal = false;
        enterIdle();
      } else {
        targetFacingYaw = Math.atan2(dx, dz);
        const walkSpeed = 0.20; // Matched to 0.42m Kei stride so feet never skate!
        const step = Math.min(dist, walkSpeed * dt);
        anchor.position.x += (dx / dist) * step;
        anchor.position.z += (dz / dist) * step;
        anchor.position.y += (currentPlatform.surfaceY - anchor.position.y) * Math.min(1, dt * 18.0);
      }
    } else if (state === AVATAR_STATE.SIT) {
      lookVec.subVectors(cameraPos, anchor.position);
      targetFacingYaw = Math.atan2(lookVec.x, lookVec.z);

      const downDur = (actions.sit_down?.getClip()?.duration || 2.2) / 1.1;
      if (sitSubPhase === 'down' && stateTime >= downDur - 0.25) {
        sitSubPhase = 'loop';
        fadeToClip('idle_sit', 0.30, false, 1.0);
      }
    } else if (state === AVATAR_STATE.STAND_UP) {
      const upDur = (actions.sit_up?.getClip()?.duration || 4.8) / 1.45;
      if (stateTime >= upDur * 0.55) {
        isSitting = false;
      }
      if (stateTime >= upDur - 0.28) {
        enterIdle();
      }
    } else if (state === AVATAR_STATE.PETTED) {
      lookVec.subVectors(cameraPos, anchor.position);
      targetFacingYaw = Math.atan2(lookVec.x, lookVec.z);

      petHoldTimer -= dt;
      if (petHoldTimer <= 0) {
        petStreak = 0;
        enterIdle();
      }
    } else if (state === AVATAR_STATE.POKED) {
      lookVec.subVectors(cameraPos, anchor.position);
      targetFacingYaw = Math.atan2(lookVec.x, lookVec.z);

      if (stateTime >= 2.45) {
        enterIdle();
      }
    } else if (state === AVATAR_STATE.POSE) {
      lookVec.subVectors(cameraPos, anchor.position);
      targetFacingYaw = Math.atan2(lookVec.x, lookVec.z);

      // Return automatically after one-shot emotes like `wave`
      if (activePoseId === 'wave') {
        const waveDur = (actions.wave?.getClip()?.duration || 3.1) / 1.05;
        if (stateTime >= waveDur - 0.22) {
          enterIdle();
        }
      }
    }

    // Smoothly turn character yaw along shortest angular path
    let yawDiff = targetFacingYaw - currentFacingYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    currentFacingYaw += yawDiff * Math.min(1, dt * 8.5);
    anchor.rotation.y = currentFacingYaw;

    // -----------------------------------------------------------------------
    // 2. COLLAR-DRAG PENDULUM PHYSICS & SHAKE-TO-DIZZY (`ぐるぐる`)
    // -----------------------------------------------------------------------
    if (hasPrevPos && dt > 0.0001) {
      const vx = (anchor.position.x - prevAnchorPos.x) / dt;
      const vz = (anchor.position.z - prevAnchorPos.z) / dt;

      if (state === AVATAR_STATE.DRAGGED) {
        pendulumRollVel += (-vx * 6.8 - pendulumRoll * 38.0 - pendulumRollVel * 7.0) * dt;
        pendulumPitchVel += (vz * 5.5 - pendulumPitch * 38.0 - pendulumPitchVel * 7.0) * dt;

        const horizSpeed = Math.hypot(vx, vz);
        if (horizSpeed > 1.15) {
          shakeEnergy = Math.min(2.5, shakeEnergy + horizSpeed * dt * 1.4);
          if (shakeEnergy > 1.25 && expressionController.getPreset() !== 'dizzy_spiral') {
            expressionController.setPreset('dizzy_spiral');
          }
        } else {
          shakeEnergy = Math.max(0, shakeEnergy - dt * 0.45);
        }
      } else {
        pendulumRollVel += (-pendulumRoll * 40.0 - pendulumRollVel * 10.0) * dt;
        pendulumPitchVel += (-pendulumPitch * 40.0 - pendulumPitchVel * 10.0) * dt;
      }

      pendulumRoll = Math.max(-0.42, Math.min(0.42, pendulumRoll + pendulumRollVel * dt));
      pendulumPitch = Math.max(-0.34, Math.min(0.34, pendulumPitch + pendulumPitchVel * dt));
      anchor.rotation.z = Math.abs(pendulumRoll) < 0.001 ? 0 : pendulumRoll;
      anchor.rotation.x = Math.abs(pendulumPitch) < 0.001 ? 0 : pendulumPitch;
    }
    prevAnchorPos.copy(anchor.position);
    hasPrevPos = true;

    // -----------------------------------------------------------------------
    // 3. MANAGE CO-SPEECH GESTURE OVERLAY DISSOLVE & ADVANCE ANIMATIONMIXER
    // -----------------------------------------------------------------------
    if (activeOverlayAction && !overlayFadingOut) {
      overlayFadeTimer -= dt;
      if (overlayFadeTimer <= 0) {
        activeOverlayAction.fadeOut(0.34);
        overlayFadingOut = true;
        activeOverlayId = null;
      }
    }

    mixer.update(dt);

    const isHeartPose =
      (state === AVATAR_STATE.POSE && activePoseId === 'cg_heart') ||
      (state === AVATAR_STATE.PETTED && activePoseId === 'cg_heart');
    const isDonutPose = state === AVATAR_STATE.POSE && activePoseId === 'cg_donut';

    return {
      isDragged: state === AVATAR_STATE.DRAGGED,
      isSitting,
      showHeartBadge: isHeartPose,
      emitHearts: state === AVATAR_STATE.PETTED || isHeartPose,
      showDonut: isDonutPose,
      hasWalkGoal,
      walkTarget,
    };
  }

  return {
    bindVRM,
    update,
    setPlatform,
    enterIdle,
    walkToPoint,
    startRoamToRandomPoint,
    toggleSit,
    triggerPet,
    triggerPoke,
    startDrag,
    endDragOnPlatform,
    playShowcasePose,
    playCoSpeechOverlay,
    clearCoSpeechOverlay,
    getActiveCoSpeechGesture: () => activeOverlayId,
    setAutoRoam(enabled) {
      autoRoamEnabled = enabled;
      if (enabled && state === AVATAR_STATE.IDLE) {
        idleRoamTimer = 1.2;
      }
      return autoRoamEnabled;
    },
    isAutoRoam: () => autoRoamEnabled,
    isSitting: () => isSitting,
    getState: () => state,
    getActivePose: () => activePoseId,
    getCurrentPlatform: () => currentPlatform,
  };
}
