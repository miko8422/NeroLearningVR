import * as THREE from 'three';

/**
 * Raycast Touch, Click-to-Walk & Collar-Drag Physics Controller (`touchController.js`)
 * ------------------------------------------------------------------------------------
 *   1. Head-Petting: Rub pointer back & forth across `headHitbox` -> `triggerPet()`
 *      (plays `relax.vrma` + bliss face; 3+ continuous rubs unlocks Two-Hand Heart CG 6!)
 *   2. Body/Head Poke: Quick click/tap (< 240ms, < 10px) on Kei -> `triggerPoke()`
 *      (plays `angry.vrma` / `surprised.vrma` + CG 3 flustered protest face!)
 *   3. Collar Drag-to-Surface: Click & drag lifts Kei into `hang.vrma` dangling mode
 *      with velocity pendulum swing + shake-to-dizzy (`ぐるぐる`), landing cleanly on
 *      any of the 5 elevated platforms!
 *   4. Click-to-Walk on Surface: Quick click on any walkable spot on Kei's current
 *      platform (or across the connected Main Desk & Millennium Desk Mat!) commands Kei
 *      to walk fluently to that spot with a pulsing destination ring!
 */
export function createTouchController({
  canvas,
  camera,
  controls,
  avatarManager,
  animController,
  deskPlatforms,
  onPlatformChanged,
}) {
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const dragPlane = new THREE.Plane();
  const planeIntersect = new THREE.Vector3();
  const dragOffset = new THREE.Vector3();
  const safeReturnPos = new THREE.Vector3();

  let safeReturnPlatform = null;
  let pointerDownOnAvatar = false;
  let pointerDownOnScene = false;
  let pointerDownZone = null;
  let pointerDownTime = 0;
  let downClientX = 0;
  let downClientY = 0;

  let isDragging = false;
  let currentLandingHit = null;

  // Head-rubbing accumulator (rub cursor across her head collider to pet her!)
  let lastHeadHoverX = null;
  let headRubAccumulator = 0;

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

    pointerDownTime = performance.now();
    downClientX = event.clientX;
    downClientY = event.clientY;

    const hit = raycastAvatar(event);
    if (!hit) {
      pointerDownOnScene = true;
      return;
    }

    pointerDownOnAvatar = true;
    pointerDownOnScene = false;
    pointerDownZone = hit.object.userData.zone;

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

      // Start collar-drag if user drags body (or drags head > 18px downward/away)
      if (!isDragging && movePx > 9 && (pointerDownZone === 'body' || event.clientY - downClientY > 18)) {
        isDragging = true;
        animController.startDrag();
      }

      if (isDragging) {
        setPointerNDC(event);
        raycaster.setFromCamera(pointerNDC, camera);
        if (raycaster.ray.intersectPlane(dragPlane, planeIntersect)) {
          const nextPos = planeIntersect.add(dragOffset);
          // Clamp within cozy desk studio bounds
          nextPos.x = Math.max(-0.92, Math.min(0.95, nextPos.x));
          nextPos.y = Math.max(0.75, Math.min(1.64, nextPos.y));
          nextPos.z = Math.max(-0.86, Math.min(-0.08, nextPos.z));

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
          if (headRubAccumulator > 48) {
            headRubAccumulator = 0;
            animController.triggerPet();
          }
        }
        lastHeadHoverX = event.clientX;
      } else {
        lastHeadHoverX = null;
      }
    } else {
      if (!pointerDownOnScene) {
        setPointerNDC(event);
        raycaster.setFromCamera(pointerNDC, camera);
        const surfHit = deskPlatforms.raycastWalkSurface(raycaster);
        const curPlat = animController.getCurrentPlatform();
        const canWalkThere =
          surfHit &&
          curPlat &&
          (surfHit.platform.id === curPlat.id || Math.abs(surfHit.platform.surfaceY - curPlat.surfaceY) < 0.025);
        canvas.style.cursor = canWalkThere ? 'crosshair' : 'default';
      }
      lastHeadHoverX = null;
      headRubAccumulator = Math.max(0, headRubAccumulator - 6);
    }
  });

  window.addEventListener('pointerup', (event) => {
    const elapsedMs = performance.now() - pointerDownTime;
    const movePx = Math.hypot(event.clientX - downClientX, event.clientY - downClientY);

    if (pointerDownOnAvatar) {
      if (isDragging) {
        if (currentLandingHit) {
          avatarManager.anchor.position.copy(currentLandingHit.point);
          animController.endDragOnPlatform(currentLandingHit.platform);
          if (onPlatformChanged) onPlatformChanged(currentLandingHit.platform);
        } else {
          avatarManager.anchor.position.copy(safeReturnPos);
          animController.endDragOnPlatform(safeReturnPlatform);
        }
      } else if (elapsedMs < 240 && movePx < 10) {
        // Quick click/tap on Kei = Poke!
        animController.triggerPoke();
      }

      pointerDownOnAvatar = false;
      pointerDownZone = null;
      isDragging = false;
      currentLandingHit = null;
      controls.enabled = true;
      canvas.style.cursor = 'default';
      return;
    }

    // Quick click on a walkable surface = Click-to-Walk!
    if (pointerDownOnScene) {
      pointerDownOnScene = false;
      if (elapsedMs < 230 && movePx < 7) {
        setPointerNDC(event);
        raycaster.setFromCamera(pointerNDC, camera);
        const surfHit = deskPlatforms.raycastWalkSurface(raycaster);
        const curPlat = animController.getCurrentPlatform();

        if (surfHit && curPlat) {
          const sameLevel =
            surfHit.platform.id === curPlat.id || Math.abs(surfHit.platform.surfaceY - curPlat.surfaceY) < 0.025;
          if (sameLevel) {
            animController.walkToPoint(surfHit.point, surfHit.platform);
            if (onPlatformChanged) onPlatformChanged(surfHit.platform);
          }
        }
      }
    }
  });

  function update(time, animState) {
    deskPlatforms.updateDropIndicator(time, isDragging, avatarManager.anchor.position, currentLandingHit);
    deskPlatforms.updateWalkGoalIndicator(time, animState?.hasWalkGoal, animState?.walkTarget);
  }

  return {
    update,
    isDragging: () => isDragging,
  };
}
