import * as THREE from 'three';

/**
 * Desktop "Reality" Room (Passthrough Preview)
 * --------------------------------------------
 * On a real PICO Space headset running WebXR `immersive-ar`, the background is
 * transparent and you see your actual physical room via passthrough cameras.
 *
 * When previewing on a desktop monitor (no headset cameras), we render this
 * bright, calm minimalist room so you can clearly experience the dramatic
 * "Real World -> Ink-Black Domain Expansion" transition.
 */
export function createDesktopRoom() {
  const group = new THREE.Group();
  group.name = 'DesktopRealityRoom';

  // Soft daylight lighting for the "real" room
  const hemiLight = new THREE.HemisphereLight(0xf6f8ff, 0xc7bba8, 1.35);
  hemiLight.position.set(0, 4, 0);
  group.add(hemiLight);

  const windowLight = new THREE.DirectionalLight(0xfff6e5, 1.4);
  windowLight.position.set(3.5, 4.2, -3.5);
  group.add(windowLight);

  // Room dimensions in meters (Remember: in VR, 1 unit = 1 real-world meter!)
  const roomW = 8;
  const roomH = 3.4;
  const roomD = 8;

  // Warm light-wood floor
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xd9cbb8,
    roughness: 0.78,
    metalness: 0.04,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  group.add(floor);

  // Subtle architectural grid on the floor so scale (1m squares) is easy to read
  const floorGrid = new THREE.GridHelper(roomW, roomW, 0xb8a892, 0xc9bba8);
  floorGrid.position.y = 0.002;
  floorGrid.material.opacity = 0.35;
  floorGrid.material.transparent = true;
  group.add(floorGrid);

  // Minimalist off-white walls & ceiling
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xeceae4,
    roughness: 0.9,
    side: THREE.BackSide,
  });
  const roomBox = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, roomD), wallMat);
  roomBox.position.y = roomH / 2;
  group.add(roomBox);

  // Bright daylight window on the back wall (gives a nice sky glow)
  const windowGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.9),
    new THREE.MeshBasicMaterial({ color: 0xeaf4ff })
  );
  windowGlow.position.set(0, 1.85, -roomD / 2 + 0.02);
  group.add(windowGlow);

  // Window frame mullions
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b3f47, roughness: 0.5 });
  const vMullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.94, 0.04), frameMat);
  vMullion.position.set(0, 1.85, -roomD / 2 + 0.03);
  group.add(vMullion);
  const hMullion = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.05, 0.04), frameMat);
  hMullion.position.set(0, 1.85, -roomD / 2 + 0.03);
  group.add(hMullion);

  // Simple developer desk in front of the player
  const deskGroup = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x9c7a56, roughness: 0.65 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.45, metalness: 0.35 });

  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.78), woodMat);
  deskTop.position.set(0, 0.75, -2.1);
  deskGroup.add(deskTop);

  for (const sx of [-0.76, 0.76]) {
    for (const sz of [-0.32, 0.32]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.73, 0.05), legMat);
      leg.position.set(sx, 0.365, -2.1 + sz);
      deskGroup.add(leg);
    }
  }

  // Ultrawide monitor on the desk
  const monitorStand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.06), legMat);
  monitorStand.position.set(0, 0.89, -2.26);
  deskGroup.add(monitorStand);

  const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.46, 0.035), legMat);
  monitorFrame.position.set(0, 1.12, -2.24);
  deskGroup.add(monitorFrame);

  const monitorScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.41),
    new THREE.MeshBasicMaterial({ color: 0x1e293b })
  );
  monitorScreen.position.set(0, 1.12, -2.22);
  deskGroup.add(monitorScreen);

  // Minimalist desk lamp + plant for warm lived-in contrast
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.03, 18), legMat);
  lampBase.position.set(-0.62, 0.79, -2.18);
  deskGroup.add(lampBase);

  const lampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff3cf })
  );
  lampBulb.position.set(-0.62, 0.94, -2.18);
  deskGroup.add(lampBulb);

  // Cozy rug under the player's standing spot
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xc2b6a6, roughness: 0.95 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.005, -0.35);
  group.add(rug);

  // Side accent shelf
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.6, 1.2), woodMat);
  shelf.position.set(-3.75, 0.8, -1.0);
  group.add(shelf);

  group.add(deskGroup);

  return {
    group,
    setVisible(visible) {
      group.visible = visible;
    },
    /**
     * Beat 1 Pullback Animation:
     * Cleanly pulls the entire room straight ahead (-Z) and shrinks it all the
     * way down into a tiny pinpoint dot in the pitch-black abyss!
     */
    setPullback(t) {
      if (t <= 0.0001) {
        group.position.set(0, 0, 0);
        group.scale.set(1, 1, 1);
        return;
      }
      // Smooth acceleration curve so you clearly watch the room recede and shrink to a tiny dot
      const easeDist = Math.pow(t, 2.2);
      const scale = Math.max(0.004, Math.pow(1.0 - t, 2.6));
      group.position.set(0, 1.55 * (1.0 - scale), -64.0 * easeDist);
      group.scale.setScalar(scale);
    },
  };
}
