import * as THREE from 'three';
import { addRelaxedFingers } from '../avatar/cgClips.js';

/**
 * Subtle Upper-Body Conversational Micro-Gesture Clips (`coSpeechGestureClips.js`)
 * --------------------------------------------------------------------------------
 * Complements our 28 open-source motion-captured `.vrma` conversational clips with
 * 8 understated, coat-safe micro-gestures (1.3s–2.0s) for low-to-medium prosody beats,
 * bringing the Co-Speech Gesture Bank to 36 distinct upper-body clips!
 *
 * All tracks target ONLY upper-body normalized quaternion bones (`spine`, `chest`,
 * `neck`, `head`, `shoulders`, `arms`, `hands`, `fingers`) so they layer cleanly
 * over standing `idle_loop.vrma` OR seated `idle_sit.vrma` without moving her feet!
 */

const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();

function qDeg(rx, ry, rz) {
  _euler.set(
    THREE.MathUtils.degToRad(rx),
    THREE.MathUtils.degToRad(ry),
    THREE.MathUtils.degToRad(rz),
    'XYZ'
  );
  _quat.setFromEuler(_euler);
  return [_quat.x, _quat.y, _quat.z, _quat.w];
}

function track(tracks, vrm, boneName, times, frames) {
  const node = vrm.humanoid?.getNormalizedBoneNode(boneName);
  if (!node) return;
  const values = [];
  for (const [rx, ry, rz] of frames) {
    values.push(...qDeg(rx, ry, rz));
  }
  tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, values));
}

