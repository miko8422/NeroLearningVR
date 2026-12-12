import * as THREE from 'three';

/**
 * PICO OS 6 WebXR Real-Room Spatial Plane/Mesh Scanner (`arRoomScanner.js`)
 * -------------------------------------------------------------------------
 * In WebXR `immersive-ar` (Passthrough) on PICO Space Pro:
 * - PICO OS 6 displays your actual physical room live via color passthrough cameras
 *   wherever our WebGL canvas is transparent (`alpha = 0`).
 * - Privacy sandboxing (on PICO OS 6, Vision Pro, and Quest) blocks websites from
 *   reading raw RGB camera video pixels, BUT exposes your room's real 3D geometry
 *   via WebXR `plane-detection` (`frame.detectedPlanes`) and `mesh-detection`!
 *
 * What this module does:
 * - Passively reads your real room's detected walls, desk, floor, and ceiling polygons
 *   from PICO Space Pro (or builds a subtle spatial room cage fallback if room scan
 *   data isn't populated yet).
 * - The instant you cast Domain Expansion in AR, it ignites your ACTUAL room's 3D
 *   surface outlines as glowing cyan/white reality-fracture wireframes and RIPS them
 *   away into the shrinking pinpoint dot ahead of you during Beat 1!
 */
export function createARRoomScanner() {
  const group = new THREE.Group();
  group.name = 'ARRealRoomPullbackGroup';
  group.visible = false;

  const lineMat = new THREE.LineBasicMaterial({
    color: 0x9be8ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const fillMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  let planeRecords = new Map();
  let detectedCount = 0;

  // Clean holographic spatial fallback cage (used only if PICO OS hasn't returned room planes yet)
  const fallbackGroup = new THREE.Group();
  const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(5.2, 2.9, 5.2));
  const fallbackLines = new THREE.LineSegments(boxEdges, lineMat);
  fallbackLines.position.y = 1.45;
  fallbackGroup.add(fallbackLines);

  const gridHelper = new THREE.GridHelper(5.2, 10, 0x7be3ff, 0x38bdf8);
  gridHelper.material = lineMat;
  fallbackGroup.add(gridHelper);
  group.add(fallbackGroup);

  function clearCapturedPlanes() {
    for (const rec of planeRecords.values()) {
      group.remove(rec.line);
      group.remove(rec.mesh);
      rec.line.geometry.dispose();
      rec.mesh.geometry.dispose();
    }
    planeRecords.clear();
    detectedCount = 0;
  }

  function syncDetectedPlanes(frame, referenceSpace) {
    if (!frame || !referenceSpace || !frame.detectedPlanes) return;

    const detected = frame.detectedPlanes;
    detectedCount = detected.size;

    // Remove planes no longer tracked
    for (const [plane, rec] of planeRecords.entries()) {
      if (!detected.has(plane)) {
        group.remove(rec.line);
        group.remove(rec.mesh);
        rec.line.geometry.dispose();
        rec.mesh.geometry.dispose();
        planeRecords.delete(plane);
      }
    }

    for (const plane of detected) {
      const pose = frame.getPose(plane.planeSpace, referenceSpace);
      if (!pose) continue;

      let rec = planeRecords.get(plane);
      if (!rec || rec.lastChangedTime !== plane.lastChangedTime) {
        if (rec) {
          group.remove(rec.line);
          group.remove(rec.mesh);
          rec.line.geometry.dispose();
          rec.mesh.geometry.dispose();
        }

        const poly = plane.polygon;
        if (!poly || poly.length < 3) continue;

        // Build 3D polygon outline + faint translucent surface in plane's local XZ space
        const loopPts = [];
        const shape2D = new THREE.Shape();
        poly.forEach((pt, idx) => {
          loopPts.push(new THREE.Vector3(pt.x, 0, pt.z));
          if (idx === 0) shape2D.moveTo(pt.x, pt.z);
          else shape2D.lineTo(pt.x, pt.z);
        });
        loopPts.push(loopPts[0].clone());

        const lineGeo = new THREE.BufferGeometry().setFromPoints(loopPts);
        const line = new THREE.Line(lineGeo, lineMat);

        const shapeGeo = new THREE.ShapeGeometry(shape2D);
        shapeGeo.rotateX(Math.PI / 2);
        const mesh = new THREE.Mesh(shapeGeo, fillMat);

        group.add(line, mesh);
        rec = { line, mesh, lastChangedTime: plane.lastChangedTime };
        planeRecords.set(plane, rec);
      }

      const m = new THREE.Matrix4().fromArray(pose.transform.matrix);
      rec.line.matrixAutoUpdate = false;
      rec.mesh.matrixAutoUpdate = false;
      rec.line.matrix.copy(m);
      rec.mesh.matrix.copy(m);
    }
  }

  function update(isPassthroughAR, isWarping, pullbackT, frame, referenceSpace, cameraPos) {
    if (!isPassthroughAR) {
      group.visible = false;
      return;
    }

    // Keep syncing room planes calmly while standing in REALITY passthrough
    if (!isWarping) {
      syncDetectedPlanes(frame, referenceSpace);
      group.visible = false;
      group.position.set(0, 0, 0);
      group.scale.set(1, 1, 1);
      return;
    }

    // During Beat 1 WARP_PULLBACK in AR: rip your actual scanned room outlines into the shrinking dot!
    if (pullbackT >= 0.99) {
      group.visible = false;
      return;
    }

    group.visible = true;
    fallbackGroup.visible = planeRecords.size === 0;
    if (fallbackGroup.visible) {
      fallbackGroup.position.set(cameraPos.x, 0, cameraPos.z);
    }

    const easeDist = Math.pow(pullbackT, 2.2);
    const scale = Math.max(0.005, Math.pow(1.0 - pullbackT, 2.6));
    group.position.set(0, cameraPos.y * (1.0 - scale), -64.0 * easeDist);
    group.scale.setScalar(scale);

    // Flash bright as reality fractures, then fade cleanly into the pinpoint dot
    const fade = Math.sin(Math.min(1, pullbackT * 1.15) * Math.PI);
    lineMat.opacity = 0.85 * fade;
    fillMat.opacity = 0.14 * fade;
  }

  return {
    group,
    update,
    clearCapturedPlanes,
    getDetectedCount: () => detectedCount,
  };
}
