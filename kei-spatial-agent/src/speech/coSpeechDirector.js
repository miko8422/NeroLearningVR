/**
 * Clip-Based + Semantic & Prosody Co-Speech Gesture Director (`coSpeechDirector.js`)
 * ----------------------------------------------------------------------------------
 * Orchestrates a 36-Clip Upper-Body Conversational Gesture Bank (28 open-source mocap
 * `.vrma` clips + 8 subtle coat-safe micro-gesture spline clips) across two synchronized streams:
 *
 *   1. SEMANTIC STREAM (`planUtterance(text, { emotion })`):
 *      - Parses text (or inline `[gesture:...]` LLM tags!) into breath/clause units,
 *      - Classifies each clause across 16 multilingual (EN / JA / ZH) communicative intents
 *        (McNeill's Beat, Deictic, Iconic/Metaphoric, Epistemic, Affective, and Head Prosody),
 *      - Schedules timed upper-body clips aligned to each clause's estimated onset timestamp,
 *      - Enforces a 5-slot LRU anti-repetition filter so Kei never loops robotically.
 *
 *   2. LIVE ACOUSTIC PROSODY STREAM (`update(dt, prosody)`):
 *      - Works even with ZERO transcript text (e.g., raw WAV/PCM TTS audio or Live Microphone!):
 *        triggers low/mid/high-energy beat & head-prosody clips on vocal syllable onsets (`onsetBeat`)
 *        and posture shifts at clause pauses (`isClausePause`),
 *      - Modulates upper-body blend alpha (`0.38..0.86`) dynamically from live vocal RMS energy!
 */