export function buildMicroCoSpeechClips(vrm) {
  const clips = {};

  // 1. Subtle Right-Hand Open-Palm Conversational Beat (1.4s)
  {
    const t = [0, 0.45, 0.95, 1.4];
    const tr = [];
    track(tr, vrm, 'spine', t, [[0, 0, 0], [2, -2, 1], [1, -1, 0], [0, 0, 0]]);
    track(tr, vrm, 'head', t, [[0, 0, 0], [3, -3, 2], [1, -2, 1], [0, 0, 0]]);
    track(tr, vrm, 'rightUpperArm', t, [[0, 0, 68], [-12, 8, 60], [-8, 5, 63], [0, 0, 68]]);
    track(tr, vrm, 'rightLowerArm', t, [[10, 15, -18], [48, 22, -68], [36, 18, -52], [10, 15, -18]]);
    track(tr, vrm, 'rightHand', t, [[0, 0, 0], [-10, -15, -12], [-6, -10, -8], [0, 0, 0]]);
    track(tr, vrm, 'leftUpperArm', t, t.map(() => [0, 0, -70]));
    track(tr, vrm, 'leftLowerArm', t, t.map(() => [8, -14, 12]));
    addRelaxedFingers(tr, vrm, 'right', t, 0.55);
    addRelaxedFingers(tr, vrm, 'left', t, 0.9);
    clips.beat_right_open = new THREE.AnimationClip('beat_right_open', 1.4, tr);
  }

  // 2. Subtle Left-Hand Open-Palm Conversational Beat (1.4s)
  {
    const t = [0, 0.45, 0.95, 1.4];
    const tr = [];
    track(tr, vrm, 'spine', t, [[0, 0, 0], [2, 2, -1], [1, 1, 0], [0, 0, 0]]);
    track(tr, vrm, 'head', t, [[0, 0, 0], [3, 3, -2], [1, 2, -1], [0, 0, 0]]);
    track(tr, vrm, 'leftUpperArm', t, [[0, 0, -68], [-12, -8, -60], [-8, -5, -63], [0, 0, -68]]);
    track(tr, vrm, 'leftLowerArm', t, [[10, -15, 18], [48, -22, 68], [36, -18, 52], [10, -15, 18]]);
    track(tr, vrm, 'leftHand', t, [[0, 0, 0], [-10, 15, 12], [-6, 10, 8], [0, 0, 0]]);
    track(tr, vrm, 'rightUpperArm', t, t.map(() => [0, 0, 70]));
    track(tr, vrm, 'rightLowerArm', t, t.map(() => [8, 14, -12]));
    addRelaxedFingers(tr, vrm, 'left', t, 0.55);
    addRelaxedFingers(tr, vrm, 'right', t, 0.9);
    clips.beat_left_open = new THREE.AnimationClip('beat_left_open', 1.4, tr);
  }

  // 3. Gentle Two-Hand Open Presentation ("Here is the structure...") (1.7s)
  {
    const t = [0, 0.55, 1.15, 1.7];
    const tr = [];
    track(tr, vrm, 'spine', t, [[0, 0, 0], [3, 0, 0], [2, 0, 0], [0, 0, 0]]);
    track(tr, vrm, 'chest', t, [[0, 0, 0], [2, 0, 0], [2, 0, 0], [0, 0, 0]]);
    track(tr, vrm, 'head', t, [[0, 0, 0], [4, 0, -2], [2, 0, 1], [0, 0, 0]]);
    track(tr, vrm, 'leftUpperArm', t, [[0, 0, -68], [-14, -10, -58], [-10, -8, -61], [0, 0, -68]]);
    track(tr, vrm, 'rightUpperArm', t, [[0, 0, 68], [-14, 10, 58], [-10, 8, 61], [0, 0, 68]]);
    track(tr, vrm, 'leftLowerArm', t, [[10, -15, 16], [52, -18, 72], [44, -16, 62], [10, -15, 16]]);
    track(tr, vrm, 'rightLowerArm', t, [[10, 15, -16], [52, 18, -72], [44, 16, -62], [10, 15, -16]]);
    track(tr, vrm, 'leftHand', t, [[0, 0, 0], [-12, 14, 10], [-8, 10, 8], [0, 0, 0]]);
    track(tr, vrm, 'rightHand', t, [[0, 0, 0], [-12, -14, -10], [-8, -10, -8], [0, 0, 0]]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.5);
    addRelaxedFingers(tr, vrm, 'right', t, 0.5);
    clips.beat_both_present = new THREE.AnimationClip('beat_both_present', 1.7, tr);
  }

  // 4. Self-Reference Hand-to-Chest ("I / Kei / Leave it to me") (1.8s)
  {
    const t = [0, 0.55, 1.25, 1.8];
    const tr = [];
    track(tr, vrm, 'spine', t, [[0, 0, 0], [2, -3, 1], [2, -2, 1], [0, 0, 0]]);
    track(tr, vrm, 'head', t, [[0, 0, 0], [3, -2, -3], [4, -1, -2], [0, 0, 0]]);
    track(tr, vrm, 'rightUpperArm', t, [[0, 0, 68], [8, 14, 66], [6, 12, 67], [0, 0, 68]]);
    track(tr, vrm, 'rightLowerArm', t, [[10, 14, -16], [96, 18, -132], [92, 16, -128], [10, 14, -16]]);
    track(tr, vrm, 'rightHand', t, [[0, 0, 0], [18, -12, 14], [16, -10, 12], [0, 0, 0]]);
    track(tr, vrm, 'leftUpperArm', t, t.map(() => [0, 0, -70]));
    track(tr, vrm, 'leftLowerArm', t, t.map(() => [8, -14, 12]));
    addRelaxedFingers(tr, vrm, 'right', t, 0.75);
    addRelaxedFingers(tr, vrm, 'left', t, 0.9);
    clips.beat_chest_self = new THREE.AnimationClip('beat_chest_self', 1.8, tr);
  }

  // 5. Questioning / Curious Head Tilt ("Hmm? / Shall we?") (1.6s)
  {
    const t = [0, 0.5, 1.15, 1.6];
    const tr = [];
    track(tr, vrm, 'spine', t, [[0, 0, 0], [2, 0, 2], [2, 0, 2], [0, 0, 0]]);
    track(tr, vrm, 'neck', t, [[0, 0, 0], [-2, 2, 4], [-2, 2, 4], [0, 0, 0]]);
    track(tr, vrm, 'head', t, [[0, 0, 0], [-4, 3, 9], [-3, 2, 8], [0, 0, 0]]);
    track(tr, vrm, 'leftUpperArm', t, [[0, 0, -70], [-4, 0, -67], [-3, 0, -68], [0, 0, -70]]);
    track(tr, vrm, 'rightUpperArm', t, [[0, 0, 70], [-4, 0, 67], [-3, 0, 68], [0, 0, 70]]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.85);
    addRelaxedFingers(tr, vrm, 'right', t, 0.85);
    clips.micro_head_tilt_curious = new THREE.AnimationClip('micro_head_tilt_curious', 1.6, tr);
  }

  // 6. Coat-Safe Chin Contemplation ("Let me check that parameter...") (2.1s)
  {
    const t = [0, 0.6, 1.55, 2.1];
    const tr = [];
    track(tr, vrm, 'spine', t, [[0, 0, 0], [3, 3, -1], [3, 2, -1], [0, 0, 0]]);
    track(tr, vrm, 'head', t, [[0, 0, 0], [5, 4, -4], [6, 3, -5], [0, 0, 0]]);
    track(tr, vrm, 'rightUpperArm', t, [[0, 0, 68], [6, 18, 56], [5, 18, 57], [0, 0, 68]]);
    track(tr, vrm, 'rightLowerArm', t, [[10, 14, -16], [88, 14, -142], [90, 14, -144], [10, 14, -16]]);
    track(tr, vrm, 'rightHand', t, [[0, 0, 0], [-24, -10, -12], [-22, -10, -10], [0, 0, 0]]);
    track(tr, vrm, 'leftUpperArm', t, t.map(() => [4, -6, -70]));
    track(tr, vrm, 'leftLowerArm', t, t.map(() => [24, -22, 18]));
    addRelaxedFingers(tr, vrm, 'right', t, 0.95);
    addRelaxedFingers(tr, vrm, 'left', t, 0.95);
    clips.micro_chin_ponder = new THREE.AnimationClip('micro_chin_ponder', 2.1, tr);
  }

  // 7. Engaged Forward Lean ("Here is the key point...") (1.8s)
  {
    const t = [0, 0.55, 1.25, 1.8];
    const tr = [];
    track(tr, vrm, 'spine', t, [[0, 0, 0], [7, 0, 0], [6, 0, 0], [0, 0, 0]]);
    track(tr, vrm, 'chest', t, [[0, 0, 0], [5, 0, 0], [4, 0, 0], [0, 0, 0]]);
    track(tr, vrm, 'neck', t, [[0, 0, 0], [-4, 0, 0], [-3, 0, 0], [0, 0, 0]]);
    track(tr, vrm, 'head', t, [[0, 0, 0], [-6, 0, -2], [-5, 0, 1], [0, 0, 0]]);
    track(tr, vrm, 'rightUpperArm', t, [[0, 0, 68], [-10, 8, 62], [-8, 6, 64], [0, 0, 68]]);
    track(tr, vrm, 'rightLowerArm', t, [[10, 14, -16], [42, 18, -58], [34, 16, -48], [10, 14, -16]]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.85);
    addRelaxedFingers(tr, vrm, 'right', t, 0.65);
    clips.micro_lean_engage = new THREE.AnimationClip('micro_lean_engage', 1.8, tr);
  }

  // 8. Clause-Boundary Breath & Shoulder Settle (1.5s)
  {
    const t = [0, 0.5, 1.0, 1.5];
    const tr = [];
    track(tr, vrm, 'chest', t, [[0, 0, 0], [-2, 0, 0], [2, 0, 0], [0, 0, 0]]);
    track(tr, vrm, 'leftShoulder', t, [[0, 0, 0], [0, 0, 4], [0, 0, -2], [0, 0, 0]]);
    track(tr, vrm, 'rightShoulder', t, [[0, 0, 0], [0, 0, -4], [0, 0, 2], [0, 0, 0]]);
    track(tr, vrm, 'head', t, [[0, 0, 0], [-2, 2, 0], [2, 0, 0], [0, 0, 0]]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.85);
    addRelaxedFingers(tr, vrm, 'right', t, 0.85);
    clips.micro_breath_settle = new THREE.AnimationClip('micro_breath_settle', 1.5, tr);
  }

  return clips;
}

