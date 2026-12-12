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
**Kei Spatial Agent (VRM 1.0 WebXR Desk Companion)** — Interactive 3D spatial AI assistant teaching bone-attached Hitbox Colliders, Raycasting, VRM 1.0 Skeletal Animation & SpringBone physics, Multi-Surface Spatial Placement (Pet, Poke, Collar-Lift Drag & Drop), and Diegetic 3D Chat Bubbles with real-time `A/I/U/E/O` vowel lip-sync.

## Quick Start

```bash
# Run the Unlimited Void WebXR dev server (http://localhost:5173)
npm run dev
```

### Testing on Wired PICO Space Pro (USB)

```bash
adb reverse tcp:5173 tcp:5173
pico-cli url launch --url http://localhost:5173
```
