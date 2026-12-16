# NeroLearningVR

Spatial Computing, WebXR, and AI-driven VR experiments built for **PICO Space Pro (PICO OS 6)**.

## Learning Notes

- [`LEARNING_NOTES.md`](./LEARNING_NOTES.md) — Summary of 3D, WebXR, shader, and game-dev fundamentals learned in Project 1, plus the 7 interactive simulation pillars targeted for Project 2.

## Subprojects

### 1. [`unlimited-void-domain/`](./unlimited-void-domain)
**Domain Expansion: Unlimited Void (無量空処)** — An interactive WebXR & Mixed Reality (`immersive-ar` passthrough + 25-joint bare-hand tracking) VFX experience built with Three.js, custom GLSL shaders, and procedural Web Audio:
- **Hyperspace Reality Pullback** & radial speed-line / white-beam saturation
- **Sakuga Impact Snap** into a distant celestial **Iridescent Black Hole**
- **3D Sky Calligraphy Brush-Writing & Living Morphing Sumi-e Ink**
- **Voronoi Shattered-Glass Release** back to reality
- **PICO Space Pro Ready:** Bare-hand pinch & Gojo single-hand sign tracking over WebXR Hand Input + AR Passthrough

### 2. [`kei-spatial-agent/`](./kei-spatial-agent)
**Tendō Kei — VRM 1.0 Spatial Companion, Viseme Speech & 40-Clip Co-Speech Studio (Stage 1 Complete)**
- **VRM 1.0 Character Rig & Scale-Calibrated Physics:** Dynamic zero-sink foot/hip bone ground locking, scale-calibrated `VRMSpringBone` hair/coat physics (`42cm Desk` / `65cm Table` / `110cm Room`), native 41 Japanese blendshapes (`🌅 Warm Smile` speaking default + trigger overrides), and bespoke 3D CG poses (`CG1 Lean`, `CG2 Ear-Tuck`, `CG4 Donut`, `CG6 Two-Hand Heart`).
- **Real-Time Viseme & 40-Clip Co-Speech Engine (`window.keiSpeech`):** WebAudio 1024-bin FFT formant vowel lip-sync (`あ/い/う/え/お`) + prosody beat/pause extraction driving 40 collision-free upper-body conversational clips (`13` channel-isolated mocap head/torso clips, `6` coat-projected mocap hand clips, and `21` bespoke multi-phase micro-gestures), ready to plug straight into external TTS / `MikuDance` / Realtime PCM voice streams.
- **PICO Space Pro Pure Finger-Touch AR (`immersive-ar`):** Zero-controller, zero-false-trigger physical finger push-buttons (front-to-back hysteresis + draggable 3D floating panel), bare-hand head petting, body poking, 3D collar pinch-drag onto real room tables/shelves, and fingertip desk-tap walking.

### 3. [`pico-wifi-debug/`](./pico-wifi-debug)
**Zero-Dependency Wireless ADB & 30W Charging Dev Toolkit for PICO Space Pro (PICO OS 6)**
- **Solves 30W Headset Battery Drain & Windows `adb mdns 0.0.0` Bugs:** Auto-discovers PICO headsets across any subnet via direct RFC-6762 `_picoxrss2._tcp` mDNS + ARP, pins a detached `adb` server alive with an auto-reconnect watchdog, and switches USB → Wi-Fi (`port 5555`) in one click so you can develop wirelessly on a 30W wall charger.
- **Web Dashboard (`http://localhost:8780`) & Cross-Platform CLI:** Includes wireless `adb reverse` WebXR `localhost` port tunneling (no self-signed HTTPS prompts!), wireless `.apk` installer, battery/charger telemetry, and wireless `logcat`.

## Quick Start

```bash
# Subproject 1: Unlimited Void WebXR (http://localhost:5173)
npm run dev

# Subproject 2: Tendō Kei Spatial Companion & Co-Speech Studio (http://localhost:5175)
npm run dev:kei

# Subproject 3: PICO Wireless ADB & 30W Charging Dev Hub (http://localhost:8780)
npm run wifi:hub
```

### Testing `kei-spatial-agent` on Wired PICO Space Pro (USB)

```bash
adb reverse tcp:5175 tcp:5175
adb shell am start -a android.intent.action.VIEW -d "http://localhost:5175/" com.picoxr.browser
```
*(Note: Paid Booth VRM assets matching `**/public/models/kei*` are gitignored; clean clones automatically fall back to `/models/avatar.vrm` or drag-and-drop `.vrm` hot-swapping.)*
