# VR & Game Dev Learning Notes (`NeroLearningVR`)

A practical summary of core 3D, WebXR, and game development concepts learned while building **Project 1 (`unlimited-void-domain`)**, alongside the next set of fundamentals targeted in **Project 2 (Interactive Spatial AI Avatar)**.

---

## Part 1: Fundamentals Learned in Project 1 (`unlimited-void-domain`)

### 1. The 3D Render Pipeline & Real-World Scale (`1 unit = 1 meter`)
- Every 3D engine revolves around three core objects:
  - **`Scene` (The Stage):** A tree of 3D objects (`Group`, `Mesh`, `Points`, `LineSegments`), each with `(position, rotation, scale)`.
  - **`Camera` (Your Eyes):** A single `PerspectiveCamera` on desktop, automatically split into stereo left-eye + right-eye cameras at 72–90 Hz inside WebXR.
  - **`Renderer` (The GPU Painter):** Issues draw calls to WebGL/Vulkan every frame.
- In VR/MR, **`1 unit = 1 real-world meter`** (and eye height $\approx 1.6\text{ m}$). Wrong scale breaks stereoscopic depth perception immediately.

### 2. The Real-Time Game Loop, Delta Time (`dt`), & Animation Curves
- Unlike event-driven web apps or batch Python scripts, a game runs a continuous `60–90 FPS` loop (`Input -> Update(dt) -> Render`).
- **Delta Time (`dt`):** Multiplying speeds by `dt` (seconds elapsed since the previous frame) guarantees animations run at identical real-world speed across 60 Hz monitors and 90 Hz VR headsets.
- **Animation Curves (Easing):** Mathematical curves (`easeOutExpo` for sudden anime *sakuga* snaps vs. `easeInOutCubic` for smooth glides) give motion weight and impact.

### 3. Finite State Machines (FSM)
- Multi-stage sequences (`REALITY -> WARP_PULLBACK -> BEAM_UNVEIL -> INK_SPLASH -> ACTIVE -> RELEASING`) stay clean and bug-free when structured as an explicit state machine driving normalized `[0.0 .. 1.0]` channels rather than tangled timers.

### 4. Geometry vs. Textures vs. Shaders (GLSL)
- High-FPS VR avoids heavy polygon counts by pairing **simple geometry** with **high-resolution Textures + GPU Shaders**:
  - **Alpha & Dissolve Masks:** Grayscale or channel-packed (`R/G/B`) PNG textures let fragment shaders cut out complex ink splatters or shatter Voronoi glass shards one by one.
  - **Flow-Field Domain Warping (Curl Noise):** Feeding texture UVs through a 2D curl-noise vector field makes static brush-splash images billow, stretch tendrils, and morph like living liquid ink at 90 FPS.
  - **Stereographic Cap Projection (`d.xz / (1.0 ± d.y)`):** Eliminates the North/South pole pinching seams caused by standard `2:1` equirectangular skybox textures.
  - **Post-Processing (`UnrealBloomPass`):** Adds cinematic glow to bright pixels above a luminance threshold.

### 5. Depth Testing, Layering & Stereoscopic Parallax
- Controlling `depthTest`, `depthWrite`, `renderOrder`, and true 3D distance (`2.5m` floating ink drops vs. `44m` celestial Black Hole vs. `95m` morphing ink curtains) creates multi-plane parallax and a sense of "gigantic" scale in VR.

### 6. Decoupled Input, Hand Tracking & AR Passthrough
- **Decoupled Input:** World logic listens to semantic actions (`onToggleDomain`) without caring whether a button, spacebar, controller trigger, bare-hand pinch, or 25-joint skeletal pose fired it.
- **Mixed Reality Passthrough (`immersive-ar`):** Setting `alpha: true` and `clearAlpha = 0` reveals the real room via PICO OS 6 cameras. While privacy sandboxing blocks raw camera RGB frames, WebXR `plane-detection` (`XRFrame.detectedPlanes`) exposes real physical walls, desks, and floors as 3D polygons.
- **IPv4 vs. IPv6 & HTTPS Gotchas:** `adb reverse` tunnels USB `http://localhost` over IPv4 (`127.0.0.1`), while wireless Wi-Fi WebXR over LAN IPs (`192.168.x.x`) requires `https://` for browser Secure Context access to `navigator.xr`.

