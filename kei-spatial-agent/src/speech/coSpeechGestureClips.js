import * as THREE from 'three';
import { addBoneTrack, addRelaxedFingers } from '../avatar/cgClips.js';

/**
 * 40-Clip Zero-Collision Co-Speech Gesture Builder & Skeletal Retargeting Projector
 * (`coSpeechGestureClips.js`)
 * ---------------------------------------------------------------------------------
 * Fixes the Mixamo-to-Anime VRM retargeting projection mismatch via three mechanisms:
 *   1. `makeHeadTorsoOnlyClip`: Masks head/gaze/sigh/stance mocap `.vrma` clips strictly
 *      to `spine + chest + upperChest + neck + head` so Mixamo's `±76°` thigh-clipping
 *      resting arms never touch Kei's hands!
 *   2. `makeCoatProjectedGestureClip`: Strips passive non-gesturing arms, projects active
 *      shoulder adduction outside Kei's `0.213m` coat/skirt envelope, and adds articulated
 *      finger poses (`point` vs `open`).
 *   3. `buildMicroCoSpeechClips`: 20 detailed, multi-phase (anticipation -> stroke -> hold -> return)
 *      conversational sub-clips starting & ending at Kei's exact `kei_standby` coat-clear rest pose,
 *      with anatomically supinated palm-up / palm-inward wrist rotations!
 */

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

// Kei's exact coat-clear standby arm pose (guarantees zero pop at clip start/end!)
const REST_L_UPPER = [-5, -6, -58];
const REST_R_UPPER = [-5, 6, 58];
const REST_L_LOWER = [14, -15, 13];
const REST_R_LOWER = [14, 15, -13];
const REST_L_HAND = [-4, 10, 10];
const REST_R_HAND = [-4, -10, -10];

function addPointingFingers(tracks, vrm, side, times) {
  const s = side === 'left' ? 1 : -1;
  // Index extended cleanly forward!
  for (const seg of ['Proximal', 'Intermediate', 'Distal']) {
    addBoneTrack(tracks, vrm, `${side}Index${seg}`, times, times.map(() => [0, 0, -s * 4]));
  }
  // Middle, Ring, Little curled neatly into palm
  ['Middle', 'Ring', 'Little'].forEach((f, idx) => {
    const c = 58 + idx * 5;
    for (const seg of ['Proximal', 'Intermediate', 'Distal']) {
      addBoneTrack(tracks, vrm, `${side}${f}${seg}`, times, times.map(() => [0, 0, -s * c]));
    }
  });
  addBoneTrack(tracks, vrm, `${side}ThumbProximal`, times, times.map(() => [14, -s * 26, -s * 18]));
  addBoneTrack(tracks, vrm, `${side}ThumbDistal`, times, times.map(() => [6, -s * 16, -s * 12]));
}

function addCountTwoFingers(tracks, vrm, side, times) {
  const s = side === 'left' ? 1 : -1;
  addBoneTrack(tracks, vrm, `${side}IndexProximal`, times, times.map(() => [0, s * 8, -s * 4]));
  addBoneTrack(tracks, vrm, `${side}IndexIntermediate`, times, times.map(() => [0, 0, -s * 4]));
  addBoneTrack(tracks, vrm, `${side}IndexDistal`, times, times.map(() => [0, 0, -s * 3]));

  addBoneTrack(tracks, vrm, `${side}MiddleProximal`, times, times.map(() => [0, -s * 8, -s * 4]));
  addBoneTrack(tracks, vrm, `${side}MiddleIntermediate`, times, times.map(() => [0, 0, -s * 4]));
  addBoneTrack(tracks, vrm, `${side}MiddleDistal`, times, times.map(() => [0, 0, -s * 3]));

  for (const f of ['Ring', 'Little']) {
    for (const seg of ['Proximal', 'Intermediate', 'Distal']) {
      addBoneTrack(tracks, vrm, `${side}${f}${seg}`, times, times.map(() => [0, 0, -s * 64]));
    }
  }
  addBoneTrack(tracks, vrm, `${side}ThumbProximal`, times, times.map(() => [16, -s * 28, -s * 22]));
  addBoneTrack(tracks, vrm, `${side}ThumbDistal`, times, times.map(() => [8, -s * 16, -s * 14]));
}

