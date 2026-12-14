import * as THREE from 'three';

/**
 * Kei 41-Shape-Key Japanese Facial Expression & Eye Gaze Controller (`expressionController.js`)
 * ---------------------------------------------------------------------------------------------
 * Drives `kei_v1.0.vrm`'s 41 native Japanese facial morph targets on `mesh_body`
 * directly with smooth exponential damping — unlocking expressions that standard
 * 5-preset VRM expressions cannot reach:
 *   - '頬染め' (Cheek Blush), 'じと目' (Cool Half-Lidded Eyes), '困る' (Shy Brows),
 *   - 'にこり' (Gentle Happy Brows), '怒り' (Tsundere Brows), '笑い' (Happy Closed Eyes),
 *   - 'えー' (Flustered Wavy Open Mouth - CG 3), 'へ' (Shy Wavy Mouth - CG 6),
 *   - '∧' (Shy Caret Mouth - CG 2), '口角上げ.L/R' (Soft Smile - CG 1 & 5),
 *   - 'ぐるぐる' (Dizzy Spiral Eyes), 'ぺろっ' (Cute Tongue Blep), '瞳小' (Shrunk Pupils).
 *
 * IMPORTANT: Called AFTER `vrm.update(dt)` every frame so VRM preset evaluation
 * never overwrites Kei's custom blush, jitome, or mouth morph targets!
 */

export const FACE_PRESETS = {
  // CG 5: Kei's signature calm, cool half-lidded Millennium expression
  cool_default: {
    morphs: { 'じと目': 0.24, '口角上げ.L': 0.28, '口角上げ.R': 0.28 },
    allowBlink: true,
    vrmFallback: { relaxed: 0.25 },
  },
  // CG 1: Sunset clubroom warm shy lean-in smile
  cg_sunset_smile: {
    morphs: { 'にこり': 0.72, 'じと目': 0.24, '口角上げ.L': 0.85, '口角上げ.R': 0.85, '頬染め': 0.78 },
    allowBlink: true,
    vrmFallback: { happy: 0.65 },
  },
  // CG 2: Embarrassed ear-tuck deep blush
  cg_ear_blush: {
    morphs: { '困る': 0.82, 'じと目': 0.22, '∧': 0.72, '頬染め': 1.0 },
    allowBlink: true,
    vrmFallback: { sad: 0.35, relaxed: 0.4 },
  },
  // CG 3: Flustered / poked indignant protest ("Ehh?!")
  cg_flustered: {
    morphs: { '怒り': 0.85, '瞳小': 0.28, 'えー': 0.88, '頬染め': 0.92 },
    allowBlink: true,
    vrmFallback: { angry: 0.75, surprised: 0.4 },
  },
  // CG 4: Happily munching a strawberry-frosted donut!
  cg_donut_munch: {
    morphs: { 'にこり': 0.75, '頬染め': 0.88, '口角上げ.L': 0.60, '口角上げ.R': 0.60 },
    allowBlink: true,
    munching: true,
    vrmFallback: { happy: 0.7 },
  },
  // CG 6: Shy blushing two-hand heart
  cg_hand_heart: {
    morphs: { '困る': 0.82, 'じと目': 0.24, 'へ': 0.88, '頬染め': 1.0 },
    allowBlink: true,
    vrmFallback: { relaxed: 0.5, happy: 0.4 },
  },
  // Head-petting pure bliss (^_^)
  petted_bliss: {
    morphs: { '笑い': 0.96, 'にこり': 0.80, '口角上げ.L': 0.75, '口角上げ.R': 0.75, '頬染め': 0.96 },
    allowBlink: false, // Eyes are already happily closed in '笑い'!
    vrmFallback: { happy: 0.95 },
  },
  // Lifted by her collar (hang.vrma)
  collar_dangling: {
    morphs: { '困る': 0.82, 'びっくり': 0.38, '▲': 0.68, '頬染め': 0.65 },
    allowBlink: true,
    vrmFallback: { surprised: 0.8 },
  },
  // Shaken rapidly while dangling -> Dizzy spiral eyes!
  dizzy_spiral: {
    morphs: { '困る': 0.85, 'ぐるぐる': 1.0, 'へ': 0.75, '頬染め': 0.75 },
    allowBlink: false,
    vrmFallback: { surprised: 0.9 },
  },
  // Playful tongue blep
  cute_blep: {
    morphs: { 'ウィンク': 0.92, 'にこり': 0.65, 'ぺろっ': 0.95, '口角上げ.L': 0.55, '口角上げ.R': 0.55, '頬染め': 0.70 },
    allowBlink: false,
    vrmFallback: { happy: 0.8 },
  },
};

