import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation';

/**
 * VRM 1.0 Avatar Loader, Chibi Proportion Controller & Bone Hitboxes (`vrmAvatar.js`)
 * -----------------------------------------------------------------------------------
 * Teaches 3D Character Asset Pipelines (.vrm), Skeletons, SpringBones & Colliders:
 *   1. Loads any VRM 0.x / 1.0 `.vrm` file via `@pixiv/three-vrm` (with MToon anime shading!)
 *   2. Scales her to adorable Desktop Companion height (~34cm tall on your desk!)
 *      with an instant toggle for Blue Archive Cafe Chibi Proportions (1.38x chibi head!)
 *   3. Tracks two bone-attached 3D Hitbox Colliders in world space every frame:
 *      - `headHitbox` (Sphere attached to the VRM `head` bone -> for Head-Petting!)
 *      - `bodyHitbox` (Capsule/Cylinder attached to `chest`/`hips` -> for Poking & Collar-Dragging!)
 *   4. Spawns floating 3D Heart particles above her head when petted!
 */
export function createVRMAvatarManager(scene) {
  const anchor = new THREE.Group();
  anchor.name = 'KeiAvatarAnchor';
  scene.add(anchor);

  // Subtle soft contact shadow disc right under her feet on the desk
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sCtx = shadowCanvas.getContext('2d');
  const grad = sCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);

  const footShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.18),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  footShadow.rotation.x = -Math.PI / 2;
  footShadow.position.y = 0.002;
  anchor.add(footShadow);

  // =========================================================================
  // BONE-ATTACHED HITBOX COLLIDERS (Invisible by default; toggle with `C` key!)
  // =========================================================================
  const headHitboxMat = new THREE.MeshBasicMaterial({
    color: 0xff7eb6,
    wireframe: true,
    transparent: true,
    opacity: 0.65,
    visible: false,
  });
  const headHitbox = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), headHitboxMat);
  headHitbox.userData.zone = 'head';
  scene.add(headHitbox);

  const bodyHitboxMat = new THREE.MeshBasicMaterial({
    color: 0x56ccf2,
    wireframe: true,
    transparent: true,
    opacity: 0.65,
    visible: false,
  });
  const bodyHitbox = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.19, 14), bodyHitboxMat);
  bodyHitbox.userData.zone = 'body';
  scene.add(bodyHitbox);

  // =========================================================================
  // FLOATING HEART PARTICLES (Burst above her head during Head-Petting!)
  // =========================================================================
  const heartCanvas = document.createElement('canvas');
  heartCanvas.width = 64;
  heartCanvas.height = 64;
  const hCtx = heartCanvas.getContext('2d');
  hCtx.font = '48px "Segoe UI Emoji", sans-serif';
  hCtx.textAlign = 'center';
  hCtx.textBaseline = 'middle';
  hCtx.fillText('💗', 32, 34);
  const heartTex = new THREE.CanvasTexture(heartCanvas);

  const hearts = [];
  for (let i = 0; i < 8; i++) {
    const spMat = new THREE.SpriteMaterial({ map: heartTex, transparent: true, opacity: 0, depthWrite: false });
    const sp = new THREE.Sprite(spMat);
    sp.scale.setScalar(0.045);
    sp.visible = false;
    scene.add(sp);
    hearts.push({ sprite: sp, mat: spMat, life: 0, maxLife: 0.9, vel: new THREE.Vector3() });
  }
  let heartSpawnTimer = 0;

  // =========================================================================
  // GLTF + VRM 1.0 + VRMA LOADER
  // =========================================================================
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser));

  let currentVRM = null;
  let vrmaData = null;
  let mixer = null;
  let currentVrmaAction = null;
  let chibiEnabled = true;
  let baseModelScale = 0.22; // ~34cm tall cute tabletop companion!

  function applyChibiProportions() {
    if (!currentVRM || !currentVRM.humanoid) return;
    const headNode =
      currentVRM.humanoid.getRawBoneNode('head') ||
      currentVRM.humanoid.getNormalizedBoneNode('head');
    if (headNode) {
      headNode.scale.setScalar(chibiEnabled ? 1.38 : 1.0);
    }
    // Chibi mode keeps her compact & cute (~31cm); normal mode ~36cm figurine
    currentVRM.scene.scale.setScalar(chibiEnabled ? baseModelScale * 0.92 : baseModelScale * 1.06);
  }

  async function loadVRM(url) {
    const gltf = await loader.loadAsync(url);
    const vrm = gltf.userData.vrm;
    if (!vrm) {
      throw new Error('Loaded file does not contain VRM metadata.');
    }

    // Clean up previous VRM if hot-swapping!
    if (currentVRM) {
      anchor.remove(currentVRM.scene);
      VRMUtils.deepDispose(currentVRM.scene);
    }

    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    // Normalize VRM 0.x models to face +Z just like VRM 1.0!
    VRMUtils.rotateVRM0(vrm);

    vrm.scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.frustumCulled = false;
      }
    });

    // Measure raw model height so any custom VRM auto-scales cleanly to ~34cm desk size!
    const bbox = new THREE.Box3().setFromObject(vrm.scene);
    const rawHeight = Math.max(0.4, bbox.max.y - bbox.min.y);
    baseModelScale = 0.34 / rawHeight;

    // Ensure feet sit cleanly at local y = 0 in anchor space!
    currentVRM = vrm;
    anchor.add(vrm.scene);
    applyChibiProportions();
    vrm.scene.position.y = 0;
    anchor.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(vrm.scene);
    const footOffset = anchor.position.y - scaledBox.min.y;
    vrm.scene.userData.footOffsetY = footOffset;
    vrm.scene.position.y = footOffset;

    // Prepare AnimationMixer for optional .vrma clips
    mixer = new THREE.AnimationMixer(vrm.scene);
    currentVrmaAction = null;
    if (vrmaData) {
      bindVRMAClip(vrmaData);
    }

    return vrm;
  }

  function bindVRMAClip(vrmAnim) {
    if (!currentVRM || !mixer || !vrmAnim) return;
    try {
      const clip = createVRMAnimationClip(vrmAnim, currentVRM);
      currentVrmaAction = mixer.clipAction(clip);
      currentVrmaAction.setLoop(THREE.LoopOnce, 1);
      currentVrmaAction.clampWhenFinished = true;
    } catch (err) {
      console.warn('Could not bind VRMA clip to this VRM:', err);
    }
  }

  async function loadVRMA(url) {
    try {
      const gltf = await loader.loadAsync(url);
      if (gltf.userData.vrmAnimations && gltf.userData.vrmAnimations.length > 0) {
        vrmaData = gltf.userData.vrmAnimations[0];
        bindVRMAClip(vrmaData);
      }
    } catch (err) {
      console.warn('Optional sample .vrma load skipped:', err);
    }
  }

  const headWorldPos = new THREE.Vector3();
  const chestWorldPos = new THREE.Vector3();

  function spawnHeart() {
    const slot = hearts.find((h) => h.life <= 0);
    if (!slot) return;
    slot.life = slot.maxLife;
    slot.sprite.visible = true;
    slot.sprite.position.set(
      headWorldPos.x + (Math.random() - 0.5) * 0.09,
      headWorldPos.y + 0.07 + Math.random() * 0.03,
      headWorldPos.z + (Math.random() - 0.5) * 0.05
    );
    slot.vel.set((Math.random() - 0.5) * 0.06, 0.14 + Math.random() * 0.06, (Math.random() - 0.5) * 0.04);
  }

  function update(dt, isPetted, isDragged) {
    if (!currentVRM) return;

    // Update VRM internals (SpringBone hair/skirt jiggle physics, expressions, normalized->raw bone sync!)
    currentVRM.update(dt);

    // Sync world-space Hitbox Colliders directly to her live animated skeleton bones!
    const headBone = currentVRM.humanoid?.getRawBoneNode('head');
    const chestBone = currentVRM.humanoid?.getRawBoneNode('chest') || currentVRM.humanoid?.getRawBoneNode('spine');

    if (headBone) {
      headBone.getWorldPosition(headWorldPos);
      headHitbox.position.set(headWorldPos.x, headWorldPos.y + 0.025, headWorldPos.z);
      headHitbox.scale.setScalar(chibiEnabled ? 1.18 : 0.92);
    } else {
      headWorldPos.copy(anchor.position).add(new THREE.Vector3(0, 0.28, 0));
      headHitbox.position.copy(headWorldPos);
    }

    if (chestBone) {
      chestBone.getWorldPosition(chestWorldPos);
      bodyHitbox.position.set(chestWorldPos.x, chestWorldPos.y - 0.02, chestWorldPos.z);
    } else {
      chestWorldPos.copy(anchor.position).add(new THREE.Vector3(0, 0.14, 0));
      bodyHitbox.position.copy(chestWorldPos);
    }

    // Fade contact shadow when lifted high into the air
    footShadow.visible = !isDragged;

    // Emit & animate floating hearts while being petted!
    if (isPetted) {
      heartSpawnTimer -= dt;
      if (heartSpawnTimer <= 0) {
        heartSpawnTimer = 0.18;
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
    loadVRM,
    loadVRMA,
    update,
    getVRM: () => currentVRM,
    getMixer: () => mixer,
    getVrmaAction: () => currentVrmaAction,
    getHeadWorldPosition: () => headWorldPos,
    setChibiMode(enabled) {
      chibiEnabled = enabled;
      applyChibiProportions();
      if (currentVRM) {
        currentVRM.scene.position.y = 0;
        anchor.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(currentVRM.scene);
        const footOffset = anchor.position.y - scaledBox.min.y;
        currentVRM.scene.userData.footOffsetY = footOffset;
        currentVRM.scene.position.y = footOffset;
      }
      return chibiEnabled;
    },
    isChibiMode: () => chibiEnabled,
    setColliderDebug(visible) {
      headHitboxMat.visible = visible;
      bodyHitboxMat.visible = visible;
    },
  };
}
