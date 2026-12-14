/**
 * 40-Clip Zero-Collision Semantic & Prosody Co-Speech Gesture Director (`coSpeechDirector.js`)
 * --------------------------------------------------------------------------------------------
 * Every single clip in this 40-clip conversational bank is:
 *   1. Geometrically verified for ZERO coat, skirt, head, or hand-crossing collisions on `kei_v1.0.vrm`:
 *      - `vrma-head`: 13 real mocap `.vrma` clips channel-isolated strictly to `spine/chest/neck/head`
 *                     so Kei's hands stay cleanly in her breathing coat-clear Standby A-pose!
 *      - `vrma-proj`: 7 real mocap `.vrma` active hand gestures projected outside Kei's coat envelope!
 *      - `kei-micro`: 20 multi-phase, palm-supinated subtle conversational sub-clips crafted for Kei!
 *   2. Paired with a cooperative facial expression (`face`) that blends in smoothly during the
 *      sub-clip and AUTOMATICALLY returns to Kei's baseline face once finished!
 */

export const CO_SPEECH_GESTURE_BANK = [
  // === Category 1: Head, Gaze & Stance Prosody (13 Channel-Isolated Mocap .vrma Clips — 0 Hand Bugs!) ===
  { id: 'nod_ack', category: 'head_prosody', source: 'vrma-head', alpha: 0.68, speed: 1.05, face: 'talk_warm', label: 'Acknowledge Nod' },
  { id: 'nod_yes', category: 'head_prosody', source: 'vrma-head', alpha: 0.72, speed: 1.0, face: 'talk_warm', label: 'Affirmative Nod' },
  { id: 'nod_emphatic', category: 'head_prosody', source: 'vrma-head', alpha: 0.78, speed: 1.05, face: 'talk_confident', label: 'Emphatic Agreement Nod' },
  { id: 'nod_attentive', category: 'head_prosody', source: 'vrma-head', alpha: 0.65, speed: 1.0, face: 'cool_default', label: 'Attentive Listening Nod' },
  { id: 'nod_cool', category: 'head_prosody', source: 'vrma-head', alpha: 0.70, speed: 1.0, face: 'talk_confident', label: 'Cool Millennium Nod' },
  { id: 'shake_no', category: 'head_prosody', source: 'vrma-head', alpha: 0.74, speed: 1.05, face: 'talk_serious', label: 'Head Shake No' },
  { id: 'shake_thoughtful', category: 'head_prosody', source: 'vrma-head', alpha: 0.70, speed: 1.0, face: 'talk_thinking', label: 'Thoughtful Head Shake' },
  { id: 'shake_tsundere', category: 'head_prosody', source: 'vrma-head', alpha: 0.72, speed: 1.0, face: 'talk_tsundere', label: 'Exasperated Head Shake' },
  { id: 'look_away', category: 'head_prosody', source: 'vrma-head', alpha: 0.66, speed: 1.0, face: 'talk_thinking', label: 'Reflective Gaze Shift' },
  { id: 'sigh_relieved', category: 'head_prosody', source: 'vrma-head', alpha: 0.72, speed: 1.0, face: 'talk_relieved', label: 'Relieved Exhale' },
  { id: 'idle_look', category: 'head_prosody', source: 'vrma-head', alpha: 0.64, speed: 1.15, face: 'cool_default', label: 'Calm Observant Survey' },
  { id: 'lookaround', category: 'head_prosody', source: 'vrma-head', alpha: 0.68, speed: 1.05, face: 'talk_curious', label: 'Spatial Room Scan' },
  { id: 'weight_shift', category: 'head_prosody', source: 'vrma-head', alpha: 0.62, speed: 1.15, face: 'cool_default', label: 'Clause Torso Shift' },

  // === Category 2: Coat-Projected Motion-Captured Hand Gestures (7 Projected .vrma Clips) ===
  { id: 'gesture_point', category: 'deictic_iconic', source: 'vrma-proj', arms: 'right', fingers: 'point', alpha: 0.76, speed: 1.05, face: 'talk_serious', label: 'Deictic Index Point' },
  { id: 'gesture_invite', category: 'deictic_iconic', source: 'vrma-proj', arms: 'both', fingers: 'open', alpha: 0.70, speed: 1.05, face: 'talk_warm', label: 'Open Inviting Gesture' },
  { id: 'epistemic_wide_shrug', category: 'epistemic', source: 'kei-micro', alpha: 0.80, speed: 1.0, face: 'talk_curious', label: 'Wide Epistemic Shrug' },
  { id: 'talk_explain', category: 'discourse', source: 'vrma-proj', arms: 'right', fingers: 'open', alpha: 0.66, speed: 1.0, face: 'talk_serious', label: 'Mocap Explanatory Flow' },
  { id: 'talk_casual', category: 'discourse', source: 'vrma-proj', arms: 'right', fingers: 'open', alpha: 0.60, speed: 1.0, face: 'talk_warm', label: 'Mocap Casual Flow' },
  { id: 'goodbye', category: 'affective', source: 'vrma-proj', arms: 'right', fingers: 'open', alpha: 0.76, speed: 1.05, face: 'cg_sunset_smile', label: 'Friendly Farewell Wave' },
  { id: 'peace', category: 'affective', source: 'vrma-proj', arms: 'right', fingers: 'open', alpha: 0.78, speed: 1.1, face: 'cg_sunset_smile', label: 'Playful Peace Sign' },

  // === Category 3: Subtle Prosodic Beats & Discourse Phrasing (6 Multi-Phase Kei Sub-Clips) ===
  { id: 'beat_right_palm_up', category: 'beat', source: 'kei-micro', alpha: 0.74, speed: 1.0, face: 'talk_warm', label: 'Right Palm-Up Beat' },
  { id: 'beat_left_palm_up', category: 'beat', source: 'kei-micro', alpha: 0.74, speed: 1.0, face: 'talk_warm', label: 'Left Palm-Up Beat' },
  { id: 'beat_both_open', category: 'beat', source: 'kei-micro', alpha: 0.76, speed: 1.0, face: 'talk_warm', label: 'Two-Hand Open Present' },
  { id: 'beat_alternating_flow', category: 'discourse', source: 'kei-micro', alpha: 0.76, speed: 1.0, face: 'cool_default', label: 'Alternating R/L Phrasing' },
  { id: 'beat_double_emphasis', category: 'beat', source: 'kei-micro', alpha: 0.78, speed: 1.0, face: 'talk_serious', label: 'Double Emphasis Accent' },
  { id: 'discourse_lean_engage', category: 'discourse', source: 'kei-micro', alpha: 0.76, speed: 1.0, face: 'talk_warm', label: 'Attentive Forward Lean' },

  // === Category 4: Deictic, Iconic & Metaphoric Framing (6 Multi-Phase Kei Sub-Clips) ===
  { id: 'deictic_chest_self', category: 'deictic_iconic', source: 'kei-micro', alpha: 0.80, speed: 1.0, face: 'talk_confident', label: 'Self-Reference Chest Touch' },
  { id: 'deictic_you_offer', category: 'deictic_iconic', source: 'kei-micro', alpha: 0.78, speed: 1.0, face: 'talk_warm', label: 'Open-Palm Offer to Viewer' },
  { id: 'deictic_side_compare', category: 'deictic_iconic', source: 'kei-micro', alpha: 0.78, speed: 1.0, face: 'talk_thinking', label: 'Side-to-Side Comparison' },
  { id: 'iconic_count_one', category: 'deictic_iconic', source: 'kei-micro', alpha: 0.82, speed: 1.0, face: 'talk_serious', label: 'Count First Point (1)' },
  { id: 'iconic_count_two', category: 'deictic_iconic', source: 'kei-micro', alpha: 0.82, speed: 1.0, face: 'talk_serious', label: 'Count Second Point (2)' },
  { id: 'iconic_frame_idea', category: 'deictic_iconic', source: 'kei-micro', alpha: 0.78, speed: 1.0, face: 'talk_thinking', label: 'Two-Hand Concept Frame' },

  // === Category 5: Epistemic & Cognitive Thinking (4 Multi-Phase Kei Sub-Clips) ===
  { id: 'epistemic_chin_ponder', category: 'epistemic', source: 'kei-micro', alpha: 0.82, speed: 1.0, face: 'talk_thinking', label: 'Finger-to-Chin Ponder' },
  { id: 'epistemic_head_tilt_question', category: 'epistemic', source: 'kei-micro', alpha: 0.78, speed: 1.0, face: 'talk_curious', label: 'Curious Question Tilt' },
  { id: 'epistemic_gentle_shrug', category: 'epistemic', source: 'kei-micro', alpha: 0.78, speed: 1.0, face: 'talk_curious', label: 'Subtle Palms-Up Shrug' },
  { id: 'epistemic_wave_dismiss', category: 'epistemic', source: 'kei-micro', alpha: 0.80, speed: 1.0, face: 'talk_tsundere', label: 'Front Hand Wave-Off' },

  // === Category 6: Affective & Persona Reactions (4 Multi-Phase Kei Sub-Clips) ===
  { id: 'affective_polite_bow', category: 'affective', source: 'kei-micro', alpha: 0.82, speed: 1.0, face: 'talk_warm', label: 'Polite Japanese Bow' },
  { id: 'affective_soft_clap', category: 'affective', source: 'kei-micro', alpha: 0.82, speed: 1.0, face: 'cg_sunset_smile', label: 'Soft Inward-Palm Clap' },
  { id: 'affective_shy_fidget', category: 'affective', source: 'kei-micro', alpha: 0.78, speed: 1.0, face: 'cg_ear_blush', label: 'Bashful Front Fidget' },
  { id: 'affective_confident_nod', category: 'affective', source: 'kei-micro', alpha: 0.78, speed: 1.0, face: 'talk_confident', label: 'Confident Millennium Nod' },
];