export function createExpressionController() {
  let morphMeshes = [];
  let allMorphNames = [];
  let hasKeiNativeMorphs = false;
  let currentWeights = {};
  let activePresetKey = 'cool_default';

  // Blink state
  let blinkTimer = 2.8;
  let blinkPhase = -1;

  // Eye gaze tracking
  const headWorldPos = new THREE.Vector3();
  const headWorldQuat = new THREE.Quaternion();
  const invHeadQuat = new THREE.Quaternion();
  const localCamDir = new THREE.Vector3();
  const eyeEuler = new THREE.Euler();
  const eyeTargetQuat = new THREE.Quaternion();

  function bindVRM(vrm) {
    morphMeshes = [];
    const nameSet = new Set();

    vrm.scene.traverse((obj) => {
      if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
        morphMeshes.push(obj);
        Object.keys(obj.morphTargetDictionary).forEach((k) => nameSet.add(k));
      }
    });

    allMorphNames = Array.from(nameSet);
    hasKeiNativeMorphs = nameSet.has('頬染め') && nameSet.has('じと目');
    currentWeights = {};
    allMorphNames.forEach((k) => {
      currentWeights[k] = 0;
    });
  }

  function setPreset(key) {
    if (FACE_PRESETS[key]) {
      activePresetKey = key;
    }
  }

  function update(time, dt, vrm, cameraPos, speechVisemes = null) {
    if (!vrm) return;
    const preset = FACE_PRESETS[activePresetKey] || FACE_PRESETS.cool_default;

    const speechVowelSum = speechVisemes
      ? (speechVisemes['あ'] || 0) +
        (speechVisemes['い'] || 0) +
        (speechVisemes['う'] || 0) +
        (speechVisemes['え'] || 0) +
        (speechVisemes['お'] || 0)
      : 0;
    // Duck stylized closed-mouth shape keys while speaking so vowels never double-stretch her jaw!
    const mouthDuck = Math.max(0, 1.0 - speechVowelSum * 1.45);
    const STYLIZED_MOUTHS = new Set(['えー', 'へ', '∧', '▲', 'ワ', 'ぺろっ']);

    // 1. Natural random blinking
    blinkTimer -= dt;
    if (blinkTimer <= 0 && blinkPhase < 0) {
      blinkPhase = 0;
      blinkTimer = 2.5 + Math.random() * 3.4;
    }
    let blinkVal = 0;
    if (blinkPhase >= 0) {
      blinkPhase += dt * 7.8;
      blinkVal = blinkPhase < 1 ? Math.sin(blinkPhase * Math.PI) : 0;
      if (blinkPhase >= 1) blinkPhase = -1;
    }
    if (!preset.allowBlink) blinkVal = 0;

    // 2. Apply Kei's 41 native Japanese shape keys directly with silky damping!
    if (hasKeiNativeMorphs && morphMeshes.length > 0) {
      const damp = 1.0 - Math.exp(-14.0 * dt);
      const vowelDamp = 1.0 - Math.exp(-24.0 * dt);

      for (const name of allMorphNames) {
        let target = preset.morphs[name] || 0;
        const isVowel =
          name === 'あ' || name === 'い' || name === 'う' || name === 'え' || name === 'お';

        if (STYLIZED_MOUTHS.has(name) && speechVowelSum > 0.02) {
          target *= mouthDuck;
        }

        // Real-time Speech Viseme override (`あ / い / う / え / お`)
        if (isVowel && speechVisemes && speechVowelSum > 0.01) {
          target = Math.max(target, speechVisemes[name] || 0);
        } else if (preset.munching) {
          // Cute rhythmic donut chewing animation (CG 4)
          const chew = 0.5 + 0.5 * Math.sin(time * 8.5);
          if (name === 'あ') target = chew * 0.42;
          if (name === 'う') target = (1.0 - chew) * 0.36;
        }

        // Layer natural blink cleanly without exceeding 1.0 over half-lidded 'じと目'
        if (name === 'まばたき') {
          const jito = currentWeights['じと目'] || 0;
          target = Math.max(target, blinkVal * Math.max(0.2, 1.0 - jito * 0.55));
        }

        const kDamp = isVowel ? vowelDamp : damp;
        const next = currentWeights[name] + (target - currentWeights[name]) * kDamp;
        currentWeights[name] = next < 0.001 ? 0 : next;

        for (const mesh of morphMeshes) {
          const idx = mesh.morphTargetDictionary[name];
          if (idx !== undefined) {
            mesh.morphTargetInfluences[idx] = currentWeights[name];
          }
        }
      }
    } else if (vrm.expressionManager) {
      // Graceful fallback for generic third-party VRM models
      const em = vrm.expressionManager;
      for (const pName of ['happy', 'angry', 'sad', 'relaxed', 'surprised']) {
        em.setValue(pName, preset.vrmFallback?.[pName] || 0);
      }
      em.setValue('blink', blinkVal);
      if (speechVisemes) {
        em.setValue('aa', speechVisemes['あ'] || 0);
        em.setValue('ih', speechVisemes['い'] || 0);
        em.setValue('ou', speechVisemes['う'] || 0);
        em.setValue('ee', speechVisemes['え'] || 0);
        em.setValue('oh', speechVisemes['お'] || 0);
      }
    }

    // Eye gaze tracking is handled natively by `vrm.lookAt.target = camera` in VRM 1.0 space,
    // preserving the raw eye bone's non-identity rest orientation!
  }

  return {
    bindVRM,
    setPreset,
    getPreset: () => activePresetKey,
    update,
  };
}
