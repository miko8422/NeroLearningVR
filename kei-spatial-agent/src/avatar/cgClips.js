import * as THREE from 'three';

/**
 * Multi-Keyframe Spline `THREE.AnimationClip` Builder for Kei's Iconic CG Poses (`cgClips.js`)
 * --------------------------------------------------------------------------------------------
 * Built on `kei_v1.0.vrm`'s exact VRM 1.0 Normalized Humanoid coordinate system
 * (Forward = +Z, Up = +Y, Left = +X) and played through `THREE.AnimationMixer`
 * with smooth cross-fading alongside our 13 real `.vrma` motion-captured clips!
 *
 * Includes:
 *   1. `cg_lean`    (CG 1): Hands clasped behind lower back, warm shy forward lean & upward gaze
 *   2. `cg_eartuck` (CG 2): Embarrassed right hand brushing silver hair behind her right ear
 *   3. `cg_donut`   (CG 4): Both hands cupping the 3D Pink Frosted Donut right at her mouth
 *   4. `cg_heart`   (CG 6): Both hands & 30 finger bones forming a Two-Hand Heart (`🫶`) over her cyan tie!
 *
 * Also exports `ensureRelaxedFingersOnClip(clip, vrm)` so `.vrma` clips that only contain
 * 18–22 body tracks (`idle_loop`, `idle_sit`, `hang`, `wave`) never leave flat T-pose hands!
 */

const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();

function qFromDeg(rxDeg, ryDeg, rzDeg) {
  _euler.set(
    THREE.MathUtils.degToRad(rxDeg),
    THREE.MathUtils.degToRad(ryDeg),
    THREE.MathUtils.degToRad(rzDeg),
    'XYZ'
  );
  _quat.setFromEuler(_euler);
  return [_quat.x, _quat.y, _quat.z, _quat.w];
}

function addBoneTrack(tracks, vrm, boneName, times, degKeyframes) {
  const node = vrm.humanoid?.getNormalizedBoneNode(boneName);
  if (!node) return;
  const values = [];
  for (const [rx, ry, rz] of degKeyframes) {
    values.push(...qFromDeg(rx, ry, rz));
  }
  tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, values));
}

// Natural soft anime finger curl helper (prevents stiff flat T-pose paddle hands!)
export function addRelaxedFingers(tracks, vrm, side, times, curlScale = 1.0) {
  const s = side === 'left' ? 1 : -1;
  const fingers = ['Index', 'Middle', 'Ring', 'Little'];
  fingers.forEach((f, idx) => {
    const baseCurl = (14 + idx * 5.5) * curlScale;
    for (const seg of ['Proximal', 'Intermediate', 'Distal']) {
      const bone = `${side}${f}${seg}`;
      const kfs = times.map(() => [0, 0, -s * baseCurl]);
      addBoneTrack(tracks, vrm, bone, times, kfs);
    }
  });
  addBoneTrack(
    tracks,
    vrm,
    `${side}ThumbProximal`,
    times,
    times.map(() => [6 * curlScale, -s * 18 * curlScale, -s * 10 * curlScale])
  );
  addBoneTrack(
    tracks,
    vrm,
    `${side}ThumbDistal`,
    times,
    times.map(() => [0, -s * 12 * curlScale, -s * 8 * curlScale])
  );
}

/**
 * Appends soft relaxed finger tracks to any `.vrma` clip that lacks finger animation
 * (such as 18-track `idle_loop.vrma` or 22-track `idle_sit.vrma` / `hang.vrma`),
 * ensuring Kei's hands always maintain natural feminine curvature across crossfades.
 */
export function ensureRelaxedFingersOnClip(clip, vrm, curlScale = 0.85) {
  if (!clip || !vrm) return clip;
  const checkNode = vrm.humanoid?.getNormalizedBoneNode('leftIndexProximal');
  if (!checkNode) return clip;

  const hasFingerTracks = clip.tracks.some((t) => t.name.startsWith(checkNode.name));
  if (hasFingerTracks) return clip;

  const dur = Math.max(0.1, clip.duration);
  const times = [0, dur];
  const extraTracks = [];
  addRelaxedFingers(extraTracks, vrm, 'left', times, curlScale);
  addRelaxedFingers(extraTracks, vrm, 'right', times, curlScale);
  clip.tracks.push(...extraTracks);
  return clip;
}

