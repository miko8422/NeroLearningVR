import * as THREE from 'three';

/**
 * Beat 1 & Beat 2: Hyperspace Pullback & Organic White Speed-Line Flood
 * ---------------------------------------------------------------------
 * NO artificial flat white screen cutoff, and NO bright glow hiding the room!
 *
 * How it flows:
 *   1. Pitch-black abyss opens behind the receding room as the room shrinks
 *      cleanly into a tiny pinpoint dot straight ahead.
 *   2. 760 radial anime speed-lines (magenta, crimson, electric violet, white)
 *      build up in density & velocity.
 *   3. As Beat 1 ramps into Beat 2 (`whiteFlood: 0 -> 1`), 540 luminous PURE-WHITE
 *      3D light-beam ribbons progressively activate, multiply, and thicken until
 *      the overlapping white beams organically flood the entire viewport in light!
 *   4. In Beat 2 (`beamClear: 0 -> 1`), the white beams stream past & thin away,
 *      organically unveiling the pure black infinite space & 3D Gargantua Black Hole!
 */
export function createHyperspaceWarp() {
  const root = new THREE.Group();
  root.name = 'HyperspaceWarpRoot';

  // =========================================================================
  // 1. PURE PITCH-BLACK ABYSS BACKDROP (No bright flare around the shrinking room!)
  // =========================================================================
  const abyssMat = new THREE.MeshBasicMaterial({
    color: 0x020308,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const abyssDome = new THREE.Mesh(new THREE.SphereGeometry(72, 24, 16), abyssMat);
  abyssDome.renderOrder = 1;
  root.add(abyssDome);

  // =========================================================================
  // 2. 760 RADIAL ANIME SPEED-LINES (Magenta / Crimson / Violet -> Shifting White!)
  // =========================================================================
  const lineCount = 760;
  const linePos = new Float32Array(lineCount * 6);
  const lineCol = new Float32Array(lineCount * 6);
  const baseLineCol = new Float32Array(lineCount * 3);
  const lineMeta = [];

  const palette = [
    new THREE.Color(0xff38a8), // Electric Magenta
    new THREE.Color(0xff2458), // Crimson Red
    new THREE.Color(0x9b4dff), // Neon Violet
    new THREE.Color(0xffffff), // Pure White
    new THREE.Color(0xffffff), // Extra White weight
  ];

  for (let i = 0; i < lineCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.75 + Math.pow(Math.random(), 1.35) * 9.8;
    const z = -56 + Math.random() * 68;
    const len = 3.5 + Math.random() * 14.0;
    const speed = 26 + Math.random() * 54;
    const threshold = Math.random() * 0.72; // Progressive spawn order!
    lineMeta.push({ angle, radius, z, len, speed, threshold });

    const color = palette[Math.floor(Math.random() * palette.length)];
    baseLineCol[i * 3] = color.r;
    baseLineCol[i * 3 + 1] = color.g;
    baseLineCol[i * 3 + 2] = color.b;
  }

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));

  const lineMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const speedLines = new THREE.LineSegments(lineGeo, lineMat);
  speedLines.frustumCulled = false;
  speedLines.renderOrder = 18;
  root.add(speedLines);

  // =========================================================================
  // 3. 540 EXPANDING PURE-WHITE LIGHT-BEAM RIBBONS (InstancedMesh)
  //    Multiply & thicken radially until the white lines naturally flood the view!
  // =========================================================================
  const beamCount = 540;
  // Unit strip oriented along Z, facing inward toward the camera axis
  const beamGeo = new THREE.PlaneGeometry(1, 1);
  beamGeo.rotateX(Math.PI / 2); // Now lies in XZ plane (width along X, length along Z)

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const beamMesh = new THREE.InstancedMesh(beamGeo, beamMat, beamCount);
  beamMesh.frustumCulled = false;
  beamMesh.renderOrder = 30;

  const beamMeta = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < beamCount; i++) {
    const angle = (i / beamCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    // Distribute from tight center tunnel out to wide peripheral rays so they cover 100% of view
    const radius = 0.25 + Math.pow(Math.random(), 1.4) * 5.2;
    const z = -32 + Math.random() * 44;
    const len = 10 + Math.random() * 24;
    const speed = 34 + Math.random() * 52;
    const spawnAt = Math.pow(Math.random(), 1.15) * 0.82; // Progressive density climb!
    beamMeta.push({ angle, radius, z, len, speed, spawnAt });
  }
  root.add(beamMesh);

  // =========================================================================
  // PER-FRAME UPDATE
  //   - warpProgress [0..1]: Beat 1 pullback & line density buildup
  //   - whiteFlood   [0..1]: White beam multiplication & thickening into full brightness
  //   - beamClear    [0..1]: White beams rush past & thin out to reveal the Black Hole
  // =========================================================================
  function update(dt, warpProgress, whiteFlood, beamClear, cameraPos) {
    const anyActive = warpProgress > 0.002 || whiteFlood > 0.002 || (beamClear > 0.002 && beamClear < 0.998);
    root.visible = anyActive;
    if (!anyActive) return;

    // 1. Pitch-black abyss backdrop (fades in smoothly as room leaves, drops out once Void takes over)
    abyssDome.position.copy(cameraPos);
    const abyssAlpha = Math.min(1, warpProgress * 2.2) * (1.0 - beamClear);
    abyssDome.visible = abyssAlpha > 0.005;
    abyssMat.opacity = abyssAlpha;

    // 2. Colored -> White Radial Anime Speed-Lines
    const showLines = warpProgress > 0.005 && beamClear < 0.95;
    speedLines.visible = showLines;
    if (showLines) {
      const speedBoost = 0.55 + warpProgress * 1.9 + whiteFlood * 1.6;
      const whiteShift = Math.min(1, whiteFlood * 1.15);
      const posAttr = lineGeo.getAttribute('position');
      const colAttr = lineGeo.getAttribute('color');
      const pArr = posAttr.array;
      const cArr = colAttr.array;

      for (let i = 0; i < lineCount; i++) {
        const m = lineMeta[i];
        const visibleFactor = warpProgress >= m.threshold ? 1.0 : 0.0;

        m.z += m.speed * speedBoost * dt;
        if (m.z > 14) {
          m.z = -56 - Math.random() * 14;
        }

        const zHead = m.z;
        const zTail = m.z - m.len * (0.55 + warpProgress * 1.15);
        const perspHead = Math.max(0.05, 1.0 + zHead / 62.0);
        const perspTail = Math.max(0.03, 1.0 + zTail / 62.0);

        const cosA = Math.cos(m.angle);
        const sinA = Math.sin(m.angle);
        const idx = i * 6;

        if (visibleFactor > 0.5) {
          pArr[idx] = cameraPos.x + cosA * m.radius * perspHead;
          pArr[idx + 1] = cameraPos.y + sinA * m.radius * perspHead;
          pArr[idx + 2] = cameraPos.z + zHead;

          pArr[idx + 3] = cameraPos.x + cosA * m.radius * perspTail;
          pArr[idx + 4] = cameraPos.y + sinA * m.radius * perspTail;
          pArr[idx + 5] = cameraPos.z + zTail;
        } else {
          // Park inactive lines safely off-screen until density ramps up
          pArr[idx] = pArr[idx + 1] = pArr[idx + 2] = 9999;
          pArr[idx + 3] = pArr[idx + 4] = pArr[idx + 5] = 9999;
        }

        // Shift magenta/violet lines progressively toward blazing pure white!
        const br = baseLineCol[i * 3];
        const bg = baseLineCol[i * 3 + 1];
        const bb = baseLineCol[i * 3 + 2];
        const r = br + (1.0 - br) * whiteShift;
        const g = bg + (1.0 - bg) * whiteShift;
        const b = bb + (1.0 - bb) * whiteShift;

        cArr[idx] = r;
        cArr[idx + 1] = g;
        cArr[idx + 2] = b;
        cArr[idx + 3] = r * 0.2;
        cArr[idx + 4] = g * 0.2;
        cArr[idx + 5] = b * 0.2;
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      lineMat.opacity = Math.min(1, warpProgress * 1.5) * (1.0 - beamClear);
    }

    // 3. Expanding Pure-White Light-Beam Ribbons (Organically flood the screen -> then clear!)
    const beamPresence = whiteFlood * (1.0 - beamClear);
    beamMesh.visible = beamPresence > 0.005;
    if (beamMesh.visible) {
      beamMat.opacity = Math.min(1.0, Math.pow(beamPresence, 0.72) * 0.96);

      const speedBoost = 1.0 + whiteFlood * 1.8 + beamClear * 2.4;
      for (let i = 0; i < beamCount; i++) {
        const m = beamMeta[i];
        m.z += m.speed * speedBoost * dt;
        if (m.z > 16) {
          m.z = -34 - Math.random() * 14;
        }

        // Progressive activation & thickening: as whiteFlood -> 1, beams widen and overlap to flood view!
        const active = Math.max(0, Math.min(1, (whiteFlood - m.spawnAt) / 0.28));
        const clearShrink = 1.0 - beamClear;
        const beamWidth = (0.015 + Math.pow(active, 1.45) * 0.95) * clearShrink;

        if (beamWidth <= 0.002) {
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          beamMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }

        // During beamClear, beams expand slightly outward radially to part like curtains around the Black Hole!
        const rad = m.radius * (1.0 - whiteFlood * 0.38 + beamClear * 1.45);
        const x = cameraPos.x + Math.cos(m.angle) * rad;
        const y = cameraPos.y + Math.sin(m.angle) * rad;
        const z = cameraPos.z + m.z;

        dummy.position.set(x, y, z);
        // Orient strip tangentially around the radial cylinder so it always faces the player cleanly!
        dummy.rotation.set(0, 0, m.angle + Math.PI / 2);
        dummy.scale.set(beamWidth, 1, m.len * (0.7 + whiteFlood * 0.8));
        dummy.updateMatrix();
        beamMesh.setMatrixAt(i, dummy.matrix);
      }
      beamMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    root,
    update,
  };
}
