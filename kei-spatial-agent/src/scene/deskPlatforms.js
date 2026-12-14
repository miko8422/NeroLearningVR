import * as THREE from 'three';

/**
 * Multi-Surface 3D Desk Sandbox & Platform Colliders (`deskPlatforms.js`)
 * -----------------------------------------------------------------------
 * Teaches Spatial Surface Placement, Raycast Targets & Walkable NavBounds:
 *   1. Main Wooden Desk     (y = 0.750m)
 *   2. Navy Tech Desk Mat   (y = 0.756m)
 *   3. ML Textbook Stack    (y = 0.855m)
 *   4. Monitor Riser Stand  (y = 0.880m)
 *   5. High Wall Shelf      (y = 1.260m — drag Kei up here & watch her sit/roam!)
 *
 * Also renders:
 *   - Toggleable Debug NavBounds wireframes (`C` key)
 *   - Glowing Target Drop Ring + Vertical Laser when dragging Kei in mid-air!
 */
export function createDeskPlatforms() {
  const group = new THREE.Group();
  group.name = 'DeskWorkspaceEnvironment';

  // Cozy studio lighting (MToon anime shader loves one clean directional sun + soft ambient!)
  const ambient = new THREE.AmbientLight(0xeef4ff, 1.05);
  group.add(ambient);

  const dirLight = new THREE.DirectionalLight(0xfff9f0, 1.55);
  dirLight.position.set(1.6, 2.8, 2.2);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 0.2;
  dirLight.shadow.camera.far = 8.0;
  dirLight.shadow.bias = -0.0008;
  group.add(dirLight);

  const rimLight = new THREE.DirectionalLight(0x7be3ff, 0.55);
  rimLight.position.set(-1.8, 2.0, -1.5);
  group.add(rimLight);

  // Subtle room backdrop (hidden automatically in AR Passthrough!)
  const roomBackdrop = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 7),
    new THREE.MeshStandardMaterial({ color: 0x182032, roughness: 0.88 })
  );
  floor.rotation.x = -Math.PI / 2;
  roomBackdrop.add(floor);

  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 3.6),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92 })
  );
  backWall.position.set(0, 1.8, -0.92);
  roomBackdrop.add(backWall);

  // Subtle Millennium-style glowing cyan accent strip behind the desk
  const ledStrip = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.018, 0.018),
    new THREE.MeshBasicMaterial({ color: 0x56ccf2 })
  );
  ledStrip.position.set(0, 0.75, -0.89);
  roomBackdrop.add(ledStrip);
  group.add(roomBackdrop);

  // Materials
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb68d65, roughness: 0.62 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x242c3d, roughness: 0.42, metalness: 0.35 });
  const matSurfaceMat = new THREE.MeshStandardMaterial({ color: 0x1e2b45, roughness: 0.85 });
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.52 });

  // Registry of interactive platforms Kei can stand, walk, and be dropped onto
  const platforms = [];
  const raycastMeshes = [];
  const debugHelpers = new THREE.Group();
  debugHelpers.visible = false;
  group.add(debugHelpers);

  function registerPlatform({ id, name, mesh, surfaceY, navBounds, canEdgeSit = false }) {
    mesh.receiveShadow = true;
    mesh.userData.platformId = id;
    raycastMeshes.push(mesh);

    const plat = { id, name, mesh, surfaceY, navBounds, canEdgeSit };
    platforms.push(plat);

    // Build debug wireframe rectangle showing the walkable NavBounds on top of this surface
    const w = navBounds.maxX - navBounds.minX;
    const d = navBounds.maxZ - navBounds.minZ;
    const cx = (navBounds.minX + navBounds.maxX) * 0.5;
    const cz = (navBounds.minZ + navBounds.maxZ) * 0.5;

    const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.02, d));
    const wire = new THREE.LineSegments(
      boxGeo,
      new THREE.LineBasicMaterial({ color: 0x4ade80 })
    );
    wire.position.set(cx, surfaceY + 0.01, cz);
    debugHelpers.add(wire);

    return plat;
  }

  // -------------------------------------------------------------------------
  // PLATFORM 1: Main Wooden Desk (y = 0.750m)
  // -------------------------------------------------------------------------
  const deskW = 1.85;
  const deskD = 0.86;
  const deskThickness = 0.045;
  const deskZ = -0.45;
  const deskMesh = new THREE.Mesh(new THREE.BoxGeometry(deskW, deskThickness, deskD), woodMat);
  deskMesh.position.set(0, 0.75 - deskThickness / 2, deskZ);
  group.add(deskMesh);

  for (const lx of [-0.84, 0.84]) {
    for (const lz of [-0.36, 0.36]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.725, 0.05), darkMetalMat);
      leg.position.set(lx, 0.3625, deskZ + lz);
      group.add(leg);
    }
  }

  registerPlatform({
    id: 'main-desk',
    name: 'Main Desk',
    mesh: deskMesh,
    surfaceY: 0.75,
    navBounds: { minX: -0.78, maxX: 0.78, minZ: -0.76, maxZ: -0.10 },
    canEdgeSit: true,
  });

  // -------------------------------------------------------------------------
  // PLATFORM 2: Millennium Desk Mat (y = 0.756m, center-front spawn platform!)
  // -------------------------------------------------------------------------
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.006, 0.40), matSurfaceMat);
  matMesh.position.set(0, 0.753, -0.32);
  group.add(matMesh);

  const spawnPlatform = registerPlatform({
    id: 'desk-mat',
    name: 'Millennium Desk Mat',
    mesh: matMesh,
    surfaceY: 0.756,
    navBounds: { minX: -0.36, maxX: 0.36, minZ: -0.47, maxZ: -0.17 },
    canEdgeSit: false,
  });

  // -------------------------------------------------------------------------
  // PLATFORM 3: Monitor Riser Stand (y = 0.870m) + Ultrawide Monitor Prop
  // -------------------------------------------------------------------------
  const riserMesh = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.022, 0.24), shelfMat);
  riserMesh.position.set(0, 0.87 - 0.011, -0.70);
  riserMesh.castShadow = true;
  group.add(riserMesh);

  for (const rx of [-0.28, 0.28]) {
    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.10, 0.20), darkMetalMat);
    rLeg.position.set(rx, 0.80, -0.70);
    group.add(rLeg);
  }

  // Ultrawide monitor sitting behind the riser's front ledge so Kei can stand/sit in front of screen!
  const monNeck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.04), darkMetalMat);
  monNeck.position.set(0, 1.00, -0.79);
  group.add(monNeck);

  const monPanel = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.028), darkMetalMat);
  monPanel.position.set(0, 1.17, -0.77);
  group.add(monPanel);

  const monScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.40),
    new THREE.MeshBasicMaterial({ color: 0x132038 })
  );
  monScreen.position.set(0, 1.17, -0.755);
  group.add(monScreen);

  registerPlatform({
    id: 'monitor-riser',
    name: 'Monitor Riser Stand',
    mesh: riserMesh,
    surfaceY: 0.87,
    navBounds: { minX: -0.27, maxX: 0.27, minZ: -0.73, maxZ: -0.60 },
    canEdgeSit: true,
  });

  // -------------------------------------------------------------------------
  // PLATFORM 4: ML & Fine-Tuning Book Stack (y = 0.855m, left side of desk)
  // -------------------------------------------------------------------------
  const bookColors = [0x2563eb, 0x0ea5e9, 0x4f46e5];
  let topBookMesh = null;
  bookColors.forEach((col, i) => {
    const bMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.30 - i * 0.012, 0.035, 0.23 - i * 0.01),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.58 })
    );
    bMesh.position.set(-0.62, 0.75 + 0.0175 + i * 0.035, -0.46);
    bMesh.rotation.y = (i - 1) * 0.04;
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    group.add(bMesh);
    topBookMesh = bMesh;
  });

  registerPlatform({
    id: 'book-stack',
    name: 'LLM Research Book Stack',
    mesh: topBookMesh,
    surfaceY: 0.855,
    navBounds: { minX: -0.72, maxX: -0.52, minZ: -0.53, maxZ: -0.39 },
    canEdgeSit: true,
  });

  // -------------------------------------------------------------------------
  // PLATFORM 5: High Floating Wall Display Shelf (y = 1.380m, upper right!)
  // -------------------------------------------------------------------------
  const wallShelf = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.032, 0.26), shelfMat);
  wallShelf.position.set(0.54, 1.38 - 0.016, -0.78);
  wallShelf.castShadow = true;
  group.add(wallShelf);

  registerPlatform({
    id: 'wall-shelf',
    name: 'High Floating Wall Shelf',
    mesh: wallShelf,
    surfaceY: 1.38,
    navBounds: { minX: 0.22, maxX: 0.86, minZ: -0.84, maxZ: -0.68 },
    canEdgeSit: true,
  });

  // Cute coffee mug prop on right side of desk
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.038, 0.095, 20),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
  );
  mug.position.set(0.64, 0.797, -0.36);
  mug.castShadow = true;
  group.add(mug);

  // -------------------------------------------------------------------------
  // TARGET DROP INDICATOR (Glowing Landing Ring + Vertical Drop Laser!)
  // -------------------------------------------------------------------------
  const dropIndicator = new THREE.Group();
  dropIndicator.visible = false;

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x56ccf2,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
  });
  const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.075, 32), ringMat);
  targetRing.rotation.x = -Math.PI / 2;
  dropIndicator.add(targetRing);

  const innerDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.052, 32),
    new THREE.MeshBasicMaterial({ color: 0x56ccf2, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  );
  innerDisc.rotation.x = -Math.PI / 2;
  dropIndicator.add(innerDisc);

  const laserGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.5, 0),
  ]);
  const dropLaser = new THREE.Line(
    laserGeo,
    new THREE.LineBasicMaterial({ color: 0x7be3ff, transparent: true, opacity: 0.65 })
  );
  dropIndicator.add(dropLaser);
  group.add(dropIndicator);

  // -------------------------------------------------------------------------
  // CLICK-TO-WALK DESTINATION RING
  // -------------------------------------------------------------------------
  const walkRingMat = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
  });
  const walkGoalRing = new THREE.Mesh(new THREE.RingGeometry(0.032, 0.046, 28), walkRingMat);
  walkGoalRing.rotation.x = -Math.PI / 2;
  walkGoalRing.visible = false;
  group.add(walkGoalRing);

  const downRaycaster = new THREE.Raycaster();
  const downDir = new THREE.Vector3(0, -1, 0);
  const rayOrigin = new THREE.Vector3();

  /**
   * Casts a ray straight down from `(x, y, z)` to find the highest valid
   * platform surface directly underneath Kei while she is being dragged!
   */
  function findPlatformBelow(x, y, z) {
    rayOrigin.set(x, y + 0.12, z);
    downRaycaster.set(rayOrigin, downDir);
    const hits = downRaycaster.intersectObjects(raycastMeshes, false);
    if (hits.length === 0) return null;

    // Pick topmost hit
    const topHit = hits[0];
    const plat = platforms.find((p) => p.id === topHit.object.userData.platformId);
    if (!plat) return null;

    // Clamp landing XZ neatly inside the platform's safe walkable NavBounds
    const clampedX = Math.max(plat.navBounds.minX, Math.min(plat.navBounds.maxX, topHit.point.x));
    const clampedZ = Math.max(plat.navBounds.minZ, Math.min(plat.navBounds.maxZ, topHit.point.z));

    return {
      platform: plat,
      point: new THREE.Vector3(clampedX, plat.surfaceY, clampedZ),
    };
  }

  /**
   * Raycasts from camera pointer onto any walkable platform surface for Click-to-Walk!
   */
  function raycastWalkSurface(raycaster) {
    const hits = raycaster.intersectObjects(raycastMeshes, false);
    if (hits.length === 0) return null;

    const topHit = hits[0];
    // Ensure the user clicked the top face of the platform (normal pointing upward)
    if (topHit.face && topHit.face.normal.y < 0.5) return null;

    const plat = platforms.find((p) => p.id === topHit.object.userData.platformId);
    if (!plat) return null;

    const margin = 0.025;
    const clampedX = Math.max(plat.navBounds.minX + margin, Math.min(plat.navBounds.maxX - margin, topHit.point.x));
    const clampedZ = Math.max(plat.navBounds.minZ + margin, Math.min(plat.navBounds.maxZ - margin, topHit.point.z));

    return {
      platform: plat,
      point: new THREE.Vector3(clampedX, plat.surfaceY, clampedZ),
    };
  }

  function updateWalkGoalIndicator(time, visible, targetPos) {
    walkGoalRing.visible = !!visible && !!targetPos;
    if (!walkGoalRing.visible) return;
    walkGoalRing.position.set(targetPos.x, targetPos.y + 0.003, targetPos.z);
    const pulse = 0.92 + 0.16 * Math.sin(time * 8.0);
    walkGoalRing.scale.setScalar(pulse);
  }

  function updateDropIndicator(time, visible, avatarFeetPos, landingHit) {
    dropIndicator.visible = visible && !!landingHit;
    if (!dropIndicator.visible) return;

    const pt = landingHit.point;
    targetRing.position.set(pt.x, pt.y + 0.003, pt.z);
    innerDisc.position.set(pt.x, pt.y + 0.002, pt.z);
    const pulse = 1.0 + 0.12 * Math.sin(time * 7.0);
    targetRing.scale.setScalar(pulse);

    const posArr = dropLaser.geometry.attributes.position.array;
    posArr[0] = pt.x;
    posArr[1] = pt.y + 0.004;
    posArr[2] = pt.z;
    posArr[3] = avatarFeetPos.x;
    posArr[4] = Math.max(pt.y + 0.01, avatarFeetPos.y);
    posArr[5] = avatarFeetPos.z;
    dropLaser.geometry.attributes.position.needsUpdate = true;
  }

  function addARPlanePlatform(id, mesh, surfaceY, navBounds) {
    return registerPlatform({
      id,
      name: 'PICO Real Room Surface',
      mesh,
      surfaceY,
      navBounds,
      canEdgeSit: false,
    });
  }

  return {
    group,
    platforms,
    spawnPlatform,
    findPlatformBelow,
    raycastWalkSurface,
    updateDropIndicator,
    updateWalkGoalIndicator,
    addARPlanePlatform,
    setDebugVisible(v) {
      debugHelpers.visible = v;
    },
    setRoomBackdropVisible(v) {
      roomBackdrop.visible = v;
    },
  };
}
