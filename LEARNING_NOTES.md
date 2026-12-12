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

## Part 2: Next-Stage Game Dev Pillars (Targeted in Project 2 — Spatial AI Avatar)

1. **Physics, Colliders & Raycasting (Making Objects Touchable)**
   - Pairing visual meshes with simplified invisible **Colliders / Hitboxes** (head sphere collider for petting, body capsule collider for poking/dragging, floor/desk plane colliders for standing & sitting) and **Raycasting / Finger-Tip Overlap** to detect physical touch.
2. **3D Character Pipelines (`.vrm` / `.glb`), Skeletal Rigging & Animation Blending**
   - Loading rigged humanoid models with **Bones/Skeletons**, blending skeletal animations (`Idle`, `Walk`, `Sit`, `Dragged/Dangling`, `Happy/Petted`, `Poked`) via an **Animation Mixer / Crossfade State Machine**, **Blendshapes / Shape Keys** for blinking, emotions, and real-time TTS **Lip-Sync (Visemes)**, plus **Look-At Inverse Kinematics (IK)** so the avatar maintains natural eye contact with the user's headset.
3. **World-Space / Diegetic 3D UI**
   - Replacing 2D screen HUDs (which break VR stereoscopy) with **3D Billboard Chat Bubbles**, floating status indicators, and pokeable spatial buttons anchored near the avatar in 3D space.
4. **Spatial 3D Audio (`PositionalAudio` / HRTF)**
   - Attaching the avatar's voice stream directly to her 3D head position so her voice emanates naturally from where she sits on your real desk.
5. **Spatial Surface Placement & Navigation**
   - Using WebXR `hit-test` and `plane-detection` (or custom interactive desk/shelf platforms in desktop/demo mode) so you can pick the avatar up, drop her onto a new real-world surface, and let her walk along its bounds.
6. **Component / Modular Agent Architecture**
   - Splitting an interactive character cleanly into modular systems: `AvatarRig`, `AnimationController`, `TouchInteraction`, `SurfaceNavigator`, `SpeechBubble3D`, and `VoiceAgentBridge`.
7. **Async Full-Duplex AI Streaming ("Never Block the 90 FPS Frame")**
   - Running WebSocket / WebRTC real-time voice & tool-calling streams (cascade ASR->LLM->TTS or full-duplex Realtime/Live APIs on a connected PC backend) asynchronously while keeping the headset's 90 FPS render, physics, blink, and lip-sync loop completely stall-free.