/**
 * Strips lower-body tracks (`hips`, `UpperLeg`, `LowerLeg`, `Foot`, `Toes`) and all
 * `.position` tracks from a full-body `.vrma` clip so it becomes a pure Upper-Body
 * Quaternion Overlay Clip that blends cleanly over standing or seated base postures!
 */
export function makeUpperBodyOverlayClip(sourceClip, vrm, newName = null) {
  const lowerBoneNames = [
    'hips',
    'leftUpperLeg',
    'rightUpperLeg',
    'leftLowerLeg',
    'rightLowerLeg',
    'leftFoot',
    'rightFoot',
    'leftToes',
    'rightToes',
  ]
    .map((b) => vrm.humanoid?.getNormalizedBoneNode(b)?.name)
    .filter(Boolean);

  const upperTracks = [];
  for (const t of sourceClip.tracks) {
    if (!t.name.endsWith('.quaternion')) continue;
    if (t.name.startsWith('lookAtQuaternionProxy.')) continue;
    if (lowerBoneNames.some((lb) => t.name.startsWith(`${lb}.`))) continue;
    upperTracks.push(t.clone());
  }

  const clip = new THREE.AnimationClip(newName || `upper_${sourceClip.name}`, sourceClip.duration, upperTracks);
  return clip;
}
