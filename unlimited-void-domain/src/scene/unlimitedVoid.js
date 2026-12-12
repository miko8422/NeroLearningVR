import * as THREE from 'three';

/**
 * Satoru Gojo's "Unlimited Void" — Sakuga Snap + True Sky Brush-Writing Edition
 * -----------------------------------------------------------------------------
 * 1. SUDDEN ANIME SNAP BLACK HOLE:
 *    - Painterly iridescent Black Hole snaps open explosively (easeOutExpo) out
 *      of the sudden cut to pitch-black infinite space!
 * 2. TRUE 3D CALLIGRAPHY BRUSH WRITING IN THE SKY (ZERO UV stretching!):
 *    - Built on real 3D curved Catmull-Rom sky splines (`radius = 25m–31m` around
 *      the camera, strictly Y-axis upright).
 *    - Ink behind the moving brush stays 100% PINNED to the sky (`sampleUv = vUv` —
 *      never rubber-band stretched!).
 *    - A slanted calligraphy brush nib (`~32°` nib angle) whips rapidly along each
 *      3D spline with real sumi-e calligraphy physics:
 *        * Heavy wet press-down entry (`頓筆`)
 *        * High-speed parallel horsehair dry-brush bristle splits (`飛白`)
 *        * Sharp flicked hair-tip lift-off (`払`)
 *    - Flung real-texture ink splatters (`splash_2.png`, `splash_3.png`,
 *      `splash_brush_impact.png`) SNAP onto the sky right as the brush passes!
 *    - Subtle living wet-ink bubble shimmer inside the painted strokes.
 */
