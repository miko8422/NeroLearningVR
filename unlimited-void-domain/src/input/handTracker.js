import * as THREE from 'three';

/**
 * WebXR 25-Joint Bare-Hand Tracker & Gojo Hand-Sign Detector (PICO Space Pro)
 * ---------------------------------------------------------------------------
 * Works with zero controllers! Reads standard WebXR Hand Input (`xrInputSource.hand`):
 *   1. Renders 25 glowing cyan/white cursed-energy orbs per hand so you immediately
 *      see your real fingers tracked inside AR Passthrough & Unlimited Void!
 *   2. Detects TWO natural bare-hand triggers (with clean debounce):
 *      - Quick Thumb + Index Pinch (fallback alongside WebXR `selectstart`)
 *      - Satoru Gojo's Single-Hand Sign (hand raised in front of chest/face,
 *        index + middle fingers extended & held together/crossed, ring + pinky curled)
 *        with a glowing cursed-energy charge ring around your hand!
 */

const JOINT_NAMES = [
  'wrist',
  'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip',
  'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip',
  'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip',
  'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip',
];

export function createHandTracker({ renderer, scene, onTriggerDomain }) {
  const hand0 = renderer.xr.getHand(0);
  const hand1 = renderer.xr.getHand(1);
  scene.add(hand0, hand1);
  const hands = [hand0, hand1];

  // 50 glowing cursed-energy joint orbs (25 per hand, single fast InstancedMesh!)
  const totalJoints = 50;
  const jointGeo = new THREE.SphereGeometry(1, 12, 12);
  const jointMat = new THREE.MeshBasicMaterial({
    color: 0x9be8ff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const jointMesh = new THREE.InstancedMesh(jointGeo, jointMat, totalJoints);
  jointMesh.frustumCulled = false;
  jointMesh.renderOrder = 40;
  jointMesh.visible = false;
  scene.add(jointMesh);

  // Glowing cursed-energy charge halo around your hand while holding Gojo's sign!
  const chargeHaloGroup = new THREE.Group();
  chargeHaloGroup.visible = false;
  chargeHaloGroup.renderOrder = 42;

  const haloRingMat = new THREE.MeshBasicMaterial({
    color: 0x8ce8ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const haloRingOuter = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.0045, 10, 48), haloRingMat);
  const haloRingInner = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.0035, 10, 48),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  chargeHaloGroup.add(haloRingOuter, haloRingInner);
  scene.add(chargeHaloGroup);

  const dummy = new THREE.Object3D();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vWrist = new THREE.Vector3();

  // State for pinch & Gojo sign detection
  const pinchHeldSec = [0, 0];
  const pinchArmed = [true, true];
  let gojoChargeSec = 0;
  let cooldownSec = 0;

  const GOJO_HOLD_REQUIRED = 0.55; // Hold Gojo sign for 0.55s to unleash Unlimited Void!

  function notifyExternalTrigger() {
    // Prevents double-firing when OS `selectstart` and skeletal pinch detect the same pinch!
    cooldownSec = 1.15;
    gojoChargeSec = 0;
  }

  function isGojoSign(hand, cameraPos) {
    const joints = hand.joints;
    if (!joints) return false;

    const wrist = joints['wrist'];
    const indexProx = joints['index-finger-phalanx-proximal'];
    const indexTip = joints['index-finger-tip'];
    const midProx = joints['middle-finger-phalanx-proximal'];
    const midTip = joints['middle-finger-tip'];
    const ringProx = joints['ring-finger-phalanx-proximal'];
    const ringTip = joints['ring-finger-tip'];
    const pinkyProx = joints['pinky-finger-phalanx-proximal'];
    const pinkyTip = joints['pinky-finger-tip'];

    if (!wrist || !indexProx || !indexTip || !midProx || !midTip || !ringProx || !ringTip || !pinkyProx || !pinkyTip) {
      return false;
    }
    if (!wrist.visible || !indexTip.visible || !midTip.visible) return false;

    vWrist.copy(wrist.position);

    // 1. Hand Position Check: raised comfortably in front of chest / face (not resting at sides)
    const distFromHead = vWrist.distanceTo(cameraPos);
    if (distFromHead < 0.14 || distFromHead > 0.80) return false;
    if (vWrist.y < cameraPos.y - 0.55) return false;

    // 2. Index & Middle Fingers Extended
    const indexExt = indexTip.position.distanceTo(vWrist) / Math.max(0.03, indexProx.position.distanceTo(vWrist));
    const midExt = midTip.position.distanceTo(vWrist) / Math.max(0.03, midProx.position.distanceTo(vWrist));
    if (indexExt < 1.42 || midExt < 1.42) return false;

    // 3. Index & Middle Fingertips Held Together or Crossed (Gojo's signature seal!)
    const indexMidGap = indexTip.position.distanceTo(midTip.position);
    if (indexMidGap > 0.042) return false;

    // 4. Ring & Pinky Fingers Curled Inward
    const ringExt = ringTip.position.distanceTo(vWrist) / Math.max(0.03, ringProx.position.distanceTo(vWrist));
    const pinkyExt = pinkyTip.position.distanceTo(vWrist) / Math.max(0.03, pinkyProx.position.distanceTo(vWrist));
    if (ringExt > 1.34 || pinkyExt > 1.34) return false;

    return true;
  }

  function update(time, dt, isInXR, camera) {
    if (cooldownSec > 0) {
      cooldownSec = Math.max(0, cooldownSec - dt);
    }

    if (!isInXR) {
      jointMesh.visible = false;
      chargeHaloGroup.visible = false;
      return;
    }

    let anyJointVisible = false;
    let gojoHandAnchor = null;

    for (let h = 0; h < 2; h++) {
      const hand = hands[h];
      const joints = hand.joints;
      const baseIdx = h * 25;

      if (!joints || Object.keys(joints).length === 0) {
        for (let j = 0; j < 25; j++) {
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          jointMesh.setMatrixAt(baseIdx + j, dummy.matrix);
        }
        continue;
      }

      // 1. Render all 25 skeletal hand joints as glowing cursed-energy motes
      for (let j = 0; j < 25; j++) {
        const jName = JOINT_NAMES[j];
        const jointObj = joints[jName];
        if (jointObj && jointObj.visible) {
          anyJointVisible = true;
          const isTip = jName.endsWith('-tip');
          const r = isTip ? 0.0075 : (jointObj.jointRadius ? Math.min(0.011, jointObj.jointRadius * 0.55) : 0.0055);
          dummy.position.copy(jointObj.position);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(r);
        } else {
          dummy.scale.set(0, 0, 0);
        }
        dummy.updateMatrix();
        jointMesh.setMatrixAt(baseIdx + j, dummy.matrix);
      }

      // 2. Direct Skeletal Pinch Fallback (Thumb-tip + Index-tip < 2.0cm)
      const thumbTip = joints['thumb-tip'];
      const indexTip = joints['index-finger-tip'];
      if (thumbTip && indexTip && thumbTip.visible && indexTip.visible) {
        const pinchDist = vA.copy(thumbTip.position).distanceTo(vB.copy(indexTip.position));
        if (pinchDist < 0.020) {
          pinchHeldSec[h] += dt;
          if (pinchArmed[h] && pinchHeldSec[h] >= 0.09 && cooldownSec <= 0) {
            pinchArmed[h] = false;
            cooldownSec = 1.15;
            gojoChargeSec = 0;
            onTriggerDomain(`pico-hand-pinch-${h}`);
          }
        } else if (pinchDist > 0.034) {
          pinchHeldSec[h] = 0;
          pinchArmed[h] = true;
        }
      }

      // 3. Check Satoru Gojo's Single-Hand Unlimited Void Pose!
      if (cooldownSec <= 0 && !gojoHandAnchor && isGojoSign(hand, camera.position)) {
        gojoHandAnchor = joints['index-finger-phalanx-proximal'] || joints['wrist'];
      }
    }

    jointMesh.visible = anyJointVisible;
    if (anyJointVisible) {
      jointMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate cursed-energy charge halo around hand when holding Gojo's sign!
    if (gojoHandAnchor && cooldownSec <= 0) {
      gojoChargeSec += dt;
      const chargeT = Math.min(1, gojoChargeSec / GOJO_HOLD_REQUIRED);

      chargeHaloGroup.visible = true;
      chargeHaloGroup.position.copy(gojoHandAnchor.position);
      chargeHaloGroup.lookAt(camera.position);

      haloRingOuter.rotation.z = time * 5.0;
      haloRingInner.rotation.z = -time * 7.5;
      haloRingOuter.scale.setScalar(1.35 - 0.45 * chargeT);
      haloRingInner.scale.setScalar(0.65 + 0.55 * chargeT);
      haloRingMat.opacity = 0.35 + 0.65 * chargeT;
      haloRingInner.material.opacity = 0.4 + 0.6 * chargeT;

      if (chargeT >= 1.0) {
        cooldownSec = 1.6;
        gojoChargeSec = 0;
        chargeHaloGroup.visible = false;
        onTriggerDomain('gojo-hand-sign');
      }
    } else {
      gojoChargeSec = Math.max(0, gojoChargeSec - dt * 2.5);
      chargeHaloGroup.visible = false;
    }
  }

  return {
    update,
    notifyExternalTrigger,
  };
}
