import * as THREE from 'three';

/**
 * VRM Skeletal Animation State Machine, Cafe Dangle Physics & Lip-Sync (`animationController.js`)
 * -----------------------------------------------------------------------------------------------
 * Drives VRM 1.0 Normalized Humanoid Bones + Expression Blendshapes at 60–90 FPS:
 *   - States: IDLE, WALK (autonomous platform roaming), SIT, PETTED, POKED, DRAGGED, LANDING, VRMA_CLIP
 *   - Smooth bone Quaternion slerp cross-fading (zero robotic snaps between states!)
 *   - Velocity-driven Pendulum Physics when collar-lifted in DRAGGED mode (Blue Archive Cafe style!)
 *   - Automatic natural eye blinking, Look-At head tracking, and real-time A/I/U/E/O Vowel Lip-Sync!
 */
export const AVATAR_STATE = {
  IDLE: 'IDLE',
  WALK: 'WALK',
  SIT: 'SIT',
  PETTED: 'PETTED',
  POKED: 'POKED',
  DRAGGED: 'DRAGGED',
  LANDING: 'LANDING',
  VRMA_CLIP: 'VRMA_CLIP',
};

const BONE_LIST = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'leftUpperArm',
  'rightUpperArm',
  'leftLowerArm',
  'rightLowerArm',
  'leftHand',
  'rightHand',
  'leftUpperLeg',
  'rightUpperLeg',
  'leftLowerLeg',
  'rightLowerLeg',
  'leftFoot',
  'rightFoot',
];