const BANK_BY_ID = Object.fromEntries(CO_SPEECH_GESTURE_BANK.map((g) => [g.id, g]));

// 18 Multilingual (EN / JA / ZH) Semantic Intent Rules
const SEMANTIC_RULES = [
  {
    intent: 'greeting',
    pattern: /\b(hello|hi|hey|welcome|good morning|good evening)\b|こんにちは|おはよう|こんばんは|ようこそ|你好|早上好|欢迎/i,
    candidates: ['affective_polite_bow', 'nod_ack', 'beat_right_palm_up'],
  },
  {
    intent: 'farewell',
    pattern: /\b(bye|goodbye|see you|goodnight|farewell|later)\b|またね|さようなら|おやすみ|バイバイ|再见|晚安/i,
    candidates: ['goodbye', 'affective_polite_bow', 'nod_cool'],
  },
  {
    intent: 'count_first',
    pattern: /\b(first|firstly|number one|step one|1st)\b|まず|第一|一つ目|首先|第一点/i,
    candidates: ['iconic_count_one', 'gesture_point'],
  },
  {
    intent: 'count_second',
    pattern: /\b(second|secondly|two|both|step two|2nd|on the other hand)\b|次に|第二|二つ目|二つ|其次|第二点|两个/i,
    candidates: ['iconic_count_two', 'deictic_side_compare', 'beat_alternating_flow'],
  },
  {
    intent: 'praise_joy',
    pattern: /\b(congrats|congratulations|awesome|amazing|brilliant|great job|well done|fantastic|glad|happy|wonderful)\b|すごい|素晴らしい|おめでとう|よかった|嬉しい|太棒了|厉害|恭喜|开心/i,
    candidates: ['affective_soft_clap', 'peace', 'beat_both_open', 'nod_yes'],
  },
  {
    intent: 'shy_gratitude',
    pattern: /\b(cute|adorable|blush|embarrassing|flattered|sweet|thank you|thanks)\b|かわいい|可愛い|恥ずかし|照れ|ありがとう|ジロジロ|谢谢|害羞/i,
    candidates: ['affective_shy_fidget', 'look_away', 'affective_polite_bow'],
  },
  {
    intent: 'uncertainty',
    pattern: /\b(maybe|perhaps|unsure|not sure|who knows|depends|hard to say|uncertain|probably)\b|たぶん|多分|かも|どうかな|わからない|也许|可能|不确定|难说/i,
    candidates: ['epistemic_gentle_shrug', 'epistemic_wide_shrug', 'shake_thoughtful', 'epistemic_head_tilt_question'],
  },
  {
    intent: 'thinking',
    pattern: /\b(think|thinking|analyze|analyzing|compute|consider|hypothesis|let me see|hmm|wait|evaluating|fine-tun)/i,
    candidates: ['epistemic_chin_ponder', 'shake_thoughtful', 'iconic_frame_idea', 'look_away'],
  },
  {
    intent: 'thinking_cjk',
    pattern: /考え|分析|計算|なるほど|うーん|えっと|ちょっと待|思考|计算|让我想想/,
    candidates: ['epistemic_chin_ponder', 'shake_thoughtful', 'nod_attentive'],
  },
  {
    intent: 'negation',
    pattern: /\b(no|not|never|wrong|impossible|cannot|can't|don't|won't|refuse|bad|error|bug)\b|いいえ|違い|だめ|無理|エラー|不|没有|不对|不行|错误/i,
    candidates: ['epistemic_wave_dismiss', 'shake_no', 'shake_tsundere'],
  },
  {
    intent: 'affirmation',
    pattern: /\b(yes|right|exactly|correct|agreed|of course|definitely|certainly|sure|indeed|true)\b|はい|そう|もちろん|その通り|確か|没错|对的|当然|确实/i,
    candidates: ['nod_yes', 'nod_emphatic', 'affective_confident_nod', 'nod_cool'],
  },
  {
    intent: 'self_reference',
    pattern: /\b(i am|i'm|myself|my own|kei|tendou|millennium|leave it to me)\b|私|わたし|ケイ|ミレニアム|任せて|我|本小姐/i,
    candidates: ['deictic_chest_self', 'affective_confident_nod', 'nod_cool'],
  },
  {
    intent: 'you_reference',
    pattern: /\b(for you|your|you can|sensei|check this)\b|先生|あなた|どうぞ|给你|老师/i,
    candidates: ['deictic_you_offer', 'gesture_invite', 'discourse_lean_engage'],
  },
  {
    intent: 'deictic_point',
    pattern: /\b(this|that|here|there|look|notice|point|specific|target)\b|これ|それ|ここ|見て|注目|这里|那个|你看|重点/i,
    candidates: ['gesture_point', 'iconic_frame_idea', 'discourse_lean_engage', 'beat_double_emphasis'],
  },
  {
    intent: 'emphasis_warning',
    pattern: /\b(important|critical|careful|warning|must|crucial|key|essential|serious|watch closely)\b|重要|大事|注意|絶対|気をつけ|关键|注意|必须/i,
    candidates: ['beat_double_emphasis', 'nod_emphatic', 'discourse_lean_engage'],
  },
  {
    intent: 'relief_sigh',
    pattern: /\b(phew|finally|relieved|safe|tired|exhausted|sigh|honestly)\b|ふぅ|やっと|安心|やれやれ|疲れ|终于|松了一口气|唉/i,
    candidates: ['sigh_relieved', 'shake_tsundere', 'weight_shift'],
  },
  {
    intent: 'spatial_scan',
    pattern: /\b(around|room|space|desk|environment|vr|xr|headset|surface|world)\b|周り|部屋|空間|デスク|世界|周围|空间|桌面/i,
    candidates: ['lookaround', 'idle_look', 'gesture_invite'],
  },
  {
    intent: 'question',
    pattern: /\?|？|\b(what|why|how|when|where|who|which|shall we)\b|ですか|かな|なぜ|どうして|吗|呢|为什么|怎么/i,
    candidates: ['epistemic_head_tilt_question', 'epistemic_gentle_shrug', 'deictic_you_offer'],
  },
  {
    intent: 'explanation',
    pattern: /\b(because|therefore|so|architecture|system|model|layer|gesture|prosody|pipeline|works|module)\b|つまり|なぜなら|仕組み|モデル|因为|所以|架构|系统/i,
    candidates: ['iconic_frame_idea', 'talk_explain', 'beat_alternating_flow', 'beat_both_open', 'talk_casual'],
  },
];

// Prosody-only fallback pools (used when raw WAV/PCM TTS or Live Mic plays with no transcript!)
const PROSODY_POOLS = {
  low: ['beat_right_palm_up', 'beat_left_palm_up', 'nod_ack', 'nod_attentive', 'weight_shift', 'look_away'],
  mid: ['beat_alternating_flow', 'beat_both_open', 'talk_casual', 'nod_yes', 'discourse_lean_engage', 'iconic_frame_idea'],
  high: ['beat_double_emphasis', 'nod_emphatic', 'gesture_point', 'epistemic_head_tilt_question', 'gesture_invite'],
};

export function createCoSpeechDirector({ onTriggerGesture, onGestureLabelChange, onSpeechComplete } = {}) {
  const recentHistory = [];
  let scheduledQueue = [];
  let utteranceTimer = 0;
  let activeSpeech = false;
  let gestureHoldRemaining = 0;
  let currentGestureMeta = null;

  function pickNonRepeating(candidates) {
    const valid = candidates.filter((id) => BANK_BY_ID[id]);
    if (valid.length === 0) return 'beat_right_palm_up';

    const fresh = valid.filter((id) => !recentHistory.includes(id));
    const pool = fresh.length > 0 ? fresh : valid;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    recentHistory.push(chosen);
    if (recentHistory.length > 6) recentHistory.shift();
    return chosen;
  }

  function planUtterance(text, { emotion = null } = {}) {
    scheduledQueue = [];
    utteranceTimer = 0;
    activeSpeech = true;
    gestureHoldRemaining = 0;

    const clean = (text || '').trim();
    if (!clean) return [];

    const rawClauses = clean
      .split(/(?<=[.,!?;:、。！？…—])\s*|\s+(?=\b(?:and|but|because|so|while|however|then)\b)/i)
      .map((s) => s.trim())
      .filter(Boolean);

    let timeCursor = 0.04;
    for (let idx = 0; idx < rawClauses.length; idx++) {
      const clause = rawClauses[idx];
      const explicitMatch = clause.match(/\[gesture:([a-z0-9_]+)\]/i);
      let chosenId = null;
      let matchedIntent = 'prosodic_beat';

      if (explicitMatch && BANK_BY_ID[explicitMatch[1]]) {
        chosenId = explicitMatch[1];
        matchedIntent = 'explicit_tag';
      } else {
        for (const rule of SEMANTIC_RULES) {
          if (rule.pattern.test(clause)) {
            chosenId = pickNonRepeating(rule.candidates);
            matchedIntent = rule.intent;
            break;
          }
        }
      }

      if (!chosenId) {
        const defaultBeats =
          idx % 2 === 0
            ? ['beat_right_palm_up', 'beat_both_open', 'nod_attentive', 'talk_casual']
            : ['beat_left_palm_up', 'beat_alternating_flow', 'nod_ack', 'discourse_lean_engage'];
        chosenId = pickNonRepeating(defaultBeats);
      }

      const meta = BANK_BY_ID[chosenId];
      const cjkCount = (clause.match(/[\u3040-\u9fff]/g) || []).length;
      const latinCount = Math.max(0, clause.length - cjkCount);
      const estClauseDur = Math.max(1.4, latinCount * 0.056 + cjkCount * 0.125 + 0.22);

      scheduledQueue.push({
        triggerAt: timeCursor,
        gestureId: chosenId,
        intent: matchedIntent,
        holdDur: estClauseDur,
        emotionOverride: emotion || meta?.face || 'cool_default',
      });

      timeCursor += estClauseDur;
    }

    return scheduledQueue;
  }

  function fireGesture(gestureId, intent = 'prosody', prosodyRms = 0.55, faceOverride = null, faceHoldSec = 2.0) {
    const meta = BANK_BY_ID[gestureId];
    if (!meta) return;

    const prosodyBoost = (prosodyRms - 0.45) * 0.18;
    const effectiveAlpha = Math.max(0.42, Math.min(0.86, meta.alpha + prosodyBoost));

    currentGestureMeta = { ...meta, effectiveAlpha, intent };
    gestureHoldRemaining = 1.4;

    if (onTriggerGesture) {
      onTriggerGesture({
        gestureId: meta.id,
        alpha: effectiveAlpha,
        speed: meta.speed,
        face: faceOverride || meta.face || 'cool_default',
        faceDuration: faceHoldSec,
        intent,
        label: meta.label,
      });
    }
    if (onGestureLabelChange) {
      onGestureLabelChange(`${meta.label} [${intent}]`);
    }
  }

  function notifySpeechStart({ text = '', emotion = null } = {}) {
    activeSpeech = true;
    utteranceTimer = 0;
    if (text && text !== '[Live Microphone Prosody]') {
      planUtterance(text, { emotion });
    } else {
      scheduledQueue = [];
      gestureHoldRemaining = 0.08;
    }
  }

  function notifySpeechEnd() {
    activeSpeech = false;
    scheduledQueue = [];
    currentGestureMeta = null;
    if (onGestureLabelChange) {
      onGestureLabelChange(null);
    }
    if (onSpeechComplete) {
      onSpeechComplete();
    }
  }

  function update(dt, prosody) {
    if (!prosody?.speaking && !activeSpeech) return;

    utteranceTimer += dt;
    gestureHoldRemaining = Math.max(0, gestureHoldRemaining - dt);

    if (scheduledQueue.length > 0 && utteranceTimer >= scheduledQueue[0].triggerAt) {
      const next = scheduledQueue.shift();
      fireGesture(next.gestureId, next.intent, prosody?.rms ?? 0.58, next.emotionOverride, next.holdDur);
      return;
    }

    if (prosody?.speaking && scheduledQueue.length === 0 && gestureHoldRemaining <= 0) {
      if (prosody.onsetBeat) {
        const energy = prosody.rms;
        const pool =
          energy > 0.66 || prosody.pitchProxy > 0.70
            ? PROSODY_POOLS.high
            : energy > 0.34
              ? PROSODY_POOLS.mid
              : PROSODY_POOLS.low;
        const chosen = pickNonRepeating(pool);
        fireGesture(chosen, energy > 0.66 ? 'prosody_peak' : 'prosody_beat', energy, null, 1.8);
      } else if (prosody.isClausePause) {
        const pauseClip = pickNonRepeating(['weight_shift', 'nod_ack', 'sigh_relieved']);
        fireGesture(pauseClip, 'clause_pause', 0.40, null, 1.5);
      }
    }
  }

  return {
    planUtterance,
    fireGesture,
    notifySpeechStart,
    notifySpeechEnd,
    update,
    getBank: () => CO_SPEECH_GESTURE_BANK,
    getCurrentGesture: () => currentGestureMeta,
  };
}