export const CO_SPEECH_GESTURE_BANK = [
  // --- Category A: Head & Gaze Prosody (9 real mocap .vrma clips) ---
  { id: 'nod_ack', category: 'head_prosody', source: 'vrma', alpha: 0.62, speed: 1.05, label: 'Acknowledge Nod' },
  { id: 'nod_yes', category: 'head_prosody', source: 'vrma', alpha: 0.68, speed: 1.0, label: 'Affirmative Nod' },
  { id: 'nod_emphatic', category: 'head_prosody', source: 'vrma', alpha: 0.76, speed: 1.05, label: 'Emphatic Nod' },
  { id: 'nod_attentive', category: 'head_prosody', source: 'vrma', alpha: 0.60, speed: 1.0, label: 'Attentive Nod' },
  { id: 'nod_cool', category: 'head_prosody', source: 'vrma', alpha: 0.65, speed: 1.0, label: 'Cool Millennium Nod' },
  { id: 'shake_no', category: 'head_prosody', source: 'vrma', alpha: 0.72, speed: 1.05, label: 'Head Shake No' },
  { id: 'shake_thoughtful', category: 'head_prosody', source: 'vrma', alpha: 0.66, speed: 1.0, label: 'Thoughtful Head Shake' },
  { id: 'shake_tsundere', category: 'head_prosody', source: 'vrma', alpha: 0.68, speed: 1.0, label: 'Exasperated Shake', face: 'cg_flustered' },
  { id: 'look_away', category: 'head_prosody', source: 'vrma', alpha: 0.60, speed: 1.0, label: 'Reflective Gaze Shift' },

  // --- Category B: Continuous Discourse & Stance Flow (5 real mocap .vrma clips) ---
  { id: 'talk_casual', category: 'discourse', source: 'vrma', alpha: 0.56, speed: 1.0, label: 'Casual Discourse Flow' },
  { id: 'talk_explain', category: 'discourse', source: 'vrma', alpha: 0.64, speed: 1.0, label: 'Explanatory Hand Flow' },
  { id: 'sit_talk', category: 'discourse', source: 'vrma', alpha: 0.52, speed: 1.0, label: 'Measured Discourse Flow' },
  { id: 'weight_shift', category: 'discourse', source: 'vrma', alpha: 0.50, speed: 1.1, label: 'Clause Stance Shift' },
  { id: 'idle_look', category: 'discourse', source: 'vrma', alpha: 0.48, speed: 1.1, label: 'Observant Survey' },

  // --- Category C: Deictic, Metaphoric & Epistemic (6 real mocap .vrma clips) ---
  { id: 'gesture_point', category: 'deictic_iconic', source: 'vrma', alpha: 0.74, speed: 1.05, label: 'Deictic Point' },
  { id: 'gesture_invite', category: 'deictic_iconic', source: 'vrma', alpha: 0.68, speed: 1.05, label: 'Open Invite Gesture' },
  { id: 'gesture_shrug', category: 'epistemic', source: 'vrma', alpha: 0.74, speed: 1.05, label: 'Epistemic Shrug' },
  { id: 'gesture_dismiss', category: 'epistemic', source: 'vrma', alpha: 0.66, speed: 1.05, label: 'Casual Wave-Off' },
  { id: 'thinking', category: 'epistemic', source: 'vrma', alpha: 0.72, speed: 1.0, label: 'Deep Thinking Pose' },
  { id: 'lookaround', category: 'deictic_iconic', source: 'vrma', alpha: 0.58, speed: 1.05, label: 'Spatial Room Scan' },

  // --- Category D: Affective & Social Emblems (8 real mocap .vrma clips) ---
  { id: 'gesture_happy', category: 'affective', source: 'vrma', alpha: 0.68, speed: 1.05, label: 'Upbeat Hand Beat', face: 'cg_sunset_smile' },
  { id: 'gesture_confident', category: 'affective', source: 'vrma', alpha: 0.68, speed: 1.0, label: 'Confident Stance', face: 'cool_default' },
  { id: 'gesture_emphasis', category: 'affective', source: 'vrma', alpha: 0.72, speed: 1.05, label: 'Strong Vocal Emphasis' },
  { id: 'sigh_relieved', category: 'affective', source: 'vrma', alpha: 0.64, speed: 1.0, label: 'Relieved Exhale' },
  { id: 'gesture_greet', category: 'affective', source: 'vrma', alpha: 0.72, speed: 1.15, label: 'Polite Greeting', face: 'cg_sunset_smile' },
  { id: 'goodbye', category: 'affective', source: 'vrma', alpha: 0.74, speed: 1.05, label: 'Farewell Wave', face: 'cg_sunset_smile' },
  { id: 'clapping', category: 'affective', source: 'vrma', alpha: 0.76, speed: 1.05, label: 'Praise Applause', face: 'cg_sunset_smile' },
  { id: 'blush', category: 'affective', source: 'vrma', alpha: 0.66, speed: 1.0, label: 'Bashful Reaction', face: 'cg_ear_blush' },

  // --- Category E: Subtle Coat-Safe Micro-Beats (8 spline micro-clips) ---
  { id: 'beat_right_open', category: 'beat', source: 'micro', alpha: 0.62, speed: 1.0, label: 'Right-Hand Micro Beat' },
  { id: 'beat_left_open', category: 'beat', source: 'micro', alpha: 0.62, speed: 1.0, label: 'Left-Hand Micro Beat' },
  { id: 'beat_both_present', category: 'beat', source: 'micro', alpha: 0.66, speed: 1.0, label: 'Two-Hand Present Beat' },
  { id: 'beat_chest_self', category: 'deictic_iconic', source: 'micro', alpha: 0.72, speed: 1.0, label: 'Self-Reference Chest Touch' },
  { id: 'micro_head_tilt_curious', category: 'head_prosody', source: 'micro', alpha: 0.74, speed: 1.0, label: 'Curious Head Tilt' },
  { id: 'micro_chin_ponder', category: 'epistemic', source: 'micro', alpha: 0.72, speed: 1.0, label: 'Chin Ponder Micro' },
  { id: 'micro_lean_engage', category: 'beat', source: 'micro', alpha: 0.70, speed: 1.0, label: 'Attentive Lean-In' },
  { id: 'micro_breath_settle', category: 'beat', source: 'micro', alpha: 0.55, speed: 1.0, label: 'Clause Breath Settle' },
];

