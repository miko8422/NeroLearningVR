/**
 * Tendō Kei Cascade Dialogue, TTS Voice & Future MikuDance / GPT-Live Bridge (`keiDialogue.js`)
 * ---------------------------------------------------------------------------------------------
 * Milestone 1 Local Cascade Pipeline:
 *   1. Instant interactive reactions for Head-Petting, Poking, Dragging & Landing!
 *   2. Built-in Millennium AI Assistant responses for coding sessions, daily AI briefs,
 *      and conversational prompts (mirroring your `MikuDance` ManagerBot capabilities!)
 *   3. Optional Browser Web Speech TTS (`speechSynthesis`) + Mic STT (`SpeechRecognition`)
 *      driving Kei's 3D Chat Bubble AND real-time VRM A/I/U/E/O vowel lip-sync!
 *   4. Clean async `askAgent()` interface ready to swap to your PC GPT-Live / MikuDance
 *      WebSocket gateway in Milestone 2/4 without touching a single 3D animation file!
 */
export function createKeiAgent({ chatBubble, animController }) {
  let activeSpeechTimer = null;

  const PET_LINES = [
    { text: 'H-Hey! My sensors are calibrated for tactical analysis, not headpats… though I suppose it is acceptable.', mood: 'happy', badge: '💗 KEI // AFFECTION +1' },
    { text: 'System temperature rising slightly… Sensei, your hand-tracking precision is surprisingly gentle.', mood: 'happy', badge: '💗 KEI // HAPPY' },
    { text: 'Mmm… fine, five more seconds of headpats before we return to fine-tuning your LLM!', mood: 'happy', badge: '💗 KEI // RELAXED' },
  ];

  const POKE_LINES = [
    { text: 'Hey! Do not poke the Super Phenomenon Task Force assistant like a touchscreen button!', mood: 'tsundere', badge: '💢 KEI // STARTLED' },
    { text: 'Excuse me?! My collision hitbox works just fine—you do not need to test it manually!', mood: 'tsundere', badge: '💢 KEI // ANNOYED' },
    { text: 'Whoa! Watch where you point that raycaster!', mood: 'surprised', badge: '⚡ KEI // POKED' },
  ];

  function speakLine({ userText = '', replyText, mood = 'neutral', badge = '🤖 KEI // MILLENNIUM AI', speakTTS = true }) {
    if (activeSpeechTimer) {
      clearTimeout(activeSpeechTimer);
      activeSpeechTimer = null;
    }

    chatBubble.showMessage({
      userText,
      replyText,
      badge,
      holdSeconds: Math.max(7.5, replyText.length * 0.085),
    });

    animController.setSpeaking(true, mood);
    const estDurationMs = Math.max(1600, Math.min(7000, replyText.length * 52));

    // Try clean browser TTS voice if unlocked & requested
    if (speakTTS && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(replyText);
        utter.pitch = 1.28; // Cute higher anime assistant pitch
        utter.rate = 1.04;
        utter.volume = 0.75;
        utter.onend = () => {
          animController.setSpeaking(false, 'neutral');
        };
        utter.onerror = () => {
          animController.setSpeaking(false, 'neutral');
        };
        window.speechSynthesis.speak(utter);
      } catch {
        // Fallback timer below guarantees lip-sync stops cleanly
      }
    }

    activeSpeechTimer = setTimeout(() => {
      animController.setSpeaking(false, 'neutral');
      activeSpeechTimer = null;
    }, estDurationMs);
  }

  function onPetted() {
    const pick = PET_LINES[Math.floor(Math.random() * PET_LINES.length)];
    speakLine({ replyText: pick.text, mood: pick.mood, badge: pick.badge, speakTTS: false });
  }

  function onPoked() {
    const pick = POKE_LINES[Math.floor(Math.random() * POKE_LINES.length)];
    speakLine({ replyText: pick.text, mood: pick.mood, badge: pick.badge, speakTTS: false });
  }

  function onDragged() {
    chatBubble.showMessage({
      userText: '',
      replyText: 'W-Wait! Put me down on a flat surface—do not dangle me by my collar!',
      badge: '⚠️ KEI // COLLAR LIFTED',
      holdSeconds: 3.5,
    });
  }

  function onLanded(platform) {
    speakLine({
      replyText: ` Touchdown confirmed on [${platform.name}]. Surface coordinates locked!`,
      mood: 'happy',
      badge: `📍 ${platform.name.toUpperCase()}`,
      speakTTS: false,
    });
  }

  // Cascade reply router (simulates MikuDance ManagerBot tools locally on Windows;
  // ready to point at `ws://localhost:8787` GPT-Live + MikuDance bridge in Milestone 2/4!)
  async function askKei(userPrompt) {
    const clean = userPrompt.trim();
    if (!clean) return;

    const lower = clean.toLowerCase();
    let reply = '';
    let mood = 'neutral';
    let badge = '🤖 KEI // MANAGER AGENT';

    if (lower.includes('status') || lower.includes('session')) {
      reply = '2 active sessions tracked: [NeroLearningVR / kei-spatial-agent] is online and green; [LLM-LoRA-Eval] finished checkpoint 4 with 0 warnings.';
      mood = 'happy';
      badge = '📊 MIKUDANCE // SESSION REGISTRY';
    } else if (lower.includes('brief') || lower.includes('news') || lower.includes('paper')) {
      reply = 'Morning AI Brief ready: top arXiv trend is real-time full-duplex multimodal speech agents, plus 3 new WebXR spatial tooling repos trending on GitHub!';
      mood = 'happy';
      badge = '📰 MIKUDANCE // DAILY BRIEF';
    } else if (lower.includes('launch') || lower.includes('codex') || lower.includes('task')) {
      reply = 'Understood! Queuing a background Codex worker for NeroLearningVR and attaching a session watcher—I will alert you here in 3D when it finishes!';
      mood = 'happy';
      badge = '🚀 MIKUDANCE // TASK DISPATCHED';
    } else if (lower.includes('who are you') || lower.includes('name') || lower.includes('kei')) {
      reply = 'I am Kei, your spatial XR desk companion! Right now I am running in VRM 1.0 WebXR—soon connected directly to GPT-Live and your MikuDance ManagerBot!';
      mood = 'happy';
      badge = '✨ KEI // MILLENNIUM AI';
    } else {
      reply = `Received: "${clean}". Cascade voice & lip-sync pipeline active! Once we hook up GPT-Live + MikuDance, I will execute live tasks right from your desk.`;
      mood = 'neutral';
      badge = '💬 KEI // VOICE CASCADE';
    }

    speakLine({
      userText: clean,
      replyText: reply,
      mood,
      badge,
      speakTTS: true,
    });
  }

  // Optional Browser Microphone Speech-to-Text (Web Speech API)
  function startMicListen({ onListeningChange, onTranscript }) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      speakLine({
        replyText: 'Browser SpeechRecognition is unavailable in this tab—type in the chat bar below or use Chrome/PICO Browser!',
        mood: 'surprised',
        badge: '🎙️ MIC INFO',
        speakTTS: false,
      });
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    if (onListeningChange) onListeningChange(true);

    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript || '';
      if (text && onTranscript) onTranscript(text);
      if (text) askKei(text);
    };
    rec.onerror = () => {
      if (onListeningChange) onListeningChange(false);
    };
    rec.onend = () => {
      if (onListeningChange) onListeningChange(false);
    };
    rec.start();
  }

  return {
    askKei,
    onPetted,
    onPoked,
    onDragged,
    onLanded,
    speakLine,
    startMicListen,
  };
}
