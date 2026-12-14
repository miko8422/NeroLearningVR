import * as THREE from 'three';

/**
 * PICO Space Pro WebXR Spatial Placement, Bare-Hand Knead & 3D Slate Controller (`xrSpatialController.js`)
 * --------------------------------------------------------------------------------------------------------
 * Engineered specifically for PICO Space Pro (`B3110 / swan`, Android 16, `com.picoxr.browser`):
 *   1. Clean Startup (No Stuck-On Anchor!):
 *      - Kei spawns comfortably ~0.58m in front of you on entry with `placeSurfaceMode = false`
 *        so no placement crosshair blocks your view!
 *      - Simply pinch-drag Kei directly onto any real desk, laptop, book stack, or shelf to anchor
 *        her walkable surface right where you set her down — OR click `📍 Pick Surface` on the 3D
 *        Slate when you want to point-and-knead teleport her across the room.
 *   2. Bulletproof 3-Way UI & Surface Clicking:
 *      - Works via WebXR `selectstart`/`select` (`GAZE_PINCH` / `targetRaySpace`),
 *      - Works via 25-joint `XRHand` Skeletal Thumb + Index Knead (even with hands resting low in
 *        your lap while looking at a 3D Slate button via the visible Center Gaze Cursor!),
 *      - Works via Direct Index-Fingertip Poke on the floating 3D Slate (`±6.5cm` generous depth +
 *        live finger-hover highlight + crisp WebAudio click chime!).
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

  // Tracked viewer target Object3D so VRM `lookAt.target` follows the real PICO headset eyes!
  const xrEyeTarget = new THREE.Object3D();
  xrEyeTarget.position.set(0, 1.2, 0.4);
  scene.add(xrEyeTarget);

  let activeSession = null;
  let firstFramePlaced = false;
  // Default OFF so no floating placement anchor blocks your view! Drag Kei directly onto your
  // real table anytime, or click `📍 Pick Surface` on the Slate to teleport her!
  let placeSurfaceMode = false;
  let sizePresetIndex = 0;
  let slateDirty = true;
  let lastSlateRedraw = 0;
  let lastClickProcessedMs = 0;
  let flashBtnId = null;
  let flashBtnUntilMs = 0;
  let statusBanner = '✋ Drag Kei onto your real desk, or look at a button & knead!';

  // Subtle WebAudio UI feedback chime so every 3D click is unmistakably confirmed
  let uiAudioCtx = null;
  function playUIChime(freq = 660) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!uiAudioCtx) uiAudioCtx = new Ctx();
      if (uiAudioCtx.state === 'suspended') uiAudioCtx.resume();
      const osc = uiAudioCtx.createOscillator();
      const gain = uiAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, uiAudioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.32, uiAudioCtx.currentTime + 0.065);
      gain.gain.setValueAtTime(0.09, uiAudioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, uiAudioCtx.currentTime + 0.085);
      osc.connect(gain);
      gain.connect(uiAudioCtx.destination);
      osc.start();
      osc.stop(uiAudioCtx.currentTime + 0.09);
    } catch {
      // Ignore audio errors
    }
  }

  // WebXR Hit-Test & Plane Detection State
  let viewerHitTestSource = null;
  const controllerHitTestSources = new Map();
  const planeMeshes = new Map(); // XRPlane -> THREE.Mesh
  const detectedPlanesGroup = new THREE.Group();
  xrRoot.add(detectedPlanesGroup);

  const planeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // =========================================================================
  // 1. HOLOGRAPHIC SURFACE PLACEMENT RETICLE (Shown ONLY when Pick Surface is ON!)
  // =========================================================================
  const reticle = new THREE.Group();
  reticle.visible = false;
  xrRoot.add(reticle);

  const retOuter = new THREE.Mesh(
    new THREE.RingGeometry(0.085, 0.102, 40),
    new THREE.MeshBasicMaterial({ color: 0x56ccf2, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
  );
  retOuter.rotation.x = -Math.PI / 2;
  reticle.add(retOuter);

  const retInner = new THREE.Mesh(
    new THREE.CircleGeometry(0.068, 36),
    new THREE.MeshBasicMaterial({ color: 0x56ccf2, side: THREE.DoubleSide, transparent: true, opacity: 0.24 })
  );
  retInner.rotation.x = -Math.PI / 2;
  reticle.add(retInner);

  const retCrossGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.11, 0.002, 0),
    new THREE.Vector3(0.11, 0.002, 0),
    new THREE.Vector3(0, 0.002, -0.11),
    new THREE.Vector3(0, 0.002, 0.11),
  ]);
  const retCross = new THREE.LineSegments(
    retCrossGeo,
    new THREE.LineBasicMaterial({ color: 0xff7eb6, transparent: true, opacity: 0.88 })
  );
  reticle.add(retCross);

  let reticleValid = false;
  const reticleTargetPos = new THREE.Vector3();

  // Visible 3D Cursor Dot on the Slate / Walk Ring (works for both Hand Ray & Gaze Aim!)
  const aimCursorDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.0095, 14, 14),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, depthTest: false, transparent: true, opacity: 0.95 })
  );
  aimCursorDot.renderOrder = 50;
  aimCursorDot.visible = false;
  xrRoot.add(aimCursorDot);

  // =========================================================================
  // 2. 25-JOINT BARE-HAND VISUALIZER (50 INSTANCED SPHERES)
  // =========================================================================
  const totalJoints = XR_JOINTS.length * 2;
  const jointGeo = new THREE.SphereGeometry(1, 10, 8);
  const jointMat = new THREE.MeshBasicMaterial({
    color: 0x7be3ff,
    transparent: true,
    opacity: 0.62,
  });
  const jointMesh = new THREE.InstancedMesh(jointGeo, jointMat, totalJoints);
  jointMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  jointMesh.frustumCulled = false;
  xrRoot.add(jointMesh);

  const hands = [renderer.xr.getHand(0), renderer.xr.getHand(1)];
  scene.add(hands[0], hands[1]);

  // Tactile + Skeletal Knead per-hand state
  const handTactile = [0, 1].map(() => ({
    prevTipPos: new THREE.Vector3(),
    hasPrevTip: false,
    petAccum: 0,
    wasInsideBody: false,
    wasTouchingSlate: false,
    isPinching: false,
    pinchStartMs: 0,
    pinchConsumedByDirectGrab: false,
    pinchFiredClick: false,
    pinchPos: new THREE.Vector3(),
  }));

  // =========================================================================
  // 3. DUAL AIM CONTROLLERS & LASER RAYS
  // =========================================================================
  const controllers = [0, 1].map((idx) => {
    const ctrl = renderer.xr.getController(idx);
    scene.add(ctrl);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -1),
    ]);
    const rayLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0x56ccf2, transparent: true, opacity: 0.68 })
    );
    rayLine.scale.z = 1.2;
    rayLine.visible = false;
    ctrl.add(rayLine);

    return { idx, ctrl, rayLine };
  });

  const activeKneadSelections = new Map(); // XRInputSource -> selectionState
  let directGrabHandIdx = -1;
  const directGrabOffset = new THREE.Vector3();

  // Live hovered UI/surface targets updated every frame (so relaxed-hand knead always knows what you're aiming at!)
  let hoveredBtnId = null;
  let hoveredWalkHit = null;

  // =========================================================================
  // 4. DIEGETIC 3D FLOATING AR CONTROL SLATE (CanvasTexture UI)
  // =========================================================================
  const SLATE_W = 0.48;
  const SLATE_H = 0.33;
  const slateCanvas = document.createElement('canvas');
  slateCanvas.width = 920;
  slateCanvas.height = 632;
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
    // Row 1: Spatial Placement, Size & Virtual Props
    { id: 'toggle_place', row: 0, col: 0, cols: 2, getLabel: () => (placeSurfaceMode ? '📍 Cancel Pick Surface' : '📍 Pick Surface'), isActive: () => placeSurfaceMode },
    { id: 'cycle_size', row: 0, col: 2, cols: 1, getLabel: () => `📏 ${SIZE_PRESETS[sizePresetIndex].label}`, isActive: () => sizePresetIndex > 0 },
    { id: 'toggle_desk', row: 0, col: 3, cols: 1, getLabel: () => (deskPlatforms.isVirtualFurnitureVisible() ? '🪑 Desk: ON' : '🪑 Desk: OFF'), isActive: () => deskPlatforms.isVirtualFurnitureVisible() },

    // Row 2: Locomotion, Sit, Chibi, Summon in Front
    { id: 'summon_here', row: 1, col: 0, cols: 1, getLabel: () => '✨ Summon Here' },
    { id: 'walk_rand', row: 1, col: 1, cols: 1, getLabel: () => '🚶 Walk' },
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
    const padX = 28;
    const topY = 148;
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

    // Header
    sCtx.fillStyle = '#56ccf2';
    sCtx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
    sCtx.textAlign = 'left';
    sCtx.fillText('PICO SPACE PRO // LOOK OR POKE BUTTON + KNEAD TO CLICK', 30, 44);

    // Status Banner
    sCtx.fillStyle = placeSurfaceMode ? 'rgba(86, 204, 242, 0.25)' : 'rgba(30, 41, 59, 0.88)';
    sCtx.strokeStyle = placeSurfaceMode ? '#56ccf2' : 'rgba(148, 163, 184, 0.38)';
    sCtx.lineWidth = 2;
    sCtx.beginPath();
    sCtx.roundRect(28, 62, slateCanvas.width - 56, 64, 16);
    sCtx.fill();
    sCtx.stroke();

    sCtx.fillStyle = placeSurfaceMode ? '#bae6fd' : '#e2e8f0';
    sCtx.font = '600 22px "Segoe UI", system-ui, sans-serif';
    sCtx.fillText(statusBanner, 46, 102);

    // Buttons Grid
    for (const btn of SLATE_BUTTONS) {
      const r = getButtonRect(btn);
      const active = btn.isActive ? btn.isActive() : false;
      const hovered = hoveredBtnId === btn.id;
      const flashing = flashBtnId === btn.id && nowMs < flashBtnUntilMs;

      if (flashing) {
        sCtx.fillStyle = 'rgba(56, 189, 248, 0.82)';
        sCtx.strokeStyle = '#ffffff';
      } else if (btn.danger) {
        sCtx.fillStyle = hovered ? 'rgba(239, 68, 68, 0.58)' : 'rgba(185, 28, 28, 0.36)';
        sCtx.strokeStyle = hovered ? '#fecaca' : 'rgba(248, 113, 113, 0.62)';
      } else if (active) {
        sCtx.fillStyle = hovered ? 'rgba(86, 204, 242, 0.50)' : 'rgba(86, 204, 242, 0.32)';
        sCtx.strokeStyle = '#56ccf2';
      } else {
        sCtx.fillStyle = hovered ? 'rgba(56, 189, 248, 0.34)' : 'rgba(30, 41, 59, 0.85)';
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
    // Generous 6px padding around cells so borderline clicks still hit cleanly
    for (const btn of SLATE_BUTTONS) {
      const r = getButtonRect(btn);
      if (px >= r.x - 6 && px <= r.x + r.w + 6 && py >= r.y - 6 && py <= r.y + r.h + 6) {
        return btn;
      }
    }
    return null;
  }

  function positionSlateNearAvatar() {
    const xrCam = renderer.xr.getCamera();
    const camPos = new THREE.Vector3();
    xrCam.getWorldPosition(camPos);

    const aPos = avatarManager.anchor.position;
    const toCam = new THREE.Vector3(camPos.x - aPos.x, 0, camPos.z - aPos.z);
    if (toCam.lengthSq() < 0.001) toCam.set(0, 0, 1);
    toCam.normalize();

    // Place floating 3D Slate within comfortable arm-poke AND gaze reach to Kei's left
    const rightOfViewer = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), toCam).normalize();
    const mult = Math.max(1.0, avatarManager.getSizeMultiplier() * 0.68);
    slateMesh.position.set(
      aPos.x - rightOfViewer.x * (0.35 * mult) + toCam.x * 0.10,
      aPos.y + 0.24 * mult,
      aPos.z - rightOfViewer.z * (0.35 * mult) + toCam.z * 0.10
    );
    slateMesh.lookAt(camPos.x, slateMesh.position.y + 0.03, camPos.z);
    slateMesh.updateMatrixWorld(true);
  }

  function placeKeiOnRealPoint(targetPt, greet = false) {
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

    positionSlateNearAvatar();
    if (onPlatformChanged) onPlatformChanged(arPlat);
    if (greet) {
      animController.playShowcasePose('wave');
    }
  }

  function summonInFrontOfViewer() {
    const xrCam = renderer.xr.getCamera();
    const camPos = new THREE.Vector3();
    const camQuat = new THREE.Quaternion();
    xrCam.getWorldPosition(camPos);
    xrCam.getWorldQuaternion(camQuat);

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camQuat);
    forward.y = 0;
    if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
    forward.normalize();

    const dist = 0.56 * Math.max(1.0, avatarManager.getSizeMultiplier() * 0.72);
    const spawnY = Math.max(0.0, camPos.y - 0.36);
    const pt = new THREE.Vector3(
      camPos.x + forward.x * dist,
      spawnY,
      camPos.z + forward.z * dist
    );
    placeKeiOnRealPoint(pt, true);
  }

  function executeSlateAction(btnId) {
    const now = performance.now();
    if (now - lastClickProcessedMs < 210) return;
    lastClickProcessedMs = now;

    flashBtnId = btnId;
    flashBtnUntilMs = now + 240;
    playUIChime(700);

    switch (btnId) {
      case 'toggle_place':
        placeSurfaceMode = !placeSurfaceMode;
        if (!placeSurfaceMode) reticle.visible = false;
        statusBanner = placeSurfaceMode
          ? '📍 Look at any real table/floor & knead thumb+index to place!'
          : '✋ Drag Kei anywhere, or look at a button & knead to click!';
        break;
      case 'cycle_size':
        sizePresetIndex = (sizePresetIndex + 1) % SIZE_PRESETS.length;
        avatarManager.setSizeMultiplier(SIZE_PRESETS[sizePresetIndex].mult);
        placeKeiOnRealPoint(avatarManager.anchor.position.clone(), false);
        statusBanner = `📏 Kei scaled to ${SIZE_PRESETS[sizePresetIndex].label} size!`;
        break;
      case 'toggle_desk': {
        const next = !deskPlatforms.isVirtualFurnitureVisible();
        deskPlatforms.setVirtualFurnitureVisible(next);
        statusBanner = next ? '🪑 Virtual studio props visible' : '🪑 Pure AR real-room mode';
        break;
      }
      case 'summon_here':
        placeSurfaceMode = false;
        reticle.visible = false;
        summonInFrontOfViewer();
        statusBanner = '✨ Summoned Kei right in front of you!';
        break;
      case 'walk_rand':
        animController.startRoamToRandomPoint();
        statusBanner = '🚶 Walking across your real surface!';
        break;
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

  // =========================================================================
  // 5. RAYCAST HELPERS & UNIFIED KNEAD-CLICK DISPATCHER
  // =========================================================================
  const raycaster = new THREE.Raycaster();
  const tempMat4 = new THREE.Matrix4();
  const rayOrigin = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  const camForward = new THREE.Vector3();

  function setRayFromMatrix(mat4) {
    tempMat4.identity().extractRotation(mat4);
    rayOrigin.setFromMatrixPosition(mat4);
    rayDir.set(0, 0, -1).applyMatrix4(tempMat4).normalize();
    raycaster.set(rayOrigin, rayDir);
  }

  function setRayFromController(ctrl) {
    ctrl.updateMatrixWorld(true);
    setRayFromMatrix(ctrl.matrixWorld);
  }

  function setRayFromViewerCamera() {
    const xrCam = renderer.xr.getCamera();
    xrCam.updateMatrixWorld(true);
    setRayFromMatrix(xrCam.matrixWorld);
    camForward.copy(rayDir);
  }

  function setRayFromInputSource(inputSource, xrFrame, refSpace) {
    if (!inputSource?.targetRaySpace || !xrFrame || !refSpace) return false;
    const pose = xrFrame.getPose(inputSource.targetRaySpace, refSpace);
    if (!pose) return false;
    const mat = new THREE.Matrix4().fromArray(pose.transform.matrix);
    setRayFromMatrix(mat);
    return true;
  }

  function solveSurfaceHitFromCurrentRay(xrFrame = null, refSpace = null, hitTestSource = null) {
    if (xrFrame && refSpace && hitTestSource) {
      try {
        const results = xrFrame.getHitTestResults(hitTestSource);
        if (results.length > 0) {
          const pose = results[0].getPose(refSpace);
          if (pose) {
            return new THREE.Vector3(
              pose.transform.position.x,
              pose.transform.position.y,
              pose.transform.position.z
            );
          }
        }
      } catch {
        // Fallback smoothly
      }
    }

    if (detectedPlanesGroup.children.length > 0) {
      const planeHits = raycaster.intersectObjects(detectedPlanesGroup.children, false);
      if (planeHits.length > 0) {
        return planeHits[0].point.clone();
      }
    }

    const walkHit = deskPlatforms.raycastWalkSurface(raycaster);
    if (walkHit) {
      return walkHit.point.clone();
    }

    if (rayDir.y < -0.06) {
      const currentY = avatarManager.anchor.position.y;
      const targetY = rayDir.y < -0.68 && rayOrigin.y > 1.0 ? 0.0 : currentY;
      const t = (targetY - rayOrigin.y) / rayDir.y;
      if (t > 0.20 && t < 3.8) {
        return new THREE.Vector3(
          rayOrigin.x + rayDir.x * t,
          targetY,
          rayOrigin.z + rayDir.z * t
        );
      }
    }
    return null;
  }

  function finishAvatar3DDrop(dropPos) {
    let finalY = dropPos.y;
    if (detectedPlanesGroup.children.length > 0) {
      const downRay = new THREE.Raycaster(
        new THREE.Vector3(dropPos.x, dropPos.y + 0.12, dropPos.z),
        new THREE.Vector3(0, -1, 0),
        0,
        0.20
      );
      const hits = downRay.intersectObjects(detectedPlanesGroup.children, false);
      if (hits.length > 0) {
        finalY = hits[0].point.y;
      }
    }

    if (deskPlatforms.isVirtualFurnitureVisible()) {
      const vHit = deskPlatforms.findPlatformBelow(dropPos.x, dropPos.y, dropPos.z);
      if (vHit && Math.abs(vHit.point.y - dropPos.y) < 0.18) {
        avatarManager.anchor.position.copy(vHit.point);
        animController.endDragOnPlatform(vHit.platform);
        positionSlateNearAvatar();
        if (onPlatformChanged) onPlatformChanged(vHit.platform);
        playUIChime(540);
        statusBanner = `📍 Landed on ${vHit.platform.name}!`;
        slateDirty = true;
        return;
      }
    }

    const mult = avatarManager.getSizeMultiplier();
    const arPlat = deskPlatforms.placeARSurfaceAt(dropPos.x, finalY, dropPos.z, 0.35 * mult, 0.27 * mult);
    avatarManager.anchor.position.set(dropPos.x, finalY, dropPos.z);
    animController.endDragOnPlatform(arPlat);
    positionSlateNearAvatar();
    if (onPlatformChanged) onPlatformChanged(arPlat);
    placeSurfaceMode = false;
    reticle.visible = false;
    playUIChime(560);
    statusBanner = `📍 Placed Kei at height ${finalY.toFixed(2)}m!`;
    slateDirty = true;
  }

  /**
   * Unified Remote Knead Action:
   * Called by EITHER WebXR `selectstart`/`select` OR `XRHand` Skeletal Thumb-Index Knead!
   * First checks `hasExplicitRay` (e.g. eye-gaze `transient-pointer` or aimed hand ray),
   * and if that ray was pointing down at the floor from a relaxed hand in your lap,
   * automatically falls back to what you are currently looking at (`hoveredBtnId` / `reticle` / `hoveredWalkHit`)!
   */
  function dispatchRemoteKneadClick(hasExplicitRay, xrFrame = null, refSpace = null) {
    const now = performance.now();
    if (now - lastClickProcessedMs < 210) return false;

    slateMesh.updateMatrixWorld(true);

    // 1. Direct Ray Hit on 3D Control Slate (Eye-Gaze `GAZE_PINCH` or Aimed Hand Ray)
    if (hasExplicitRay) {
      const slateHits = raycaster.intersectObject(slateMesh, false);
      if (slateHits.length > 0) {
        const btn = findSlateButtonAtUV(slateHits[0].uv);
        if (btn) {
          executeSlateAction(btn.id);
          return true;
        }
      }
    }

    // 2. Hovered 3D Slate Button (Relaxed hand in lap while looking at a Slate button!)
    if (hoveredBtnId) {
      executeSlateAction(hoveredBtnId);
      return true;
    }

    // 3. Pick Surface Mode Confirmation!
    if (placeSurfaceMode) {
      let targetPt = null;
      if (hasExplicitRay) {
        // Only trust explicit hand ray if it points roughly into viewer's field of view
        setRayFromViewerCamera();
        const viewerDir = camForward.clone();
        if (xrFrame && refSpace) {
          // Re-check reticle or viewer ray
        }
        if (reticleValid) targetPt = reticleTargetPos.clone();
        else if (viewerDir.y < -0.05) targetPt = solveSurfaceHitFromCurrentRay(xrFrame, refSpace, viewerHitTestSource);
      } else if (reticleValid) {
        targetPt = reticleTargetPos.clone();
      }

      if (targetPt) {
        lastClickProcessedMs = now;
        placeSurfaceMode = false;
        reticle.visible = false;
        placeKeiOnRealPoint(targetPt, true);
        playUIChime(760);
        statusBanner = '✅ Surface locked! Look inside cyan ring & knead to walk.';
        slateDirty = true;
        return true;
      }
    }

    // 4. Knead-to-Walk on Kei's Active Walkable Ring!
    if (hasExplicitRay) {
      const surfHit = deskPlatforms.raycastWalkSurface(raycaster);
      if (surfHit) {
        lastClickProcessedMs = now;
        animController.walkToPoint(surfHit.point, surfHit.platform);
        playUIChime(600);
        statusBanner = '🚶 Walking to your selected spot!';
        slateDirty = true;
        return true;
      }
    }
    if (hoveredWalkHit) {
      lastClickProcessedMs = now;
      animController.walkToPoint(hoveredWalkHit.point, hoveredWalkHit.platform);
      playUIChime(600);
      statusBanner = '🚶 Walking to where you looked & kneaded!';
      slateDirty = true;
      return true;
    }

    return false;
  }

  function onSessionSelectStart(xrEvent) {
    if (!activeSession) return;
    const refSpace = renderer.xr.getReferenceSpace();
    const inputSource = xrEvent.inputSource;
    const hasRay = setRayFromInputSource(inputSource, xrEvent.frame, refSpace);

    // Check if knead-ray started directly on Kei (for remote Pet/Poke or remote Collar-Drag!)
    if (hasRay) {
      const slateHits = raycaster.intersectObject(slateMesh, false);
      if (slateHits.length === 0) {
        const avatarHits = raycaster.intersectObjects(avatarManager.hitboxes, false);
        if (avatarHits.length > 0) {
          const hit = avatarHits[0];
          activeKneadSelections.set(inputSource, {
            downTime: performance.now(),
            downAvatarZone: hit.object.userData.zone || 'body',
            grabDistance: Math.max(0.28, Math.min(2.5, hit.distance)),
            grabOffset: new THREE.Vector3().subVectors(avatarManager.anchor.position, hit.point),
            isRayDragging: false,
          });
          return;
        }
      }
    }

    dispatchRemoteKneadClick(hasRay, xrEvent.frame, refSpace);
  }

  function onSessionSelect(xrEvent) {
    // Fallback in case PICO Browser emits `select` without a matched `selectstart` hit
    if (!activeSession) return;
    if (activeKneadSelections.has(xrEvent.inputSource)) return;
    const refSpace = renderer.xr.getReferenceSpace();
    const hasRay = setRayFromInputSource(xrEvent.inputSource, xrEvent.frame, refSpace);
    dispatchRemoteKneadClick(hasRay, xrEvent.frame, refSpace);
  }

  function onSessionSelectEnd(xrEvent) {
    const sel = activeKneadSelections.get(xrEvent.inputSource);
    if (!sel) return;
    activeKneadSelections.delete(xrEvent.inputSource);

    const elapsed = performance.now() - sel.downTime;
    if (sel.isRayDragging) {
      finishAvatar3DDrop(avatarManager.anchor.position.clone());
    } else if (sel.downAvatarZone && elapsed < 320) {
      lastClickProcessedMs = performance.now();
      if (sel.downAvatarZone === 'head') {
        animController.triggerPet();
        statusBanner = '💖 Headpat!';
      } else {
        animController.triggerPoke();
        statusBanner = '💢 Poked Kei! (>︿<)';
      }
      slateDirty = true;
    }
  }

  // =========================================================================
  // 6. SESSION LIFECYCLE (`sessionstart` / `sessionend`)
  // =========================================================================
  async function attachSession(session) {
    activeSession = session;
    xrRoot.visible = true;
    firstFramePlaced = false;
    placeSurfaceMode = false;
    reticle.visible = false;
    statusBanner = '✋ Drag Kei onto your real desk, or look at a button & knead!';
    slateDirty = true;
    redrawSlate();

    const vrm = avatarManager.getVRM();
    if (vrm?.lookAt) {
      vrm.lookAt.target = xrEyeTarget;
    }

    try {
      const viewerSpace = await session.requestReferenceSpace('viewer');
      if (session.requestHitTestSource) {
        viewerHitTestSource = await session.requestHitTestSource({ space: viewerSpace });
      }
    } catch {
      viewerHitTestSource = null;
    }

    const syncInputHitTestSources = async () => {
      if (!activeSession || !activeSession.requestHitTestSource) return;
      for (let i = 0; i < activeSession.inputSources.length; i++) {
        const src = activeSession.inputSources[i];
        if (!src?.targetRaySpace || controllerHitTestSources.has(i)) continue;
        try {
          const hts = await activeSession.requestHitTestSource({ space: src.targetRaySpace });
          controllerHitTestSources.set(i, hts);
        } catch {
          // Ignore
        }
      }
    };

    session.addEventListener('selectstart', onSessionSelectStart);
    session.addEventListener('select', onSessionSelect);
    session.addEventListener('selectend', onSessionSelectEnd);
    session.addEventListener('inputsourceschange', syncInputHitTestSources);
    syncInputHitTestSources();
  }

  function detachSession(desktopCamera) {
    if (activeSession) {
      activeSession.removeEventListener('selectstart', onSessionSelectStart);
      activeSession.removeEventListener('select', onSessionSelect);
      activeSession.removeEventListener('selectend', onSessionSelectEnd);
    }
    activeKneadSelections.clear();
    activeSession = null;
    xrRoot.visible = false;
    reticle.visible = false;
    aimCursorDot.visible = false;
    directGrabHandIdx = -1;

    if (viewerHitTestSource) {
      try { viewerHitTestSource.cancel(); } catch { /* ignore */ }
      viewerHitTestSource = null;
    }
    for (const hts of controllerHitTestSources.values()) {
      try { hts.cancel(); } catch { /* ignore */ }
    }
    controllerHitTestSources.clear();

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
  // 7. SYNC PICO `frame.detectedPlanes` INTO RAYCASTABLE HORIZONTAL MESHES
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
  // 8. PER-FRAME XR UPDATE (AIM CURSOR + BARE-HAND TACTILE & KNEAD + SLATE)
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
      summonInFrontOfViewer();
    }

    deskPlatforms.updateARVisuals(dt, elapsedSec);
    updateDetectedPlanes(xrFrame, refSpace);

    slateMesh.lookAt(xrEyeTarget.position.x, slateMesh.position.y + 0.03, xrEyeTarget.position.z);
    slateMesh.updateMatrixWorld(true);

    // -----------------------------------------------------------------------
    // A. COMPUTE LIVE HOVER TARGETS FIRST (Hand Ray -> Viewer Gaze Fallback!)
    //    So both visible cursor AND skeletal thumb-index knead know what's aimed!
    // -----------------------------------------------------------------------
    setRayFromViewerCamera();
    const viewerDir = camForward.clone();

    let nextHoverBtn = null;
    let nextCursorPos = null;
    let nextWalkHit = null;
    let bestReticlePt = null;

    // 1) Check raised Hand Aim Rays pointing into viewer's forward cone
    for (const cState of controllers) {
      setRayFromController(cState.ctrl);
      const inViewCone = cState.ctrl.visible && rayOrigin.lengthSq() > 0.0001 && rayDir.dot(viewerDir) > 0.62;
      cState.rayLine.visible = inViewCone;
      if (!inViewCone) continue;

      const slateHits = raycaster.intersectObject(slateMesh, false);
      if (slateHits.length > 0) {
        const hit = slateHits[0];
        cState.rayLine.scale.z = hit.distance;
        const btn = findSlateButtonAtUV(hit.uv);
        if (btn && !nextHoverBtn) {
          nextHoverBtn = btn.id;
          nextCursorPos = hit.point.clone();
        }
        continue;
      }

      const avHits = raycaster.intersectObjects(avatarManager.hitboxes, false);
      if (avHits.length > 0) {
        cState.rayLine.scale.z = avHits[0].distance;
        continue;
      }

      const hts = controllerHitTestSources.get(cState.idx) || null;
      const surfPt = solveSurfaceHitFromCurrentRay(xrFrame, refSpace, hts);
      if (surfPt) {
        cState.rayLine.scale.z = rayOrigin.distanceTo(surfPt);
        if (!bestReticlePt) bestReticlePt = surfPt;
      } else {
        cState.rayLine.scale.z = 1.0;
      }

      if (!placeSurfaceMode && !nextWalkHit) {
        const wHit = deskPlatforms.raycastWalkSurface(raycaster);
        if (wHit) {
          nextWalkHit = wHit;
          if (!nextCursorPos) nextCursorPos = wHit.point.clone();
        }
      }
    }

    // 2) Viewer Center Gaze Ray (Always works when hands are resting in your lap!)
    setRayFromViewerCamera();
    if (!nextHoverBtn) {
      const gazeSlateHits = raycaster.intersectObject(slateMesh, false);
      if (gazeSlateHits.length > 0) {
        const gHit = gazeSlateHits[0];
        nextCursorPos = gHit.point.clone();
        const btn = findSlateButtonAtUV(gHit.uv);
        if (btn) nextHoverBtn = btn.id;
      }
    }
    if (placeSurfaceMode && !bestReticlePt) {
      bestReticlePt = solveSurfaceHitFromCurrentRay(xrFrame, refSpace, viewerHitTestSource);
    }
    if (!placeSurfaceMode && !nextHoverBtn && !nextWalkHit) {
      const gazeWalk = deskPlatforms.raycastWalkSurface(raycaster);
      if (gazeWalk) {
        nextWalkHit = gazeWalk;
        if (!nextCursorPos) nextCursorPos = gazeWalk.point.clone();
      }
    }

    // -----------------------------------------------------------------------
    // B. 25-JOINT BARE-HAND TACTILE + SKELETAL THUMB-INDEX KNEAD CLICK!
    // -----------------------------------------------------------------------
    const headPos = avatarManager.getHeadWorldPosition();
    const sizeMult = avatarManager.getSizeMultiplier();
    const chestPos = avatarManager.anchor.position.clone().add(new THREE.Vector3(0, 0.20 * sizeMult, 0));

    let fingerHoverBtn = null;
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
          const r = jName.endsWith('-tip') ? 0.0088 : 0.0062;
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
        tact.wasTouchingSlate = false;
        if (directGrabHandIdx === h) {
          directGrabHandIdx = -1;
          finishAvatar3DDrop(avatarManager.anchor.position.clone());
        }
        continue;
      }

      // 1) Generous Direct Index-Fingertip Hover & Poke on the 3D Slate (`±6.5cm` depth!)
      vSlateLocal.copy(vIndex);
      slateMesh.worldToLocal(vSlateLocal);
      const insideSlateXY =
        Math.abs(vSlateLocal.x) <= SLATE_W * 0.52 && Math.abs(vSlateLocal.y) <= SLATE_H * 0.52;
      const nearSlate = insideSlateXY && Math.abs(vSlateLocal.z) < 0.18;
      const touchingSlate = insideSlateXY && Math.abs(vSlateLocal.z) < 0.065;

      if (nearSlate) {
        const uv = {
          x: Math.max(0, Math.min(1, vSlateLocal.x / SLATE_W + 0.5)),
          y: Math.max(0, Math.min(1, vSlateLocal.y / SLATE_H + 0.5)),
        };
        const btn = findSlateButtonAtUV(uv);
        if (btn) {
          fingerHoverBtn = btn.id;
          // Project fingertip onto Slate surface for visual feedback dot!
          const proj = new THREE.Vector3(vSlateLocal.x, vSlateLocal.y, 0.004);
          slateMesh.localToWorld(proj);
          nextCursorPos = proj;
          if (touchingSlate && !tact.wasTouchingSlate) {
            executeSlateAction(btn.id);
          }
        }
      }
      tact.wasTouchingSlate = touchingSlate;

      // 2) Skeletal Thumb + Index Knead Detection (`pinchDist < 0.023m`)
      //    Powers BOTH up-close 3D Collar-Drag AND Remote UI / Surface Knead-Click!
      const pinchDist = hasThumb ? vThumb.distanceTo(vIndex) : 1.0;
      const nowPinching = pinchDist < 0.023 ? true : pinchDist > 0.034 ? false : tact.isPinching;
      if (hasThumb) tact.pinchPos.lerpVectors(vThumb, vIndex, 0.5);

      if (nowPinching && !tact.isPinching) {
        tact.pinchStartMs = nowMs;
        tact.pinchFiredClick = false;
        tact.pinchConsumedByDirectGrab = false;

        // Check if pinching directly near a 3D Slate button (`< 16cm` in front of Slate)
        vPinchSlateLocal.copy(tact.pinchPos);
        slateMesh.worldToLocal(vPinchSlateLocal);
        if (
          Math.abs(vPinchSlateLocal.x) <= SLATE_W * 0.54 &&
          Math.abs(vPinchSlateLocal.y) <= SLATE_H * 0.54 &&
          Math.abs(vPinchSlateLocal.z) < 0.16
        ) {
          const btn = findSlateButtonAtUV({
            x: vPinchSlateLocal.x / SLATE_W + 0.5,
            y: vPinchSlateLocal.y / SLATE_H + 0.5,
          });
          if (btn) {
            executeSlateAction(btn.id);
            tact.pinchFiredClick = true;
          }
        }

        // Otherwise check if pinching directly on Kei up close (`< 16cm` -> Direct 3D Collar-Drag!)
        if (!tact.pinchFiredClick && directGrabHandIdx === -1) {
          const distToKei = Math.min(tact.pinchPos.distanceTo(chestPos), tact.pinchPos.distanceTo(headPos));
          if (distToKei < 0.16 * sizeMult) {
            directGrabHandIdx = h;
            tact.pinchConsumedByDirectGrab = true;
            directGrabOffset.subVectors(avatarManager.anchor.position, tact.pinchPos);
            animController.startDrag();
            statusBanner = '🤏 Lifting Kei! Move anywhere on your desk & release.';
            slateDirty = true;
          }
        }
      } else if (nowPinching && tact.isPinching) {
        // Held skeletal knead (> 55ms) in mid-air -> immediately fire Remote Gaze/Ray Click
        // if WebXR `selectstart` didn't already fire! That makes remote thumb+index knead 100% reliable!
        if (
          !tact.pinchConsumedByDirectGrab &&
          !tact.pinchFiredClick &&
          directGrabHandIdx === -1 &&
          nowMs - tact.pinchStartMs >= 55
        ) {
          tact.pinchFiredClick = true;
          hoveredBtnId = fingerHoverBtn || nextHoverBtn;
          hoveredWalkHit = nextWalkHit;
          dispatchRemoteKneadClick(false, xrFrame, refSpace);
        }
      } else if (!nowPinching && tact.isPinching) {
        if (directGrabHandIdx === h) {
          directGrabHandIdx = -1;
          finishAvatar3DDrop(avatarManager.anchor.position.clone());
        } else if (!tact.pinchConsumedByDirectGrab && !tact.pinchFiredClick) {
          // Ultra-fast tap knead (< 55ms) released cleanly
          hoveredBtnId = fingerHoverBtn || nextHoverBtn;
          hoveredWalkHit = nextWalkHit;
          dispatchRemoteKneadClick(false, xrFrame, refSpace);
        }
      }
      tact.isPinching = nowPinching;

      if (directGrabHandIdx === h) {
        avatarManager.anchor.position.copy(tact.pinchPos).add(directGrabOffset);
        continue;
      }

      // 3) Direct Real-Finger Head-Petting!
      const tipForPet = hasMiddle && vMiddle.distanceTo(headPos) < vIndex.distanceTo(headPos) ? vMiddle : vIndex;
      if (tipForPet.distanceTo(headPos) < 0.105 * sizeMult && !nowPinching) {
        if (tact.hasPrevTip) {
          tact.petAccum += tipForPet.distanceTo(tact.prevTipPos);
          if (tact.petAccum > 0.040) {
            tact.petAccum = 0;
            animController.triggerPet();
            statusBanner = '💖 Petting Kei!';
            slateDirty = true;
          }
        }
        tact.prevTipPos.copy(tipForPet);
        tact.hasPrevTip = true;
      } else {
        tact.hasPrevTip = false;
        tact.petAccum = Math.max(0, tact.petAccum - dt * 0.05);
      }

      // 4) Direct Real-Finger Body Poke!
      const insideBody = vIndex.distanceTo(chestPos) < 0.082 * sizeMult && !nowPinching;
      if (insideBody && !tact.wasInsideBody) {
        animController.triggerPoke();
        statusBanner = '💢 Poked Kei! (>︿<)';
        slateDirty = true;
      }
      tact.wasInsideBody = insideBody;
    }
    jointMesh.instanceMatrix.needsUpdate = true;

    // -----------------------------------------------------------------------
    // C. REMOTE KNEAD-HOLD 3D COLLAR-DRAG (Via WebXR `selectstart` Ray)
    // -----------------------------------------------------------------------
    if (activeKneadSelections.size > 0 && directGrabHandIdx === -1) {
      for (const [inputSource, sel] of activeKneadSelections.entries()) {
        if (!setRayFromInputSource(inputSource, xrFrame, refSpace)) continue;
        const heldMs = nowMs - sel.downTime;
        if (!sel.isRayDragging && heldMs > 210) {
          sel.isRayDragging = true;
          animController.startDrag();
          statusBanner = '🤏 Ray-dragging Kei! Move & release to place.';
          slateDirty = true;
        }
        if (sel.isRayDragging) {
          const rayPt = rayOrigin.clone().addScaledVector(rayDir, sel.grabDistance).add(sel.grabOffset);
          rayPt.y = Math.max(-0.2, Math.min(2.4, rayPt.y));
          avatarManager.anchor.position.lerp(rayPt, Math.min(1, dt * 18.0));
        }
      }
    }

    // -----------------------------------------------------------------------
    // D. UPDATE AIM CURSOR DOT, RETICLE & 3D SLATE CANVAS
    // -----------------------------------------------------------------------
    const effectiveHoverBtn = fingerHoverBtn || nextHoverBtn;
    hoveredWalkHit = nextWalkHit;

    if (nextCursorPos && !placeSurfaceMode) {
      aimCursorDot.position.copy(nextCursorPos);
      aimCursorDot.visible = true;
    } else {
      aimCursorDot.visible = false;
    }

    if (placeSurfaceMode && bestReticlePt) {
      reticleValid = true;
      reticleTargetPos.copy(bestReticlePt);
      reticle.position.copy(bestReticlePt);
      reticle.visible = true;
      const pulse = 1.0 + 0.10 * Math.sin(elapsedSec * 6.5);
      retOuter.scale.setScalar(pulse);
    } else {
      reticleValid = false;
      reticle.visible = false;
    }

    if (effectiveHoverBtn !== hoveredBtnId) {
      hoveredBtnId = effectiveHoverBtn;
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
    isPlaceMode: () => placeSurfaceMode,
  };
}