const BANK_BY_ID = Object.fromEntries(CO_SPEECH_GESTURE_BANK.map((g) => [g.id, g]));

// 16 Multilingual (EN / JA / ZH) Semantic Intent Rules ordered by specificity
const SEMANTIC_RULES = [
  {
    intent: 'greeting',
    pattern: /\b(hello|hi|hey|welcome|good morning|good evening)\b|こんにちは|おはよう|こんばんは|ようこそ|你好|早上好|欢迎/i,
    candidates: ['gesture_greet', 'nod_ack', 'beat_right_open'],
  },
  {
    intent: 'farewell',
    pattern: /\b(bye|goodbye|see you|goodnight|farewell|later)\b|またね|さようなら|おやすみ|バイバイ|再见|晚安/i,
    candidates: ['goodbye', 'nod_cool'],
  },
  {
    intent: 'praise_joy',
    pattern: /\b(congrats|congratulations|awesome|amazing|brilliant|great job|well done|fantastic|glad|happy|wonderful)\b|すごい|素晴らしい|おめでとう|よかった|嬉しい|太棒了|厉害|恭喜|开心/i,
    candidates: ['gesture_happy', 'clapping', 'nod_yes', 'beat_both_present'],
  },
  {
    intent: 'shy_gratitude',
    pattern: /\b(cute|adorable|blush|embarrassing|flattered|sweet|thank you|thanks)\b|かわいい|可愛い|恥ずかし|照れ|ありがとう|可愛い|谢谢|害羞/i,
    candidates: ['blush', 'look_away', 'nod_ack'],
  },
  {
    intent: 'uncertainty',
    pattern: /\b(maybe|perhaps|unsure|not sure|who knows|depends|hard to say|uncertain|probably)\b|たぶん|多分|かも|どうかな|わからない|也许|可能|不确定|难说/i,
    candidates: ['gesture_shrug', 'shake_thoughtful', 'micro_head_tilt_curious', 'look_away'],
  },
  {
    intent: 'thinking',
    pattern: /\b(think|thinking|analyze|analyzing|compute|consider|hypothesis|let me see|hmm|wait|evaluating|fine-tun)/i,
    candidates: ['thinking', 'micro_chin_ponder', 'shake_thoughtful', 'look_away'],
  },
  {
    intent: 'thinking_cjk',
    pattern: /考え|分析|計算|なるほど|うーん|ちょっと待|思考|分析|计算|让我想想/,
    candidates: ['thinking', 'micro_chin_ponder', 'nod_attentive'],
  },
  {
    intent: 'negation',
    pattern: /\b(no|not|never|wrong|impossible|cannot|can't|don't|won't|refuse|bad|error|bug)\b|いいえ|違い|だめ|無理|ない|エラー|不|没有|不对|不行|错误/i,
    candidates: ['shake_no', 'shake_tsundere', 'gesture_dismiss', 'shake_thoughtful'],
  },
  {
    intent: 'affirmation',
    pattern: /\b(yes|right|exactly|correct|agreed|of course|definitely|certainly|sure|indeed|true)\b|はい|そう|もちろん|その通り|確か|没错|对的|当然|确实/i,
    candidates: ['nod_yes', 'nod_emphatic', 'nod_cool', 'nod_ack'],
  },
  {
    intent: 'self_reference',
    pattern: /\b(i am|i'm|myself|my own|kei|tendou|millennium|leave it to me)\b|私|わたし|ケイ|ミレニアム|任せて|我|本小姐/i,
    candidates: ['beat_chest_self', 'gesture_confident', 'nod_cool'],
  },
  {
    intent: 'deictic_point',
    pattern: /\b(this|that|here|there|look|notice|first|second|third|point|specific|target)\b|これ|それ|ここ|見て|まず|第一|这里|那个|你看|首先|重点/i,
    candidates: ['gesture_point', 'gesture_invite', 'beat_both_present', 'micro_lean_engage'],
  },
  {
    intent: 'emphasis_warning',
    pattern: /\b(important|critical|careful|warning|must|crucial|key|essential|serious|attention)\b|重要|大事|注意|絶対|気をつけ|关键|注意|必须/i,
    candidates: ['gesture_emphasis', 'nod_emphatic', 'micro_lean_engage'],
  },
  {
    intent: 'relief_sigh',
    pattern: /\b(phew|finally|relieved|safe|tired|exhausted|sigh|honestly)\b|ふぅ|やっと|安心|やれやれ|疲れ|终于|松了一口气|唉/i,
    candidates: ['sigh_relieved', 'shake_tsundere', 'micro_breath_settle'],
  },
  {
    intent: 'spatial_scan',
    pattern: /\b(around|room|space|desk|environment|vr|xr|headset|surface|world)\b|周り|部屋|空間|デスク|世界|周围|空间|桌面/i,
    candidates: ['lookaround', 'gesture_invite', 'beat_both_present'],
  },
  {
    intent: 'question',
    pattern: /\?|？|\b(what|why|how|when|where|who|which|shall we)\b|ですか|かな|なぜ|どうして|吗|呢|为什么|怎么/i,
    candidates: ['micro_head_tilt_curious', 'gesture_invite', 'beat_right_open', 'gesture_shrug'],
  },
  {
    intent: 'explanation',
    pattern: /\b(because|therefore|so|architecture|system|model|layer|gesture|prosody|pipeline|works)\b|つまり|なぜなら|仕組み|モデル|因为|所以|架构|系统/i,
    candidates: ['talk_explain', 'beat_both_present', 'talk_casual', 'nod_attentive', 'beat_left_open'],
  },
];

// Prosody-only fallback pools (used when raw WAV/PCM TTS or Live Mic audio plays with no transcript!)
const PROSODY_POOLS = {
  low: ['beat_right_open', 'beat_left_open', 'nod_ack', 'micro_breath_settle', 'weight_shift', 'look_away'],
  mid: ['talk_casual', 'beat_both_present', 'nod_yes', 'nod_attentive', 'talk_explain', 'micro_lean_engage', 'nod_cool'],
  high: ['gesture_emphasis', 'nod_emphatic', 'gesture_happy', 'gesture_point', 'micro_head_tilt_curious', 'gesture_invite'],
};

export function createCoSpeechDirector({ onTriggerGesture, onGestureLabelChange } = {}) {
  const recentHistory = []; // LRU anti-repetition queue (size 5)
  let scheduledQueue = [];
  let utteranceTimer = 0;
  let activeSpeech = false;
  let gestureHoldRemaining = 0;
  let currentGestureMeta = null;

  function pickNonRepeating(candidates) {
    const valid = candidates.filter((id) => BANK_BY_ID[id]);
    if (valid.length === 0) return 'beat_right_open';

    const fresh = valid.filter((id) => !recentHistory.includes(id));
    const pool = fresh.length > 0 ? fresh : valid;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    recentHistory.push(chosen);
    if (recentHistory.length > 5) recentHistory.shift();
    return chosen;
  }

  /**
   * Splits an utterance into natural conversational clauses, supports inline `[gesture:id]`
   * overrides from an LLM, and schedules timestamped semantic gestures across the utterance!
   */
  function planUtterance(text, { emotion = null } = {}) {
    scheduledQueue = [];
    utteranceTimer = 0;
    activeSpeech = true;
    gestureHoldRemaining = 0;

    const clean = (text || '').trim();
    if (!clean) return [];

    // Split on punctuation or long conjunction boundaries while keeping punctuation attached
    const rawClauses = clean
      .split(/(?<=[.,!?;:、。！？…—])\s*|\s+(?=\b(?:and|but|because|so|while|however|then)\b)/i)
      .map((s) => s.trim())
      .filter(Boolean);

    let timeCursor = 0.05;
    for (let idx = 0; idx < rawClauses.length; idx++) {
      const clause = rawClauses[idx];

      // 1. Check for explicit inline LLM tag like `[gesture:thinking]`
      const explicitMatch = clause.match(/\[gesture:([a-z0-9_]+)\]/i);
      let chosenId = null;
      let matchedIntent = 'prosodic_beat';

      if (explicitMatch && BANK_BY_ID[explicitMatch[1]]) {
        chosenId = explicitMatch[1];
        matchedIntent = 'explicit_tag';
      } else {
        // 2. Match against 16 multilingual semantic intent rules
        for (const rule of SEMANTIC_RULES) {
          if (rule.pattern.test(clause)) {
            chosenId = pickNonRepeating(rule.candidates);
            matchedIntent = rule.intent;
            break;
          }
        }
      }

      // 3. Default varied conversational beat if clause is neutral prose
      if (!chosenId) {
        const defaultBeats =
          idx % 2 === 0
            ? ['beat_right_open', 'talk_casual', 'nod_attentive', 'beat_both_present']
            : ['beat_left_open', 'talk_explain', 'nod_ack', 'micro_lean_engage'];
        chosenId = pickNonRepeating(defaultBeats);
      }

      const meta = BANK_BY_ID[chosenId];
      scheduledQueue.push({
        triggerAt: timeCursor,
        gestureId: chosenId,
        intent: matchedIntent,
        clauseText: clause.replace(/\[gesture:[a-z0-9_]+\]/gi, '').trim(),
        emotionOverride: emotion || meta?.face || null,
      });

      // Estimate clause speaking duration (~72ms per Latin char, ~130ms per CJK char, min 1.35s)
      const cjkCount = (clause.match(/[\u3040-\u9fff]/g) || []).length;
      const latinCount = Math.max(0, clause.length - cjkCount);
      const estClauseDur = Math.max(1.35, latinCount * 0.056 + cjkCount * 0.125 + 0.22);
      timeCursor += estClauseDur;
    }

    return scheduledQueue;
  }

  function fireGesture(gestureId, intent = 'prosody', prosodyRms = 0.5, faceOverride = null) {
    const meta = BANK_BY_ID[gestureId];
    if (!meta) return;

    // Modulate upper-body blend alpha smoothly with vocal loudness (`rms`) so quiet lines stay subtle!
    const prosodyBoost = (prosodyRms - 0.45) * 0.22;
    const effectiveAlpha = Math.max(0.36, Math.min(0.86, meta.alpha + prosodyBoost));

    currentGestureMeta = { ...meta, effectiveAlpha, intent };
    gestureHoldRemaining = 1.35; // Minimum phrase dwell before prosody beats can trigger a new clip

    if (onTriggerGesture) {
      onTriggerGesture({
        gestureId: meta.id,
        alpha: effectiveAlpha,
        speed: meta.speed,
        face: faceOverride || meta.face || null,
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
      gestureHoldRemaining = 0.1;
    }
  }

  function notifySpeechEnd() {
    activeSpeech = false;
    scheduledQueue = [];
    currentGestureMeta = null;
    if (onGestureLabelChange) {
      onGestureLabelChange(null);
    }
  }

  function update(dt, prosody) {
    if (!prosody?.speaking && !activeSpeech) return;

    utteranceTimer += dt;
    gestureHoldRemaining = Math.max(0, gestureHoldRemaining - dt);

    // Stream 1: Fire scheduled semantic clause gestures on timestamp!
    if (scheduledQueue.length > 0 && utteranceTimer >= scheduledQueue[0].triggerAt) {
      const next = scheduledQueue.shift();
      fireGesture(next.gestureId, next.intent, prosody?.rms ?? 0.55, next.emotionOverride);
      return;
    }

    // Stream 2: Live Acoustic Prosody Stream (triggers automatically for raw WAV/PCM TTS or Mic,
    // OR fills long unscheduled spans between clauses on real syllable stress peaks!)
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
        fireGesture(chosen, energy > 0.66 ? 'prosody_peak' : 'prosody_beat', energy);
      } else if (prosody.isClausePause) {
        const pauseClip = pickNonRepeating(['micro_breath_settle', 'weight_shift', 'nod_ack']);
        fireGesture(pauseClip, 'clause_pause', 0.35);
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