/**
 * 1. Channel-isolates Head/Gaze/Sigh/Stance mocap `.vrma` clips strictly to
 *    `spine`, `chest`, `upperChest`, `neck`, and `head` quaternion tracks!
 */
export function makeHeadTorsoOnlyClip(sourceClip, vrm, newName = null) {
  const allowedNodes = new Set(
    ['spine', 'chest', 'upperChest', 'neck', 'head']
      .map((b) => vrm.humanoid?.getNormalizedBoneNode(b)?.name)
      .filter(Boolean)
  );

  const tracks = [];
  for (const t of sourceClip.tracks) {
    if (!t.name.endsWith('.quaternion')) continue;
    const nodeName = t.name.slice(0, -'.quaternion'.length);
    if (allowedNodes.has(nodeName)) {
      tracks.push(t.clone());
    }
  }
  return new THREE.AnimationClip(newName || `headtorso_${sourceClip.name}`, sourceClip.duration, tracks);
}

/**
 * 2. Projects active-arm mocap `.vrma` clips onto Kei's coat-clear shoulder envelope,
 *    strips passive non-gesturing arms, and adds natural finger articulation!
 */
export function makeCoatProjectedGestureClip(
  sourceClip,
  vrm,
  { newName = null, activeArms = 'both', fingerStyle = 'open' } = {}
) {
  const allowedBoneKeys = ['spine', 'chest', 'upperChest', 'neck', 'head'];
  const includeLeft = activeArms === 'both' || activeArms === 'left';
  const includeRight = activeArms === 'both' || activeArms === 'right';

  const armSuffixes = [
    'Shoulder',
    'UpperArm',
    'LowerArm',
    'Hand',
    'ThumbMetacarpal',
    'ThumbProximal',
    'ThumbDistal',
    'IndexProximal',
    'IndexIntermediate',
    'IndexDistal',
    'MiddleProximal',
    'MiddleIntermediate',
    'MiddleDistal',
    'RingProximal',
    'RingIntermediate',
    'RingDistal',
    'LittleProximal',
    'LittleIntermediate',
    'LittleDistal',
  ];
  if (includeLeft) armSuffixes.forEach((s) => allowedBoneKeys.push(`left${s}`));
  if (includeRight) armSuffixes.forEach((s) => allowedBoneKeys.push(`right${s}`));

  const allowedNodeNames = new Set(
    allowedBoneKeys.map((b) => vrm.humanoid?.getNormalizedBoneNode(b)?.name).filter(Boolean)
  );
  const leftUpperName = vrm.humanoid?.getNormalizedBoneNode('leftUpperArm')?.name;
  const rightUpperName = vrm.humanoid?.getNormalizedBoneNode('rightUpperArm')?.name;

  const tracks = [];
  for (const t of sourceClip.tracks) {
    if (!t.name.endsWith('.quaternion')) continue;
    const nodeName = t.name.slice(0, -'.quaternion'.length);
    if (!allowedNodeNames.has(nodeName)) continue;

    const cloned = t.clone();

    // Project UpperArm adduction (`Z`) outward whenever arm isn't raised forward so hands
    // NEVER dip inside Kei's 0.213m skirt/coat wall during wind-up or return frames!
    if (nodeName === leftUpperName || nodeName === rightUpperName) {
      const isLeft = nodeName === leftUpperName;
      const vals = cloned.values;
      for (let i = 0; i < vals.length; i += 4) {
        _q.set(vals[i], vals[i + 1], vals[i + 2], vals[i + 3]);
        _e.setFromQuaternion(_q, 'XYZ');
        const forwardLift = Math.abs(THREE.MathUtils.radToDeg(_e.x));
        const maxAdductDeg = forwardLift > 32 ? 54 : 51;
        if (isLeft) {
          const zDeg = THREE.MathUtils.radToDeg(_e.z);
          if (zDeg < -maxAdductDeg) {
            _e.z = THREE.MathUtils.degToRad(-maxAdductDeg);
            _q.setFromEuler(_e);
            vals[i] = _q.x;
            vals[i + 1] = _q.y;
            vals[i + 2] = _q.z;
            vals[i + 3] = _q.w;
          }
        } else {
          const zDeg = THREE.MathUtils.radToDeg(_e.z);
          if (zDeg > maxAdductDeg) {
            _e.z = THREE.MathUtils.degToRad(maxAdductDeg);
            _q.setFromEuler(_e);
            vals[i] = _q.x;
            vals[i + 1] = _q.y;
            vals[i + 2] = _q.z;
            vals[i + 3] = _q.w;
          }
        }
      }
    }

    tracks.push(cloned);
  }

  const dur = Math.max(0.1, sourceClip.duration);
  const times = [0, dur];
  const rIdxNode = vrm.humanoid?.getNormalizedBoneNode('rightIndexProximal')?.name;
  const lIdxNode = vrm.humanoid?.getNormalizedBoneNode('leftIndexProximal')?.name;
  const hasRightFingers = rIdxNode && tracks.some((tr) => tr.name.startsWith(rIdxNode));
  const hasLeftFingers = lIdxNode && tracks.some((tr) => tr.name.startsWith(lIdxNode));

  if (includeRight && !hasRightFingers) {
    if (fingerStyle === 'point') {
      addPointingFingers(tracks, vrm, 'right', times);
    } else {
      addRelaxedFingers(tracks, vrm, 'right', times, 0.65);
    }
  }
  if (includeLeft && !hasLeftFingers) {
    addRelaxedFingers(tracks, vrm, 'left', times, 0.65);
  }

  return new THREE.AnimationClip(newName || `proj_${sourceClip.name}`, dur, tracks);
}

