/**
 * Kei 41-Shape-Key Japanese Facial Expression & Viseme Controller (`expressionController.js`)
 * -------------------------------------------------------------------------------------------
 * Supports BOTH:
 *   1. Persistent Base Expression (`setPreset(key)` — e.g. `cool_default` or user-picked face)
 *   2. Timed Co-Speech / Reaction Expression (`setTemporaryPreset(key, duration)`), which
 *      cooperates smoothly with each Co-Speech Sub-Clip and AUTOMATICALLY returns to the
 *      base expression once the sub-clip or utterance finishes!
 *
 * IMPORTANT: Called AFTER `vrm.update(dt)` every frame so VRM preset evaluation never
 * overwrites Kei's 41 native Japanese facial morph targets!
 */

export const FACE_PRESETS = {
  // === Baseline & CG Showcase Presets ===
  cool_default: {
    morphs: { 'じと目': 0.24, '口角上げ.L': 0.28, '口角上げ.R': 0.28 },
    allowBlink: true,
    vrmFallback: { relaxed: 0.25 },
  },
  cg_sunset_smile: {
    morphs: { 'にこり': 0.72, 'じと目': 0.24, '口角上げ.L': 0.85, '口角上げ.R': 0.85, '頬染め': 0.78 },
    allowBlink: true,
    vrmFallback: { happy: 0.65 },
  },
  cg_ear_blush: {
    morphs: { '困る': 0.82, 'じと目': 0.22, '∧': 0.72, '頬染め': 1.0 },
    allowBlink: true,
    vrmFallback: { sad: 0.35, relaxed: 0.4 },
  },
  cg_flustered: {
    morphs: { '怒り': 0.85, '瞳小': 0.28, 'えー': 0.88, '頬染め': 0.92 },
    allowBlink: true,
    vrmFallback: { angry: 0.75, surprised: 0.4 },
  },
  cg_donut_munch: {
    morphs: { 'にこり': 0.75, '頬染め': 0.88, '口角上げ.L': 0.60, '口角上げ.R': 0.60 },
    allowBlink: true,
    munching: true,
    vrmFallback: { happy: 0.7 },
  },
  cg_hand_heart: {
    morphs: { '困る': 0.82, 'じと目': 0.24, 'へ': 0.88, '頬染め': 1.0 },
    allowBlink: true,
    vrmFallback: { relaxed: 0.5, happy: 0.4 },
  },
  petted_bliss: {
    morphs: { '笑い': 0.96, 'にこり': 0.80, '口角上げ.L': 0.75, '口角上げ.R': 0.75, '頬染め': 0.96 },
    allowBlink: false,
    vrmFallback: { happy: 0.95 },
  },
  collar_dangling: {
    morphs: { '困る': 0.82, 'びっくり': 0.38, '▲': 0.68, '頬染め': 0.65 },
    allowBlink: true,
    vrmFallback: { surprised: 0.8 },
  },
  dizzy_spiral: {
    morphs: { '困る': 0.85, 'ぐるぐる': 1.0, 'へ': 0.75, '頬染め': 0.75 },
    allowBlink: false,
    vrmFallback: { surprised: 0.9 },
  },
  cute_blep: {
    morphs: { 'ウィンク': 0.92, 'にこり': 0.65, 'ぺろっ': 0.95, '口角上げ.L': 0.55, '口角上げ.R': 0.55, '頬染め': 0.70 },
    allowBlink: false,
    vrmFallback: { happy: 0.8 },
  },

  // === Subtle Conversational Co-Speech Facial Presets ===
  talk_warm: {
    morphs: { 'にこり': 0.58, 'じと目': 0.16, '口角上げ.L': 0.65, '口角上げ.R': 0.65, '頬染め': 0.32 },
    allowBlink: true,
    vrmFallback: { happy: 0.45 },
  },
  talk_thinking: {
    morphs: { '困る': 0.74, 'じと目': 0.38, '∧': 0.58, '頬染め': 0.22 },
    allowBlink: true,
    vrmFallback: { relaxed: 0.4 },
  },
  talk_curious: {
    morphs: { 'びっくり': 0.26, '口角上げ.L': 0.32, '口角上げ.R': 0.32 },
    allowBlink: true,
    vrmFallback: { surprised: 0.25 },
  },
  talk_confident: {
    morphs: { 'キリッ': 0.55, 'じと目': 0.20, 'にやり': 0.55, '頬染め': 0.24 },
    allowBlink: true,
    vrmFallback: { happy: 0.35 },
  },
  talk_serious: {
    morphs: { '真面目': 0.72, 'キリッ': 0.38, 'じと目': 0.18 },
    allowBlink: true,
    vrmFallback: { angry: 0.25 },
  },
  talk_tsundere: {
    morphs: { '怒り': 0.58, 'じと目': 0.22, '口角下げ.L': 0.45, '口角下げ.R': 0.32, '頬染め': 0.68 },
    allowBlink: true,
    vrmFallback: { angry: 0.45 },
  },
  talk_relieved: {
    morphs: { '困る': 0.38, 'にこり': 0.50, 'じと目': 0.26, '口角上げ.L': 0.42, '口角上げ.R': 0.42, '頬染め': 0.36 },
    allowBlink: true,
    vrmFallback: { relaxed: 0.5 },
  },
};

