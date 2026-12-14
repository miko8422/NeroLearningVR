import * as THREE from 'three';

/**
 * Kei Bespoke Standby & Iconic CG Multi-Keyframe Spline Clips (`cgClips.js`)
 * --------------------------------------------------------------------------
 * Built on `kei_v1.0.vrm`'s exact VRM 1.0 Normalized Humanoid coordinate system
 * (Forward = +Z, Up = +Y, Left = +X) and solved against her actual 3D coat, skirt,
 * hair, and 30-finger phalanx geometry:
 *
 *   0. `kei_standby` : Natural breathing, contrapposto weight balance & coat-clear
 *                      feminine A-pose (`|hand.x| > 0.34m`, all 10 fingers visible & relaxed!)
 *   1. `cg_lean`     (CG 1): Hands clasped behind lower back, warm shy forward lean & upward gaze
 *   2. `cg_eartuck`  (CG 2): Downward-draped sleeve, fingertips brushing outer hair behind right ear
 *   3. `cg_donut`    (CG 4): Supinated inward-facing palms (`98% ±X`) & fingers cradling the 3D donut!
 *   4. `cg_heart`    (CG 6): Wide wrists (`±0.10m`) & C-arched fingers forming an open `♡` heart window!
 */

const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();

export function qFromDeg(rxDeg, ryDeg, rzDeg) {
  _euler.set(
    THREE.MathUtils.degToRad(rxDeg),
    THREE.MathUtils.degToRad(ryDeg),
    THREE.MathUtils.degToRad(rzDeg),
    'XYZ'
  );
  _quat.setFromEuler(_euler);
  return [_quat.x, _quat.y, _quat.z, _quat.w];
}

export function addBoneTrack(tracks, vrm, boneName, times, degKeyframes) {
  const node = vrm.humanoid?.getNormalizedBoneNode(boneName);
  if (!node) return;
  const values = [];
  for (const [rx, ry, rz] of degKeyframes) {
    values.push(...qFromDeg(rx, ry, rz));
  }
  tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, values));
}

