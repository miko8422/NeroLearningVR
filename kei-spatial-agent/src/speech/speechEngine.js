/**
 * Real-Time Speech, Acoustic Formant Viseme (`あ/い/う/え/お`) & Prosody Engine (`speechEngine.js`)
 * ------------------------------------------------------------------------------------------------
 * Designed as a plug-and-play speech frontend for custom TTS models (GPT-Live 24kHz PCM16 streams,
 * FastAPI WAV/MP3 endpoints, WebRTC MediaStreams, local `.wav`/`.mp3` files, Mic voice-puppet mode,
 * plus an instant Grapheme-to-Viseme + Browser TTS test mode).
 *
 * Outputs every frame:
 *   1. `visemes`: `{ 'あ', 'い', 'う', 'え', 'お' }` (co-articulated, normalized so mouth never over-stretches)
 *   2. `prosody`: `{ speaking, rms, pitchProxy, onsetBeat, isClausePause, elapsed }`
 *      -> Feeds directly into the Co-Speech Gesture Director for real-time beat & turn-taking body language!
 */

const VOWELS = ['あ', 'い', 'う', 'え', 'お'];

/**
 * Lightweight multilingual (EN / JA / Romaji / Pinyin-friendly) Grapheme-to-Viseme timeline builder
 * used when testing with text / `window.speechSynthesis` (which OS browsers don't route into WebAudio).
 */
function buildTextVisemeTimeline(text) {
  const clean = (text || '').trim();
  if (!clean) return { frames: [], totalDuration: 0 };

  const frames = [];
  let cursor = 0;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const lower = ch.toLowerCase();

    // Clause / breath punctuation pauses (critical for co-speech gesture phrasing!)
    if (/[.,!?;:、。！？…—-]/.test(ch)) {
      const pauseDur = /[.!?。！？…]/.test(ch) ? 0.26 : 0.14;
      frames.push({ t0: cursor, t1: cursor + pauseDur, vowel: null, energy: 0, isPause: true });
      cursor += pauseDur;
      continue;
    }
    if (/\s/.test(ch)) {
      frames.push({ t0: cursor, t1: cursor + 0.035, vowel: null, energy: 0.08, isPause: false });
      cursor += 0.035;
      continue;
    }

    // Japanese Hiragana / Katakana vowel mapping
    let vowel = null;
    let dur = 0.085;
    let energy = 0.72;

    if (/[あかさたなはまやらわがざだばぱぁゃアカサタナハマヤラワガザダバパァャ]/.test(ch)) {
      vowel = 'あ';
      dur = 0.11;
      energy = 0.86;
    } else if (/[いきしちにひみりぎじぢびぴぃイキシチニヒミリギジヂビピィ]/.test(ch)) {
      vowel = 'い';
      dur = 0.10;
      energy = 0.74;
    } else if (/[うくすつぬふむゆるぐずづぶぷぅゅウクスツヌフムユルグズヅブプゥュ]/.test(ch)) {
      vowel = 'う';
      dur = 0.10;
      energy = 0.68;
    } else if (/[えけせてねへめれげぜでべぺぇエケセテネヘメレゲゼデベペェ]/.test(ch)) {
      vowel = 'え';
      dur = 0.105;
      energy = 0.78;
    } else if (/[おこそとのほもよろをごぞどぼぽぉょオコソトノホモヨロヲゴゾドボポォョ]/.test(ch)) {
      vowel = 'お';
      dur = 0.11;
      energy = 0.82;
    } else if (/[んンっッ]/.test(ch)) {
      vowel = null;
      dur = 0.08;
      energy = 0.12;
    } else if ('a'.includes(lower)) {
      vowel = 'あ';
      dur = 0.095;
      energy = 0.85;
    } else if ('i'.includes(lower) || 'y'.includes(lower)) {
      vowel = 'い';
      dur = 0.085;
      energy = 0.74;
    } else if ('u'.includes(lower) || 'w'.includes(lower)) {
      vowel = 'う';
      dur = 0.09;
      energy = 0.70;
    } else if ('e'.includes(lower)) {
      vowel = 'え';
      dur = 0.09;
      energy = 0.78;
    } else if ('o'.includes(lower)) {
      vowel = 'お';
      dur = 0.095;
      energy = 0.82;
    } else if ('mbpfv'.includes(lower)) {
      // Bilabial / labiodental consonant lip closure!
      vowel = null;
      dur = 0.048;
      energy = 0.10;
    } else if (/[\u4e00-\u9fff]/.test(ch)) {
      // CJK ideograph fallback: deterministic pleasant vowel cycle per character code
      const cjkVowels = ['あ', 'え', 'い', 'お', 'う'];
      vowel = cjkVowels[ch.charCodeAt(0) % cjkVowels.length];
      dur = 0.14;
      energy = 0.82;
    } else {
      // Other consonants: brief light transition
      dur = 0.036;
      energy = 0.25;
      vowel = frames.length > 0 ? frames[frames.length - 1].vowel : 'え';
    }

    frames.push({ t0: cursor, t1: cursor + dur, vowel, energy, isPause: false });
    cursor += dur;
  }

  return { frames, totalDuration: cursor };
}

