import * as THREE from 'three';

/**
 * PICO Space Pro Pure Finger-Touch WebXR Spatial Controller (`xrSpatialController.js`)
 * ------------------------------------------------------------------------------------
 * 100% Direct Physical Bare-Hand / Finger Control — ZERO Head-Aiming or Gaze False Triggers!
 *   - Touch any button on the floating 3D Slate directly with your index fingertip to click
 *     (true front-to-back push-button hysteresis + live fingertip proximity cursor + click chime).
 *   - Pinch the top header bar of the 3D Slate with thumb + index to reposition the panel anywhere.
 *   - Pinch Kei directly with thumb + index to lift her by the collar (`hang.vrma` + pendulum swing)
 *     and set her down onto ANY real desk, shelf, laptop, or book stack.
 *   - Stroke Kei's head with your fingers to pet her (`3x` unlocks CG6 Heart 💖).
 *   - Poke Kei's torso with your index fingertip (`>︿<`).
 *   - Tap your real desk inside Kei's walkable cyan ring with your index finger to make her walk to your finger!
 */

const XR_JOINTS = [
  'wrist',
  'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip',
  'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip',
  'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip',
  'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip',
];

const SIZE_PRESETS = [
  { mult: 1.0, label: '42cm Desk' },
  { mult: 1.55, label: '65cm Table' },
  { mult: 2.6, label: '110cm Room' },
];