export function buildKeiCGClips(vrm) {
  const clips = {};

  // =========================================================================
  // 1. CG 1: SUNSET SHY LEAN-IN (Hands clasped behind back, gentle forward lean!)
  // =========================================================================
  {
    const times = [0, 1.8, 3.6];
    const tracks = [];

    // In VRM 1.0 (+Z forward): +X leans spine/chest forward, -X lifts neck/head gaze up!
    addBoneTrack(tracks, vrm, 'hips', times, [
      [3, -4, 0],
      [4, 4, 1],
      [3, -4, 0],
    ]);
    addBoneTrack(tracks, vrm, 'spine', times, [
      [15, 0, -2],
      [17, 0, 2],
      [15, 0, -2],
    ]);
    addBoneTrack(tracks, vrm, 'chest', times, [
      [10, 0, 0],
      [12, 0, 0],
      [10, 0, 0],
    ]);
    addBoneTrack(tracks, vrm, 'neck', times, [
      [-10, 2, -4],
      [-12, -2, -6],
      [-10, 2, -4],
    ]);
    addBoneTrack(tracks, vrm, 'head', times, [
      [-15, 3, -7],
      [-17, -3, -9],
      [-15, 3, -7],
    ]);

    // Both arms swept cleanly behind her lower back (hands meet at z ≈ -0.11m!)
    addBoneTrack(tracks, vrm, 'leftShoulder', times, times.map(() => [0, 8, -6]));
    addBoneTrack(tracks, vrm, 'rightShoulder', times, times.map(() => [0, -8, 6]));
    addBoneTrack(tracks, vrm, 'leftUpperArm', times, [
      [44, 20, -72],
      [46, 20, -71],
      [44, 20, -72],
    ]);
    addBoneTrack(tracks, vrm, 'rightUpperArm', times, [
      [44, -20, 72],
      [46, -20, 71],
      [44, -20, 72],
    ]);
    addBoneTrack(tracks, vrm, 'leftLowerArm', times, [
      [98, -58, 48],
      [101, -60, 50],
      [98, -58, 48],
    ]);
    addBoneTrack(tracks, vrm, 'rightLowerArm', times, [
      [98, 58, -48],
      [101, 60, -50],
      [98, 58, -48],
    ]);

    // Slight cute pigeon-toed shy stance
    addBoneTrack(tracks, vrm, 'leftUpperLeg', times, times.map(() => [-4, -4, -3]));
    addBoneTrack(tracks, vrm, 'rightUpperLeg', times, times.map(() => [-4, 4, 3]));
    addBoneTrack(tracks, vrm, 'leftLowerLeg', times, times.map(() => [5, 0, 0]));
    addBoneTrack(tracks, vrm, 'rightLowerLeg', times, times.map(() => [5, 0, 0]));

    addRelaxedFingers(tracks, vrm, 'left', times, 1.15);
    addRelaxedFingers(tracks, vrm, 'right', times, 1.15);

    clips.cg_lean = new THREE.AnimationClip('cg_lean', 3.6, tracks);
  }

  // =========================================================================
  // 2. CG 2: EMBARRASSED EAR-TUCK BLUSH (Right hand brushing hair behind ear!)
  // =========================================================================
  {
    const times = [0, 1.5, 3.0];
    const tracks = [];

    addBoneTrack(tracks, vrm, 'hips', times, [
      [0, 7, -2],
      [0, 9, -3],
      [0, 7, -2],
    ]);
    addBoneTrack(tracks, vrm, 'spine', times, [
      [3, -4, 3],
      [4, -5, 4],
      [3, -4, 3],
    ]);
    addBoneTrack(tracks, vrm, 'chest', times, [
      [2, -3, 2],
      [3, -4, 3],
      [2, -3, 2],
    ]);
    addBoneTrack(tracks, vrm, 'neck', times, [
      [3, -5, 5],
      [5, -8, 7],
      [3, -5, 5],
    ]);
    addBoneTrack(tracks, vrm, 'head', times, [
      [5, -8, 7],
      [7, -11, 9],
      [5, -8, 7],
    ]);

    // Right upper arm lowered naturally (`uz = 62°`, elbow down at y = 1.14m so the oversized
    // Millennium jacket sleeve hangs cleanly with gravity), wrist positioned outside her right
    // hair envelope (`[-0.238, 1.385, +0.116]`) so the cuff never clips her cheek or hair,
    // and fingertips angled inward (`[-0.142, 1.43, +0.086]`) to brush her hair behind her ear!
    addBoneTrack(tracks, vrm, 'rightShoulder', times, [
      [0, 4, -4],
      [0, 4, -6],
      [0, 4, -4],
    ]);
    addBoneTrack(tracks, vrm, 'rightUpperArm', times, [
      [-40, -20, 62],
      [-42, -20, 60],
      [-40, -20, 62],
    ]);
    addBoneTrack(tracks, vrm, 'rightLowerArm', times, [
      [60, 0, -138],
      [62, 2, -141],
      [60, 0, -138],
    ]);
    addBoneTrack(tracks, vrm, 'rightHand', times, [
      [-28, 52, -44],
      [-32, 55, -48],
      [-28, 52, -44],
    ]);

    // Left arm resting shyly down at her side
    addBoneTrack(tracks, vrm, 'leftUpperArm', times, [
      [-6, 10, -70],
      [-8, 12, -68],
      [-6, 10, -70],
    ]);
    addBoneTrack(tracks, vrm, 'leftLowerArm', times, [
      [18, -16, 12],
      [22, -18, 14],
      [18, -16, 12],
    ]);

    addBoneTrack(tracks, vrm, 'leftUpperLeg', times, times.map(() => [0, -3, -2]));
    addBoneTrack(tracks, vrm, 'rightUpperLeg', times, times.map(() => [-3, 3, 2]));
    addBoneTrack(tracks, vrm, 'leftLowerLeg', times, times.map(() => [3, 0, 0]));
    addBoneTrack(tracks, vrm, 'rightLowerLeg', times, times.map(() => [6, 0, 0]));

    addRelaxedFingers(tracks, vrm, 'left', times, 0.9);
    addRelaxedFingers(tracks, vrm, 'right', times, 1.25);

    clips.cg_eartuck = new THREE.AnimationClip('cg_eartuck', 3.0, tracks);
  }

  // =========================================================================
  // 3. CG 4: HOLDING & MUNCHING A PINK STRAWBERRY DONUT AT HER MOUTH!
  // =========================================================================
  {
    const times = [0, 0.75, 1.5, 2.25, 3.0];
    const tracks = [];

    addBoneTrack(tracks, vrm, 'hips', times, [
      [0, 0, -2],
      [0, 0, 2],
      [0, 0, -2],
      [0, 0, 2],
      [0, 0, -2],
    ]);
    addBoneTrack(tracks, vrm, 'spine', times, [
      [4, 0, 2],
      [5, 0, -2],
      [4, 0, 2],
      [5, 0, -2],
      [4, 0, 2],
    ]);
    addBoneTrack(tracks, vrm, 'head', times, [
      [4, 0, 4],
      [7, 0, -4],
      [4, 0, 4],
      [7, 0, -4],
      [4, 0, 4],
    ]);

    // Both hands cupped at chin/lower-lip height ([±0.044, 1.31, +0.156]) with elbows kept low
    // so Kei's pink eyes, blushing cheeks, and chewing mouth stay 100% visible above the donut!
    addBoneTrack(tracks, vrm, 'leftShoulder', times, times.map(() => [6, -10, 4]));
    addBoneTrack(tracks, vrm, 'rightShoulder', times, times.map(() => [6, 10, -4]));
    addBoneTrack(tracks, vrm, 'leftUpperArm', times, [
      [-5, -30, -55],
      [-7, -30, -54],
      [-5, -30, -55],
      [-7, -30, -54],
      [-5, -30, -55],
    ]);
    addBoneTrack(tracks, vrm, 'rightUpperArm', times, [
      [-5, 30, 55],
      [-7, 30, 54],
      [-5, 30, 55],
      [-7, 30, 54],
      [-5, 30, 55],
    ]);
    addBoneTrack(tracks, vrm, 'leftLowerArm', times, [
      [120, -30, 154],
      [122, -30, 156],
      [120, -30, 154],
      [122, -30, 156],
      [120, -30, 154],
    ]);
    addBoneTrack(tracks, vrm, 'rightLowerArm', times, [
      [120, 30, -154],
      [122, 30, -156],
      [120, 30, -154],
      [122, 30, -156],
      [120, 30, -154],
    ]);
    addBoneTrack(tracks, vrm, 'leftHand', times, times.map(() => [20, 18, -14]));
    addBoneTrack(tracks, vrm, 'rightHand', times, times.map(() => [20, -18, 14]));

    addBoneTrack(tracks, vrm, 'leftUpperLeg', times, times.map(() => [0, 0, -2]));
    addBoneTrack(tracks, vrm, 'rightUpperLeg', times, times.map(() => [0, 0, 2]));
    addBoneTrack(tracks, vrm, 'leftLowerLeg', times, times.map(() => [3, 0, 0]));
    addBoneTrack(tracks, vrm, 'rightLowerLeg', times, times.map(() => [3, 0, 0]));

    addRelaxedFingers(tracks, vrm, 'left', times, 1.3);
    addRelaxedFingers(tracks, vrm, 'right', times, 1.3);

    clips.cg_donut = new THREE.AnimationClip('cg_donut', 3.0, tracks);
  }

  // =========================================================================
  // 4. CG 6: SHY BLUSHING TWO-HAND HEART (`🫶`) OVER HER CYAN TIE!
  //    Hands at [±0.058, 1.24, +0.15], 30 finger bones sculpted into a heart!
  // =========================================================================
  {
    const times = [0, 1.4, 2.8];
    const tracks = [];

    addBoneTrack(tracks, vrm, 'hips', times, [
      [0, -3, -2],
      [0, 3, 2],
      [0, -3, -2],
    ]);
    addBoneTrack(tracks, vrm, 'spine', times, [
      [3, 0, 2],
      [4, 0, -2],
      [3, 0, 2],
    ]);
    addBoneTrack(tracks, vrm, 'neck', times, [
      [2, 0, -3],
      [4, 0, 3],
      [2, 0, -3],
    ]);
    addBoneTrack(tracks, vrm, 'head', times, [
      [4, 0, -5],
      [6, 0, 5],
      [4, 0, -5],
    ]);

    // Wrists brought symmetrically in front of her cyan tie ([±0.058, 1.24, +0.15])!
    addBoneTrack(tracks, vrm, 'leftShoulder', times, times.map(() => [6, -12, 4]));
    addBoneTrack(tracks, vrm, 'rightShoulder', times, times.map(() => [6, 12, -4]));
    addBoneTrack(tracks, vrm, 'leftUpperArm', times, [
      [15, -10, -72],
      [17, -10, -71],
      [15, -10, -72],
    ]);
    addBoneTrack(tracks, vrm, 'rightUpperArm', times, [
      [15, 10, 72],
      [17, 10, 71],
      [15, 10, 72],
    ]);
    addBoneTrack(tracks, vrm, 'leftLowerArm', times, [
      [118, -20, 148],
      [120, -20, 150],
      [118, -20, 148],
    ]);
    addBoneTrack(tracks, vrm, 'rightLowerArm', times, [
      [118, 20, -148],
      [120, 20, -150],
      [118, 20, -148],
    ]);
    // Rotate wrists so index/middle arches form the top heart lobes & thumbs meet at the bottom V-tip!
    addBoneTrack(tracks, vrm, 'leftHand', times, times.map(() => [90, 15, 30]));
    addBoneTrack(tracks, vrm, 'rightHand', times, times.map(() => [90, -15, -30]));

    // Sculpt the 30 finger bones into a heart arch!
    for (const side of ['left', 'right']) {
      const s = side === 'left' ? 1 : -1;
      for (const f of ['Index', 'Middle']) {
        addBoneTrack(tracks, vrm, `${side}${f}Proximal`, times, times.map(() => [0, 0, -s * 28]));
        addBoneTrack(tracks, vrm, `${side}${f}Intermediate`, times, times.map(() => [0, 0, -s * 56]));
        addBoneTrack(tracks, vrm, `${side}${f}Distal`, times, times.map(() => [0, 0, -s * 44]));
      }
      for (const f of ['Ring', 'Little']) {
        addBoneTrack(tracks, vrm, `${side}${f}Proximal`, times, times.map(() => [0, 0, -s * 66]));
        addBoneTrack(tracks, vrm, `${side}${f}Intermediate`, times, times.map(() => [0, 0, -s * 76]));
        addBoneTrack(tracks, vrm, `${side}${f}Distal`, times, times.map(() => [0, 0, -s * 58]));
      }
      addBoneTrack(tracks, vrm, `${side}ThumbProximal`, times, times.map(() => [10, -s * 20, s * 25]));
      addBoneTrack(tracks, vrm, `${side}ThumbDistal`, times, times.map(() => [5, -s * 10, s * 12]));
    }

    addBoneTrack(tracks, vrm, 'leftUpperLeg', times, times.map(() => [0, 0, -2]));
    addBoneTrack(tracks, vrm, 'rightUpperLeg', times, times.map(() => [0, 0, 2]));
    addBoneTrack(tracks, vrm, 'leftLowerLeg', times, times.map(() => [3, 0, 0]));
    addBoneTrack(tracks, vrm, 'rightLowerLeg', times, times.map(() => [3, 0, 0]));

    clips.cg_heart = new THREE.AnimationClip('cg_heart', 2.8, tracks);
  }

  return clips;
}
