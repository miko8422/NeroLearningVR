import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin, VRMLookAtQuaternionProxy } from '@pixiv/three-vrm-animation';

/**
 * Clean VRM 1.0 Core, Dynamic Foot-Bone Grounding & CG Props (`vrmAvatar.js`)
 * ---------------------------------------------------------------------------
 * 1. Auto-loads `/models/kei_v1.0.vrm` locally (gracefully falling back to
 *    `/models/avatar.vrm` on clean public clones since `kei*` is gitignored).
 * 2. Bulletproof Dynamic Foot-Bone Grounding:
 *    - Measures Kei's exact shoe-sole clearance from `leftToes` / `rightToes` /
 *      `leftFoot` / `rightFoot` in T-pose before any animation runs.
 *    - Every frame AFTER `vrm.update(dt)`, tracks her live lowest foot bone
 *      (or hip bone while sitting) so she NEVER sinks into any surface or floats!
 * 3. Includes Kei's CG Props:
 *    - 3D Pink Strawberry-Frosted Donut with sprinkles (`🍩 Eat Donut` CG 4)
 *    - Floating Pink Anime Heart Speech-Bubble Badge (`🫶 Hand-Heart` CG 6 & Headpats!)
 *    - Bone-attached Head Sphere & Body Cylinder Hitbox Colliders
 */