export function createXRSpatialController({
  renderer,
  scene,
  avatarManager,
  animController,
  deskPlatforms,
  speechEngine,
  demoScripts,
  onPlatformChanged,
}) {
  const xrRoot = new THREE.Group();
  xrRoot.name = 'PicoXRSpatialRoot';
  xrRoot.visible = false;
  scene.add(xrRoot);

  // Used ONLY so Kei's eyes make natural eye-contact with you (never triggers UI or actions!)
  const xrEyeTarget = new THREE.Object3D();
  xrEyeTarget.position.set(0, 1.2, 0.4);
  scene.add(xrEyeTarget);

  let activeSession = null;
  let firstFramePlaced = false;
  let sizePresetIndex = 0;
  let slateDirty = true;
  let lastSlateRedraw = 0;
  let lastClickProcessedMs = 0;
  let flashBtnId = null;
  let flashBtnUntilMs = 0;
  let statusBanner = '👆 Poke buttons with your finger · Pinch Kei to move her!';

  // Crisp WebAudio UI feedback click chime
  let uiAudioCtx = null;
  function playUIChime(freq = 680) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!uiAudioCtx) uiAudioCtx = new Ctx();
      if (uiAudioCtx.state === 'suspended') uiAudioCtx.resume();
      const osc = uiAudioCtx.createOscillator();
      const gain = uiAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, uiAudioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.3, uiAudioCtx.currentTime + 0.06);
      gain.gain.setValueAtTime(0.09, uiAudioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, uiAudioCtx.currentTime + 0.085);
      osc.connect(gain);
      gain.connect(uiAudioCtx.destination);
      osc.start();
      osc.stop(uiAudioCtx.currentTime + 0.09);
    } catch {
      // Ignore audio context errors
    }
  }

  // Detected real-room horizontal planes (used only to snap Kei's shoes cleanly when you drop her near a table!)
  const planeMeshes = new Map();
  const detectedPlanesGroup = new THREE.Group();
  xrRoot.add(detectedPlanesGroup);

  const planeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Fingertip proximity ring projected onto the 3D Slate ONLY when your real finger is within 12cm of the Slate!
  const fingerSlateCursor = new THREE.Mesh(
    new THREE.RingGeometry(0.006, 0.011, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    })
  );
  fingerSlateCursor.renderOrder = 55;
  fingerSlateCursor.visible = false;
  xrRoot.add(fingerSlateCursor);

  // =========================================================================
  // 1. 25-JOINT BARE-HAND VISUALIZER (50 INSTANCED SPHERES)
  // =========================================================================
  const totalJoints = XR_JOINTS.length * 2;
  const jointGeo = new THREE.SphereGeometry(1, 10, 8);
  const jointMat = new THREE.MeshBasicMaterial({
    color: 0x7be3ff,
    transparent: true,
    opacity: 0.65,
  });
  const jointMesh = new THREE.InstancedMesh(jointGeo, jointMat, totalJoints);
  jointMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  jointMesh.frustumCulled = false;
  xrRoot.add(jointMesh);

  const hands = [renderer.xr.getHand(0), renderer.xr.getHand(1)];
  scene.add(hands[0], hands[1]);

  const handTactile = [0, 1].map(() => ({
    prevTipPos: new THREE.Vector3(),
    hasPrevTip: false,
    petAccum: 0,
    wasInsideBody: false,
    // Front-to-back physical push-button hysteresis for the 3D Slate (prevents bounce or back-entry!)
    slateButtonArmed: false,
    slatePressed: false,
    // Desk tap-to-walk hysteresis
    deskTapArmed: false,
    isPinching: false,
    pinchPos: new THREE.Vector3(),
  }));

  let directGrabHandIdx = -1;
  const directGrabOffset = new THREE.Vector3();

  // Pinch-drag the 3D Slate's top title bar to place the menu wherever is comfiest for your hand!
  let slateGrabHandIdx = -1;
  const slateGrabOffset = new THREE.Vector3();

  let hoveredBtnId = null;

  // =========================================================================
  // 2. DIEGETIC 3D FLOATING AR CONTROL SLATE (Direct Finger Touch Panel)
  // =========================================================================
  const SLATE_W = 0.46;
  const SLATE_H = 0.32;
  const slateCanvas = document.createElement('canvas');
  slateCanvas.width = 920;
  slateCanvas.height = 640;
  const sCtx = slateCanvas.getContext('2d');
  const slateTex = new THREE.CanvasTexture(slateCanvas);
  slateTex.colorSpace = THREE.SRGBColorSpace;

  const slateMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(SLATE_W, SLATE_H),
    new THREE.MeshBasicMaterial({
      map: slateTex,
      transparent: true,
      side: THREE.DoubleSide,
    })
  );
  slateMesh.name = 'PicoARControlSlate';
  xrRoot.add(slateMesh);

  const SLATE_BUTTONS = [
    // Row 1: Summon Within Reach, Companion Scale & Virtual Desk Toggle
    { id: 'summon_here', row: 0, col: 0, cols: 2, getLabel: () => '✨ Bring Kei Here' },
    { id: 'cycle_size', row: 0, col: 2, cols: 1, getLabel: () => `📏 ${SIZE_PRESETS[sizePresetIndex].label}`, isActive: () => sizePresetIndex > 0 },
    { id: 'toggle_desk', row: 0, col: 3, cols: 1, getLabel: () => (deskPlatforms.isVirtualFurnitureVisible() ? '🪑 Desk: ON' : '🪑 Desk: OFF'), isActive: () => deskPlatforms.isVirtualFurnitureVisible() },

    // Row 2: Locomotion, Auto-Roam, Sit/Stand, Cafe Chibi
    { id: 'walk_rand', row: 1, col: 0, cols: 1, getLabel: () => '🚶 Walk' },
    { id: 'roam_toggle', row: 1, col: 1, cols: 1, getLabel: () => (animController.isAutoRoam() ? '🧭 Roam: ON' : '🧭 Auto-Roam'), isActive: () => animController.isAutoRoam() },
    { id: 'sit_toggle', row: 1, col: 2, cols: 1, getLabel: () => '🪑 Sit / Stand', isActive: () => animController.isSitting() },
    { id: 'chibi_toggle', row: 1, col: 3, cols: 1, getLabel: () => (avatarManager.isChibiMode() ? '🎀 Chibi: ON' : '🎀 Chibi'), isActive: () => avatarManager.isChibiMode() },

    // Row 3: Iconic Kei 3D CG Animations
    { id: 'cg_lean', row: 2, col: 0, cols: 1, getLabel: () => '🌅 CG1 Lean', isActive: () => animController.getActivePose() === 'cg_lean' },
    { id: 'cg_eartuck', row: 2, col: 1, cols: 1, getLabel: () => '😳 CG2 Ear', isActive: () => animController.getActivePose() === 'cg_eartuck' },
    { id: 'cg_donut', row: 2, col: 2, cols: 1, getLabel: () => '🍩 CG4 Donut', isActive: () => animController.getActivePose() === 'cg_donut' },
    { id: 'cg_heart', row: 2, col: 3, cols: 1, getLabel: () => '💖 CG6 Heart', isActive: () => animController.getActivePose() === 'cg_heart' },

    // Row 4: Co-Speech Voice Demos + Exit AR
    { id: 'speak_en', row: 3, col: 0, cols: 1, getLabel: () => '🧪 Speak EN' },
    { id: 'speak_jp', row: 3, col: 1, cols: 1, getLabel: () => '🇯🇵 日本語' },
    { id: 'speak_tsun', row: 3, col: 2, cols: 1, getLabel: () => '💢 Tsundere' },
    { id: 'exit_ar', row: 3, col: 3, cols: 1, getLabel: () => '🚪 Exit AR', danger: true },
  ];

  function getButtonRect(btn) {
    const padX = 26;
    const topY = 152;
    const gapX = 14;
    const gapY = 14;
    const cellW = (slateCanvas.width - padX * 2 - gapX * 3) / 4;
    const cellH = 98;
    const x = padX + btn.col * (cellW + gapX);
    const y = topY + btn.row * (cellH + gapY);
    const w = cellW * btn.cols + gapX * (btn.cols - 1);
    return { x, y, w, h: cellH };
  }

  function redrawSlate(nowMs = performance.now()) {
    sCtx.clearRect(0, 0, slateCanvas.width, slateCanvas.height);

    // Frosted dark Millennium glass panel
    sCtx.fillStyle = 'rgba(13, 21, 38, 0.92)';
    sCtx.strokeStyle = 'rgba(86, 204, 242, 0.72)';
    sCtx.lineWidth = 4;
    sCtx.beginPath();
    sCtx.roundRect(6, 6, slateCanvas.width - 12, slateCanvas.height - 12, 30);
    sCtx.fill();
    sCtx.stroke();

    // Draggable Top Handle Pill + Header
    sCtx.fillStyle = 'rgba(86, 204, 242, 0.35)';
    sCtx.beginPath();
    sCtx.roundRect(slateCanvas.width / 2 - 70, 14, 140, 8, 4);
    sCtx.fill();

    sCtx.fillStyle = '#56ccf2';
    sCtx.font = 'bold 19px "Segoe UI", system-ui, sans-serif';
    sCtx.textAlign = 'left';
    sCtx.fillText('FINGER TOUCH PANEL (PINCH TOP BAR TO MOVE PANEL)', 28, 48);

    // Status Banner
    sCtx.fillStyle = 'rgba(30, 41, 59, 0.88)';
    sCtx.strokeStyle = 'rgba(148, 163, 184, 0.38)';
    sCtx.lineWidth = 2;
    sCtx.beginPath();
    sCtx.roundRect(26, 66, slateCanvas.width - 52, 64, 16);
    sCtx.fill();
    sCtx.stroke();

    sCtx.fillStyle = '#e2e8f0';
    sCtx.font = '600 22px "Segoe UI", system-ui, sans-serif';
    sCtx.fillText(statusBanner, 44, 106);

    // Buttons Grid
    for (const btn of SLATE_BUTTONS) {
      const r = getButtonRect(btn);
      const active = btn.isActive ? btn.isActive() : false;
      const hovered = hoveredBtnId === btn.id;
      const flashing = flashBtnId === btn.id && nowMs < flashBtnUntilMs;

      if (flashing) {
        sCtx.fillStyle = 'rgba(56, 189, 248, 0.85)';
        sCtx.strokeStyle = '#ffffff';
      } else if (btn.danger) {
        sCtx.fillStyle = hovered ? 'rgba(239, 68, 68, 0.58)' : 'rgba(185, 28, 28, 0.36)';
        sCtx.strokeStyle = hovered ? '#fecaca' : 'rgba(248, 113, 113, 0.62)';
      } else if (active) {
        sCtx.fillStyle = hovered ? 'rgba(86, 204, 242, 0.52)' : 'rgba(86, 204, 242, 0.32)';
        sCtx.strokeStyle = '#56ccf2';
      } else {
        sCtx.fillStyle = hovered ? 'rgba(56, 189, 248, 0.36)' : 'rgba(30, 41, 59, 0.86)';
        sCtx.strokeStyle = hovered ? '#7dd3fc' : 'rgba(148, 163, 184, 0.36)';
      }

      sCtx.lineWidth = flashing ? 4 : active || hovered ? 3.5 : 2;
      sCtx.beginPath();
      sCtx.roundRect(r.x, r.y, r.w, r.h, 18);
      sCtx.fill();
      sCtx.stroke();

      sCtx.fillStyle = '#ffffff';
      sCtx.font = '600 23px "Segoe UI", system-ui, sans-serif';
      sCtx.textAlign = 'center';
      sCtx.textBaseline = 'middle';
      sCtx.fillText(btn.getLabel(), r.x + r.w / 2, r.y + r.h / 2);
    }
    sCtx.textBaseline = 'alphabetic';
    slateTex.needsUpdate = true;
    slateDirty = false;
  }

  function findSlateButtonAtUV(uv) {
    if (!uv) return null;
    const px = uv.x * slateCanvas.width;
    const py = (1 - uv.y) * slateCanvas.height;
    for (const btn of SLATE_BUTTONS) {
      const r = getButtonRect(btn);
      if (px >= r.x - 4 && px <= r.x + r.w + 4 && py >= r.y - 4 && py <= r.y + r.h + 4) {
        return btn;
      }
    }
    return null;
  }

  function positionSlateWithinFingerReach() {
    const xrCam = renderer.xr.getCamera();
    const camPos = new THREE.Vector3();
    xrCam.getWorldPosition(camPos);

    const aPos = avatarManager.anchor.position;
    const toCam = new THREE.Vector3(camPos.x - aPos.x, 0, camPos.z - aPos.z);
    if (toCam.lengthSq() < 0.001) toCam.set(0, 0, 1);
    toCam.normalize();

    const rightOfViewer = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), toCam).normalize();
    // Place floating panel slightly closer toward the user (~38-45cm away) so touching with a finger is effortless!
    slateMesh.position.set(
      aPos.x - rightOfViewer.x * 0.31 + toCam.x * 0.14,
      Math.max(aPos.y + 0.22, Math.min(camPos.y - 0.10, aPos.y + 0.36)),
      aPos.z - rightOfViewer.z * 0.31 + toCam.z * 0.14
    );
    slateMesh.lookAt(camPos.x, slateMesh.position.y + 0.03, camPos.z);
    slateMesh.updateMatrixWorld(true);
  }

  function placeKeiOnRealPoint(targetPt, greet = false, moveSlate = true) {
    const mult = avatarManager.getSizeMultiplier();
    const arPlat = deskPlatforms.placeARSurfaceAt(
      targetPt.x,
      targetPt.y,
      targetPt.z,
      0.35 * mult,
      0.27 * mult
    );
    animController.setPlatform(arPlat, true);
    avatarManager.resetSpringBones();

    const xrCam = renderer.xr.getCamera();
    const camPos = new THREE.Vector3();
    xrCam.getWorldPosition(camPos);
    avatarManager.anchor.rotation.y = Math.atan2(camPos.x - targetPt.x, camPos.z - targetPt.z);

    if (moveSlate) positionSlateWithinFingerReach();
    if (onPlatformChanged) onPlatformChanged(arPlat);
    if (greet) {
      animController.playShowcasePose('wave');
    }
  }

  function summonWithinFingerReach() {
    const xrCam = renderer.xr.getCamera();
    const camPos = new THREE.Vector3();
    const camQuat = new THREE.Quaternion();
    xrCam.getWorldPosition(camPos);
    xrCam.getWorldQuaternion(camQuat);

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camQuat);
    forward.y = 0;
    if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
    forward.normalize();

    // Spawn at cozy 0.48m arm's reach so both Kei and the 3D Finger Panel are immediately touchable!
    const dist = 0.48;
    const spawnY = Math.max(0.0, camPos.y - 0.34);
    const pt = new THREE.Vector3(
      camPos.x + forward.x * dist,
      spawnY,
      camPos.z + forward.z * dist
    );
    placeKeiOnRealPoint(pt, true, true);
  }

  function executeSlateAction(btnId) {
    const now = performance.now();
    if (now - lastClickProcessedMs < 280) return;
    lastClickProcessedMs = now;

    flashBtnId = btnId;
    flashBtnUntilMs = now + 240;
    playUIChime(700);

    switch (btnId) {
      case 'summon_here':
        summonWithinFingerReach();
        statusBanner = '✨ Brought Kei right within fingertip reach!';
        break;
      case 'cycle_size':
        sizePresetIndex = (sizePresetIndex + 1) % SIZE_PRESETS.length;
        avatarManager.setSizeMultiplier(SIZE_PRESETS[sizePresetIndex].mult);
        placeKeiOnRealPoint(avatarManager.anchor.position.clone(), false, false);
        statusBanner = `📏 Kei scaled to ${SIZE_PRESETS[sizePresetIndex].label} size!`;
        break;
      case 'toggle_desk': {
        const next = !deskPlatforms.isVirtualFurnitureVisible();
        deskPlatforms.setVirtualFurnitureVisible(next);
        statusBanner = next ? '🪑 Virtual studio props visible' : '🪑 Pure AR real-room mode';
        break;
      }
      case 'walk_rand':
        animController.startRoamToRandomPoint();
        statusBanner = '🚶 Walking across your real surface!';
        break;
      case 'roam_toggle': {
        const nextRoam = !animController.isAutoRoam();
        animController.setAutoRoam(nextRoam);
        statusBanner = nextRoam ? '🧭 Autonomous roaming ON!' : '🧭 Autonomous roaming OFF';
        break;
      }
      case 'sit_toggle':
        animController.toggleSit();
        statusBanner = animController.isSitting() ? '🪑 Sitting comfortably!' : '🧍 Standing up!';
        break;
      case 'chibi_toggle':
        avatarManager.setChibiMode(!avatarManager.isChibiMode());
        statusBanner = avatarManager.isChibiMode() ? '🎀 Blue Archive Cafe Chibi ON!' : '🎀 Normal proportions restored';
        break;
      case 'cg_lean':
      case 'cg_eartuck':
      case 'cg_donut':
      case 'cg_heart':
        animController.playShowcasePose(btnId);
        statusBanner = `🎬 Playing ${btnId.toUpperCase()} animation!`;
        break;
      case 'speak_en':
        if (demoScripts?.explain) speechEngine.speakTextDemo(demoScripts.explain);
        statusBanner = '🗣️ Speaking English AI pipeline demo (Warm Smile)';
        break;
      case 'speak_jp':
        if (demoScripts?.japanese) speechEngine.speakTextDemo(demoScripts.japanese);
        statusBanner = '🗣️ Speaking Japanese greeting (ミレニアムのケイ)';
        break;
      case 'speak_tsun':
        if (demoScripts?.tsundere) speechEngine.speakTextDemo(demoScripts.tsundere);
        statusBanner = '💢 Speaking Tsundere co-speech gesture demo!';
        break;
      case 'exit_ar':
        if (activeSession) activeSession.end();
        break;
      default:
        break;
    }
    slateDirty = true;
  }

  function finishAvatar3DDrop(dropPos) {
    let finalY = dropPos.y;
    if (detectedPlanesGroup.children.length > 0) {
      const downRay = new THREE.Raycaster(
        new THREE.Vector3(dropPos.x, dropPos.y + 0.10, dropPos.z),
        new THREE.Vector3(0, -1, 0),
        0,
        0.18
      );
      const hits = downRay.intersectObjects(detectedPlanesGroup.children, false);
      if (hits.length > 0) {
        finalY = hits[0].point.y;
      }
    }

    if (deskPlatforms.isVirtualFurnitureVisible()) {
      const vHit = deskPlatforms.findPlatformBelow(dropPos.x, dropPos.y, dropPos.z);
      if (vHit && Math.abs(vHit.point.y - dropPos.y) < 0.16) {
        avatarManager.anchor.position.copy(vHit.point);
        animController.endDragOnPlatform(vHit.platform);
        if (onPlatformChanged) onPlatformChanged(vHit.platform);
        playUIChime(540);
        statusBanner = `📍 Placed on ${vHit.platform.name}!`;
        slateDirty = true;
        return;
      }
    }

    const mult = avatarManager.getSizeMultiplier();
    const arPlat = deskPlatforms.placeARSurfaceAt(dropPos.x, finalY, dropPos.z, 0.35 * mult, 0.27 * mult);
    avatarManager.anchor.position.set(dropPos.x, finalY, dropPos.z);
    animController.endDragOnPlatform(arPlat);
    if (onPlatformChanged) onPlatformChanged(arPlat);
    playUIChime(560);
    statusBanner = `📍 Placed Kei on your surface! Tap cyan ring to walk.`;
    slateDirty = true;
  }

  // =========================================================================
  // 3. SESSION LIFECYCLE (`sessionstart` / `sessionend`)
  // =========================================================================
  async function attachSession(session) {
    activeSession = session;
    xrRoot.visible = true;
    firstFramePlaced = false;
    directGrabHandIdx = -1;
    slateGrabHandIdx = -1;
    statusBanner = '👆 Poke buttons with your finger · Pinch Kei to move her!';
    slateDirty = true;
    redrawSlate();

    const vrm = avatarManager.getVRM();
    if (vrm?.lookAt) {
      vrm.lookAt.target = xrEyeTarget;
    }
  }

  function detachSession(desktopCamera) {
    activeSession = null;
    xrRoot.visible = false;
    fingerSlateCursor.visible = false;
    directGrabHandIdx = -1;
    slateGrabHandIdx = -1;

    for (const mesh of planeMeshes.values()) {
      detectedPlanesGroup.remove(mesh);
      mesh.geometry.dispose();
    }
    planeMeshes.clear();

    sizePresetIndex = 0;
    avatarManager.setSizeMultiplier(1.0);
    animController.setPlatform(deskPlatforms.spawnPlatform, true);
    avatarManager.anchor.rotation.y = 0;
    avatarManager.resetSpringBones();
    if (onPlatformChanged) onPlatformChanged(deskPlatforms.spawnPlatform);

    const vrm = avatarManager.getVRM();
    if (vrm?.lookAt && desktopCamera) {
      vrm.lookAt.target = desktopCamera;
    }
  }

  // =========================================================================
  // 4. SYNC PICO `frame.detectedPlanes` FOR CLEAN TABLETOP DROP SNAPPING
  // =========================================================================
  function updateDetectedPlanes(xrFrame, refSpace) {
    const detected = xrFrame?.detectedPlanes;
    if (!detected || !refSpace) return;

    for (const [plane, mesh] of planeMeshes.entries()) {
      if (!detected.has(plane)) {
        detectedPlanesGroup.remove(mesh);
        mesh.geometry.dispose();
        planeMeshes.delete(plane);
      }
    }

    for (const plane of detected) {
      if (plane.orientation && plane.orientation !== 'horizontal') continue;
      const pose = xrFrame.getPose(plane.planeSpace, refSpace);
      if (!pose) continue;

      let mesh = planeMeshes.get(plane);
      const poly = plane.polygon;
      if (!poly || poly.length < 3) continue;

      if (!mesh || mesh.userData.lastChangedTime !== plane.lastChangedTime) {
        if (mesh) {
          detectedPlanesGroup.remove(mesh);
          mesh.geometry.dispose();
        }
        const shape = new THREE.Shape();
        shape.moveTo(poly[0].x, poly[0].z);
        for (let i = 1; i < poly.length; i++) {
          shape.lineTo(poly[i].x, poly[i].z);
        }
        shape.closePath();

        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(Math.PI / 2);
        mesh = new THREE.Mesh(geo, planeMat);
        mesh.userData.lastChangedTime = plane.lastChangedTime;
        detectedPlanesGroup.add(mesh);
        planeMeshes.set(plane, mesh);
      }

      mesh.matrixAutoUpdate = false;
      mesh.matrix.fromArray(pose.transform.matrix);
      mesh.updateMatrixWorld(true);
    }
  }

  // =========================================================================
  // 5. PER-FRAME UPDATE (100% PURE FINGER & PINCH-GRAB INTERACTIONS!)
  // =========================================================================
  const dummyObj = new THREE.Object3D();
  const vThumb = new THREE.Vector3();
  const vIndex = new THREE.Vector3();
  const vMiddle = new THREE.Vector3();
  const vSlateLocal = new THREE.Vector3();
  const vPinchSlateLocal = new THREE.Vector3();

  function update(elapsedSec, dt, xrFrame) {
    if (!activeSession || !renderer.xr.isPresenting) return;

    const nowMs = performance.now();
    const refSpace = renderer.xr.getReferenceSpace();
    const xrCam = renderer.xr.getCamera();
    xrCam.getWorldPosition(xrEyeTarget.position);

    const vrm = avatarManager.getVRM();
    if (vrm?.lookAt && vrm.lookAt.target !== xrEyeTarget) {
      vrm.lookAt.target = xrEyeTarget;
    }

    if (!firstFramePlaced && xrEyeTarget.position.lengthSq() > 0.0001) {
      firstFramePlaced = true;
      summonWithinFingerReach();
    }

    deskPlatforms.updateARVisuals(dt, elapsedSec);
    updateDetectedPlanes(xrFrame, refSpace);

    // Keep 3D Slate angled toward your eyes so flat finger presses feel aligned
    slateMesh.lookAt(xrEyeTarget.position.x, slateMesh.position.y + 0.03, xrEyeTarget.position.z);
    slateMesh.updateMatrixWorld(true);

    const headPos = avatarManager.getHeadWorldPosition();
    const sizeMult = avatarManager.getSizeMultiplier();
    const chestPos = avatarManager.anchor.position.clone().add(new THREE.Vector3(0, 0.20 * sizeMult, 0));
    const curPlat = animController.getCurrentPlatform();

    let nextHoverBtn = null;
    let cursorWorldPos = null;
    let cursorDistanceScale = 1.0;
    let instanceIdx = 0;

    for (let h = 0; h < 2; h++) {
      const hand = hands[h];
      const tact = handTactile[h];
      let hasThumb = false;
      let hasIndex = false;
      let hasMiddle = false;

      for (let j = 0; j < XR_JOINTS.length; j++) {
        const jName = XR_JOINTS[j];
        const joint = hand?.joints?.[jName];
        if (joint && joint.visible !== false && (joint.position.x !== 0 || joint.position.y !== 0 || joint.position.z !== 0)) {
          dummyObj.position.copy(joint.position);
          const r = jName.endsWith('-tip') ? 0.009 : 0.0062;
          dummyObj.scale.setScalar(r);
          dummyObj.updateMatrix();
          jointMesh.setMatrixAt(instanceIdx, dummyObj.matrix);

          if (jName === 'thumb-tip') { vThumb.copy(joint.position); hasThumb = true; }
          if (jName === 'index-finger-tip') { vIndex.copy(joint.position); hasIndex = true; }
          if (jName === 'middle-finger-tip') { vMiddle.copy(joint.position); hasMiddle = true; }
        } else {
          dummyObj.scale.setScalar(0);
          dummyObj.updateMatrix();
          jointMesh.setMatrixAt(instanceIdx, dummyObj.matrix);
        }
        instanceIdx++;
      }

      if (!hasIndex) {
        tact.hasPrevTip = false;
        tact.isPinching = false;
        tact.slateButtonArmed = false;
        tact.slatePressed = false;
        tact.deskTapArmed = false;
        if (directGrabHandIdx === h) {
          directGrabHandIdx = -1;
          finishAvatar3DDrop(avatarManager.anchor.position.clone());
        }
        if (slateGrabHandIdx === h) {
          slateGrabHandIdx = -1;
        }
        continue;
      }

      // ---------------------------------------------------------------------
      // 1) PINCH-GRAB CHECKS (Move 3D Slate Header Bar OR Lift Kei by Collar)
      // ---------------------------------------------------------------------
      const pinchDist = hasThumb ? vThumb.distanceTo(vIndex) : 1.0;
      const nowPinching = pinchDist < 0.023 ? true : pinchDist > 0.034 ? false : tact.isPinching;
      if (hasThumb) tact.pinchPos.lerpVectors(vThumb, vIndex, 0.5);

      if (nowPinching && !tact.isPinching) {
        // A) Pinch near top header bar of 3D Slate -> Drag & Reposition the 3D Slate!
        vPinchSlateLocal.copy(tact.pinchPos);
        slateMesh.worldToLocal(vPinchSlateLocal);
        const onSlateHeader =
          Math.abs(vPinchSlateLocal.x) <= SLATE_W * 0.54 &&
          vPinchSlateLocal.y >= SLATE_H * 0.22 &&
          vPinchSlateLocal.y <= SLATE_H * 0.58 &&
          Math.abs(vPinchSlateLocal.z) < 0.075;

        if (onSlateHeader && slateGrabHandIdx === -1 && directGrabHandIdx === -1) {
          slateGrabHandIdx = h;
          slateGrabOffset.subVectors(slateMesh.position, tact.pinchPos);
          playUIChime(520);
          statusBanner = '🖐️ Moving panel! Release pinch to lock panel position.';
          slateDirty = true;
        } else if (directGrabHandIdx === -1 && slateGrabHandIdx === -1) {
          // B) Pinch near Kei -> Lift Kei by Collar (`hang.vrma` + pendulum physics!)
          const distToKei = Math.min(tact.pinchPos.distanceTo(chestPos), tact.pinchPos.distanceTo(headPos));
          if (distToKei < 0.15 * sizeMult) {
            directGrabHandIdx = h;
            directGrabOffset.subVectors(avatarManager.anchor.position, tact.pinchPos);
            animController.startDrag();
            statusBanner = '🤏 Lifting Kei! Set her onto any real table/shelf & release.';
            slateDirty = true;
          }
        }
      } else if (!nowPinching && tact.isPinching) {
        if (slateGrabHandIdx === h) {
          slateGrabHandIdx = -1;
          playUIChime(620);
          statusBanner = '✅ Panel locked! Poke any button with your index finger.';
          slateDirty = true;
        }
        if (directGrabHandIdx === h) {
          directGrabHandIdx = -1;
          finishAvatar3DDrop(avatarManager.anchor.position.clone());
        }
      }
      tact.isPinching = nowPinching;

      if (slateGrabHandIdx === h) {
        slateMesh.position.copy(tact.pinchPos).add(slateGrabOffset);
        slateMesh.lookAt(xrEyeTarget.position.x, slateMesh.position.y + 0.03, xrEyeTarget.position.z);
        slateMesh.updateMatrixWorld(true);
        continue;
      }

      if (directGrabHandIdx === h) {
        avatarManager.anchor.position.copy(tact.pinchPos).add(directGrabOffset);
        continue;
      }

      // ---------------------------------------------------------------------
      // 2) PHYSICAL PUSH-BUTTON POKE ON THE 3D SLATE (Front-to-Back Hysteresis!)
      // ---------------------------------------------------------------------
      vSlateLocal.copy(vIndex);
      slateMesh.worldToLocal(vSlateLocal);
      const insideSlateXY =
        Math.abs(vSlateLocal.x) <= SLATE_W * 0.51 && Math.abs(vSlateLocal.y) <= SLATE_H * 0.51;

      if (insideSlateXY && vSlateLocal.z > -0.05 && vSlateLocal.z < 0.13 && !nowPinching) {
        const uv = {
          x: Math.max(0, Math.min(1, vSlateLocal.x / SLATE_W + 0.5)),
          y: Math.max(0, Math.min(1, vSlateLocal.y / SLATE_H + 0.5)),
        };
        const btn = findSlateButtonAtUV(uv);

        // Project fingertip onto panel surface so you see how close your finger is!
        const proj = new THREE.Vector3(vSlateLocal.x, vSlateLocal.y, 0.003);
        slateMesh.localToWorld(proj);
        cursorWorldPos = proj;
        cursorDistanceScale = Math.max(0.55, Math.min(1.6, 0.65 + Math.max(0, vSlateLocal.z) * 8.0));

        // Arm the button ONLY when approaching from the front side (`z > 0.022m`)
        if (vSlateLocal.z > 0.022) {
          tact.slateButtonArmed = true;
          tact.slatePressed = false;
        }

        if (btn) {
          nextHoverBtn = btn.id;
          // Trigger ONLY when armed finger crosses into the button surface (`-0.038m <= z <= 0.016m`)
          if (tact.slateButtonArmed && !tact.slatePressed && vSlateLocal.z <= 0.016 && vSlateLocal.z >= -0.038) {
            tact.slatePressed = true;
            tact.slateButtonArmed = false;
            executeSlateAction(btn.id);
          }
        }
        // Skip avatar/desk touch while finger is directly interacting with the Slate
        continue;
      } else {
        tact.slateButtonArmed = vSlateLocal.z > 0.022;
        if (vSlateLocal.z > 0.028 || !insideSlateXY) {
          tact.slatePressed = false;
        }
      }

      // ---------------------------------------------------------------------
      // 3) DIRECT FINGER HEAD-PETTING
      // ---------------------------------------------------------------------
      const tipForPet = hasMiddle && vMiddle.distanceTo(headPos) < vIndex.distanceTo(headPos) ? vMiddle : vIndex;
      if (tipForPet.distanceTo(headPos) < 0.105 * sizeMult && !nowPinching) {
        if (tact.hasPrevTip) {
          tact.petAccum += tipForPet.distanceTo(tact.prevTipPos);
          if (tact.petAccum > 0.040) {
            tact.petAccum = 0;
            animController.triggerPet();
            statusBanner = '💖 Petting Kei with your fingers!';
            slateDirty = true;
          }
        }
        tact.prevTipPos.copy(tipForPet);
        tact.hasPrevTip = true;
        continue;
      } else {
        tact.hasPrevTip = false;
        tact.petAccum = Math.max(0, tact.petAccum - dt * 0.05);
      }

      // ---------------------------------------------------------------------
      // 4) DIRECT FINGER BODY POKE
      // ---------------------------------------------------------------------
      const insideBody = vIndex.distanceTo(chestPos) < 0.082 * sizeMult && !nowPinching;
      if (insideBody && !tact.wasInsideBody) {
        animController.triggerPoke();
        statusBanner = '💢 Poked Kei! (>︿<)';
        slateDirty = true;
      }
      tact.wasInsideBody = insideBody;
      if (insideBody) continue;

      // ---------------------------------------------------------------------
      // 5) DIRECT FINGER TAP ON REAL DESK SURFACE -> WALK TO YOUR FINGER!
      // ---------------------------------------------------------------------
      if (curPlat && !nowPinching) {
        const b = curPlat.navBounds;
        const heightAboveDesk = vIndex.y - curPlat.surfaceY;
        const insideWalkZone =
          vIndex.x >= b.minX &&
          vIndex.x <= b.maxX &&
          vIndex.z >= b.minZ &&
          vIndex.z <= b.maxZ &&
          Math.hypot(vIndex.x - avatarManager.anchor.position.x, vIndex.z - avatarManager.anchor.position.z) > 0.12 * sizeMult;

        if (insideWalkZone && heightAboveDesk > 0.032) {
          tact.deskTapArmed = true;
        } else if (insideWalkZone && tact.deskTapArmed && heightAboveDesk <= 0.020 && heightAboveDesk >= -0.030) {
          tact.deskTapArmed = false;
          if (nowMs - lastClickProcessedMs > 300) {
            lastClickProcessedMs = nowMs;
            const walkPt = new THREE.Vector3(vIndex.x, curPlat.surfaceY, vIndex.z);
            animController.walkToPoint(walkPt, curPlat);
            playUIChime(600);
            statusBanner = '🚶 Walking over to your fingertip!';
            slateDirty = true;
          }
        } else if (!insideWalkZone) {
          tact.deskTapArmed = false;
        }
      }
    }
    jointMesh.instanceMatrix.needsUpdate = true;

    // Update Fingertip Proximity Ring on the 3D Slate
    if (cursorWorldPos) {
      fingerSlateCursor.position.copy(cursorWorldPos);
      fingerSlateCursor.quaternion.copy(slateMesh.quaternion);
      fingerSlateCursor.scale.setScalar(cursorDistanceScale);
      fingerSlateCursor.visible = true;
    } else {
      fingerSlateCursor.visible = false;
    }

    if (nextHoverBtn !== hoveredBtnId) {
      hoveredBtnId = nextHoverBtn;
      slateDirty = true;
    }
    if (flashBtnId && nowMs >= flashBtnUntilMs) {
      flashBtnId = null;
      slateDirty = true;
    }

    if (slateDirty && elapsedSec - lastSlateRedraw > 0.04) {
      lastSlateRedraw = elapsedSec;
      redrawSlate(nowMs);
    }
  }

  return {
    attachSession,
    detachSession,
    update,
    getEyeTargetPosition: () => xrEyeTarget.position,
  };
}