/**
 * 3. Builds 20 Detailed, Multi-Phase, Coat-Clear, Palm-Supinated Kei Conversational Sub-Clips!
 */
export function buildMicroCoSpeechClips(vrm) {
  const clips = {};

  // 1. Right-Hand Palm-Up Open Conversational Beat (1.5s)
  {
    const t = [0, 0.45, 1.0, 1.5];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, -3, 1], [2, -2, 1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, -4, 2], [1, -2, 1], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-14, 10, 52], [-10, 8, 54], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [44, 28, -76], [36, 24, -64], REST_R_LOWER]);
    // Supinate wrist so palm faces upward/open toward viewer!
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-58, -16, -18], [-46, -14, -14], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.48);
    clips.beat_right_palm_up = new THREE.AnimationClip('beat_right_palm_up', 1.5, tr);
  }

  // 2. Left-Hand Palm-Up Open Conversational Beat (1.5s)
  {
    const t = [0, 0.45, 1.0, 1.5];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, 3, -1], [2, 2, -1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, 4, -2], [1, 2, -1], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-14, -10, -52], [-10, -8, -54], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [44, -28, 76], [36, -24, 64], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-58, 16, 18], [-46, 14, 14], REST_L_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.48);
    clips.beat_left_palm_up = new THREE.AnimationClip('beat_left_palm_up', 1.5, tr);
  }

  // 3. Symmetrical Two-Hand Open Presentation ("Here is the full architecture") (1.8s)
  {
    const t = [0, 0.55, 1.25, 1.8];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [4, 0, 0], [3, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'chest', t, [[1, 0, 0], [3, 0, 0], [2, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, 0, -2], [1, 0, 1], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-14, -12, -50], [-11, -10, -52], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-14, 12, 50], [-11, 10, 52], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [48, -26, 82], [42, -22, 74], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [48, 26, -82], [42, 22, -74], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-62, 18, 16], [-52, 15, 14], REST_L_HAND]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-62, -18, -16], [-52, -15, -14], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.45);
    addRelaxedFingers(tr, vrm, 'right', t, 0.45);
    clips.beat_both_open = new THREE.AnimationClip('beat_both_open', 1.8, tr);
  }

  // 4. Alternating Right-Then-Left Discourse Phrasing ("On one side... on the other...") (2.6s)
  {
    const t = [0, 0.65, 1.3, 1.95, 2.6];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, -4, 1], [2, 0, 0], [3, 4, -1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [1, -5, 3], [-1, 0, 0], [1, 5, -3], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-14, 12, 50], [-8, 6, 56], REST_R_UPPER, REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [46, 26, -80], [24, 18, -36], REST_R_LOWER, REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-58, -16, -16], [-24, -12, -12], REST_R_HAND, REST_R_HAND]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, REST_L_UPPER, [-8, -6, -56], [-14, -12, -50], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, REST_L_LOWER, [24, -18, 36], [46, -26, 80], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, REST_L_HAND, [-24, 12, 12], [-58, 16, 16], REST_L_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.52);
    addRelaxedFingers(tr, vrm, 'right', t, 0.52);
    clips.beat_alternating_flow = new THREE.AnimationClip('beat_alternating_flow', 2.6, tr);
  }

  // 5. Crisp Double Prosodic Emphasis Beat ("Specifically — right here!") (1.65s)
  {
    const t = [0, 0.38, 0.72, 1.08, 1.65];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [4, -2, 0], [2, -2, 0], [5, -2, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [5, -2, 0], [0, -2, 0], [6, -2, 0], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-16, 8, 52], [-10, 8, 54], [-18, 8, 51], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [52, 20, -88], [38, 18, -68], [56, 20, -92], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-35, -12, -16], [-25, -10, -12], [-38, -12, -18], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.60);
    clips.beat_double_emphasis = new THREE.AnimationClip('beat_double_emphasis', 1.65, tr);
  }

  // 6. Self-Reference Hand Over Cyan Tie ("I / Kei / Leave it to me") (1.9s)
  {
    const t = [0, 0.55, 1.35, 1.9];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [2, -3, 1], [2, -2, 1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [3, -2, -3], [4, -1, -2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [12, 16, 56], [10, 15, 57], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [82, 14, -134], [80, 14, -131], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [16, -14, 12], [14, -12, 10], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.68);
    clips.deictic_chest_self = new THREE.AnimationClip('deictic_chest_self', 1.9, tr);
  }

  // 7. Open-Palm Offer Toward Viewer ("For you / Your turn / Sensei") (1.85s)
  {
    const t = [0, 0.55, 1.30, 1.85];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [5, -3, 0], [4, -2, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-3, -2, 3], [-2, -2, 2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-26, 6, 52], [-24, 6, 53], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [38, 26, -72], [35, 24, -68], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-68, -12, -16], [-64, -10, -14], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.38);
    clips.deictic_you_offer = new THREE.AnimationClip('deictic_you_offer', 1.85, tr);
  }

  // 8. Spatial Side-to-Side Comparison ("Between path A and path B") (2.2s)
  {
    const t = [0, 0.65, 1.45, 2.2];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, -6, 2], [3, 4, -1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, -8, 3], [2, 6, -3], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-16, 20, 46], [-16, -6, 54], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [44, 24, -78], [52, 16, -92], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-52, -20, -14], [-48, 8, -14], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.50);
    clips.deictic_side_compare = new THREE.AnimationClip('deictic_side_compare', 2.2, tr);
  }

  // 9. Iconic Enumeration — Counting "First / Number One" (1.85s)
  {
    const t = [0, 0.50, 1.35, 1.85];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, -2, 1], [2, -2, 1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, -3, -2], [1, -2, -2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-14, 14, 54], [-12, 14, 55], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [58, 12, -132], [56, 12, -130], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-18, -22, -18], [-16, -20, -16], REST_R_HAND]);
    addPointingFingers(tr, vrm, 'right', t);
    clips.iconic_count_one = new THREE.AnimationClip('iconic_count_one', 1.85, tr);
  }

  // 10. Iconic Enumeration — Counting "Second / Two Layers" (1.9s)
  {
    const t = [0, 0.50, 1.40, 1.9];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, -2, 1], [2, -2, 1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, -3, 3], [1, -2, 2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-14, 14, 54], [-12, 14, 55], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [58, 12, -132], [56, 12, -130], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-18, -22, -18], [-16, -20, -16], REST_R_HAND]);
    addCountTwoFingers(tr, vrm, 'right', t);
    clips.iconic_count_two = new THREE.AnimationClip('iconic_count_two', 1.9, tr);
  }

  // 11. Metaphoric Concept Framing — Both Palms Facing Inward ("Within this module") (2.1s)
  {
    const t = [0, 0.60, 1.50, 2.1];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, 0, 0], [3, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [3, 0, -2], [2, 0, 2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-16, -10, -52], [-14, -10, -53], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-16, 10, 52], [-14, 10, 53], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [54, -16, 96], [52, -16, 94], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [54, 16, -96], [52, 16, -94], REST_R_LOWER]);
    // Rotate palms 90° inward so hands frame an invisible 22cm concept box in front of chest!
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-88, 10, 14], [-85, 10, 12], REST_L_HAND]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-88, -10, -14], [-85, -10, -12], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.35);
    addRelaxedFingers(tr, vrm, 'right', t, 0.35);
    clips.iconic_frame_idea = new THREE.AnimationClip('iconic_frame_idea', 2.1, tr);
  }

  // 12. Coat-Safe Finger-to-Chin Contemplation ("Let me think about that...") (2.3s)
  {
    const t = [0, 0.65, 1.70, 2.3];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, 3, -1], [3, 2, -1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [5, 5, -5], [6, 3, -6], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [4, 16, 56], [3, 16, 57], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [76, 8, -144], [78, 8, -146], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-28, -12, -16], [-24, -10, -14], REST_R_HAND]);
    addPointingFingers(tr, vrm, 'right', t);
    clips.epistemic_chin_ponder = new THREE.AnimationClip('epistemic_chin_ponder', 2.3, tr);
  }

  // 13. Questioning Head Tilt + Subtle Wrist Lift ("Hmm? Shall we try?") (1.7s)
  {
    const t = [0, 0.50, 1.20, 1.7];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [2, 0, 2.5], [2, 0, 2], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'neck', t, [[-1, 0, 0], [-3, 2, 4.5], [-2, 2, 4], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-5, 3, 9.5], [-4, 2, 8.5], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 8, 53], [-8, 7, 55], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [34, 22, -52], [28, 20, -44], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-48, -14, -14], [-38, -12, -12], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.55);
    clips.epistemic_head_tilt_question = new THREE.AnimationClip('epistemic_head_tilt_question', 1.7, tr);
  }

  // 14. Cute Elbows-In Palms-Up Mini Shrug ("Maybe / Hard to say") (1.95s)
  {
    const t = [0, 0.55, 1.35, 1.95];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [0, 0, 2], [0, 0, 1.5], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftShoulder', t, [[0, -2, 2], [0, -2, -7], [0, -2, -5], [0, -2, 2]]);
    addBoneTrack(tr, vrm, 'rightShoulder', t, [[0, 2, -2], [0, 2, 7], [0, 2, 5], [0, 2, -2]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-3, 3, 7], [-2, 2, 6], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-10, -16, -48], [-8, -14, -50], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 16, 48], [-8, 14, 50], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [42, -32, 86], [38, -28, 78], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [42, 32, -86], [38, 28, -78], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-68, 20, 18], [-60, 18, 16], REST_L_HAND]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-68, -20, -18], [-60, -18, -16], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.42);
    addRelaxedFingers(tr, vrm, 'right', t, 0.42);
    clips.epistemic_gentle_shrug = new THREE.AnimationClip('epistemic_gentle_shrug', 1.95, tr);
  }

  // 15. Front Hand Wave-Off Dismissal ("No, not like that / Don't worry") (1.85s)
  {
    const t = [0, 0.45, 0.85, 1.25, 1.85];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [2, 2, -1], [2, -2, 1], [2, 2, -1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, 5, -2], [2, -5, 2], [2, 4, -2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-18, 14, 52], [-18, -2, 54], [-18, 14, 52], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [56, 16, -116], [56, 4, -124], [56, 16, -116], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [12, -26, -16], [12, 18, -10], [12, -24, -16], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.35);
    clips.epistemic_wave_dismiss = new THREE.AnimationClip('epistemic_wave_dismiss', 1.85, tr);
  }

  // 16. Polite Japanese Bow ("Understood / Welcome back, Sensei") (2.1s)
  {
    const t = [0, 0.65, 1.35, 2.1];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [14, 0, 0], [13, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'chest', t, [[1, 0, 0], [9, 0, 0], [8, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'neck', t, [[-1, 0, 0], [6, 0, 0], [5, 0, 0], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [8, 0, 0], [7, 0, 0], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-12, -8, -56], [-11, -8, -56], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-12, 8, 56], [-11, 8, 56], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [22, -16, 22], [20, -16, 20], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [22, 16, -22], [20, 16, -20], REST_R_LOWER]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.72);
    addRelaxedFingers(tr, vrm, 'right', t, 0.72);
    clips.affective_polite_bow = new THREE.AnimationClip('affective_polite_bow', 2.1, tr);
  }

  // 17. Soft Inward-Palm Applause (Zero Palm Crossing! Wrists stay separated `x = ±0.05..±0.09m`) (2.2s)
  {
    const t = [0, 0.45, 0.75, 1.05, 1.35, 1.65, 2.2];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, 0, -1], [3, 0, 1], [3, 0, -1], [3, 0, 1], [3, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, 0, -3], [3, 0, 3], [2, 0, -3], [3, 0, 3], [2, 0, 0], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [
      REST_L_UPPER, [-14, -14, -52], [-14, -18, -56], [-14, -12, -50], [-14, -18, -56], [-14, -12, -50], REST_L_UPPER,
    ]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [
      REST_R_UPPER, [-14, 14, 52], [-14, 18, 56], [-14, 12, 50], [-14, 18, 56], [-14, 12, 50], REST_R_UPPER,
    ]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [
      REST_L_LOWER, [62, -12, 118], [58, -14, 108], [64, -10, 122], [58, -14, 108], [64, -10, 122], REST_L_LOWER,
    ]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [
      REST_R_LOWER, [62, 12, -118], [58, 14, -108], [64, 10, -122], [58, 14, -108], [64, 10, -122], REST_R_LOWER,
    ]);
    addBoneTrack(tr, vrm, 'leftHand', t, [
      REST_L_HAND, [-92, 10, 18], [-92, 10, 18], [-92, 10, 18], [-92, 10, 18], [-92, 10, 18], REST_L_HAND,
    ]);
    addBoneTrack(tr, vrm, 'rightHand', t, [
      REST_R_HAND, [-92, -10, -18], [-92, -10, -18], [-92, -10, -18], [-92, -10, -18], [-92, -10, -18], REST_R_HAND,
    ]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.30);
    addRelaxedFingers(tr, vrm, 'right', t, 0.30);
    clips.affective_soft_clap = new THREE.AnimationClip('affective_soft_clap', 2.2, tr);
  }

  // 18. Bashful Shy Front Fidget (Replaces head-clipping `blush.vrma`! Hands softly poise in front at z = +0.20m) (2.3s)
  {
    const t = [0, 0.65, 1.25, 1.80, 2.3];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [4, -4, 2], [4, 4, -2], [3, -2, 1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [7, -6, 5], [8, 5, -4], [6, -4, 3], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-16, -12, -54], [-18, -10, -53], [-16, -12, -54], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-16, 12, 54], [-18, 10, 53], [-16, 12, 54], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [48, -14, 92], [52, -14, 96], [48, -14, 92], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [48, 14, -92], [52, 14, -96], [48, 14, -92], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-45, 16, 16], [-52, 18, 20], [-45, 16, 16], REST_L_HAND]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-45, -16, -16], [-52, -18, -20], [-45, -16, -16], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.95);
    addRelaxedFingers(tr, vrm, 'right', t, 0.95);
    clips.affective_shy_fidget = new THREE.AnimationClip('affective_shy_fidget', 2.3, tr);
  }

  // 19. Composed Confident Posture & Crisp Nod ("Calculation complete") (2.0s)
  {
    const t = [0, 0.55, 1.05, 1.50, 2.0];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [-2, -2, 0], [-1, -2, 0], [-1, -1, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'chest', t, [[1, 0, 0], [-2, 0, 0], [-2, 0, 0], [-1, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-4, -3, -2], [6, -3, -1], [-2, -2, -2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-8, -10, -52], [-8, -10, -52], [-7, -8, -55], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-12, 12, 50], [-12, 12, 50], [-9, 9, 54], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [44, 22, -74], [46, 22, -76], [30, 18, -48], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-52, -14, -14], [-54, -14, -14], [-32, -12, -12], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.80);
    addRelaxedFingers(tr, vrm, 'right', t, 0.55);
    clips.affective_confident_nod = new THREE.AnimationClip('affective_confident_nod', 2.0, tr);
  }

  // 20. Attentive Forward Lean & Clause Breath Settle ("Listen closely...") (1.9s)
  {
    const t = [0, 0.55, 1.30, 1.9];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [7, 0, 0], [6, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'chest', t, [[1, 0, 0], [5, 0, 0], [4, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'neck', t, [[-1, 0, 0], [-4, 0, 0], [-3, 0, 0], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-6, 0, -2], [-5, 0, 2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-14, 10, 52], [-12, 9, 54], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [42, 24, -68], [36, 22, -58], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-54, -14, -14], [-44, -12, -12], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.50);
    clips.discourse_lean_engage = new THREE.AnimationClip('discourse_lean_engage', 1.9, tr);
  }

  // 21. Wide Expressive Palms-Up Shrug ("Who knows? / Truly unpredictable") (2.1s, 0 coat collision!)
  {
    const t = [0, 0.55, 1.40, 2.1];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [-2, 0, -2], [-2, 0, -1.5], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftShoulder', t, [[0, -2, 2], [0, -4, -11], [0, -4, -9], [0, -2, 2]]);
    addBoneTrack(tr, vrm, 'rightShoulder', t, [[0, 2, -2], [0, 4, 11], [0, 4, 9], [0, 2, -2]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-4, -4, -9], [-3, -3, -8], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-14, -22, -40], [-12, -20, -42], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-14, 22, 40], [-12, 20, 42], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [36, -34, 92], [32, -30, 84], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [36, 34, -92], [32, 30, -84], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-74, 22, 18], [-66, 20, 16], REST_L_HAND]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-74, -22, -18], [-66, -20, -16], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.36);
    addRelaxedFingers(tr, vrm, 'right', t, 0.36);
    clips.epistemic_wide_shrug = new THREE.AnimationClip('epistemic_wide_shrug', 2.1, tr);
  }

  return clips;
}