---

## Part 2: Interactive Character & Spatial AR Fundamentals Learned in Project 2 — Stage 1 (`kei-spatial-agent`)

1. **VRM 1.0 Humanoid Pipelines, Retargeting Projection & Scale Physics**
   - **Dynamic Foot/Hip Ground Locking:** Measuring exact T-pose shoe-sole clearance below `leftToes/rightToes/leftFoot/rightFoot` and correcting vertical hip drift every frame *after* `vrm.update(dt)` prevents mocap root tracks from sinking the character into tables or floors.
   - **`VRMSpringBone` World-Meter Scaling:** Because `@pixiv/three-vrm` evaluates spring-bone collider spheres, `hitRadius`, `stiffness`, and `gravityPower` in unscaled meters, shrinking an avatar to `0.26x` (`42cm` desk companion) requires scaling collider radii and spring parameters proportionally so hair and coats drape naturally instead of ballooning outward.
   - **Mocap Retargeting Projection Fixes:** Generic Mixamo/humanoid `.vrma` clips assume slim T-pose torsos and often clip wide anime coats or twist wrists. Channel-isolating head/torso prosody clips (`spine/chest/neck/head`) and projecting active hand gestures outside the coat envelope yields natural motion without mesh self-intersection.
   - **Post-`vrm.update(dt)` Facial Shape Keys & LookAt IK:** Driving VRM 1.0 native blendshapes after `vrm.update(dt)` and binding `vrm.lookAt.target` preserves raw eye-bone rest quaternions while maintaining live eye contact in 3D space.

2. **Real-Time Speech Visemes & Clip-Based Co-Speech Gesture Generation**
   - **Acoustic Formant Lip-Sync:** A 1024-bin WebAudio `AnalyserNode` maps live audio energy across low/mid/high formant bands into `あ/い/う/え/お` vowel weights + RMS prosody envelopes (`pushPCMChunk`, `speakAudioBuffer`, `connectMediaStream`) so any external TTS or full-duplex voice model drives her mouth automatically.
   - **Layered Upper-Body Co-Speech Director:** Combining semantic text cues with live prosody beats triggers 40 subtle upper-body gesture overlays on top of standing or seated base postures, defaulting to a warm speaking expression (`🌅 Warm Smile`) with temporary emotion overrides.

3. **Pure Physical Finger-Touch UX in WebXR (`immersive-ar`)**
   - **WebXR Eye-Privacy vs. Skeletal Hand Tracking:** Mobile/XR browsers restrict continuous eye-gaze rays inside WebXR for privacy, making head-center fallbacks prone to accidental triggers. Using pure 25-joint `XRHand` finger coordinates with **front-to-back push-button hysteresis** (arming at `z > 2.2cm` in front of a 3D panel and firing once on crossing `z <= 1.6cm`) delivers physical, zero-false-trigger spatial UI buttons alongside direct finger petting, poking, and 3D collar pinch-dragging.

---

## Part 3: Next Stage — Real Full-Duplex / Cascade Voice Agent Bridge (`MikuDance` Integration)

1. **Live Voice Communication Bridge (`MikuDance` -> `window.keiSpeech`)**
   - Connecting real microphone capture + cascade ASR -> LLM -> TTS (and/or GPT-Live / Realtime PCM WebSocket streaming) on the PC backend directly into Kei's `window.keiSpeech` audio & `[gesture:...]` / `[face:...]` stream.
2. **World-Space 3D Chat Bubbles & Spatial Audio (`PositionalAudio` / HRTF)**
   - Floating diegetic 3D user-transcript + Kei-response bubbles and HRTF spatialized voice audio anchored to Kei's 3D position on your real desk.