export function createExpressionController() {
  let morphMeshes = [];
  let allMorphNames = [];
  let hasKeiNativeMorphs = false;
  let currentWeights = {};

  let basePresetKey = 'cool_default';
  let isSpeakingMode = false;
  let temporaryPresetKey = null;
  let temporaryTimer = 0;

  // Blink state
  let blinkTimer = 2.8;
  let blinkPhase = -1;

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

  /**
   * Sets the persistent baseline expression (e.g. `cool_default` or user-clicked face button)
   * and clears any temporary co-speech override.
   */
  function setPreset(key, updateBase = true) {
    if (!FACE_PRESETS[key]) return;
    if (updateBase) {
      basePresetKey = key;
      temporaryPresetKey = null;
      temporaryTimer = 0;
    } else {
      temporaryPresetKey = key;
      temporaryTimer = 999;
    }
  }

  /**
   * Triggers a cooperative co-speech facial expression that automatically returns to `basePresetKey`
   * after `durationSec` (or immediately when `returnToBase()` is called at utterance end!).
   */
  function setTemporaryPreset(key, durationSec = 2.1) {
    if (!key || !FACE_PRESETS[key]) return;
    temporaryPresetKey = key;
    temporaryTimer = Math.max(0.4, durationSec);
  }

  function returnToBase() {
    temporaryPresetKey = null;
    temporaryTimer = 0;
  }

  /**
   * While Kei is speaking (`isSpeakingMode = true`), her default face is ALWAYS `cg_sunset_smile`
   * (`🌅 Warm Smile`), unless an explicit face trigger (`setTemporaryPreset`) temporarily overrides it!
   * When speech ends (`isSpeakingMode = false`), she returns smoothly to `basePresetKey` (`cool_default`).
   */
  function setSpeakingMode(speaking) {
    isSpeakingMode = !!speaking;
    if (!isSpeakingMode) {
      temporaryPresetKey = null;
      temporaryTimer = 0;
    }
  }

  function getActiveKey() {
    if (temporaryPresetKey) return temporaryPresetKey;
    if (isSpeakingMode) return 'cg_sunset_smile';
    return basePresetKey;
  }

  function update(time, dt, vrm, _cameraPos, speechVisemes = null) {
    if (!vrm) return;

    // Auto-expire temporary co-speech expressions so her face ALWAYS returns cleanly!
    if (temporaryPresetKey) {
      temporaryTimer -= dt;
      if (temporaryTimer <= 0) {
        temporaryPresetKey = null;
        temporaryTimer = 0;
      }
    }

    const activeKey = getActiveKey();
    const preset = FACE_PRESETS[activeKey] || FACE_PRESETS.cool_default;

    const speechVowelSum = speechVisemes
      ? (speechVisemes['あ'] || 0) +
        (speechVisemes['い'] || 0) +
        (speechVisemes['う'] || 0) +
        (speechVisemes['え'] || 0) +
        (speechVisemes['お'] || 0)
      : 0;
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
      const damp = 1.0 - Math.exp(-11.0 * dt);
      const vowelDamp = 1.0 - Math.exp(-24.0 * dt);

      for (const name of allMorphNames) {
        let target = preset.morphs[name] || 0;
        const isVowel =
          name === 'あ' || name === 'い' || name === 'う' || name === 'え' || name === 'お';

        if (STYLIZED_MOUTHS.has(name) && speechVowelSum > 0.02) {
          target *= mouthDuck;
        }

        if (isVowel && speechVisemes && speechVowelSum > 0.01) {
          target = Math.max(target, speechVisemes[name] || 0);
        } else if (preset.munching) {
          const chew = 0.5 + 0.5 * Math.sin(time * 8.5);
          if (name === 'あ') target = chew * 0.42;
          if (name === 'う') target = (1.0 - chew) * 0.36;
        }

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
  }

  return {
    bindVRM,
    setPreset,
    setSpeakingMode,
    setTemporaryPreset,
    returnToBase,
    getPreset: getActiveKey,
    getBasePreset: () => basePresetKey,
    update,
  };
}
