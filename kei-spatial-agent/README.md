# Kei Spatial Agent (`kei-spatial-agent`)

Interactive **VRM 1.0 Spatial AI Desk Companion** built with Three.js, `@pixiv/three-vrm`, and WebXR for desktop prototyping and **PICO Space Pro**.

## Milestone 1 Features

- **Rigged VRM 1.0 Avatar + Hot-Swap:** Ships with an open-source VRM 1.0 character (`public/models/avatar.vrm`) featuring MToon anime cel-shading, SpringBone hair/outfit physics, facial blendshapes, and drag-and-drop `.vrm` hot-swapping (drop any custom `.vrm` file onto the browser window!).
- **Cafe Chibi Proportions Toggle:** Switch between compact Cafe Chibi proportions (`1.38x` head scale) and standard figurine proportions.
- **Bone-Attached Hitbox Colliders & Raycast Touch Physics (`C` to inspect):**
  - **Pet Head:** Rub cursor back and forth over her head sphere collider -> closed-eye smile, head lean, floating hearts, and happy dialogue.
  - **Poke Body:** Quick click/tap -> startled recoil + tsundere reaction.
  - **Collar-Lift Drag & Multi-Surface Placement:** Click and drag her across **5 elevated 3D platforms** (*Main Desk*, *Millennium Desk Mat*, *LLM Research Book Stack*, *Monitor Riser*, and *High Floating Wall Shelf*) with velocity-driven pendulum dangling physics and a downward raycast landing ring.
- **Autonomous Surface Roaming & Sitting:** Smoothly patrols within her current platform's `NavBounds` or sits down swinging her legs, plus plays external `.vrma` skeletal clips.
- **Diegetic 3D Floating Chat Bubble + Vowel Lip-Sync:** World-space 3D dialogue card anchored above her head bone with `A/I/U/E/O` vowel lip-sync, browser mic STT, and spoken TTS responses.

## Run Locally

```bash
npm run dev
# Opens on http://localhost:5175
```