export function createVRMAvatarManager(scene) {
  const anchor = new THREE.Group();
  anchor.name = 'KeiAvatarAnchor';
  scene.add(anchor);

  // Soft contact shadow right under Kei's shoes on the surface
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sCtx = shadowCanvas.getContext('2d');
  const grad = sCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);

  const footShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.22),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shadowCanvas),
      transparent: true,
      depthWrite: false,
    })
  );
  footShadow.rotation.x = -Math.PI / 2;
  footShadow.position.y = 0.002;
  anchor.add(footShadow);

  // =========================================================================
  // BONE-ATTACHED HITBOX COLLIDERS (Toggle visibility with `C` key!)
  // =========================================================================
  const headHitboxMat = new THREE.MeshBasicMaterial({
    color: 0xff7eb6,
    wireframe: true,
    transparent: true,
    opacity: 0.65,
    visible: false,
  });
  const headHitbox = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 10), headHitboxMat);
  headHitbox.userData.zone = 'head';
  scene.add(headHitbox);

  const bodyHitboxMat = new THREE.MeshBasicMaterial({
    color: 0x56ccf2,
    wireframe: true,
    transparent: true,
    opacity: 0.65,
    visible: false,
  });
  const bodyHitbox = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.072, 0.24, 14), bodyHitboxMat);
  bodyHitbox.userData.zone = 'body';
  scene.add(bodyHitbox);

  // =========================================================================
  // CG 4 PROP: DAINTY DESK-SCALED 3D PINK STRAWBERRY-FROSTED DONUT!
  // =========================================================================
  const donutProp = new THREE.Group();
  donutProp.visible = false;

  const doughMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.0092, 0.0044, 16, 28),
    new THREE.MeshStandardMaterial({ color: 0xe3a869, roughness: 0.65 })
  );
  donutProp.add(doughMesh);

  const icingMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.0092, 0.0047, 16, 28),
    new THREE.MeshStandardMaterial({ color: 0xff6fa8, roughness: 0.28 })
  );
  icingMesh.position.z = 0.0009;
  icingMesh.scale.set(1, 1, 0.72);
  donutProp.add(icingMesh);

  const sprinkleColors = [0xffffff, 0x7be3ff, 0xfde047, 0xa7f3d0];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const sp = new THREE.Mesh(
      new THREE.BoxGeometry(0.0022, 0.0009, 0.0009),
      new THREE.MeshBasicMaterial({ color: sprinkleColors[i % sprinkleColors.length] })
    );
    sp.position.set(Math.cos(a) * 0.0092, Math.sin(a) * 0.0092, 0.0041);
    sp.rotation.z = a + 0.6;
    donutProp.add(sp);
  }
  scene.add(donutProp);

  // =========================================================================
  // CG 6 PROP: FLOATING PINK HEART SPEECH-BUBBLE BADGE + HEART PARTICLES!
  // =========================================================================
  const badgeCanvas = document.createElement('canvas');
  badgeCanvas.width = 128;
  badgeCanvas.height = 128;
  const bCtx = badgeCanvas.getContext('2d');
  // Draw cute tilted pink anime speech bubble with white heart (matching CG Image 6!)
  bCtx.save();
  bCtx.translate(64, 60);
  bCtx.rotate(-0.12);
  bCtx.fillStyle = '#e06397';
  bCtx.strokeStyle = '#3b2336';
  bCtx.lineWidth = 4;
  bCtx.beginPath();
  bCtx.roundRect(-42, -32, 84, 64, 24);
  bCtx.fill();
  bCtx.stroke();
  // Speech tail pointing toward Kei
  bCtx.beginPath();
  bCtx.moveTo(28, 22);
  bCtx.lineTo(48, 34);
  bCtx.lineTo(36, 10);
  bCtx.closePath();
  bCtx.fill();
  // Crisp white heart in center
  bCtx.fillStyle = '#ffffff';
  bCtx.font = '38px "Segoe UI Symbol", sans-serif';
  bCtx.textAlign = 'center';
  bCtx.textBaseline = 'middle';
  bCtx.fillText('♥', 0, 2);
  bCtx.restore();

  const heartBadgeMat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(badgeCanvas),
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const heartBadge = new THREE.Sprite(heartBadgeMat);
  heartBadge.scale.set(0.095, 0.095, 1);
  heartBadge.visible = false;
  scene.add(heartBadge);

  // Floating rising heart particles
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 64;
  pCanvas.height = 64;
  const pCtx = pCanvas.getContext('2d');
  pCtx.fillStyle = '#ff7eb6';
  pCtx.font = '46px "Segoe UI Symbol", sans-serif';
  pCtx.textAlign = 'center';
  pCtx.textBaseline = 'middle';
  pCtx.fillText('♥', 32, 34);
  const heartTex = new THREE.CanvasTexture(pCanvas);

  const hearts = [];
  for (let i = 0; i < 8; i++) {
    const spMat = new THREE.SpriteMaterial({ map: heartTex, transparent: true, opacity: 0, depthWrite: false });
    const sp = new THREE.Sprite(spMat);
    sp.scale.setScalar(0.038);
    sp.visible = false;
    scene.add(sp);
    hearts.push({ sprite: sp, mat: spMat, life: 0, maxLife: 1.0, vel: new THREE.Vector3() });
  }
  let heartSpawnTimer = 0;

  // =========================================================================
  // VRM 1.0 + VRMA LOADER
  // =========================================================================
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser));

  let currentVRM = null;
  let chibiEnabled = false; // Default to clean sculpted proportions; 1-click toggle to Cafe Chibi!
  let sizeMultiplier = 1.0; // 1.0 = 42cm Desk Companion, 1.55 = 65cm Tabletop, 2.6 = 110cm Room-Scale!
  let baseModelScale = 0.28;
  let unscaledSoleClearance = 0.054;
  let soleClearance = 0.015; // World-space distance from lowest foot/toe bone to bottom of shoe sole

  const _vFootL = new THREE.Vector3();
  const _vFootR = new THREE.Vector3();
  const _vToeL = new THREE.Vector3();
  const _vToeR = new THREE.Vector3();
  const _vHips = new THREE.Vector3();
  const headWorldPos = new THREE.Vector3();
  const chestWorldPos = new THREE.Vector3();
  const leftHandPos = new THREE.Vector3();
  const rightHandPos = new THREE.Vector3();

  function calibrateFootClearance(vrm) {
    // Temporarily evaluate at origin in T-pose so we measure exact shoe-sole thickness below foot bones!
    const savedAnchorPos = anchor.position.clone();
    const savedAnchorRot = anchor.rotation.clone();
    anchor.position.set(0, 0, 0);
    anchor.rotation.set(0, 0, 0);
    vrm.scene.position.set(0, 0, 0);
    anchor.updateMatrixWorld(true);

    const bbox = new THREE.Box3().setFromObject(vrm.scene);
    const minMeshY = bbox.min.y;

    const footBones = [
      vrm.humanoid?.getRawBoneNode('leftToes'),
      vrm.humanoid?.getRawBoneNode('rightToes'),
      vrm.humanoid?.getRawBoneNode('leftFoot'),
      vrm.humanoid?.getRawBoneNode('rightFoot'),
    ].filter(Boolean);

    if (footBones.length > 0) {
      let lowestBoneY = Infinity;
      const tmp = new THREE.Vector3();
      for (const b of footBones) {
        b.getWorldPosition(tmp);
        if (tmp.y < lowestBoneY) lowestBoneY = tmp.y;
      }
      soleClearance = Math.max(0.004, lowestBoneY - minMeshY);
    } else {
      soleClearance = 0.014;
    }

    // Offset initial rest y so bottom of shoes is at exact 0
    vrm.scene.position.y = -minMeshY;

    anchor.position.copy(savedAnchorPos);
    anchor.rotation.copy(savedAnchorRot);
    anchor.updateMatrixWorld(true);
  }

  function applyProportionScale(recalibrateTPose = false) {
    if (!currentVRM) return;
    const headRaw = currentVRM.humanoid?.getRawBoneNode('head');
    if (headRaw) {
      headRaw.scale.setScalar(chibiEnabled ? 1.28 : 1.0);
    }
    const targetScale = (chibiEnabled ? baseModelScale * 0.88 : baseModelScale) * sizeMultiplier;
    currentVRM.scene.scale.setScalar(targetScale);
    if (recalibrateTPose) {
      calibrateFootClearance(currentVRM);
      unscaledSoleClearance = soleClearance / Math.max(0.001, targetScale);
    } else {
      soleClearance = unscaledSoleClearance * targetScale;
    }

    footShadow.scale.setScalar(sizeMultiplier);
    bodyHitbox.scale.setScalar(sizeMultiplier);
    donutProp.scale.setScalar(sizeMultiplier);
    heartBadge.scale.set(0.095 * sizeMultiplier, 0.095 * sizeMultiplier, 1);

    // CRITICAL FOR @pixiv/three-vrm:
    // VRMSpringBone evaluates collider sphere/capsule radii, hitRadius, stiffness, and gravity
    // in UNSCALED world-space meters! Scale them proportionally to `targetScale`
    // and reset spring tails so Kei's long silver hair & Millennium coat drape naturally!
    if (currentVRM.springBoneManager) {
      for (const col of currentVRM.springBoneManager.colliders) {
        if (col.shape && typeof col.shape.radius === 'number') {
          if (col.userData.baseRadius === undefined) {
            col.userData.baseRadius = col.shape.radius;
          }
          col.shape.radius = col.userData.baseRadius * targetScale;
        }
      }
      for (const joint of currentVRM.springBoneManager.joints) {
        if (joint._baseStiffness === undefined) {
          joint._baseStiffness = joint.settings.stiffness;
          joint._baseHitRadius = joint.settings.hitRadius;
          joint._baseGravityPower = joint.settings.gravityPower;
        }
        joint.settings.stiffness = joint._baseStiffness * targetScale;
        joint.settings.hitRadius = joint._baseHitRadius * targetScale;
        joint.settings.gravityPower = Math.max(0.06 * targetScale, joint._baseGravityPower * targetScale);
      }
      currentVRM.springBoneManager.reset();
    }
  }

  async function loadVRMWithFallback(primaryUrl = '/models/kei_v1.0.vrm', fallbackUrl = '/models/avatar.vrm') {
    let gltf = null;
    let loadedUrl = primaryUrl;
    try {
      gltf = await loader.loadAsync(primaryUrl);
    } catch {
      loadedUrl = fallbackUrl;
      gltf = await loader.loadAsync(fallbackUrl);
    }

    const vrm = gltf.userData.vrm;
    if (!vrm) throw new Error('No VRM data found in file.');

    if (currentVRM) {
      anchor.remove(currentVRM.scene);
      VRMUtils.deepDispose(currentVRM.scene);
    }

    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    VRMUtils.rotateVRM0(vrm);

    if (vrm.lookAt) {
      const lookAtProxy = new VRMLookAtQuaternionProxy(vrm.lookAt);
      lookAtProxy.name = 'lookAtQuaternionProxy';
      vrm.scene.add(lookAtProxy);
    }

    vrm.scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.frustumCulled = false;
      }
    });

    // Compute clean target height (~0.42m tall on desk so every facial detail shines!)
    vrm.scene.scale.setScalar(1);
    vrm.scene.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(vrm.scene);
    const rawHeight = Math.max(0.4, rawBox.max.y - rawBox.min.y);
    baseModelScale = 0.42 / rawHeight;

    currentVRM = vrm;
    anchor.add(vrm.scene);
    applyProportionScale(true);

    return { vrm, loadedUrl };
  }

  async function loadVRMAAnimation(url) {
    const gltf = await loader.loadAsync(url);
    return gltf.userData.vrmAnimations?.[0] || null;
  }

  function spawnHeart() {
    const slot = hearts.find((h) => h.life <= 0);
    if (!slot) return;
    slot.life = slot.maxLife;
    slot.sprite.visible = true;
    slot.sprite.position.set(
      headWorldPos.x + (Math.random() - 0.5) * 0.11,
      headWorldPos.y + 0.08 + Math.random() * 0.03,
      headWorldPos.z + (Math.random() - 0.5) * 0.05
    );
    slot.vel.set((Math.random() - 0.5) * 0.05, 0.12 + Math.random() * 0.05, (Math.random() - 0.5) * 0.04);
  }

  /**
   * Per-Frame Update (Runs AFTER `mixer.update(dt)`!):
   * 1) Runs `vrm.update(dt)` (copies normalized->raw bones & steps 11 SpringBone hair/ribbon chains!)
   * 2) Enforces dynamic foot-bone / hip-seat ground locking so Kei NEVER sinks into the desk!
   * 3) Updates hitboxes, 3D donut prop, and heart speech-bubble badge!
   */
  function update(time, dt, { isDragged, isSitting, showHeartBadge, emitHearts, showDonut }) {
    if (!currentVRM) return;

    currentVRM.update(dt);

    // --- DYNAMIC ZERO-SINK GROUND LOCK ---
    if (!isDragged) {
      const surfaceY = anchor.position.y;
      if (!isSitting) {
        const fL = currentVRM.humanoid?.getRawBoneNode('leftFoot');
        const fR = currentVRM.humanoid?.getRawBoneNode('rightFoot');
        const tL = currentVRM.humanoid?.getRawBoneNode('leftToes');
        const tR = currentVRM.humanoid?.getRawBoneNode('rightToes');

        let lowestBoneY = Infinity;
        if (fL) { fL.getWorldPosition(_vFootL); lowestBoneY = Math.min(lowestBoneY, _vFootL.y); }
        if (fR) { fR.getWorldPosition(_vFootR); lowestBoneY = Math.min(lowestBoneY, _vFootR.y); }
        if (tL) { tL.getWorldPosition(_vToeL); lowestBoneY = Math.min(lowestBoneY, _vToeL.y); }
        if (tR) { tR.getWorldPosition(_vToeR); lowestBoneY = Math.min(lowestBoneY, _vToeR.y); }

        if (lowestBoneY < Infinity) {
          const currentSoleY = lowestBoneY - soleClearance;
          const errorY = surfaceY - currentSoleY;
          // Smoothly correct vertical drift from mocap hip tracks; snap immediately if sinking below surface!
          const gain = errorY > 0.002 ? Math.min(1, dt * 35.0) : Math.min(1, dt * 16.0);
          currentVRM.scene.position.y += errorY * gain;
        }
      } else {
        // While sitting (`sit_down` / `idle_sit`), ensure hips never drop beneath desk surface!
        const hipsRaw = currentVRM.humanoid?.getRawBoneNode('hips');
        if (hipsRaw) {
          hipsRaw.getWorldPosition(_vHips);
          const minHipY = surfaceY + 0.032;
          if (_vHips.y < minHipY) {
            currentVRM.scene.position.y += (minHipY - _vHips.y) * Math.min(1, dt * 30.0);
          }
        }
      }
      anchor.updateMatrixWorld(true);
    }

    // --- SYNC HITBOXES TO SKELETON ---
    const headBone = currentVRM.humanoid?.getRawBoneNode('head');
    const chestBone = currentVRM.humanoid?.getRawBoneNode('chest') || currentVRM.humanoid?.getRawBoneNode('spine');

    if (headBone) {
      headBone.getWorldPosition(headWorldPos);
      headHitbox.position.set(headWorldPos.x, headWorldPos.y + 0.032 * sizeMultiplier, headWorldPos.z);
      headHitbox.scale.setScalar((chibiEnabled ? 1.18 : 1.0) * sizeMultiplier);
    } else {
      headWorldPos.copy(anchor.position).add(new THREE.Vector3(0, 0.34 * sizeMultiplier, 0));
      headHitbox.position.copy(headWorldPos);
    }

    if (chestBone) {
      chestBone.getWorldPosition(chestWorldPos);
      bodyHitbox.position.set(chestWorldPos.x, chestWorldPos.y - 0.03 * sizeMultiplier, chestWorldPos.z);
    } else {
      chestWorldPos.copy(anchor.position).add(new THREE.Vector3(0, 0.18 * sizeMultiplier, 0));
      bodyHitbox.position.copy(chestWorldPos);
    }

    footShadow.visible = !isDragged;

    // --- CG 4: 3D PINK STRAWBERRY DONUT PROP ---
    donutProp.visible = !!showDonut;
    if (showDonut) {
      const lIdx = currentVRM.humanoid?.getRawBoneNode('leftIndexIntermediate') || currentVRM.humanoid?.getRawBoneNode('leftHand');
      const rIdx = currentVRM.humanoid?.getRawBoneNode('rightIndexIntermediate') || currentVRM.humanoid?.getRawBoneNode('rightHand');
      if (lIdx && rIdx) {
        lIdx.getWorldPosition(leftHandPos);
        rIdx.getWorldPosition(rightHandPos);
        // Nestle the donut directly inside her inward-facing palms & curved fingers!
        donutProp.position.lerpVectors(leftHandPos, rightHandPos, 0.5);
        const forward = new THREE.Vector3(0, -0.002, -0.002).applyEuler(anchor.rotation);
        donutProp.position.add(forward);
        donutProp.rotation.set(0.16, anchor.rotation.y, Math.sin(time * 8.5) * 0.05);
      }
    }

    // --- CG 6: FLOATING PINK HEART SPEECH-BUBBLE BADGE ---
    const targetBadgeOpacity = showHeartBadge ? 1.0 : 0.0;
    heartBadgeMat.opacity += (targetBadgeOpacity - heartBadgeMat.opacity) * Math.min(1, dt * 10.0);
    heartBadge.visible = heartBadgeMat.opacity > 0.01;
    if (heartBadge.visible) {
      const rightOffset = new THREE.Vector3(-0.115, 0.055 + Math.sin(time * 3.8) * 0.008, 0.02).applyEuler(anchor.rotation);
      heartBadge.position.copy(headWorldPos).add(rightOffset);
    }

    // --- FLOATING RISING HEARTS ---
    if (emitHearts) {
      heartSpawnTimer -= dt;
      if (heartSpawnTimer <= 0) {
        heartSpawnTimer = 0.22;
        spawnHeart();
      }
    }
    for (const h of hearts) {
      if (h.life > 0) {
        h.life -= dt;
        h.sprite.position.addScaledVector(h.vel, dt);
        const norm = Math.max(0, h.life / h.maxLife);
        h.mat.opacity = Math.sin(norm * Math.PI);
        if (h.life <= 0) h.sprite.visible = false;
      }
    }
  }

  return {
    anchor,
    hitboxes: [headHitbox, bodyHitbox],
    loadVRMWithFallback,
    loadVRMAAnimation,
    update,
    getVRM: () => currentVRM,
    getHeadWorldPosition: () => headWorldPos,
    resetSpringBones() {
      anchor.updateMatrixWorld(true);
      currentVRM?.springBoneManager?.reset();
    },
    setChibiMode(enabled) {
      chibiEnabled = enabled;
      applyProportionScale(false);
      return chibiEnabled;
    },
    isChibiMode: () => chibiEnabled,
    setSizeMultiplier(mult) {
      sizeMultiplier = Math.max(0.5, Math.min(3.5, mult));
      applyProportionScale(false);
      return sizeMultiplier;
    },
    getSizeMultiplier: () => sizeMultiplier,
    setColliderDebug(visible) {
      headHitboxMat.visible = visible;
      bodyHitboxMat.visible = visible;
    },
  };
}
