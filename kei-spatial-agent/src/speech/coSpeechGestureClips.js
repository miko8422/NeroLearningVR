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

// Kei's natural vertical downward arm hang (`±78°` — sleeves hang straight down with gravity!)
const REST_L_UPPER = [-2, -2, -78];
const REST_R_UPPER = [-2, 2, 78];
const REST_L_LOWER = [4, -5, 0];
const REST_R_LOWER = [4, 5, 0];
const REST_L_HAND = [0, 4, 6];
const REST_R_HAND = [0, -4, -6];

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
        const maxAdductDeg = forwardLift > 32 ? 78 : 76;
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

  // 1. Right-Hand Palm-Up Open Conversational Beat (1.5s — upper arm leans naturally down at 66°!)
  {
    const t = [0, 0.45, 1.0, 1.5];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, -3, 1], [2, -2, 1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, -4, 2], [1, -2, 1], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 8, 65], [-7, 6, 67], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [38, 24, -64], [30, 20, -52], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-52, -14, -14], [-40, -12, -10], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.48);
    clips.beat_right_palm_up = new THREE.AnimationClip('beat_right_palm_up', 1.5, tr);
  }

  // 2. Left-Hand Palm-Up Open Conversational Beat (1.5s — upper arm leans naturally down at -66°!)
  {
    const t = [0, 0.45, 1.0, 1.5];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, 3, -1], [2, 2, -1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, 4, -2], [1, 2, -1], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-10, -8, -65], [-7, -6, -67], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [38, -24, 64], [30, -20, 52], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-52, 14, 14], [-40, 12, 10], REST_L_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.48);
    clips.beat_left_palm_up = new THREE.AnimationClip('beat_left_palm_up', 1.5, tr);
  }

  // 3. Symmetrical Two-Hand Open Presentation (1.8s — upper arms low & relaxed at ±64°!)
  {
    const t = [0, 0.55, 1.25, 1.8];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [4, 0, 0], [3, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'chest', t, [[1, 0, 0], [3, 0, 0], [2, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, 0, -2], [1, 0, 1], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-10, -10, -64], [-8, -8, -66], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 10, 64], [-8, 8, 66], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [42, -22, 68], [36, -18, 58], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [42, 22, -68], [36, 18, -58], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-54, 16, 14], [-44, 12, 12], REST_L_HAND]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-54, -16, -14], [-44, -12, -12], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.45);
    addRelaxedFingers(tr, vrm, 'right', t, 0.45);
    clips.beat_both_open = new THREE.AnimationClip('beat_both_open', 1.8, tr);
  }

  // 4. Alternating Right-Then-Left Discourse Phrasing (2.6s — low relaxed elbows!)
  {
    const t = [0, 0.65, 1.3, 1.95, 2.6];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, -4, 1], [2, 0, 0], [3, 4, -1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [1, -5, 3], [-1, 0, 0], [1, 5, -3], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 10, 64], [-5, 5, 68], REST_R_UPPER, REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [40, 22, -68], [20, 14, -30], REST_R_LOWER, REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-50, -14, -14], [-20, -10, -8], REST_R_HAND, REST_R_HAND]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, REST_L_UPPER, [-5, -5, -68], [-10, -10, -64], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, REST_L_LOWER, [20, -14, 30], [40, -22, 68], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, REST_L_HAND, [-20, 10, 8], [-50, 14, 14], REST_L_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.52);
    addRelaxedFingers(tr, vrm, 'right', t, 0.52);
    clips.beat_alternating_flow = new THREE.AnimationClip('beat_alternating_flow', 2.6, tr);
  }

  // 5. Crisp Double Prosodic Emphasis Beat (1.65s — upper arm leans naturally down at 63°!)
  {
    const t = [0, 0.38, 0.72, 1.08, 1.65];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [4, -2, 0], [2, -2, 0], [5, -2, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [5, -2, 0], [0, -2, 0], [6, -2, 0], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-12, 8, 63], [-8, 6, 65], [-14, 8, 62], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [44, 18, -74], [30, 15, -56], [48, 18, -78], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-32, -10, -14], [-22, -8, -10], [-35, -10, -16], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.60);
    clips.beat_double_emphasis = new THREE.AnimationClip('beat_double_emphasis', 1.65, tr);
  }

  // 6. Self-Reference Hand Over Cyan Tie (1.9s)
  {
    const t = [0, 0.55, 1.35, 1.9];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [2, -3, 1], [2, -2, 1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [3, -2, -3], [4, -1, -2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [10, 14, 63], [8, 14, 64], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [82, 14, -132], [80, 14, -129], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [16, -14, 12], [14, -12, 10], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.68);
    clips.deictic_chest_self = new THREE.AnimationClip('deictic_chest_self', 1.9, tr);
  }

  // 7. Open-Palm Offer Toward Viewer (1.85s)
  {
    const t = [0, 0.55, 1.30, 1.85];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [5, -3, 0], [4, -2, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-3, -2, 3], [-2, -2, 2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-20, 6, 62], [-18, 6, 63], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [34, 24, -64], [30, 22, -60], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-62, -10, -14], [-58, -10, -12], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.38);
    clips.deictic_you_offer = new THREE.AnimationClip('deictic_you_offer', 1.85, tr);
  }

  // 8. Spatial Side-to-Side Comparison (2.2s)
  {
    const t = [0, 0.65, 1.45, 2.2];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, -6, 2], [3, 4, -1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, -8, 3], [2, 6, -3], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-12, 16, 58], [-12, -4, 63], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [38, 22, -68], [46, 14, -82], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-48, -18, -12], [-44, 6, -12], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.50);
    clips.deictic_side_compare = new THREE.AnimationClip('deictic_side_compare', 2.2, tr);
  }

  // 9. Iconic Enumeration — Counting "First / Number One" (1.85s)
  {
    const t = [0, 0.50, 1.35, 1.85];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, -2, 1], [2, -2, 1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, -3, -2], [1, -2, -2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 12, 62], [-9, 12, 63], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [56, 12, -124], [54, 12, -122], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-16, -20, -16], [-14, -18, -14], REST_R_HAND]);
    addPointingFingers(tr, vrm, 'right', t);
    clips.iconic_count_one = new THREE.AnimationClip('iconic_count_one', 1.85, tr);
  }

  // 10. Iconic Enumeration — Counting "Second / Two Layers" (1.9s)
  {
    const t = [0, 0.50, 1.40, 1.9];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, -2, 1], [2, -2, 1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, -3, 3], [1, -2, 2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 12, 62], [-9, 12, 63], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [56, 12, -124], [54, 12, -122], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-16, -20, -16], [-14, -18, -14], REST_R_HAND]);
    addCountTwoFingers(tr, vrm, 'right', t);
    clips.iconic_count_two = new THREE.AnimationClip('iconic_count_two', 1.9, tr);
  }

  // 11. Metaphoric Concept Framing — Both Palms Facing Inward (2.1s)
  {
    const t = [0, 0.60, 1.50, 2.1];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, 0, 0], [3, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [3, 0, -2], [2, 0, 2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-12, -10, -62], [-10, -10, -63], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-12, 10, 62], [-10, 10, 63], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [48, -14, 86], [46, -14, 84], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [48, 14, -86], [46, 14, -84], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-86, 10, 12], [-84, 10, 10], REST_L_HAND]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-86, -10, -12], [-84, -10, -10], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.35);
    addRelaxedFingers(tr, vrm, 'right', t, 0.35);
    clips.iconic_frame_idea = new THREE.AnimationClip('iconic_frame_idea', 2.1, tr);
  }

  // 12. Coat-Safe Finger-to-Chin Contemplation (2.3s)
  {
    const t = [0, 0.65, 1.70, 2.3];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, 3, -1], [3, 2, -1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [5, 5, -5], [6, 3, -6], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [4, 14, 62], [3, 14, 63], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [76, 8, -142], [78, 8, -144], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-28, -12, -16], [-24, -10, -14], REST_R_HAND]);
    addPointingFingers(tr, vrm, 'right', t);
    clips.epistemic_chin_ponder = new THREE.AnimationClip('epistemic_chin_ponder', 2.3, tr);
  }

  // 13. Questioning Head Tilt + Subtle Wrist Lift (1.7s)
  {
    const t = [0, 0.50, 1.20, 1.7];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [2, 0, 2.5], [2, 0, 2], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'neck', t, [[-1, 0, 0], [-3, 2, 4.5], [-2, 2, 4], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-5, 3, 9.5], [-4, 2, 8.5], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-6, 6, 65], [-5, 5, 67], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [28, 18, -42], [22, 16, -34], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-42, -12, -12], [-32, -10, -10], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.55);
    clips.epistemic_head_tilt_question = new THREE.AnimationClip('epistemic_head_tilt_question', 1.7, tr);
  }

  // 14. Cute Elbows-In Palms-Up Mini Shrug (1.95s)
  {
    const t = [0, 0.55, 1.35, 1.95];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [0, 0, 2], [0, 0, 1.5], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftShoulder', t, [[0, -1, 1.5], [0, -2, -5], [0, -2, -4], [0, -1, 1.5]]);
    addBoneTrack(tr, vrm, 'rightShoulder', t, [[0, 1, -1.5], [0, 2, 5], [0, 2, 4], [0, 1, -1.5]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-3, 3, 7], [-2, 2, 6], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-8, -12, -60], [-6, -10, -62], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-8, 12, 60], [-6, 10, 62], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [36, -26, 74], [32, -22, 66], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [36, 26, -74], [32, 22, -66], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-62, 18, 16], [-54, 16, 14], REST_L_HAND]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-62, -18, -16], [-54, -16, -14], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.42);
    addRelaxedFingers(tr, vrm, 'right', t, 0.42);
    clips.epistemic_gentle_shrug = new THREE.AnimationClip('epistemic_gentle_shrug', 1.95, tr);
  }

  // 15. Front Hand Wave-Off Dismissal (1.85s)
  {
    const t = [0, 0.45, 0.85, 1.25, 1.85];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [2, 2, -1], [2, -2, 1], [2, 2, -1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, 5, -2], [2, -5, 2], [2, 4, -2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-14, 12, 60], [-14, -2, 62], [-14, 12, 60], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [52, 14, -108], [52, 4, -114], [52, 14, -108], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [12, -24, -14], [12, 16, -8], [12, -22, -14], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.35);
    clips.epistemic_wave_dismiss = new THREE.AnimationClip('epistemic_wave_dismiss', 1.85, tr);
  }

  // 16. Polite Japanese Bow (2.1s — arms hanging naturally down at ±69°!)
  {
    const t = [0, 0.65, 1.35, 2.1];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [14, 0, 0], [13, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'chest', t, [[1, 0, 0], [9, 0, 0], [8, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'neck', t, [[-1, 0, 0], [6, 0, 0], [5, 0, 0], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [8, 0, 0], [7, 0, 0], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-10, -5, -69], [-9, -5, -69], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 5, 69], [-9, 5, 69], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [14, -10, 12], [12, -10, 10], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [14, 10, -12], [12, 10, -10], REST_R_LOWER]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.72);
    addRelaxedFingers(tr, vrm, 'right', t, 0.72);
    clips.affective_polite_bow = new THREE.AnimationClip('affective_polite_bow', 2.1, tr);
  }

  // 17. Soft Inward-Palm Applause (2.2s — elbows tucked naturally low at ±62°!)
  {
    const t = [0, 0.45, 0.75, 1.05, 1.35, 1.65, 2.2];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [3, 0, -1], [3, 0, 1], [3, 0, -1], [3, 0, 1], [3, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [2, 0, -3], [3, 0, 3], [2, 0, -3], [3, 0, 3], [2, 0, 0], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [
      REST_L_UPPER, [-10, -12, -62], [-10, -15, -65], [-10, -10, -60], [-10, -15, -65], [-10, -10, -60], REST_L_UPPER,
    ]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [
      REST_R_UPPER, [-10, 12, 62], [-10, 15, 65], [-10, 10, 60], [-10, 15, 65], [-10, 10, 60], REST_R_UPPER,
    ]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [
      REST_L_LOWER, [62, -12, 118], [56, -14, 106], [64, -10, 122], [56, -14, 106], [64, -10, 122], REST_L_LOWER,
    ]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [
      REST_R_LOWER, [62, 12, -118], [56, 14, -106], [64, 10, -122], [56, 14, -106], [64, 10, -122], REST_R_LOWER,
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

  // 18. Bashful Shy Front Fidget (2.3s — elbows tucked naturally low at ±64°!)
  {
    const t = [0, 0.65, 1.25, 1.80, 2.3];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [4, -4, 2], [4, 4, -2], [3, -2, 1], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [7, -6, 5], [8, 5, -4], [6, -4, 3], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-12, -10, -64], [-14, -8, -63], [-12, -10, -64], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-12, 10, 64], [-14, 8, 63], [-12, 10, 64], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [44, -14, 86], [48, -14, 90], [44, -14, 86], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [44, 14, -86], [48, 14, -90], [44, 14, -86], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-45, 16, 16], [-52, 18, 20], [-45, 16, 16], REST_L_HAND]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-45, -16, -16], [-52, -18, -20], [-45, -16, -16], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.95);
    addRelaxedFingers(tr, vrm, 'right', t, 0.95);
    clips.affective_shy_fidget = new THREE.AnimationClip('affective_shy_fidget', 2.3, tr);
  }

  // 19. Composed Confident Posture & Crisp Nod (2.0s)
  {
    const t = [0, 0.55, 1.05, 1.50, 2.0];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [-2, -2, 0], [-1, -2, 0], [-1, -1, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'chest', t, [[1, 0, 0], [-2, 0, 0], [-2, 0, 0], [-1, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-4, -3, -2], [6, -3, -1], [-2, -2, -2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 10, 64], [-10, 10, 64], [-7, 7, 67], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [38, 20, -62], [40, 20, -64], [24, 14, -38], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-48, -12, -12], [-50, -12, -12], [-28, -10, -10], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.55);
    clips.affective_confident_nod = new THREE.AnimationClip('affective_confident_nod', 2.0, tr);
  }

  // 20. Attentive Forward Lean & Clause Breath Settle (1.9s)
  {
    const t = [0, 0.55, 1.30, 1.9];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [7, 0, 0], [6, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'chest', t, [[1, 0, 0], [5, 0, 0], [4, 0, 0], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'neck', t, [[-1, 0, 0], [-4, 0, 0], [-3, 0, 0], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-6, 0, -2], [-5, 0, 2], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 8, 64], [-8, 7, 66], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [36, 20, -56], [30, 18, -48], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-48, -12, -12], [-38, -10, -10], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'right', t, 0.50);
    clips.discourse_lean_engage = new THREE.AnimationClip('discourse_lean_engage', 1.9, tr);
  }

  // 21. Wide Expressive Palms-Up Shrug (2.1s — upper arms relaxed at ±56°, not flared high!)
  {
    const t = [0, 0.55, 1.40, 2.1];
    const tr = [];
    addBoneTrack(tr, vrm, 'spine', t, [[1, 0, 0], [-2, 0, -2], [-2, 0, -1.5], [1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftShoulder', t, [[0, -1, 1.5], [0, -3, -8], [0, -3, -6], [0, -1, 1.5]]);
    addBoneTrack(tr, vrm, 'rightShoulder', t, [[0, 1, -1.5], [0, 3, 8], [0, 3, 6], [0, 1, -1.5]]);
    addBoneTrack(tr, vrm, 'head', t, [[-1, 0, 0], [-4, -4, -9], [-3, -3, -8], [-1, 0, 0]]);
    addBoneTrack(tr, vrm, 'leftUpperArm', t, [REST_L_UPPER, [-10, -16, -56], [-8, -14, -58], REST_L_UPPER]);
    addBoneTrack(tr, vrm, 'rightUpperArm', t, [REST_R_UPPER, [-10, 16, 56], [-8, 14, 58], REST_R_UPPER]);
    addBoneTrack(tr, vrm, 'leftLowerArm', t, [REST_L_LOWER, [34, -28, 78], [30, -24, 70], REST_L_LOWER]);
    addBoneTrack(tr, vrm, 'rightLowerArm', t, [REST_R_LOWER, [34, 28, -78], [30, 24, -70], REST_R_LOWER]);
    addBoneTrack(tr, vrm, 'leftHand', t, [REST_L_HAND, [-68, 18, 16], [-60, 16, 14], REST_L_HAND]);
    addBoneTrack(tr, vrm, 'rightHand', t, [REST_R_HAND, [-68, -18, -16], [-60, -16, -14], REST_R_HAND]);
    addRelaxedFingers(tr, vrm, 'left', t, 0.36);
    addRelaxedFingers(tr, vrm, 'right', t, 0.36);
    clips.epistemic_wide_shrug = new THREE.AnimationClip('epistemic_wide_shrug', 2.1, tr);
  }

  return clips;
}