// Natural cascading anime finger curl helper (index softest -> little finger curliest!)
export function addRelaxedFingers(tracks, vrm, side, times, curlScale = 1.0) {
  const s = side === 'left' ? 1 : -1;
  const fingers = ['Index', 'Middle', 'Ring', 'Little'];
  fingers.forEach((f, idx) => {
    const baseCurl = (11 + idx * 4.5) * curlScale;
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
    times.map(() => [6 * curlScale, -s * 15 * curlScale, -s * 8 * curlScale])
  );
  addBoneTrack(
    tracks,
    vrm,
    `${side}ThumbDistal`,
    times,
    times.map(() => [0, -s * 10 * curlScale, -s * 6 * curlScale])
  );
}

export function ensureRelaxedFingersOnClip(clip, vrm, curlScale = 0.80) {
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
  // 0. KEI BESPOKE STANDBY (`kei_standby` — Replaces stiff pocket-clipping `idle_loop.vrma`!)
  //    6.4s organic multi-harmonic breathing, contrapposto balance, and coat-clear
  //    feminine A-pose (`uz = ±58°`, gentle 18° elbow bend, wrists & 10 fingers 100% visible!)
  // =========================================================================
  {
    const times = [0, 1.6, 3.2, 4.8, 6.4];
    const tracks = [];

    // Subtle feminine contrapposto hip & torso breathing sway
    addBoneTrack(tracks, vrm, 'hips', times, [
      [0, -1.5, -1.2],
      [0.5, 0.5, 0.4],
      [0, 1.8, 1.2],
      [0.5, -0.4, -0.3],
      [0, -1.5, -1.2],
    ]);
    addBoneTrack(tracks, vrm, 'spine', times, [
      [1.2, 0.8, 1.0],
      [2.6, -0.3, -0.3],
      [1.2, -1.0, -1.0],
      [2.5, 0.3, 0.3],
      [1.2, 0.8, 1.0],
    ]);
    addBoneTrack(tracks, vrm, 'chest', times, [
      [0.8, 0.5, 0.5],
      [2.2, 0, -0.2],
      [0.8, -0.5, -0.5],
      [2.1, 0, 0.2],
      [0.8, 0.5, 0.5],
    ]);
    addBoneTrack(tracks, vrm, 'neck', times, [
      [-0.8, -0.6, -0.5],
      [-1.8, 0.4, 0.8],
      [-0.8, 0.8, 0.6],
      [-1.7, -0.3, -0.7],
      [-0.8, -0.6, -0.5],
    ]);
    addBoneTrack(tracks, vrm, 'head', times, [
      [-1.2, -1.0, -1.0],
      [-2.4, 0.8, 1.5],
      [-1.0, 1.2, 1.0],
      [-2.2, -0.6, -1.4],
      [-1.2, -1.0, -1.0],
    ]);

    // Coat-clear shoulders & feminine A-pose arms (hands rest at |x| ≈ 0.35m, z ≈ +0.12m,
    // completely clear of her 0.213m coat/skirt wall, softly breathing in secondary motion!)
    addBoneTrack(tracks, vrm, 'leftShoulder', times, [
      [0, -2, 2],
      [0, -2, 0.5],
      [0, -2, 2],
      [0, -2, 0.5],
      [0, -2, 2],
    ]);
    addBoneTrack(tracks, vrm, 'rightShoulder', times, [
      [0, 2, -2],
      [0, 2, -0.5],
      [0, 2, -2],
      [0, 2, -0.5],
      [0, 2, -2],
    ]);
    addBoneTrack(tracks, vrm, 'leftUpperArm', times, [
      [-5, -6, -58],
      [-6.5, -7, -56.5],
      [-5, -6, -58.5],
      [-6.5, -7, -56.5],
      [-5, -6, -58],
    ]);
    addBoneTrack(tracks, vrm, 'rightUpperArm', times, [
      [-5, 6, 58],
      [-6.5, 7, 56.5],
      [-5, 6, 58.5],
      [-6.5, 7, 56.5],
      [-5, 6, 58],
    ]);
    addBoneTrack(tracks, vrm, 'leftLowerArm', times, [
      [14, -15, 13],
      [16, -16, 15],
      [14, -15, 13],
      [16, -16, 15],
      [14, -15, 13],
    ]);
    addBoneTrack(tracks, vrm, 'rightLowerArm', times, [
      [14, 15, -13],
      [16, 16, -15],
      [14, 15, -13],
      [16, 16, -15],
      [14, 15, -13],
    ]);
    // Slight outward wrist supination so fingers drape gracefully along her outer silhouette
    // instead of pointing inward toward her thighs!
    addBoneTrack(tracks, vrm, 'leftHand', times, [
      [-4, 10, 10],
      [-6, 12, 12],
      [-4, 10, 10],
      [-6, 12, 12],
      [-4, 10, 10],
    ]);
    addBoneTrack(tracks, vrm, 'rightHand', times, [
      [-4, -10, -10],
      [-6, -12, -12],
      [-4, -10, -10],
      [-6, -12, -12],
      [-4, -10, -10],
    ]);

    // Natural unlocked knees & relaxed feminine leg stance
    addBoneTrack(tracks, vrm, 'leftUpperLeg', times, [
      [-2.5, -2, -1.8],
      [-3.0, -2, -1.2],
      [-2.0, -2, -0.8],
      [-3.0, -2, -1.4],
      [-2.5, -2, -1.8],
    ]);
    addBoneTrack(tracks, vrm, 'rightUpperLeg', times, [
      [-2.0, 2, 0.8],
      [-3.0, 2, 1.4],
      [-2.5, 2, 1.8],
      [-3.0, 2, 1.2],
      [-2.0, 2, 0.8],
    ]);
    addBoneTrack(tracks, vrm, 'leftLowerLeg', times, [
      [4.5, 0, 0],
      [5.5, 0, 0],
      [3.8, 0, 0],
      [5.5, 0, 0],
      [4.5, 0, 0],
    ]);
    addBoneTrack(tracks, vrm, 'rightLowerLeg', times, [
      [3.8, 0, 0],
      [5.5, 0, 0],
      [4.5, 0, 0],
      [5.5, 0, 0],
      [3.8, 0, 0],
    ]);
    addBoneTrack(tracks, vrm, 'leftFoot', times, [
      [-2.0, 0, 0],
      [-2.5, 0, 0],
      [-1.8, 0, 0],
      [-2.5, 0, 0],
      [-2.0, 0, 0],
    ]);
    addBoneTrack(tracks, vrm, 'rightFoot', times, [
      [-1.8, 0, 0],
      [-2.5, 0, 0],
      [-2.0, 0, 0],
      [-2.5, 0, 0],
      [-1.8, 0, 0],
    ]);

    addRelaxedFingers(tracks, vrm, 'left', times, 0.82);
    addRelaxedFingers(tracks, vrm, 'right', times, 0.82);

    clips.kei_standby = new THREE.AnimationClip('kei_standby', 6.4, tracks);
  }

  // =========================================================================
  // 1. CG 1: SUNSET SHY LEAN-IN (Hands clasped behind back, gentle forward lean!)
  // =========================================================================
  {
    const times = [0, 1.8, 3.6];
    const tracks = [];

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

    addBoneTrack(tracks, vrm, 'leftUpperLeg', times, times.map(() => [-4, -4, -3]));
    addBoneTrack(tracks, vrm, 'rightUpperLeg', times, times.map(() => [-4, 4, 3]));
    addBoneTrack(tracks, vrm, 'leftLowerLeg', times, times.map(() => [5, 0, 0]));
    addBoneTrack(tracks, vrm, 'rightLowerLeg', times, times.map(() => [5, 0, 0]));

    addRelaxedFingers(tracks, vrm, 'left', times, 1.15);
    addRelaxedFingers(tracks, vrm, 'right', times, 1.15);

    clips.cg_lean = new THREE.AnimationClip('cg_lean', 3.6, tracks);
  }

  // =========================================================================
  // 2. CG 2: EMBARRASSED EAR-TUCK BLUSH (Coat-clear left arm + outer hair-tuck right hand!)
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

    // Left arm resting cleanly outside her coat hem (`-58°` coat-clear A-pose!)
    addBoneTrack(tracks, vrm, 'leftUpperArm', times, [
      [-5, -6, -58],
      [-7, -7, -56],
      [-5, -6, -58],
    ]);
    addBoneTrack(tracks, vrm, 'leftLowerArm', times, [
      [15, -15, 13],
      [18, -16, 15],
      [15, -15, 13],
    ]);
    addBoneTrack(tracks, vrm, 'leftHand', times, times.map(() => [-4, 10, 10]));

    addBoneTrack(tracks, vrm, 'leftUpperLeg', times, times.map(() => [-2, -3, -2]));
    addBoneTrack(tracks, vrm, 'rightUpperLeg', times, times.map(() => [-3, 3, 2]));
    addBoneTrack(tracks, vrm, 'leftLowerLeg', times, times.map(() => [4, 0, 0]));
    addBoneTrack(tracks, vrm, 'rightLowerLeg', times, times.map(() => [6, 0, 0]));

    addRelaxedFingers(tracks, vrm, 'left', times, 0.85);
    addRelaxedFingers(tracks, vrm, 'right', times, 1.2);

    clips.cg_eartuck = new THREE.AnimationClip('cg_eartuck', 3.0, tracks);
  }

  // =========================================================================
  // 3. CG 4: ANATOMICAL INWARD-PALM DONUT GRIP (`palmNormal = ±0.98 X`!)
  //    Wrists supinated (`hx = -110°`) so her palms face INWARD toward each other,
  //    fingers point UPWARD (`+0.88 Y`) wrapping the left & right outer donut curves,
  //    and thumbs support the lower front rim!
  // =========================================================================
  {
    const times = [0, 0.75, 1.5, 2.25, 3.0];
    const tracks = [];

    addBoneTrack(tracks, vrm, 'hips', times, [
      [0, 0, -1.5],
      [0, 0, 1.5],
      [0, 0, -1.5],
      [0, 0, 1.5],
      [0, 0, -1.5],
    ]);
    addBoneTrack(tracks, vrm, 'spine', times, [
      [4, 0, 2],
      [5, 0, -2],
      [4, 0, 2],
      [5, 0, -2],
      [4, 0, 2],
    ]);
    addBoneTrack(tracks, vrm, 'head', times, [
      [4, 0, 3.5],
      [6.5, 0, -3.5],
      [4, 0, 3.5],
      [6.5, 0, -3.5],
      [4, 0, 3.5],
    ]);

    addBoneTrack(tracks, vrm, 'leftShoulder', times, times.map(() => [6, -10, 4]));
    addBoneTrack(tracks, vrm, 'rightShoulder', times, times.map(() => [6, 10, -4]));
    addBoneTrack(tracks, vrm, 'leftUpperArm', times, [
      [-5, -5, -66],
      [-7, -5, -65],
      [-5, -5, -66],
      [-7, -5, -65],
      [-5, -5, -66],
    ]);
    addBoneTrack(tracks, vrm, 'rightUpperArm', times, [
      [-5, 5, 66],
      [-7, 5, 65],
      [-5, 5, 66],
      [-7, 5, 65],
      [-5, 5, 66],
    ]);
    addBoneTrack(tracks, vrm, 'leftLowerArm', times, [
      [65, 15, 151],
      [67, 15, 153],
      [65, 15, 151],
      [67, 15, 153],
      [65, 15, 151],
    ]);
    addBoneTrack(tracks, vrm, 'rightLowerArm', times, [
      [65, -15, -151],
      [67, -15, -153],
      [65, -15, -151],
      [67, -15, -153],
      [65, -15, -151],
    ]);
    // Supinated wrists (`hx = -110°`): turns palms 98% INWARD toward each other (`∓X`)
    // and points fingers UPWARD (`+0.88 Y`) to cradle the left & right sides of the donut!
    addBoneTrack(tracks, vrm, 'leftHand', times, times.map(() => [-110, 5, 30]));
    addBoneTrack(tracks, vrm, 'rightHand', times, times.map(() => [-110, -5, -30]));

    for (const side of ['left', 'right']) {
      const s = side === 'left' ? 1 : -1;
      ['Index', 'Middle', 'Ring', 'Little'].forEach((f, i) => {
        addBoneTrack(tracks, vrm, `${side}${f}Proximal`, times, times.map(() => [0, 0, -s * (20 + i * 3)]));
        addBoneTrack(tracks, vrm, `${side}${f}Intermediate`, times, times.map(() => [0, 0, -s * (28 + i * 3)]));
        addBoneTrack(tracks, vrm, `${side}${f}Distal`, times, times.map(() => [0, 0, -s * 22]));
      });
      addBoneTrack(tracks, vrm, `${side}ThumbProximal`, times, times.map(() => [18, s * 28, s * 12]));
      addBoneTrack(tracks, vrm, `${side}ThumbDistal`, times, times.map(() => [8, s * 18, s * 10]));
    }

    addBoneTrack(tracks, vrm, 'leftUpperLeg', times, times.map(() => [-2, 0, -2]));
    addBoneTrack(tracks, vrm, 'rightUpperLeg', times, times.map(() => [-2, 0, 2]));
    addBoneTrack(tracks, vrm, 'leftLowerLeg', times, times.map(() => [4, 0, 0]));
    addBoneTrack(tracks, vrm, 'rightLowerLeg', times, times.map(() => [4, 0, 0]));

    clips.cg_donut = new THREE.AnimationClip('cg_donut', 3.0, tracks);
  }

  // =========================================================================
  // 4. CG 6: OPEN-WINDOW TWO-HAND HEART (`♡`) FRAMING HER CYAN TIE!
  //    Wide wrists (`x = ±0.099m`), arched top heart lobes (`idx2.y = 1.28m`),
  //    tips touching cleanly at `x = ±0.013m` with STRICT ZERO FINGER CROSSING!
  // =========================================================================
  {
    const times = [0, 1.4, 2.8];
    const tracks = [];

    addBoneTrack(tracks, vrm, 'hips', times, [
      [0, -2.5, -1.5],
      [0, 2.5, 1.5],
      [0, -2.5, -1.5],
    ]);
    addBoneTrack(tracks, vrm, 'spine', times, [
      [3, 0, 1.5],
      [4, 0, -1.5],
      [3, 0, 1.5],
    ]);
    addBoneTrack(tracks, vrm, 'neck', times, [
      [2, 0, -2.5],
      [4, 0, 2.5],
      [2, 0, -2.5],
    ]);
    addBoneTrack(tracks, vrm, 'head', times, [
      [4, 0, -4.5],
      [6, 0, 4.5],
      [4, 0, -4.5],
    ]);

    addBoneTrack(tracks, vrm, 'leftShoulder', times, times.map(() => [6, -12, 4]));
    addBoneTrack(tracks, vrm, 'rightShoulder', times, times.map(() => [6, 12, -4]));
    addBoneTrack(tracks, vrm, 'leftUpperArm', times, [
      [25, -20, -58],
      [26, -20, -57],
      [25, -20, -58],
    ]);
    addBoneTrack(tracks, vrm, 'rightUpperArm', times, [
      [25, 20, 58],
      [26, 20, 57],
      [25, 20, 58],
    ]);
    addBoneTrack(tracks, vrm, 'leftLowerArm', times, [
      [70, -5, 139],
      [72, -5, 141],
      [70, -5, 139],
    ]);
    addBoneTrack(tracks, vrm, 'rightLowerArm', times, [
      [70, 5, -139],
      [72, 5, -141],
      [70, 5, -139],
    ]);
    addBoneTrack(tracks, vrm, 'leftHand', times, times.map(() => [0, -15, 20]));
    addBoneTrack(tracks, vrm, 'rightHand', times, times.map(() => [0, 15, -20]));

    // Sculpt an actual open `♡` heart window: proximal rises up (-16°), intermediate & distal hook over (+68°, +58°),
    // ring & little tuck neatly out of the heart window, and thumbs angle downward to form the bottom V!
    for (const side of ['left', 'right']) {
      const s = side === 'left' ? 1 : -1;
      for (const f of ['Index', 'Middle']) {
        addBoneTrack(tracks, vrm, `${side}${f}Proximal`, times, times.map(() => [0, 0, -s * -16]));
        addBoneTrack(tracks, vrm, `${side}${f}Intermediate`, times, times.map(() => [0, 0, -s * 68]));
        addBoneTrack(tracks, vrm, `${side}${f}Distal`, times, times.map(() => [0, 0, -s * 58]));
      }
      for (const f of ['Ring', 'Little']) {
        addBoneTrack(tracks, vrm, `${side}${f}Proximal`, times, times.map(() => [0, 0, -s * 74]));
        addBoneTrack(tracks, vrm, `${side}${f}Intermediate`, times, times.map(() => [0, 0, -s * 82]));
        addBoneTrack(tracks, vrm, `${side}${f}Distal`, times, times.map(() => [0, 0, -s * 65]));
      }
      addBoneTrack(tracks, vrm, `${side}ThumbProximal`, times, times.map(() => [14, -s * 22, s * 34]));
      addBoneTrack(tracks, vrm, `${side}ThumbDistal`, times, times.map(() => [6, -s * 10, s * 12]));
    }

    addBoneTrack(tracks, vrm, 'leftUpperLeg', times, times.map(() => [-2, 0, -2]));
    addBoneTrack(tracks, vrm, 'rightUpperLeg', times, times.map(() => [-2, 0, 2]));
    addBoneTrack(tracks, vrm, 'leftLowerLeg', times, times.map(() => [4, 0, 0]));
    addBoneTrack(tracks, vrm, 'rightLowerLeg', times, times.map(() => [4, 0, 0]));

    clips.cg_heart = new THREE.AnimationClip('cg_heart', 2.8, tracks);
  }

  return clips;
}