export function createSpeechEngine({ onSpeechStart, onSpeechEnd, onProsodyBeat } = {}) {
  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let timeData = null;

  // Active audio sources
  let activeBufferSource = null;
  let activeMediaElSource = null;
  let activeHtmlAudio = null;
  let micStream = null;
  let micSource = null;
  let isMicActive = false;

  // Streaming PCM queue state (for GPT-Live 24kHz PCM16 / WebSocket TTS!)
  let pcmNextPlayTime = 0;
  let activePcmNodes = 0;

  // Text / Browser TTS fallback state
  let textTimeline = null;
  let textElapsed = 0;
  let isTextSpeaking = false;

  // Smoothed output viseme weights & prosody state
  const visemes = { 'あ': 0, 'い': 0, 'う': 0, 'え': 0, 'お': 0 };
  const targetVisemes = { 'あ': 0, 'い': 0, 'う': 0, 'え': 0, 'お': 0 };

  let smoothedRms = 0;
  let prevRms = 0;
  let beatCooldown = 0;
  let speechElapsed = 0;
  let silenceHold = 0;
  let wasSpeaking = false;

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.52;
      freqData = new Uint8Array(analyser.frequencyBinCount);
      timeData = new Float32Array(analyser.fftSize);
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function bandEnergyHz(minHz, maxHz) {
    if (!audioCtx || !freqData) return 0;
    const nyquist = audioCtx.sampleRate * 0.5;
    const binCount = freqData.length;
    const i0 = Math.max(1, Math.floor((minHz / nyquist) * binCount));
    const i1 = Math.min(binCount - 1, Math.ceil((maxHz / nyquist) * binCount));
    if (i1 < i0) return 0;
    let sum = 0;
    for (let i = i0; i <= i1; i++) {
      sum += freqData[i];
    }
    return sum / ((i1 - i0 + 1) * 255);
  }

  function stopAll({ keepMic = false } = {}) {
    if (activeBufferSource) {
      try {
        activeBufferSource.stop();
        activeBufferSource.disconnect();
      } catch {
        // ignore already stopped
      }
      activeBufferSource = null;
    }
    if (activeHtmlAudio) {
      activeHtmlAudio.pause();
      activeHtmlAudio = null;
    }
    if (activeMediaElSource) {
      try {
        activeMediaElSource.disconnect();
      } catch {
        // ignore
      }
      activeMediaElSource = null;
    }
    if (!keepMic && isMicActive) {
      stopMicInput();
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    isTextSpeaking = false;
    textTimeline = null;
    activePcmNodes = 0;
    pcmNextPlayTime = 0;
  }

  /**
   * 1. Play & Lip-Sync any `.wav` / `.mp3` / `.ogg` URL or `Blob` URL (Real WebAudio FFT Formants!)
   */
  async function speakAudioUrl(url, meta = {}) {
    stopAll();
    ensureAudioContext();
    const res = await fetch(url);
    const arrayBuf = await res.arrayBuffer();
    return speakAudioBuffer(arrayBuf, meta);
  }

  /**
   * 2. Play & Lip-Sync raw WAV/MP3/OGG `ArrayBuffer` directly from a custom TTS HTTP response!
   */
  async function speakAudioBuffer(arrayBuffer, meta = {}) {
    stopAll();
    const ctx = ensureAudioContext();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));

    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.connect(analyser);
    analyser.connect(ctx.destination);

    activeBufferSource = src;
    speechElapsed = 0;
    if (onSpeechStart) onSpeechStart({ mode: 'audio-buffer', duration: decoded.duration, ...meta });

    src.onended = () => {
      if (activeBufferSource === src) {
        activeBufferSource = null;
        if (onSpeechEnd) onSpeechEnd(meta);
      }
    };
    src.start(0);
    return decoded.duration;
  }

  /**
   * 3. Streaming PCM Chunk Queue (Plug-and-play for GPT-Live 24kHz PCM16 or WebSocket Float32 TTS!)
   */
  function pushPCMChunk(pcmData, sampleRate = 24000, meta = {}) {
    const ctx = ensureAudioContext();
    let float32;
    if (pcmData instanceof Float32Array) {
      float32 = pcmData;
    } else if (pcmData instanceof Int16Array) {
      float32 = new Float32Array(pcmData.length);
      for (let i = 0; i < pcmData.length; i++) float32[i] = pcmData[i] / 32768;
    } else if (pcmData instanceof ArrayBuffer) {
      const int16 = new Int16Array(pcmData);
      float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;
    } else {
      throw new Error('pushPCMChunk expects Float32Array, Int16Array, or PCM16 ArrayBuffer');
    }

    if (float32.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, float32.length, sampleRate);
    audioBuffer.copyToChannel(float32, 0);

    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(analyser);
    analyser.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.018, pcmNextPlayTime);
    pcmNextPlayTime = startAt + audioBuffer.duration;

    if (activePcmNodes === 0 && onSpeechStart) {
      speechElapsed = 0;
      onSpeechStart({ mode: 'pcm-stream', ...meta });
    }
    activePcmNodes += 1;

    src.onended = () => {
      activePcmNodes = Math.max(0, activePcmNodes - 1);
      if (activePcmNodes === 0 && onSpeechEnd) {
        onSpeechEnd(meta);
      }
    };
    src.start(startAt);
  }

  /**
   * 4. Live Microphone Voice-Puppet Mode (Speak into your mic to test real-time WebAudio Formant Visemes + Prosody!)
   */
  async function startMicInput() {
    stopAll({ keepMic: true });
    const ctx = ensureAudioContext();
    // Disconnect analyser from speakers during mic loopback so there is ZERO speaker feedback!
    try {
      analyser.disconnect(ctx.destination);
    } catch {
      // ignore if not connected
    }

    micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    micSource = ctx.createMediaStreamSource(micStream);
    micSource.connect(analyser);
    isMicActive = true;
    speechElapsed = 0;
    if (onSpeechStart) onSpeechStart({ mode: 'microphone', text: '[Live Microphone Prosody]' });
    return true;
  }

  function stopMicInput() {
    if (micSource) {
      try {
        micSource.disconnect();
      } catch {
        // ignore
      }
      micSource = null;
    }
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
    }
    if (isMicActive) {
      isMicActive = false;
      if (onSpeechEnd) onSpeechEnd({ mode: 'microphone' });
    }
  }

  /**
   * 5. Connect an external WebRTC `MediaStream` (e.g., OpenAI Realtime WebRTC remote audio track!)
   */
  function connectMediaStream(stream, { routeToSpeakers = true, meta = {} } = {}) {
    stopAll();
    const ctx = ensureAudioContext();
    const streamSource = ctx.createMediaStreamSource(stream);
    streamSource.connect(analyser);
    if (routeToSpeakers) {
      analyser.connect(ctx.destination);
    }
    activeMediaElSource = streamSource;
    speechElapsed = 0;
    if (onSpeechStart) onSpeechStart({ mode: 'webrtc-stream', ...meta });
  }

  /**
   * 6. Instant Text Demo Mode (Grapheme-to-Viseme timeline + Browser TTS audio so you can test
   *    any dialogue sentence & Co-Speech Gesture choreography right now before plugging in your TTS!)
   */
  function speakTextDemo(text, meta = {}) {
    stopAll();
    const clean = (text || '').trim();
    if (!clean) return 0;

    textTimeline = buildTextVisemeTimeline(clean);
    textElapsed = 0;
    isTextSpeaking = true;
    speechElapsed = 0;

    if (onSpeechStart) {
      onSpeechStart({ mode: 'text-demo', text: clean, duration: textTimeline.totalDuration, ...meta });
    }

    // Play browser voice if available (synchronizing end callback cleanly)
    if ('speechSynthesis' in window && meta.useBrowserTTS !== false) {
      try {
        const utter = new SpeechSynthesisUtterance(clean);
        const hasJapanese = /[\u3040-\u30ff]/.test(clean);
        utter.lang = meta.lang || (hasJapanese ? 'ja-JP' : 'en-US');
        utter.pitch = 1.18;
        utter.rate = 1.02;
        utter.volume = 0.9;

        const voices = window.speechSynthesis.getVoices();
        const preferred = voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith(utter.lang.slice(0, 2).toLowerCase()) &&
            /female|aria|jenny|zira|nanami|haruka|kyoko|google/i.test(v.name)
        );
        if (preferred) utter.voice = preferred;

        utter.onend = () => {
          // If browser TTS finishes slightly after timeline, close cleanly
          if (isTextSpeaking && textElapsed >= (textTimeline?.totalDuration || 0) * 0.85) {
            isTextSpeaking = false;
            textTimeline = null;
            if (onSpeechEnd) onSpeechEnd({ mode: 'text-demo', text: clean, ...meta });
          }
        };
        window.speechSynthesis.speak(utter);
      } catch {
        // Fallback purely to timeline if headless/muted browser blocks speechSynthesis
      }
    }

    return textTimeline.totalDuration;
  }

  /**
   * Per-Frame Update (60–90 FPS): computes 5-vowel visemes + real-time prosody features!
   */
  function update(dt) {
    for (const v of VOWELS) targetVisemes[v] = 0;

    const hasWebAudioSource = !!(activeBufferSource || activePcmNodes > 0 || isMicActive || activeMediaElSource);
    let rawRms = 0;
    let pitchProxy = 0.35;
    let isClausePause = false;

    if (hasWebAudioSource && analyser && freqData && timeData) {
      analyser.getByteFrequencyData(freqData);
      analyser.getFloatTimeDomainData(timeData);

      let sq = 0;
      for (let i = 0; i < timeData.length; i++) {
        sq += timeData[i] * timeData[i];
      }
      rawRms = Math.sqrt(sq / timeData.length);

      // Formant frequency bands across human voice spectrum
      const bLow = bandEnergyHz(200, 440);     // Low F1 (う / い jaw close)
      const bMidLow = bandEnergyHz(440, 760);  // Mid-low F1 (お / え)
      const bOpen = bandEnergyHz(650, 1250);   // High F1 open jaw (あ / お)
      const bFront = bandEnergyHz(1450, 2450); // High F2 front tongue (え / い)
      const bBright = bandEnergyHz(2300, 3800);// Very high F2/F3 (い)

      const voiceGate = Math.max(0, Math.min(1, (rawRms - 0.012) * 11.5));
      pitchProxy = Math.max(0, Math.min(1, (bFront * 1.4 + bBright * 1.8) / Math.max(0.08, bLow + bMidLow + bOpen)));

      if (voiceGate > 0.03) {
        const scores = {
          'あ': bOpen * 1.35 + bMidLow * 0.45,
          'お': bMidLow * 1.15 + bOpen * 0.55 - bFront * 0.35,
          'う': bLow * 1.25 - bOpen * 0.35 - bFront * 0.30,
          'え': bMidLow * 0.70 + bFront * 1.25,
          'い': bLow * 0.45 + bFront * 0.80 + bBright * 1.50,
        };

        // Softmax-style winner-take-most so Kei's mouth forms crisp distinct anime vowels!
        let maxS = 0.001;
        let topV = 'あ';
        for (const v of VOWELS) {
          scores[v] = Math.max(0, scores[v]);
          if (scores[v] > maxS) {
            maxS = scores[v];
            topV = v;
          }
        }

        const amp = Math.min(0.84, voiceGate * 0.86);
        for (const v of VOWELS) {
          const ratio = scores[v] / maxS;
          targetVisemes[v] = v === topV ? amp : ratio > 0.78 ? amp * 0.28 : 0;
        }
        silenceHold = 0;
      } else {
        silenceHold += dt;
        isClausePause = silenceHold > 0.14 && silenceHold < 0.75;
      }
    } else if (isTextSpeaking && textTimeline) {
      textElapsed += dt;
      const { frames, totalDuration } = textTimeline;

      if (textElapsed >= totalDuration + 0.12) {
        isTextSpeaking = false;
        textTimeline = null;
        if (onSpeechEnd) onSpeechEnd({ mode: 'text-demo' });
      } else {
        const frame = frames.find((f) => textElapsed >= f.t0 && textElapsed < f.t1);
        if (frame) {
          isClausePause = !!frame.isPause;
          const localPhase = (textElapsed - frame.t0) / Math.max(0.01, frame.t1 - frame.t0);
          // Natural syllable bell envelope so lips articulate smoothly instead of holding static!
          const syllablePulse = 0.58 + 0.42 * Math.sin(localPhase * Math.PI);
          rawRms = frame.energy * syllablePulse * 0.14;
          pitchProxy = frame.vowel === 'い' || frame.vowel === 'え' ? 0.68 : frame.vowel === 'あ' ? 0.55 : 0.38;

          if (frame.vowel) {
            targetVisemes[frame.vowel] = Math.min(0.82, frame.energy * syllablePulse * 0.88);
          }
        }
      }
    }

    // Exponential attack/release smoothing on visemes & RMS prosody
    smoothedRms += (rawRms - smoothedRms) * (1.0 - Math.exp(-18.0 * dt));
    const isSpeakingNow = hasWebAudioSource ? smoothedRms > 0.010 || silenceHold < 0.55 : isTextSpeaking;

    if (isSpeakingNow) {
      speechElapsed += dt;
    } else {
      speechElapsed = 0;
    }

    // Prosodic syllable onset / stress beat detector!
    beatCooldown = Math.max(0, beatCooldown - dt);
    const rmsDelta = smoothedRms - prevRms;
    let onsetBeat = false;
    if (isSpeakingNow && rmsDelta > 0.016 && smoothedRms > 0.038 && beatCooldown <= 0) {
      onsetBeat = true;
      beatCooldown = 0.42; // Max ~2.3 prosodic beats/sec (human conversational cadence!)
      if (onProsodyBeat) {
        onProsodyBeat({ rms: smoothedRms, pitchProxy, elapsed: speechElapsed });
      }
    }
    prevRms = smoothedRms;

    for (const v of VOWELS) {
      const target = targetVisemes[v];
      const rate = target > visemes[v] ? 24.0 : 15.0; // Crisp lip opening, soft natural closure
      const next = visemes[v] + (target - visemes[v]) * (1.0 - Math.exp(-rate * dt));
      visemes[v] = next < 0.002 ? 0 : next;
    }

    // Enforce safe total vowel sum so combined morph targets never deform Kei's jaw
    const sumV = visemes['あ'] + visemes['い'] + visemes['う'] + visemes['え'] + visemes['お'];
    if (sumV > 0.90) {
      const scale = 0.90 / sumV;
      for (const v of VOWELS) visemes[v] *= scale;
    }

    wasSpeaking = isSpeakingNow;

    return {
      visemes,
      prosody: {
        speaking: isSpeakingNow,
        rms: Math.min(1, smoothedRms * 7.5),
        pitchProxy,
        onsetBeat,
        isClausePause,
        elapsed: speechElapsed,
        isMicActive,
      },
    };
  }

  return {
    speakAudioUrl,
    speakAudioBuffer,
    pushPCMChunk,
    connectMediaStream,
    startMicInput,
    stopMicInput,
    speakTextDemo,
    stopAll,
    update,
    isSpeaking: () => wasSpeaking,
    isMicActive: () => isMicActive,
  };
}