export function createUnlimitedVoid(textureLoader) {
  const root = new THREE.Group();
  root.name = 'UnlimitedVoidRoot';
  root.visible = false;

  const inkDissolveTex = textureLoader.load('/textures/ink_dissolve.png');
  inkDissolveTex.wrapS = THREE.RepeatWrapping;
  inkDissolveTex.wrapT = THREE.RepeatWrapping;
  // Disable mipmaps so polar `atan(y, x)` lookups on the Black Hole never show a wrap seam line!
  inkDissolveTex.generateMipmaps = false;
  inkDissolveTex.minFilter = THREE.LinearFilter;

  const starFlareTex = textureLoader.load('/textures/star_flare.png');
  starFlareTex.colorSpace = THREE.SRGBColorSpace;

  const splatSprayTex = textureLoader.load('/textures/splash_2.png');
  splatSprayTex.colorSpace = THREE.SRGBColorSpace;
  splatSprayTex.wrapS = THREE.ClampToEdgeWrapping;
  splatSprayTex.wrapT = THREE.ClampToEdgeWrapping;

  const splatDropTex = textureLoader.load('/textures/splash_3.png');
  splatDropTex.colorSpace = THREE.SRGBColorSpace;
  splatDropTex.wrapS = THREE.ClampToEdgeWrapping;
  splatDropTex.wrapT = THREE.ClampToEdgeWrapping;

  const splatImpactTex = textureLoader.load('/textures/splash_brush_impact.png');
  splatImpactTex.colorSpace = THREE.SRGBColorSpace;
  splatImpactTex.wrapS = THREE.ClampToEdgeWrapping;
  splatImpactTex.wrapT = THREE.ClampToEdgeWrapping;

  // =========================================================================
  // 1. PURE INFINITE PITCH-BLACK SPACE DOME
  // =========================================================================
  const spaceMat = new THREE.MeshBasicMaterial({
    color: 0x020307,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const spaceDome = new THREE.Mesh(new THREE.SphereGeometry(135, 24, 16), spaceMat);
  spaceDome.renderOrder = 0;
  root.add(spaceDome);

  // =========================================================================
  // 2. PAINTERLY ANIME IRIDESCENT BLACK HOLE (Snaps Open Suddenly!)
  // =========================================================================
  const blackHoleUniforms = {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uShockwave: { value: 0 },
    uInkDissolve: { value: inkDissolveTex },
  };

  const blackHoleMat = new THREE.ShaderMaterial({
    uniforms: blackHoleUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uReveal;
      uniform float uShockwave;
      uniform sampler2D uInkDissolve;

      varying vec2 vUv;

      void main() {
        if (uReveal <= 0.002) discard;

        // Snappy anime impact scale (slight overshoot snap -> rock-solid 1.0!)
        float scale = mix(0.68, 1.0, uReveal) + uShockwave * 0.045;
        vec2 p = vUv / scale;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float normAngle = angle / 6.2831853 + 0.5;

        // Swirling misty inner accretion eddies pulling smoothly into the pupil
        vec2 spiralUv = vec2(normAngle * 2.0 + r * 1.45 - uTime * 0.07, r * 1.85 + uTime * 0.14);
        float swirlA = texture2D(uInkDissolve, spiralUv).r;
        float swirlB = texture2D(uInkDissolve, vec2(normAngle * 3.0 - r * 1.1 + uTime * 0.04, r * 2.6 + uTime * 0.09)).r;
        float eddy = swirlA * 0.62 + swirlB * 0.38;

        // Concentric painterly brushed iridescent rings (warm gold / pearl / cyan / violet!)
        float ringCoord = r * 22.0 + (swirlA - 0.5) * 1.5;
        float fineRings = 0.5 + 0.5 * sin(ringCoord + uTime * 0.48);

        float chromaPhase = r * 9.5 + sin(angle * 2.0 - 0.5) * 1.25 + uTime * 0.18;
        vec3 warmGold    = vec3(0.95, 0.77, 0.44);
        vec3 pearlWhite  = vec3(0.97, 0.99, 1.0);
        vec3 iceCyan     = vec3(0.40, 0.76, 0.96);
        vec3 mistyViolet = vec3(0.38, 0.40, 0.72);

        vec3 iridA = mix(iceCyan, warmGold, 0.5 + 0.5 * sin(chromaPhase));
        vec3 iridB = mix(mistyViolet, pearlWhite, 0.5 + 0.5 * cos(chromaPhase * 1.3 + 0.8));
        vec3 ringColor = mix(iridA, iridB, 0.36 + 0.36 * fineRings);
        ringColor = mix(ringColor, pearlWhite, smoothstep(0.72, 0.96, fineRings * eddy * 1.4) * 0.42);

        float pupilRadius = 0.275;
        float isPupil = 1.0 - smoothstep(pupilRadius - 0.012, pupilRadius + 0.014, r);

        float innerVortexBand = smoothstep(pupilRadius - 0.01, pupilRadius + 0.05, r)
                              * (1.0 - smoothstep(0.48, 0.64, r));
        vec3 vortexColor = mix(vec3(0.02, 0.03, 0.07), vec3(0.76, 0.85, 0.97), smoothstep(0.28, 0.84, eddy));
        vortexColor = mix(vortexColor, mistyViolet, 0.30);

        float mainRingBand = smoothstep(0.44, 0.55, r) * (1.0 - smoothstep(0.72, 0.88, r));
        float outerFade = 1.0 - smoothstep(0.74, 0.99, r);

        vec3 col = vec3(0.0);
        col += vortexColor * innerVortexBand;
        col += ringColor * mainRingBand * (0.78 + 0.42 * fineRings);
        // Brief white-hot anime impact flash on the ring the instant it snaps open!
        col += vec3(1.0) * mainRingBand * uShockwave * 0.9;

        // Enforce 100% pure pitch-black pupil core!
        col = mix(col, vec3(0.0), isPupil);

        float alpha = clamp(max(isPupil, max(innerVortexBand, mainRingBand)) * outerFade, 0.0, 1.0);
        alpha = max(alpha, isPupil);
        alpha *= smoothstep(0.0, 0.15, uReveal);

        if (alpha <= 0.005) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // Colossal 45m Black Hole placed far out at z = -46m (feels distant & background-scale),
  // while sitting IN FRONT OF the far 74m–80m sky calligraphy canvas (renderOrder = 8 > 5)!
  const blackHoleMesh = new THREE.Mesh(new THREE.PlaneGeometry(45.0, 45.0), blackHoleMat);
  blackHoleMesh.position.set(0, 6.2, -46.0);
  blackHoleMesh.renderOrder = 8;
  root.add(blackHoleMesh);

  // =========================================================================
  // 3. TRUE 3D CALLIGRAPHY SKY BRUSH-WRITING SYSTEM (Zero UV Stretching!)
  // =========================================================================
  const skyInkRing = new THREE.Group();
  skyInkRing.name = 'SkyCalligraphyRing';
  root.add(skyInkRing);

  /**
   * Builds a smooth curved 3D calligraphy ribbon along spherical sky control points
   * `(yaw, yElevation, radius)` around the camera!
   * The ribbon always faces inward toward the viewer cleanly while following an
   * expressive S-curved or arched brush path across the heavens!
   */
  function createCalligraphySplineRibbon(waypoints, halfWidth, segments = 128) {
    const pts3D = waypoints.map(([yaw, y, rad]) => {
      return new THREE.Vector3(Math.sin(yaw) * rad, y, -Math.cos(yaw) * rad);
    });
    const curve = new THREE.CatmullRomCurve3(pts3D, false, 'centripetal', 0.5);

    const segU = segments;
    const segV = 10;
    const positions = [];
    const uvs = [];
    const indices = [];

    const tangent = new THREE.Vector3();
    const toCenter = new THREE.Vector3();
    const binormal = new THREE.Vector3();

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const pt = curve.getPointAt(u);
      curve.getTangentAt(u, tangent).normalize();

      // View vector pointing from the sky point toward the camera center (0, 2, 0)
      toCenter.set(-pt.x, 2.0 - pt.y, -pt.z).normalize();
      // Ribbon cross-axis perpendicular to both stroke direction & view ray!
      binormal.crossVectors(tangent, toCenter).normalize();

      // Dynamic calligraphy brush pressure width profile:
      // Bold press-down swell -> sleek fast mid-stroke -> tapered whip flick!
      const entrySwell = 1.0 + 0.28 * Math.exp(-Math.pow((u - 0.11) * 9.0, 2.0));
      const midFlex = 0.82 + 0.22 * Math.sin(u * Math.PI * 1.8);
      const tailFlick = 1.0 - 0.58 * Math.pow(Math.max(0, (u - 0.68) / 0.32), 1.6);
      const w = halfWidth * entrySwell * midFlex * tailFlick;

      for (let iv = 0; iv <= segV; iv++) {
        const v = iv / segV;
        const offset = (v - 0.5) * 2.0 * w;
        positions.push(
          pt.x + binormal.x * offset,
          pt.y + binormal.y * offset,
          pt.z + binormal.z * offset
        );
        uvs.push(u, v);
      }
    }

    const row = segV + 1;
    for (let iu = 0; iu < segU; iu++) {
      for (let iv = 0; iv < segV; iv++) {
        const a = iu * row + iv;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, c, d, a, d, b);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return { geo, curve };
  }

  /**
   * Procedural + Textured Sumi-e Calligraphy Brush-Writing Shader:
   * - Ink stays 100% FIXED on the sky where written (NO UV stretching!)
   * - Advancing slanted calligraphy nib (`uWrite: 0 -> 1`) writes crisp parallel
   *   horsehair bristles (`飛白` flying-white dry-brush streaks), wet ink load,
   *   feathered entry blotch, razor-sharp flicked hair tips, and subtle living bubbles!
   */
  function createBrushStrokeMaterial(phase, tintHex = 0xf7fbff) {
    const uniforms = {
      uTime: { value: 0 },
      uWrite: { value: 0 }, // 0 -> 1 position of the writing brush nib!
      uNoiseTex: { value: inkDissolveTex },
      uTint: { value: new THREE.Color(tintHex) },
      uPhase: { value: phase },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uWrite;
        uniform sampler2D uNoiseTex;
        uniform vec3 uTint;
        uniform float uPhase;

        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        // High-frequency parallel horsehair brush bristles along vUv.x!
        float bristleFibers(vec2 uv) {
          float warp = (texture2D(uNoiseTex, vec2(uv.x * 0.9, uv.y * 1.4)).r - 0.5) * 0.045;
          float y = uv.y + warp;

          // Layer 3 frequencies of parallel brush hairs
          float f1 = 0.5 + 0.5 * sin(y * 95.0 + uPhase * 3.1);
          float f2 = 0.5 + 0.5 * sin(y * 210.0 - uPhase * 1.7 + uv.x * 4.0);
          float f3 = 0.5 + 0.5 * sin(y * 380.0 + uPhase * 5.3);
          return f1 * 0.50 + f2 * 0.32 + f3 * 0.18;
        }

        // Subtle living wet-ink bubble pockets after the ink settles
        float bubbleLayer(vec2 uv, float scale, float t) {
          vec2 gv = fract(uv * scale) - 0.5;
          vec2 id = floor(uv * scale);
          float n = hash21(id);
          if (n < 0.68) return 0.0;
          float life = fract(t * (0.20 + 0.16 * n) + n * 6.28);
          float curR = (0.12 + 0.20 * fract(n * 19.1)) * sin(life * 3.14159);
          vec2 center = (vec2(fract(n * 31.7), fract(n * 73.1)) - 0.5) * 0.42;
          float d = length(gv - center);
          float ring = exp(-pow((d - curR) * 30.0, 2.0)) * smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.75, 1.0, life));
          return clamp(ring, 0.0, 1.0);
        }

        void main() {
          if (uWrite <= 0.001) discard;

          float u = vUv.x;
          float v = vUv.y;

          // 1. MOVING SLANTED CALLIGRAPHY BRUSH NIB (~32° nib slant + bristle hair tips!)
          float fibers = bristleFibers(vUv);
          float nMed = texture2D(uNoiseTex, vec2(u * 3.2, v * 2.4 + uPhase)).r;
          float nFine = texture2D(uNoiseTex, vec2(u * 7.5, v * 4.5 - uPhase)).r;

          // Slanted brush head: individual hairs poke ahead slightly based on fiber height!
          float nibSlant = (v - 0.5) * 0.055 + (fibers - 0.5) * 0.045 + (nFine - 0.5) * 0.03;
          float writeHead = mix(-0.04, 1.08, uWrite);
          float writtenMask = 1.0 - smoothstep(writeHead - 0.018, writeHead + 0.012, u - nibSlant);
          if (writtenMask <= 0.004) discard;

          // 2. CALLIGRAPHY STROKE SILHOUETTE (Entry Press -> Split Dry-Brush -> Flicked Hair Tail!)
          float centerDist = abs(v - 0.5) * 2.0; // 0 at spine -> 1 at ribbon border
          // Pointed, irregular wet-hair calligraphy press-down start at u = 0 (頓筆 — zero blunt cap!)
          float entryTaper = centerDist * centerDist * 0.13 + (1.0 - fibers) * 0.05 + (nMed - 0.5) * 0.06;
          float entryRound = smoothstep(0.005, 0.10, u - entryTaper);
          float edgeRagged = (nMed - 0.5) * 0.34 + (fibers - 0.5) * 0.24;
          float bodyMask = 1.0 - smoothstep(0.56, 0.88, centerDist + edgeRagged);

          // Authentic Sumi-e "Flying White" (飛白): fast mid-stroke & tail split into distinct parallel hair streaks!
          float speedDryness = smoothstep(0.18, 0.62, u);
          float tailSplit = smoothstep(0.68, 0.98, u);
          float dryThreshold = 0.24 * speedDryness + 0.38 * tailSplit + centerDist * 0.22;
          float hairStreakMask = smoothstep(dryThreshold - 0.08, dryThreshold + 0.10, fibers * 0.72 + nFine * 0.28);

          // Tapered flick lift-off at u -> 1 (払)
          float tailEnd = 1.0 - smoothstep(0.84 + fibers * 0.14, 0.995, u);

          float alpha = entryRound * bodyMask * hairStreakMask * tailEnd * writtenMask;
          if (alpha <= 0.01) discard;

          // Subtle internal wet-ink shading + crisp bright leading brush-head pressure glint
          float nibGlow = smoothstep(writeHead - 0.07, writeHead - 0.005, u - nibSlant)
                        * (1.0 - smoothstep(0.96, 1.0, uWrite));
          vec3 col = uTint * (0.90 + 0.14 * fibers);
          col += vec3(0.75, 0.95, 1.0) * nibGlow * 0.65;

          // Subtle living wet-ink bubble shimmer after written
          float b = bubbleLayer(vec2(u * 2.2, v) + vec2(uTime * 0.006, 0.0), 8.0, uTime + uPhase);
          alpha *= (1.0 - b * 0.32);
          col += vec3(0.60, 0.88, 1.0) * b * 0.35;

          gl_FragColor = vec4(col, clamp(alpha * 0.96, 0.0, 1.0));
        }
      `,
    });

    return { mat, uniforms };
  }

  // 6 Monumental S-Curved & Arched Calligraphy Brush Strokes on the FAR Sky Canvas (radius 74m–80m),
  // strictly BEHIND the distant z = -46m Black Hole!
  const strokeDefs = [
    // Stroke 1 (HERO): Sweeps dramatically from lower-left BEHIND the Black Hole all the way up-right across the heavens!
    {
      startAt: 0.00,
      duration: 0.26,
      halfWidth: 10.5,
      waypoints: [
        [-0.78, -5.0, 74],
        [-0.25, 6.2, 74],
        [0.32, 20.5, 74],
        [0.98, 35.5, 76],
      ],
      splats: [
        { u: 0.06, tex: splatDropTex, size: 23.5, dy: -1.6 },
        { u: 0.55, tex: splatSprayTex, size: 30.5, dy: 3.2 },
        { u: 0.90, tex: splatImpactTex, size: 36.0, dy: 1.4 },
      ],
    },
    // Stroke 2 (HERO COUNTER-SLASH): Whips fiercely across the upper-left sky downward-left!
    {
      startAt: 0.18,
      duration: 0.25,
      halfWidth: 9.5,
      waypoints: [
        [-0.45, 36.5, 75],
        [-0.95, 25.5, 75],
        [-1.48, 15.0, 75],
        [-2.05, 6.2, 78],
      ],
      splats: [
        { u: 0.08, tex: splatDropTex, size: 22.0, dy: 1.1 },
        { u: 0.72, tex: splatSprayTex, size: 29.0, dy: -2.2 },
      ],
    },
    // Stroke 3 (HIGH SKY ARCH): Bold calligraphy arch sweeping across the high upper sky!
    {
      startAt: 0.34,
      duration: 0.26,
      halfWidth: 9.8,
      waypoints: [
        [0.45, 45.5, 80],
        [-0.12, 50.0, 80],
        [-0.72, 46.5, 80],
        [-1.28, 38.0, 80],
      ],
      splats: [
        { u: 0.12, tex: splatDropTex, size: 21.5, dy: 1.4 },
        { u: 0.85, tex: splatSprayTex, size: 27.5, dy: -1.4 },
      ],
    },
    // Stroke 4 (RIGHT HORIZON WHIP): Sweeps cleanly across the right horizon sky!
    {
      startAt: 0.48,
      duration: 0.25,
      halfWidth: 9.2,
      waypoints: [
        [0.85, 6.2, 74],
        [1.38, 13.5, 75],
        [1.92, 22.8, 75],
        [2.45, 29.5, 78],
      ],
      splats: [
        { u: 0.10, tex: splatDropTex, size: 22.8, dy: -1.1 },
        { u: 0.82, tex: splatImpactTex, size: 33.5, dy: 1.6 },
      ],
    },
    // Stroke 5 (BACK SKY SLASH): Giant diagonal stroke across the rear sky (360° VR reward!)
    {
      startAt: 0.60,
      duration: 0.25,
      halfWidth: 10.5,
      waypoints: [
        [2.25, 5.5, 78],
        [2.78, 17.8, 78],
        [-2.95, 30.0, 78],
        [-2.42, 39.5, 80],
      ],
      splats: [
        { u: 0.08, tex: splatDropTex, size: 23.5, dy: 0.0 },
        { u: 0.78, tex: splatSprayTex, size: 32.0, dy: 2.2 },
      ],
    },
    // Stroke 6 (LEFT-REAR SWEEP): Completes the 360° calligraphy ring!
    {
      startAt: 0.72,
      duration: 0.24,
      halfWidth: 8.9,
      waypoints: [
        [-1.75, 29.0, 75],
        [-2.25, 20.0, 75],
        [-2.75, 10.0, 78],
        [3.05, 4.0, 78],
      ],
      splats: [
        { u: 0.15, tex: splatSprayTex, size: 27.0, dy: 1.1 },
      ],
    },
  ];

  // Snappy anime whip curve: 85% of the brush stroke whips across in the first third of its duration,
  // then decelerates crisply into the dry-brush flick tail!
  function animeWhipCurve(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return 1.0 - Math.pow(2.0, -9.5 * t);
  }

  const calligraphyStrokes = [];
  const impactSplats = [];

  strokeDefs.forEach((def, idx) => {
    const { geo, curve } = createCalligraphySplineRibbon(def.waypoints, def.halfWidth, 128);
    const { mat, uniforms } = createBrushStrokeMaterial(idx * 1.37);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    skyInkRing.add(mesh);

    calligraphyStrokes.push({
      mesh,
      uniforms,
      startAt: def.startAt,
      duration: def.duration,
    });

    // Place crisp NON-STRETCHING real-texture splatter bursts right along the brush path!
    // Each splatter SNAPS onto the sky instantaneously right when `uWrite` passes `sp.u`!
    def.splats.forEach((sp, sIdx) => {
      const pt = curve.getPointAt(sp.u);
      const tan = curve.getTangentAt(sp.u);
      const splatUniforms = {
        uSnap: { value: 0 },
        uTex: { value: sp.tex },
      };
      const splatMat = new THREE.ShaderMaterial({
        uniforms: splatUniforms,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uSnap;
          uniform sampler2D uTex;
          varying vec2 vUv;
          void main() {
            if (uSnap <= 0.002) discard;
            // Fixed centered scale snap (0.78 -> 1.0 in 50ms) — ZERO horizontal rubber stretching!
            vec2 centered = (vUv - 0.5) / mix(0.78, 1.0, uSnap) + 0.5;
            if (centered.x < 0.0 || centered.x > 1.0 || centered.y < 0.0 || centered.y > 1.0) discard;
            vec4 tex = texture2D(uTex, centered);
            if (tex.a <= 0.01) discard;
            // Brief bright flash on impact frame!
            float flash = (1.0 - uSnap) * 0.7;
            vec3 col = tex.rgb * (0.95 + flash);
            gl_FragColor = vec4(col, tex.a * smoothstep(0.0, 0.25, uSnap) * 0.92);
          }
        `,
      });

      const aspect = sp.tex === splatImpactTex ? 1.75 : sp.tex === splatSprayTex ? 1.35 : 1.0;
      const splatMesh = new THREE.Mesh(new THREE.PlaneGeometry(sp.size * aspect, sp.size), splatMat);
      splatMesh.position.set(pt.x, pt.y + sp.dy, pt.z);
      // Face cleanly inward toward the camera while aligning roll subtly with brush trajectory!
      splatMesh.lookAt(0, pt.y + sp.dy, 0);
      splatMesh.rotateZ(Math.atan2(tan.y, Math.hypot(tan.x, tan.z)) * 0.6 + (sIdx % 2 === 0 ? 0.12 : -0.12));
      splatMesh.renderOrder = 5;
      splatMesh.frustumCulled = false;
      skyInkRing.add(splatMesh);

      impactSplats.push({
        mesh: splatMesh,
        uniforms: splatUniforms,
        strokeIdx: idx,
        triggerU: sp.u,
      });
    });
  });

  // =========================================================================
  // 4. FLOATING 3D LIQUID INK PARTICLES INSIDE THE DOMAIN (Zero-Gravity Drift!)
  //    520 organic wet sumi-e ink droplets & mist flecks suspended at 2.5m–21m
  //    all around the player for rich 3D stereoscopic depth & living atmosphere!
  // =========================================================================
  const inkParticleCount = 520;
  const inkPartPos = new Float32Array(inkParticleCount * 3);
  const inkPartSeed = new Float32Array(inkParticleCount * 3); // x: sizeScale, y: phase, z: tintMix
  const inkPartMeta = [];

  for (let i = 0; i < inkParticleCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    // Keep a comfortable 2.5m clear bubble around the player's head, extending out to 21m
    const radius = 2.5 + Math.pow(Math.random(), 1.15) * 18.5;
    const y = -0.6 + Math.random() * 12.5;

    inkPartPos[i * 3] = Math.cos(angle) * radius;
    inkPartPos[i * 3 + 1] = y;
    inkPartPos[i * 3 + 2] = Math.sin(angle) * radius;

    // Mix of fine ink mist flecks and larger suspended liquid ink drops
    const isLargeDrop = Math.random() < 0.22;
    const sizeScale = isLargeDrop ? (0.55 + Math.random() * 0.75) : (0.16 + Math.random() * 0.34);
    const phase = Math.random() * Math.PI * 2;
    const tintMix = Math.random();

    inkPartSeed[i * 3] = sizeScale;
    inkPartSeed[i * 3 + 1] = phase;
    inkPartSeed[i * 3 + 2] = tintMix;

    inkPartMeta.push({
      angle,
      radius,
      y,
      riseSpeed: 0.14 + Math.random() * 0.38,
      orbitSpeed: (0.02 + Math.random() * 0.055) * (Math.random() < 0.5 ? 1 : -1),
      swayAmp: 0.15 + Math.random() * 0.35,
      swaySpeed: 0.5 + Math.random() * 1.1,
      phase,
    });
  }

  const inkPartGeo = new THREE.BufferGeometry();
  inkPartGeo.setAttribute('position', new THREE.BufferAttribute(inkPartPos, 3));
  inkPartGeo.setAttribute('aSeed', new THREE.BufferAttribute(inkPartSeed, 3));

  const inkPartUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  };

  const inkPartMat = new THREE.ShaderMaterial({
    uniforms: inkPartUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;

      varying float vPhase;
      varying float vTint;

      void main() {
        vPhase = aSeed.y;
        vTint = aSeed.z;

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        // Perspective-attenuated 3D droplet size
        float pulse = 0.90 + 0.10 * sin(uTime * 2.1 + aSeed.y);
        gl_PointSize = clamp((aSeed.x * 165.0 * pulse * uPixelRatio) / max(1.0, -mvPosition.z), 2.0, 56.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;

      varying float vPhase;
      varying float vTint;

      void main() {
        if (uOpacity <= 0.004) discard;

        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);

        // Organic wobbling liquid-ink droplet silhouette (not a rigid circle or square!)
        float wobble = 0.09 * sin(ang * 3.0 + uTime * 1.9 + vPhase)
                     + 0.06 * cos(ang * 5.0 - uTime * 1.4 + vPhase * 1.7);
        float dropMask = 1.0 - smoothstep(0.54 + wobble, 0.78 + wobble, r);
        if (dropMask <= 0.01) discard;

        // Subtle liquid surface-tension rim sheen (pearl-white & pale ice-cyan ink drops)
        float rim = smoothstep(0.25, 0.65, r);
        vec3 pearlInk = vec3(0.95, 0.98, 1.0);
        vec3 iceInk   = vec3(0.70, 0.88, 1.0);
        vec3 baseCol  = mix(pearlInk, iceInk, vTint * 0.65);
        vec3 col = baseCol * (0.86 + 0.22 * rim);

        gl_FragColor = vec4(col, dropMask * uOpacity * 0.88);
      }
    `,
  });

  const floatingInkParticles = new THREE.Points(inkPartGeo, inkPartMat);
  floatingInkParticles.frustumCulled = false;
  floatingInkParticles.renderOrder = 10;
  root.add(floatingInkParticles);

  // =========================================================================
  // 5. DISTANT DEEP-SPACE STARS
  // =========================================================================
  const starCount = 1400;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const cWhite = new THREE.Color(0xffffff);
  const cIce = new THREE.Color(0x9be2ff);

  for (let i = 0; i < starCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);
    const r = 86.0 + Math.random() * 40.0;

    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = 1.5 + r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = Math.random() < 0.75 ? cWhite : cIce;
    starCol[i * 3] = c.r;
    starCol[i * 3 + 1] = c.g;
    starCol[i * 3 + 2] = c.b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({
    map: starFlareTex,
    size: 0.52,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const starField = new THREE.Points(starGeo, starMat);
  starField.renderOrder = 2;
  root.add(starField);

  // =========================================================================
  // 5. RIPPLING COSMIC WAVE FLOOR
  // =========================================================================
  const floorMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vWorldXZ;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldXZ = wp.xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vWorldXZ;

      void main() {
        float dist = length(vWorldXZ);
        float ripple = sin(dist * 2.4 - uTime * 1.8) * 0.5 + 0.5;
        float rings = smoothstep(0.88, 0.99, ripple) * exp(-dist * 0.14);
        float alpha = rings * 0.36 * uOpacity;
        vec3 col = mix(vec3(0.55, 0.84, 1.0), vec3(1.0), rings);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const voidFloor = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), floorMat);
  voidFloor.rotation.x = -Math.PI / 2;
  voidFloor.position.y = 0.01;
  voidFloor.renderOrder = 3;
  root.add(voidFloor);

  // =========================================================================
  // PER-FRAME UPDATE
  // =========================================================================
  const strokeWriteValues = new Float32Array(calligraphyStrokes.length);

  function update(time, visible, blackHoleReveal, blackHoleShock, inkSplashProgress, camera) {
    root.visible = visible;
    if (!visible) return;

    spaceDome.position.copy(camera.position);

    // 1. Sudden Anime Snap Black Hole
    blackHoleMesh.visible = blackHoleReveal > 0.002;
    if (blackHoleMesh.visible) {
      blackHoleUniforms.uTime.value = time;
      blackHoleUniforms.uReveal.value = blackHoleReveal;
      blackHoleUniforms.uShockwave.value = blackHoleShock;
      blackHoleMesh.lookAt(camera.position);
    }

    // 2. Keep 360° Calligraphy Sky Ring centered around camera & Y-axis anchored upright!
    //    Stays rock-steady while actively writing so the brush strokes feel razor-sharp,
    //    then drifts very gently once settled!
    skyInkRing.position.set(camera.position.x, 0, camera.position.z);
    const driftTime = Math.max(0, inkSplashProgress >= 1 ? time : 0);
    if (inkSplashProgress >= 1) {
      skyInkRing.rotation.y += 0.00025;
    } else if (inkSplashProgress <= 0.001) {
      skyInkRing.rotation.set(0, 0, 0);
    }

    // Update each staggered rapid-fire calligraphy brush slash!
    for (let i = 0; i < calligraphyStrokes.length; i++) {
      const s = calligraphyStrokes[i];
      const rawT = (inkSplashProgress - s.startAt) / s.duration;
      const clampedT = Math.max(0, Math.min(1, rawT));
      const writePos = animeWhipCurve(clampedT);
      strokeWriteValues[i] = writePos;

      s.mesh.visible = writePos > 0.002;
      if (s.mesh.visible) {
        s.uniforms.uTime.value = time + driftTime * 0.0;
        s.uniforms.uWrite.value = writePos;
      }
    }

    // Snap flung real-texture splatters onto the sky the instant the moving brush passes `triggerU`!
    for (const sp of impactSplats) {
      const w = strokeWriteValues[sp.strokeIdx];
      // Snaps from 0 -> 1 over just 0.12 of brush travel!
      const snap = Math.max(0, Math.min(1, (w - sp.triggerU) / 0.12));
      const snappedCurve = snap > 0 ? 1.0 - Math.pow(2.0, -12.0 * snap) : 0;
      sp.mesh.visible = snappedCurve > 0.002;
      if (sp.mesh.visible) {
        sp.uniforms.uSnap.value = snappedCurve;
      }
    }

    // 3. Animate Floating 3D Liquid Ink Particles Inside the Domain
    const inkAppear = Math.min(1, inkSplashProgress * 1.35);
    floatingInkParticles.visible = inkAppear > 0.004;
    if (floatingInkParticles.visible) {
      inkPartUniforms.uTime.value = time;
      inkPartUniforms.uOpacity.value = inkAppear;

      const posAttr = inkPartGeo.getAttribute('position');
      const arr = posAttr.array;
      for (let i = 0; i < inkParticleCount; i++) {
        const m = inkPartMeta[i];
        const curY = ((m.y + time * m.riseSpeed + 1.0) % 13.5) - 1.0;
        const curA = m.angle + time * m.orbitSpeed;
        const swayR = m.radius + Math.sin(time * m.swaySpeed + m.phase) * m.swayAmp;

        arr[i * 3] = camera.position.x + Math.cos(curA) * swayR;
        arr[i * 3 + 1] = curY;
        arr[i * 3 + 2] = camera.position.z + Math.sin(curA) * swayR;
      }
      posAttr.needsUpdate = true;
    }

    // 4. Stars & Cosmic Wave Floor
    starField.rotation.y = time * 0.006;
    starMat.opacity = 0.86 * blackHoleReveal;

    floorMat.uniforms.uTime.value = time;
    floorMat.uniforms.uOpacity.value = 0.5 * blackHoleReveal + 0.5 * Math.min(1, inkSplashProgress * 2.0);
  }

  return {
    root,
    update,
  };
}
