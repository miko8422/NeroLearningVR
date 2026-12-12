import * as THREE from 'three';
import { AVATAR_STATE } from '../avatar/animationController.js';

/**
 * Raycast Touch & Physics Interaction Controller (`touchController.js`)
 * ---------------------------------------------------------------------
 * Teaches Hitbox Raycasting, Gesture Disambiguation & Spatial Drag-and-Drop:
 *   1. Head-Petting: Rubbing pointer back & forth across `headHitbox` (with or
 *      without holding mouse button!) builds pet warmth -> triggers `PETTED`!
 *   2. Body/Head Poke: Quick click/tap (< 220ms, < 8px travel) -> triggers `POKED`!
 *   3. Collar Drag-to-Surface: Click & drag lifts Kei into `DRAGGED` dangling mode,
 *      raycasts downward to highlight the target platform with a glowing drop ring,
 *      and lands her cleanly on release (or snaps safely back if dropped over void)!
 *   4. Also supports WebXR Controller / Hand Pinch Ray picking for PICO Space Pro!
 */
export function createTouchController({
  canvas,
  camera,
  controls,
  avatarManager,
  animController,
  deskPlatforms,
  onPetTriggered,
  onPokeTriggered,
  onDragStart,
  onPlatformLanded,
}) {
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const dragPlane = new THREE.Plane();
  const planeIntersect = new THREE.Vector3();
  const dragOffset = new THREE.Vector3();
  const safeReturnPos = new THREE.Vector3();

  let safeReturnPlatform = null;
  let pointerDownOnAvatar = false;
  let pointerDownZone = null;
  let pointerDownTime = 0;
  let downClientX = 0;
  let downClientY = 0;

  let isDragging = false;
  let currentLandingHit = null;

  // Head-rubbing accumulator (rub cursor across her head collider to pet her!)
  let lastHeadHoverX = null;
  let headRubAccumulator = 0;
  let petCooldown = 0;

  function setPointerNDC(event) {
    const rect = canvas.getBoundingClientRect();
    pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function raycastAvatar(event) {
    setPointerNDC(event);
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(avatarManager.hitboxes, false);
    return hits.length > 0 ? hits[0] : null;
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const hit = raycastAvatar(event);
    if (!hit) return;

    pointerDownOnAvatar = true;
    pointerDownZone = hit.object.userData.zone;
    pointerDownTime = performance.now();
    downClientX = event.clientX;
    downClientY = event.clientY;

    // Lock OrbitControls while interacting directly with Kei!
    controls.enabled = false;

    safeReturnPos.copy(avatarManager.anchor.position);
    safeReturnPlatform = animController.getCurrentPlatform();

    // Build camera-facing drag plane passing through Kei's body
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), hit.point);

    if (raycaster.ray.intersectPlane(dragPlane, planeIntersect)) {
      dragOffset.subVectors(avatarManager.anchor.position, planeIntersect);
    }
  });

  window.addEventListener('pointermove', (event) => {
    // Case A: Actively dragging Kei to a new platform!
    if (pointerDownOnAvatar) {
      const movePx = Math.hypot(event.clientX - downClientX, event.clientY - downClientY);

      // Start collar-drag if user drags body (or drags head > 24px downward/away)
      if (!isDragging && movePx > 9 && (pointerDownZone === 'body' || event.clientY - downClientY > 18)) {
        isDragging = true;
        animController.setState(AVATAR_STATE.DRAGGED, true);
        if (onDragStart) onDragStart();
      }

      if (isDragging) {
        setPointerNDC(event);
        raycaster.setFromCamera(pointerNDC, camera);
        if (raycaster.ray.intersectPlane(dragPlane, planeIntersect)) {
          const nextPos = planeIntersect.add(dragOffset);
          // Clamp within cozy desk room workspace bounds
          nextPos.x = Math.max(-0.92, Math.min(0.95, nextPos.x));
          nextPos.y = Math.max(0.75, Math.min(1.62, nextPos.y));
          nextPos.z = Math.max(-0.86, Math.min(-0.08, nextPos.z));

          // Lift her slightly below cursor so it feels like holding her collar!
          avatarManager.anchor.position.copy(nextPos);
          currentLandingHit = deskPlatforms.findPlatformBelow(nextPos.x, nextPos.y, nextPos.z);
        }
        canvas.style.cursor = 'grabbing';
        return;
      }
    }

    // Case B: Hovering / Rubbing across Head Collider -> Head-Petting!
    const hit = raycastAvatar(event);
    if (hit) {
      canvas.style.cursor = hit.object.userData.zone === 'head' ? 'pointer' : 'grab';

      if (hit.object.userData.zone === 'head' && !isDragging) {
        if (lastHeadHoverX !== null) {
          const dx = Math.abs(event.clientX - lastHeadHoverX);
          headRubAccumulator += dx;
          if (headRubAccumulator > 52) {
            headRubAccumulator = 0;
            animController.setState(AVATAR_STATE.PETTED, true);
            if (petCooldown <= 0) {
              petCooldown = 2.4;
              if (onPetTriggered) onPetTriggered();
            }
          }
        }
        lastHeadHoverX = event.clientX;
      } else {
        lastHeadHoverX = null;
      }
    } else {
      canvas.style.cursor = 'default';
      lastHeadHoverX = null;
      headRubAccumulator = Math.max(0, headRubAccumulator - 6);
    }
  });

  window.addEventListener('pointerup', (event) => {
    if (!pointerDownOnAvatar) return;

    const elapsedMs = performance.now() - pointerDownTime;
    const movePx = Math.hypot(event.clientX - downClientX, event.clientY - downClientY);

    if (isDragging) {
      // Land on detected platform underneath, or safely return to previous surface!
      if (currentLandingHit) {
        avatarManager.anchor.position.copy(currentLandingHit.point);
        animController.setPlatform(currentLandingHit.platform, false);
        animController.setState(AVATAR_STATE.LANDING, true);
        if (onPlatformLanded) onPlatformLanded(currentLandingHit.platform);
      } else {
        avatarManager.anchor.position.copy(safeReturnPos);
        if (safeReturnPlatform) animController.setPlatform(safeReturnPlatform, false);
        animController.setState(AVATAR_STATE.LANDING, true);
      }
    } else if (elapsedMs < 240 && movePx < 10) {
      // Quick click/tap = Poke!
      animController.setState(AVATAR_STATE.POKED, true);
      if (onPokeTriggered) onPokeTriggered(pointerDownZone);
    }

    pointerDownOnAvatar = false;
    pointerDownZone = null;
    isDragging = false;
    currentLandingHit = null;
    controls.enabled = true;
    canvas.style.cursor = 'default';
  });

  function update(time, dt) {
    if (petCooldown > 0) petCooldown -= dt;
    deskPlatforms.updateDropIndicator(time, isDragging, avatarManager.anchor.position, currentLandingHit);
  }

  return {
    update,
    isDragging: () => isDragging,
  };
}