export function createAnimationController({ avatarManager, onStateChange }) {
  let state = AVATAR_STATE.IDLE;
  let stateTime = 0;

  // Autonomous platform roaming variables
  let currentPlatform = null;
  let idleDecisionTimer = 3.5;
  const walkTarget = new THREE.Vector3();
  let targetFacingYaw = 0;
  let currentFacingYaw = 0;

  // Collar-drag spring pendulum physics (reacts to how fast you swing her in mid-air!)
  let pendulumRoll = 0;
  let pendulumPitch = 0;
  let pendulumRollVel = 0;
  let pendulumPitchVel = 0;
  const prevAnchorPos = new THREE.Vector3();
  let hasPrevPos = false;

  // Natural blinking & vowel lip-sync channels
  let blinkTimer = 2.6;
  let blinkPhase = -1;
  let speechActive = false;
  let speechElapsed = 0;
  let speechMood = 'neutral';

  // Reusable math objects (zero per-frame GC allocations!)
  const targetEuler = new THREE.Euler();
  const targetQuat = new THREE.Quaternion();
  const lookVec = new THREE.Vector3();

  function setState(next, forceReset = false) {
    if (state === next && !forceReset) return;

    // Stop any active .vrma clip if leaving VRMA_CLIP
    if (state === AVATAR_STATE.VRMA_CLIP && next !== AVATAR_STATE.VRMA_CLIP) {
      const act = avatarManager.getVrmaAction();
      if (act) act.stop();
    }

    state = next;
    stateTime = 0;

    if (next === AVATAR_STATE.IDLE) {
      idleDecisionTimer = 3.2 + Math.random() * 3.5;
    } else if (next === AVATAR_STATE.VRMA_CLIP) {
      const act = avatarManager.getVrmaAction();
      if (act) {
        act.reset();
        act.play();
      } else {
        // Graceful fallback wave if no .vrma loaded
        state = AVATAR_STATE.IDLE;
      }
    }

    if (onStateChange) onStateChange(state);
  }

  function setPlatform(plat, snapPosition = false) {
    currentPlatform = plat;
    if (snapPosition && plat) {
      const cx = (plat.navBounds.minX + plat.navBounds.maxX) * 0.5;
      const cz = (plat.navBounds.minZ + plat.navBounds.maxZ) * 0.5;
      avatarManager.anchor.position.set(cx, plat.surfaceY, cz);
    }
  }

  function startRoamToRandomPoint() {
    if (!currentPlatform) return;
    const b = currentPlatform.navBounds;
    const spanX = b.maxX - b.minX;
    const spanZ = b.maxZ - b.minZ;
    if (spanX < 0.08 && spanZ < 0.08) return;

    const margin = 0.03;
    walkTarget.set(
      b.minX + margin + Math.random() * Math.max(0.02, spanX - margin * 2),
      currentPlatform.surfaceY,
      b.minZ + margin + Math.random() * Math.max(0.02, spanZ - margin * 2)
    );
    setState(AVATAR_STATE.WALK, true);
  }

  function setSpeaking(isSpeaking, mood = 'neutral') {
    speechActive = isSpeaking;
    speechElapsed = 0;
    speechMood = mood;
  }

  function dampBoneEuler(vrm, boneName, rx, ry, rz, speed, dt) {
    const node = vrm.humanoid?.getNormalizedBoneNode(boneName);
    if (!node) return;
    targetEuler.set(rx, ry, rz, 'XYZ');
    targetQuat.setFromEuler(targetEuler);
    const alpha = 1.0 - Math.exp(-speed * dt);
    node.quaternion.slerp(targetQuat, alpha);
  }

  function setExpressionSafe(em, name, val) {
    if (!em) return;
    em.setValue(name, Math.max(0, Math.min(1, val)));
  }

  function update(time, dt, cameraPos) {
    const vrm = avatarManager.getVRM();
    if (!vrm) return;

    stateTime += dt;
    const anchor = avatarManager.anchor;

    // -----------------------------------------------------------------------
    // 1. STATE TIMERS & AUTONOMOUS PLATFORM NAVIGATION
    // -----------------------------------------------------------------------
    if (state === AVATAR_STATE.IDLE) {
      // Smoothly face toward the user's camera when idle
      lookVec.subVectors(cameraPos, anchor.position);
      targetFacingYaw = Math.atan2(lookVec.x, lookVec.z);

      idleDecisionTimer -= dt;
      if (idleDecisionTimer <= 0 && !speechActive) {
        if (Math.random() < 0.72) {
          startRoamToRandomPoint();
        } else {
          setState(AVATAR_STATE.SIT);
        }
      }
    } else if (state === AVATAR_STATE.WALK && currentPlatform) {
      const dx = walkTarget.x - anchor.position.x;
      const dz = walkTarget.z - anchor.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.022 || stateTime > 5.0) {
        setState(AVATAR_STATE.IDLE);
      } else {
        targetFacingYaw = Math.atan2(dx, dz);
        const walkSpeed = 0.14; // Cute tabletop chibi walk speed (14 cm/s)
        const step = Math.min(dist, walkSpeed * dt);
        anchor.position.x += (dx / dist) * step;
        anchor.position.z += (dz / dist) * step;
        anchor.position.y = currentPlatform.surfaceY;
      }
    } else if (state === AVATAR_STATE.SIT) {
      lookVec.subVectors(cameraPos, anchor.position);
      targetFacingYaw = Math.atan2(lookVec.x, lookVec.z);
      if (stateTime > 8.0 && !speechActive) {
        setState(AVATAR_STATE.IDLE);
      }
    } else if (state === AVATAR_STATE.PETTED) {
      if (stateTime > 0.55) {
        setState(AVATAR_STATE.IDLE);
      }
    } else if (state === AVATAR_STATE.POKED) {
      if (stateTime > 0.95) {
        setState(AVATAR_STATE.IDLE);
      }
    } else if (state === AVATAR_STATE.LANDING) {
      if (currentPlatform) anchor.position.y = currentPlatform.surfaceY;
      if (stateTime > 0.36) {
        setState(AVATAR_STATE.IDLE);
      }
    } else if (state === AVATAR_STATE.VRMA_CLIP) {
      const mixer = avatarManager.getMixer();
      const act = avatarManager.getVrmaAction();
      if (mixer) mixer.update(dt);
      if (!act || !act.isRunning() || stateTime > 4.2) {
        setState(AVATAR_STATE.IDLE);
      }
    }

    // Smoothly turn character yaw along shortest angle
    let yawDiff = targetFacingYaw - currentFacingYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    currentFacingYaw += yawDiff * Math.min(1, dt * 8.0);
    anchor.rotation.y = currentFacingYaw;

    // -----------------------------------------------------------------------
    // 2. DRAGGED PENDULUM INERTIA (Swings her body when dragged!)
    // -----------------------------------------------------------------------
    if (hasPrevPos && dt > 0.0001) {
      const vx = (anchor.position.x - prevAnchorPos.x) / dt;
      const vz = (anchor.position.z - prevAnchorPos.z) / dt;
      if (state === AVATAR_STATE.DRAGGED) {
        pendulumRollVel += (-vx * 7.5 - pendulumRoll * 42.0 - pendulumRollVel * 7.5) * dt;
        pendulumPitchVel += (vz * 6.0 - pendulumPitch * 42.0 - pendulumPitchVel * 7.5) * dt;
      } else {
        pendulumRollVel += (-pendulumRoll * 35.0 - pendulumRollVel * 9.0) * dt;
        pendulumPitchVel += (-pendulumPitch * 35.0 - pendulumPitchVel * 9.0) * dt;
      }
      pendulumRoll = Math.max(-0.55, Math.min(0.55, pendulumRoll + pendulumRollVel * dt));
      pendulumPitch = Math.max(-0.45, Math.min(0.45, pendulumPitch + pendulumPitchVel * dt));
    }
    prevAnchorPos.copy(anchor.position);
    hasPrevPos = true;

    // -----------------------------------------------------------------------
    // 3. PROCEDURAL SKELETAL BONE POSES (Skipped only while .vrma clip runs)
    //    NOTE: Never overwrite `hipsNode.position.y` (that's VRM's pelvis height!);
    //    apply vertical bob / sitting height offset cleanly to `vrm.scene.position.y`!
    // -----------------------------------------------------------------------
    const baseFootY = vrm.scene.userData.footOffsetY || 0;

    if (state !== AVATAR_STATE.VRMA_CLIP) {
      const blend = 12.0;

      // Look-At head tracking angle toward camera
      lookVec.subVectors(cameraPos, avatarManager.getHeadWorldPosition());
      const localLookYaw = Math.max(-0.42, Math.min(0.42, Math.atan2(lookVec.x, lookVec.z) - currentFacingYaw));
      const horizDist = Math.max(0.2, Math.hypot(lookVec.x, lookVec.z));
      const localLookPitch = Math.max(-0.28, Math.min(0.28, -Math.atan2(lookVec.y, horizDist)));

      if (state === AVATAR_STATE.IDLE) {
        const breath = Math.sin(time * 2.3);
        const sway = Math.sin(time * 1.15);
        vrm.scene.position.y += (baseFootY - vrm.scene.position.y) * Math.min(1, dt * 12);

        dampBoneEuler(vrm, 'hips', 0, sway * 0.03, sway * 0.02, blend, dt);
        dampBoneEuler(vrm, 'spine', breath * 0.02, 0, -sway * 0.02, blend, dt);
        dampBoneEuler(vrm, 'chest', breath * 0.025, 0, 0, blend, dt);
        dampBoneEuler(vrm, 'neck', localLookPitch * 0.35, localLookYaw * 0.35, 0, blend, dt);
        dampBoneEuler(vrm, 'head', localLookPitch * 0.65, localLookYaw * 0.65, Math.sin(time * 0.9) * 0.04, blend, dt);

        // Relaxed anime A-pose arms + subtle talk gesture when speaking!
        const talkWave = speechActive ? Math.sin(time * 7.0) * 0.14 : 0;
        dampBoneEuler(vrm, 'leftUpperArm', 0.06, 0, -1.16 + breath * 0.03 + talkWave, blend, dt);
        dampBoneEuler(vrm, 'rightUpperArm', 0.06, 0, 1.16 - breath * 0.03 - talkWave, blend, dt);
        dampBoneEuler(vrm, 'leftLowerArm', 0, -0.26 - (speechActive ? 0.25 : 0), 0, blend, dt);
        dampBoneEuler(vrm, 'rightLowerArm', 0, 0.26 + (speechActive ? 0.25 : 0), 0, blend, dt);

        dampBoneEuler(vrm, 'leftUpperLeg', 0, 0, 0.03, blend, dt);
        dampBoneEuler(vrm, 'rightUpperLeg', 0, 0, -0.03, blend, dt);
        dampBoneEuler(vrm, 'leftLowerLeg', -0.03, 0, 0, blend, dt);
        dampBoneEuler(vrm, 'rightLowerLeg', -0.03, 0, 0, blend, dt);
        dampBoneEuler(vrm, 'leftFoot', 0, 0, 0, blend, dt);
        dampBoneEuler(vrm, 'rightFoot', 0, 0, 0, blend, dt);
      } else if (state === AVATAR_STATE.WALK) {
        const g = time * 10.5;
        const stride = Math.sin(g);
        const bob = Math.abs(Math.cos(g)) * 0.008;
        vrm.scene.position.y = baseFootY + bob;

        dampBoneEuler(vrm, 'hips', -0.03, stride * 0.08, -stride * 0.04, 15, dt);
        dampBoneEuler(vrm, 'spine', -0.04, -stride * 0.06, 0, 15, dt);
        dampBoneEuler(vrm, 'chest', -0.02, -stride * 0.05, 0, 15, dt);
        dampBoneEuler(vrm, 'neck', 0, 0, 0, 15, dt);
        dampBoneEuler(vrm, 'head', 0.03, 0, stride * 0.05, 15, dt);

        // Energetic chibi arm swing counter to legs!
        dampBoneEuler(vrm, 'leftUpperArm', -stride * 0.45, 0, -1.04, 15, dt);
        dampBoneEuler(vrm, 'rightUpperArm', stride * 0.45, 0, 1.04, 15, dt);
        dampBoneEuler(vrm, 'leftLowerArm', 0, -0.45, 0, 15, dt);
        dampBoneEuler(vrm, 'rightLowerArm', 0, 0.45, 0, 15, dt);

        // In VRM normalized bones: +X swings thigh forward, -X bends knee backward!
        dampBoneEuler(vrm, 'leftUpperLeg', stride * 0.50, 0, 0.03, 15, dt);
        dampBoneEuler(vrm, 'rightUpperLeg', -stride * 0.50, 0, -0.03, 15, dt);
        dampBoneEuler(vrm, 'leftLowerLeg', -Math.max(0.05, -stride * 0.62), 0, 0, 15, dt);
        dampBoneEuler(vrm, 'rightLowerLeg', -Math.max(0.05, stride * 0.62), 0, 0, 15, dt);
        dampBoneEuler(vrm, 'leftFoot', stride * 0.16, 0, 0, 15, dt);
        dampBoneEuler(vrm, 'rightFoot', -stride * 0.16, 0, 0, 15, dt);
      } else if (state === AVATAR_STATE.SIT) {
        // Cozy floor/desk-sit pose: thighs extended forward (+X), knees bent gently!
        const kick = Math.sin(time * 3.2) * 0.08;
        const sitDrop = -0.105; // Drops her seat right onto the desk surface!
        vrm.scene.position.y += (baseFootY + sitDrop - vrm.scene.position.y) * Math.min(1, dt * 10);

        dampBoneEuler(vrm, 'hips', 0.06, 0, 0, 10, dt);
        dampBoneEuler(vrm, 'spine', -0.05, 0, Math.sin(time * 1.3) * 0.03, 10, dt);
        dampBoneEuler(vrm, 'chest', -0.03, 0, 0, 10, dt);
        dampBoneEuler(vrm, 'neck', localLookPitch * 0.35, localLookYaw * 0.35, 0, 10, dt);
        dampBoneEuler(vrm, 'head', localLookPitch * 0.65, localLookYaw * 0.65, Math.sin(time * 1.5) * 0.06, 10, dt);

        dampBoneEuler(vrm, 'leftUpperArm', -0.18, 0, -0.96, 10, dt);
        dampBoneEuler(vrm, 'rightUpperArm', -0.18, 0, 0.96, 10, dt);
        dampBoneEuler(vrm, 'leftLowerArm', 0, -0.22, 0, 10, dt);
        dampBoneEuler(vrm, 'rightLowerArm', 0, 0.22, 0, 10, dt);

        // +X lifts thighs forward onto the desk; slight knee bend so legs rest ON the desk surface!
        dampBoneEuler(vrm, 'leftUpperLeg', 1.44, -0.12, 0.08, 10, dt);
        dampBoneEuler(vrm, 'rightUpperLeg', 1.44, 0.12, -0.08, 10, dt);
        dampBoneEuler(vrm, 'leftLowerLeg', -0.28 + kick, 0, 0, 10, dt);
        dampBoneEuler(vrm, 'rightLowerLeg', -0.28 - kick, 0, 0, 10, dt);
        dampBoneEuler(vrm, 'leftFoot', -0.25, 0, 0, 10, dt);
        dampBoneEuler(vrm, 'rightFoot', -0.25, 0, 0, 10, dt);
      } else if (state === AVATAR_STATE.PETTED) {
        // Leaning happily into head pats!
        const wiggle = Math.sin(time * 7.5);
        vrm.scene.position.y += (baseFootY - vrm.scene.position.y) * Math.min(1, dt * 12);

        dampBoneEuler(vrm, 'hips', 0, wiggle * 0.05, wiggle * 0.04, 14, dt);
        dampBoneEuler(vrm, 'spine', -0.05, 0, wiggle * 0.05, 14, dt);
        dampBoneEuler(vrm, 'chest', -0.04, 0, 0, 14, dt);
        dampBoneEuler(vrm, 'neck', -0.06, 0, wiggle * 0.08, 14, dt);
        dampBoneEuler(vrm, 'head', -0.08, 0, wiggle * 0.14, 14, dt);

        dampBoneEuler(vrm, 'leftUpperArm', 0.38, -0.35, -0.92, 14, dt);
        dampBoneEuler(vrm, 'rightUpperArm', 0.38, 0.35, 0.92, 14, dt);
        dampBoneEuler(vrm, 'leftLowerArm', 0, -1.25, 0, 14, dt);
        dampBoneEuler(vrm, 'rightLowerArm', 0, 1.25, 0, 14, dt);

        dampBoneEuler(vrm, 'leftUpperLeg', 0, 0, 0.04, 14, dt);
        dampBoneEuler(vrm, 'rightUpperLeg', 0, 0, -0.04, 14, dt);
        dampBoneEuler(vrm, 'leftLowerLeg', -0.05, 0, 0, 14, dt);
        dampBoneEuler(vrm, 'rightLowerLeg', -0.05, 0, 0, 14, dt);
      } else if (state === AVATAR_STATE.POKED) {
        // Startled recoil & indignant flail!
        const recoil = Math.exp(-stateTime * 3.5);
        const flail = Math.sin(stateTime * 22.0) * recoil;
        vrm.scene.position.y = baseFootY + Math.max(0, Math.sin(stateTime * 11.0) * 0.02 * recoil);

        dampBoneEuler(vrm, 'hips', 0.12 * recoil, flail * 0.1, 0, 20, dt);
        dampBoneEuler(vrm, 'spine', 0.18 * recoil, 0, flail * 0.08, 20, dt);
        dampBoneEuler(vrm, 'chest', 0.10 * recoil, 0, 0, 20, dt);
        dampBoneEuler(vrm, 'head', 0.12 * recoil, flail * 0.15, 0, 20, dt);

        dampBoneEuler(vrm, 'leftUpperArm', 0.30 * recoil, 0, -0.62 + flail * 0.2, 20, dt);
        dampBoneEuler(vrm, 'rightUpperArm', 0.30 * recoil, 0, 0.62 - flail * 0.2, 20, dt);
        dampBoneEuler(vrm, 'leftLowerArm', 0, -0.85, 0, 20, dt);
        dampBoneEuler(vrm, 'rightLowerArm', 0, 0.85, 0, 20, dt);
      } else if (state === AVATAR_STATE.DRAGGED) {
        // Blue Archive Cafe Collar-Pick Dangle! Body swings like a pendulum + legs kick in mid-air!
        const flail = Math.sin(time * 13.0);
        vrm.scene.position.y = baseFootY;

        dampBoneEuler(vrm, 'hips', -0.10 + pendulumPitch * 0.8, 0, pendulumRoll * 0.9, 18, dt);
        dampBoneEuler(vrm, 'spine', -0.08 + pendulumPitch * 0.5, 0, pendulumRoll * 0.6, 18, dt);
        dampBoneEuler(vrm, 'chest', -0.04, 0, pendulumRoll * 0.3, 18, dt);
        dampBoneEuler(vrm, 'neck', 0.08, 0, -pendulumRoll * 0.3, 18, dt);
        dampBoneEuler(vrm, 'head', 0.08, localLookYaw * 0.4, -pendulumRoll * 0.35, 18, dt);

        dampBoneEuler(vrm, 'leftUpperArm', 0.22, 0, -0.52 + flail * 0.16, 18, dt);
        dampBoneEuler(vrm, 'rightUpperArm', 0.22, 0, 0.52 - flail * 0.16, 18, dt);
        dampBoneEuler(vrm, 'leftLowerArm', 0, -0.65, 0, 18, dt);
        dampBoneEuler(vrm, 'rightLowerArm', 0, 0.65, 0, 18, dt);

        dampBoneEuler(vrm, 'leftUpperLeg', 0.24 + flail * 0.26 - pendulumPitch * 0.5, 0, 0.06 + pendulumRoll * 0.3, 18, dt);
        dampBoneEuler(vrm, 'rightUpperLeg', 0.24 - flail * 0.26 - pendulumPitch * 0.5, 0, -0.06 + pendulumRoll * 0.3, 18, dt);
        dampBoneEuler(vrm, 'leftLowerLeg', -0.38 - Math.max(0, -flail * 0.32), 0, 0, 18, dt);
        dampBoneEuler(vrm, 'rightLowerLeg', -0.38 - Math.max(0, flail * 0.32), 0, 0, 18, dt);
        dampBoneEuler(vrm, 'leftFoot', -0.25, 0, 0, 18, dt);
        dampBoneEuler(vrm, 'rightFoot', -0.25, 0, 0, 18, dt);
      } else if (state === AVATAR_STATE.LANDING) {
        // Soft knee-bend landing cushion!
        const dip = Math.sin(Math.min(1, stateTime / 0.36) * Math.PI);
        vrm.scene.position.y = baseFootY - 0.025 * dip;
        dampBoneEuler(vrm, 'spine', -0.15 * dip, 0, 0, 22, dt);
        dampBoneEuler(vrm, 'leftUpperArm', -0.12, 0, -0.82, 22, dt);
        dampBoneEuler(vrm, 'rightUpperArm', -0.12, 0, 0.82, 22, dt);
        dampBoneEuler(vrm, 'leftUpperLeg', 0.42 * dip, 0, 0.05, 22, dt);
        dampBoneEuler(vrm, 'rightUpperLeg', 0.42 * dip, 0, -0.05, 22, dt);
        dampBoneEuler(vrm, 'leftLowerLeg', -0.82 * dip, 0, 0, 22, dt);
        dampBoneEuler(vrm, 'rightLowerLeg', -0.82 * dip, 0, 0, 22, dt);
      }
    }

    // -----------------------------------------------------------------------
    // 4. FACIAL EXPRESSIONS, AUTOMATIC BLINKING & A/I/U/E/O LIP-SYNC
    // -----------------------------------------------------------------------
    const em = vrm.expressionManager;
    if (em) {
      // Natural random blink every 2.5–5.5s (suppressed when happy-squinting during head pats!)
      blinkTimer -= dt;
      if (blinkTimer <= 0 && blinkPhase < 0) {
        blinkPhase = 0;
        blinkTimer = 2.4 + Math.random() * 3.2;
      }
      let blinkVal = 0;
      if (blinkPhase >= 0) {
        blinkPhase += dt * 7.5;
        blinkVal = blinkPhase < 1 ? Math.sin(blinkPhase * Math.PI) : 0;
        if (blinkPhase >= 1) blinkPhase = -1;
      }

      const isHappyEyes = state === AVATAR_STATE.PETTED || (speechActive && speechMood === 'happy');
      setExpressionSafe(em, 'blink', isHappyEyes ? 0 : blinkVal);

      // Mood expressions
      setExpressionSafe(em, 'happy', state === AVATAR_STATE.PETTED ? 0.96 : speechMood === 'happy' ? 0.75 : 0);
      setExpressionSafe(em, 'relaxed', state === AVATAR_STATE.SIT ? 0.45 : 0);
      setExpressionSafe(
        em,
        'surprised',
        state === AVATAR_STATE.DRAGGED ? 0.82 : state === AVATAR_STATE.POKED ? 0.45 : speechMood === 'surprised' ? 0.65 : 0
      );
      setExpressionSafe(em, 'angry', state === AVATAR_STATE.POKED ? 0.65 : speechMood === 'tsundere' ? 0.42 : 0);

      // Vowel Lip-Sync (`aa, ih, ou, ee, oh`)
      if (speechActive) {
        speechElapsed += dt;
        const syl = speechElapsed * 12.5;
        const env = 0.45 + 0.45 * Math.sin(syl) * Math.cos(syl * 0.37);
        const vowelPick = Math.floor(speechElapsed * 7.5) % 5;
        setExpressionSafe(em, 'aa', vowelPick === 0 ? env * 0.85 : env * 0.15);
        setExpressionSafe(em, 'ih', vowelPick === 1 ? env * 0.70 : 0);
        setExpressionSafe(em, 'ou', vowelPick === 2 ? env * 0.65 : 0);
        setExpressionSafe(em, 'ee', vowelPick === 3 ? env * 0.72 : 0);
        setExpressionSafe(em, 'oh', vowelPick === 4 ? env * 0.68 : 0);
      } else {
        setExpressionSafe(em, 'aa', state === AVATAR_STATE.DRAGGED ? 0.35 : 0);
        setExpressionSafe(em, 'ih', 0);
        setExpressionSafe(em, 'ou', 0);
        setExpressionSafe(em, 'ee', 0);
        setExpressionSafe(em, 'oh', state === AVATAR_STATE.POKED ? 0.42 : 0);
      }
    }
  }

  return {
    update,
    setState,
    setPlatform,
    setSpeaking,
    startRoamToRandomPoint,
    getState: () => state,
    getCurrentPlatform: () => currentPlatform,
  };
}
