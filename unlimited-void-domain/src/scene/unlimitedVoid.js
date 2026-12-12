import * as THREE from 'three';

/**
 * Satoru Gojo's "Unlimited Void" v2 — Colossal Morphing Ink Ocean + Planet-Scale Black Hole
 * -----------------------------------------------------------------------------------------
 * 1. PURE SEAMLESS INFINITE BLACK SPACE:
 *    - Look straight up (+90°) or straight down (-90°) in VR: 100% pure pitch-black
 *      infinite abyss + crisp multi-depth stars — ZERO pole pinch or skybox seam!
 * 2. PLANET-SCALE PAINTERLY BLACK HOLE (`60m` diameter at `z = -44m`, `renderOrder = 8`):
 *    - Colossal ~70° field-of-view planetary presence in stereoscopic VR while sitting
 *      comfortably far back at optical distance and strictly IN FRONT of all sky ink!
 * 3. TITANIC SHAPE-SHIFTING "COSMIC INK OCEAN" MEGASTRUCTURES (`radius = 88m–106m`):
 *    - Uses your real brush splash textures (`splash_brush_impact.png`, `splash_flung.png`)
 *      scaled to colossal 70m–95m sky curtains filling 180°+ of your peripheral vision!
 *    - Driven by a real-time **2D Curl-Noise Flow-Field UV Advection + Morphing Ink-Bleed
 *      Erosion Shader** so the giant brush ink actively churns, billows, changes shape,
 *      stretches liquid tendrils, detaches ink islands, and reforms continuously!
 * 4. SUPERSIZED 3D CALLIGRAPHY BRUSH SLASHES (`32m–36m` wide, `radius = 72m–78m`):
 *    - Rapid-fire sakuga brush whips across the sky whose bristles continue to writhe & flow!
 * 5. 520 ZERO-GRAVITY LIQUID INK PARTICLES + RIPPLING COSMIC WAVE FLOOR
 */
export function createUnlimitedVoid(textureLoader) {
  const root = new THREE.Group();
  root.name = 'UnlimitedVoidRoot';
  root.visible = false;

  const inkDissolveTex = textureLoader.load('/textures/ink_dissolve.png');
  inkDissolveTex.wrapS = THREE.RepeatWrapping;
  inkDissolveTex.wrapT = THREE.RepeatWrapping;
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

  const splatFlungTex = textureLoader.load('/textures/splash_flung.png');
  splatFlungTex.colorSpace = THREE.SRGBColorSpace;
  splatFlungTex.wrapS = THREE.ClampToEdgeWrapping;
  splatFlungTex.wrapT = THREE.ClampToEdgeWrapping;

  // =========================================================================
  // 1. SEAMLESS INFINITE SPACE DOME WITH ZENITH GALAXY & NADIR ABYSS!
  //    Uses Stereographic 3D Cap Projection `d.xz / (1.0 + abs(d.y))` instead of
  //    equirectangular UVs — mathematically 100% SEAMLESS at top & bottom poles!
  //    - Overhead Ceiling (Zenith): Slowly rotating spiral galaxy + soft zero-brush
  //      liquid-ink mist clouds + astral starlight!
  //    - Deep Underfoot (Nadir): Sunken mirrored galaxy abyss beneath the wave floor!
  // =========================================================================
  const spaceUniforms = {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uNoiseTex: { value: inkDissolveTex },
  };

  const spaceMat = new THREE.ShaderMaterial({
    uniforms: spaceUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uReveal;
      uniform sampler2D uNoiseTex;
      varying vec3 vDir;

      mat2 rot2(float a) {
        float c = cos(a), s = sin(a);
        return mat2(c, -s, s, c);
      }

      // Seamless spiral galaxy + soft swirling cosmic ink-mist (NO brush strokes, ZERO pole seam!)
      vec3 renderPolarGalaxy(vec2 capPos, float t, float intensityScale) {
        float r = length(capPos);
        float ang = atan(capPos.y, capPos.x);

        // Logarithmic 2-arm spiral galaxy twist
        float spiralAngle = ang * 2.0 - log(r + 0.065) * 3.8 + t * 0.08;
        float spiralArms = 0.5 + 0.5 * cos(spiralAngle);

        // Sample seamless turbulent cosmic dust & liquid ink-mist in stereographic 2D plane (no atan seam!)
        vec2 p1 = rot2(t * 0.025) * (capPos * 1.45) + 0.5;
        vec2 p2 = rot2(-t * 0.038) * (capPos * 2.90) + 0.5;
        float dust1 = texture2D(uNoiseTex, p1).r;
        float dust2 = texture2D(uNoiseTex, p2).r;
        float nebula = dust1 * 0.62 + dust2 * 0.38;

        // Soft zero-brush ink-mist pockets carving dark sumi-e channels through the galaxy arms!
        float inkCarve = smoothstep(0.32, 0.78, nebula);

        // Galactic core glow + sweeping spiral arms tapering off smoothly before the horizon
        float coreGlow = exp(-r * 5.2) * 0.85;
        float armMask = pow(spiralArms, 1.8) * exp(-r * 2.15) * smoothstep(0.03, 0.22, r);
        float outerMist = exp(-r * 1.55) * smoothstep(0.45, 0.88, nebula) * 0.45;

        vec3 pearlCore  = vec3(0.95, 0.98, 1.0);
        vec3 iceCyan    = vec3(0.36, 0.76, 1.0);
        vec3 deepViolet = vec3(0.22, 0.24, 0.58);

        vec3 col = vec3(0.0);
        col += deepViolet * (armMask * 0.85 + outerMist) * (0.5 + 0.8 * dust1);
        col += iceCyan * (armMask * inkCarve * 0.95 + outerMist * 0.55);
        col += pearlCore * (coreGlow * (0.65 + 0.35 * dust2) + pow(armMask * inkCarve, 1.7) * 0.95);

        return col * intensityScale;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 baseAbyss = vec3(0.008, 0.012, 0.026);
        vec3 col = baseAbyss;

        // Seamless Stereographic projection onto top ceiling (+Y) and bottom abyss (-Y):
        // At exact zenith d=(0,1,0), cap=(0,0) with smooth C-infinity derivatives — ZERO pole seam!
        if (d.y > 0.08) {
          vec2 zenithCap = d.xz / (1.0 + d.y);
          float zenithMask = smoothstep(0.08, 0.48, d.y);
          col += renderPolarGalaxy(zenithCap * 1.25, uTime, 0.88 * zenithMask * uReveal);
        }

        if (d.y < -0.08) {
          vec2 nadirCap = d.xz / (1.0 - d.y);
          float nadirMask = smoothstep(0.08, 0.52, -d.y);
          col += renderPolarGalaxy(nadirCap * 1.45, -uTime * 0.8, 0.62 * nadirMask * uReveal);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const spaceDome = new THREE.Mesh(new THREE.SphereGeometry(185, 48, 32), spaceMat);
  spaceDome.renderOrder = 0;
  root.add(spaceDome);

  // =========================================================================
  // 2. PLANET-SCALE PAINTERLY ANIME BLACK HOLE (60m diameter at z = -44m!)
  //    Strictly IN FRONT of all sky ink (`renderOrder = 8`)!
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

        float scale = mix(0.66, 1.0, uReveal) + uShockwave * 0.05;
        vec2 p = vUv / scale;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float normAngle = angle / 6.2831853 + 0.5;

        // Swirling misty inner accretion eddies pulling smoothly into the colossal pupil
        vec2 spiralUv = vec2(normAngle * 2.0 + r * 1.48 - uTime * 0.075, r * 1.85 + uTime * 0.15);
        float swirlA = texture2D(uInkDissolve, spiralUv).r;
        float swirlB = texture2D(uInkDissolve, vec2(normAngle * 3.0 - r * 1.1 + uTime * 0.045, r * 2.6 + uTime * 0.095)).r;
        float eddy = swirlA * 0.62 + swirlB * 0.38;

        // Concentric painterly brushed iridescent rings (warm gold / pearl / cyan / violet!)
        float ringCoord = r * 24.0 + (swirlA - 0.5) * 1.55;
        float fineRings = 0.5 + 0.5 * sin(ringCoord + uTime * 0.50);

        float chromaPhase = r * 9.5 + sin(angle * 2.0 - 0.5) * 1.25 + uTime * 0.18;
        vec3 warmGold    = vec3(0.95, 0.77, 0.44);
        vec3 pearlWhite  = vec3(0.97, 0.99, 1.0);
        vec3 iceCyan     = vec3(0.40, 0.76, 0.96);
        vec3 mistyViolet = vec3(0.38, 0.40, 0.72);

        vec3 iridA = mix(iceCyan, warmGold, 0.5 + 0.5 * sin(chromaPhase));
        vec3 iridB = mix(mistyViolet, pearlWhite, 0.5 + 0.5 * cos(chromaPhase * 1.3 + 0.8));
        vec3 ringColor = mix(iridA, iridB, 0.36 + 0.36 * fineRings);
        ringColor = mix(ringColor, pearlWhite, smoothstep(0.72, 0.96, fineRings * eddy * 1.4) * 0.44);

        float pupilRadius = 0.285;
        float isPupil = 1.0 - smoothstep(pupilRadius - 0.012, pupilRadius + 0.014, r);

        float innerVortexBand = smoothstep(pupilRadius - 0.01, pupilRadius + 0.05, r)
                              * (1.0 - smoothstep(0.48, 0.64, r));
        vec3 vortexColor = mix(vec3(0.02, 0.03, 0.07), vec3(0.76, 0.85, 0.97), smoothstep(0.28, 0.84, eddy));
        vortexColor = mix(vortexColor, mistyViolet, 0.30);

        float mainRingBand = smoothstep(0.44, 0.55, r) * (1.0 - smoothstep(0.72, 0.88, r));
        float outerFade = 1.0 - smoothstep(0.74, 0.99, r);

        vec3 col = vec3(0.0);
        col += vortexColor * innerVortexBand;
        col += ringColor * mainRingBand * (0.80 + 0.42 * fineRings);
        col += vec3(1.0) * mainRingBand * uShockwave * 0.95;

        // Enforce 100% pure jet-black pupil core!
        col = mix(col, vec3(0.0), isPupil);

        float alpha = clamp(max(isPupil, max(innerVortexBand, mainRingBand)) * outerFade, 0.0, 1.0);
        alpha = max(alpha, isPupil);
        alpha *= smoothstep(0.0, 0.15, uReveal);

        if (alpha <= 0.005) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // Planet-scale 60m Black Hole at z = -44m (dwarfs the player in VR while sitting cleanly in front of all sky ink!)
  const blackHoleMesh = new THREE.Mesh(new THREE.PlaneGeometry(60.0, 60.0), blackHoleMat);
  blackHoleMesh.position.set(0, 8.8, -44.0);
  blackHoleMesh.renderOrder = 8;
  root.add(blackHoleMesh);

  // =========================================================================
  // 3A. COLOSSAL SHAPE-SHIFTING "COSMIC INK OCEAN" MEGASTRUCTURES (`88m–106m`)
  //     Uses 2D Curl-Noise Flow-Field UV Advection + Morphing Alpha Erosion on
  //     your real brush splash textures so 90-meter cosmic ink clouds actively
  //     billow, morph shape, stretch tendrils, and churn behind the Black Hole!
  // =========================================================================
  const skyInkRing = new THREE.Group();
  skyInkRing.name = 'SkyCalligraphyAndMorphingOcean';
  root.add(skyInkRing);

  function createSkyCurtainGeometry(radius, arcRadians, height, tiltRadians = 0) {
    const segX = 36;
    const segY = 12;
    const geo = new THREE.BufferGeometry();
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iy = 0; iy <= segY; iy++) {
      const v = iy / segY;
      const localY = (v - 0.5) * height;
      for (let ix = 0; ix <= segX; ix++) {
        const u = ix / segX;
        const theta = (u - 0.5) * arcRadians;
        const slopeY = (u - 0.5) * Math.sin(tiltRadians) * (radius * arcRadians * 0.36);
        const x = Math.sin(theta) * radius;
        const z = -Math.cos(theta) * radius;
        const y = localY + slopeY;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    const row = segX + 1;
    for (let iy = 0; iy < segY; iy++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iy * row + ix;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createMorphingInkCurtainMaterial(baseTex, phase, tintHex, baseOpacity) {
    const uniforms = {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uBaseTex: { value: baseTex },
      uFlowTex: { value: inkDissolveTex },
      uTint: { value: new THREE.Color(tintHex) },
      uOpacity: { value: baseOpacity },
      uPhase: { value: phase },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uPhase;
        varying vec2 vUv;

        void main() {
          vUv = uv;
          vec3 p = position;
          // Colossal slow cosmic billow in 3D space (Y-axis anchored upright!)
          p.y += sin(uv.x * 3.8 + uTime * 0.42 + uPhase) * 2.4;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uReveal;
        uniform sampler2D uBaseTex;
        uniform sampler2D uFlowTex;
        uniform vec3 uTint;
        uniform float uOpacity;
        uniform float uPhase;

        varying vec2 vUv;

        // Compute smooth 2D Curl-Noise flow vector from uFlowTex so ink swirls organically!
        vec2 curlFlow(vec2 p, float t) {
          float eps = 0.018;
          vec2 anim = vec2(t * 0.028, -t * 0.022);
          float nUp = texture2D(uFlowTex, p + vec2(0.0, eps) + anim).r;
          float nDn = texture2D(uFlowTex, p - vec2(0.0, eps) + anim).r;
          float nRt = texture2D(uFlowTex, p + vec2(eps, 0.0) + anim).r;
          float nLt = texture2D(uFlowTex, p - vec2(eps, 0.0) + anim).r;
          return vec2(nUp - nDn, -(nRt - nLt)) * 2.6;
        }

        void main() {
          if (uReveal <= 0.002) discard;

          // Multi-scale curl-noise flow field advects & morphs your brush splash texture continuously!
          vec2 flow1 = curlFlow(vUv * 1.35 + uPhase * 0.17, uTime);
          vec2 flow2 = curlFlow(vUv * 2.80 - uPhase * 0.31, uTime * 1.45);
          vec2 totalFlow = flow1 * 0.095 + flow2 * 0.048;

          // Keep safe margin inside [0..1] so morphed tendrils NEVER hit the quad edge!
          vec2 morphedUv = (vUv - 0.5) * 1.14 + 0.5 + totalFlow;
          if (morphedUv.x < 0.01 || morphedUv.x > 0.99 || morphedUv.y < 0.01 || morphedUv.y > 0.99) discard;

          vec4 brush = texture2D(uBaseTex, morphedUv);
          if (brush.a <= 0.008) discard;

          // Animated ink-bleed erosion & regrowth -> makes edges sprout tendrils, detach blobs & reform!
          float bleedA = texture2D(uFlowTex, vUv * 2.2 + vec2(uTime * 0.038, -uTime * 0.026) + uPhase).r;
          float bleedB = texture2D(uFlowTex, vUv * 4.6 - vec2(uTime * 0.052, uTime * 0.034)).r;
          float morphField = bleedA * 0.62 + bleedB * 0.38;

          // Pulsing shape-shift threshold: ink expands & contracts like living calligraphy in zero-G!
          float breathe = 0.34 + 0.10 * sin(uTime * 0.75 + uPhase + vUv.x * 3.1);
          float combinedDensity = brush.a * 0.82 + morphField * brush.a * 0.58;
          float morphedAlpha = smoothstep(breathe - 0.15, breathe + 0.19, combinedDensity);

          // Snappy directional brush-sweep entrance during Beat 3
          float sweepFront = mix(-0.12, 1.18, uReveal);
          float revealMask = 1.0 - smoothstep(sweepFront - 0.09, sweepFront + 0.09, vUv.x + (bleedA - 0.5) * 0.22);

          // Soft safe perimeter fade
          float safeEdge = smoothstep(0.01, 0.09, morphedUv.x) * (1.0 - smoothstep(0.91, 0.99, morphedUv.x))
                         * smoothstep(0.01, 0.09, morphedUv.y) * (1.0 - smoothstep(0.91, 0.99, morphedUv.y));

          float alpha = morphedAlpha * revealMask * safeEdge * uOpacity;
          if (alpha <= 0.008) discard;

          // Luminous sumi-e ink + subtle cool cyan-indigo cosmic rim along morphing tendrils!
          float tendrilRim = smoothstep(0.08, 0.45, morphedAlpha) * (1.0 - smoothstep(0.45, 0.92, morphedAlpha));
          vec3 col = uTint * (0.86 + 0.18 * bleedB);
          col += vec3(0.38, 0.76, 1.0) * tendrilRim * 0.42;

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    return { mat, uniforms };
  }

  // 7 Colossal 80m–98m Shape-Shifting Cosmic Ink Megastructures enveloping 360° deep space!
  // Placed at radius 88m–106m (`renderOrder = 3`) so you feel tiny inside a churning ocean of living ink,
  // while looking straight UP or DOWN remains 100% pure seamless pitch-black void!
  const megaCurtainDefs = [
    { tex: splatImpactTex, radius: 90,  arc: 1.55, height: 84, yaw: 0.12,  y: 12.0, tilt: 0.28,  delay: 0.00, opacity: 0.72, tint: 0xf4f9ff },
    { tex: splatFlungTex,  radius: 96,  arc: 1.50, height: 78, yaw: -1.10, y: 10.0, tilt: -0.22, delay: 0.10, opacity: 0.68, tint: 0xe6f3ff },
    { tex: splatImpactTex, radius: 94,  arc: 1.52, height: 82, yaw: 1.35,  y: 14.0, tilt: 0.24,  delay: 0.18, opacity: 0.68, tint: 0xecf6ff },
    { tex: splatFlungTex,  radius: 100, arc: 1.58, height: 86, yaw: 2.55,  y: 11.5, tilt: -0.20, delay: 0.28, opacity: 0.66, tint: 0xe2f1ff },
    { tex: splatImpactTex, radius: 98,  arc: 1.50, height: 80, yaw: -2.35, y: 13.5, tilt: 0.22,  delay: 0.36, opacity: 0.66, tint: 0xf0f7ff },
    { tex: splatFlungTex,  radius: 104, arc: 1.42, height: 74, yaw: -0.35, y: 38.0, tilt: -0.14, delay: 0.22, opacity: 0.56, tint: 0xdcf0ff },
    { tex: splatFlungTex,  radius: 104, arc: 1.42, height: 74, yaw: 2.75,  y: 36.0, tilt: 0.14,  delay: 0.42, opacity: 0.54, tint: 0xdcf0ff },
  ];

  const megaCurtains = megaCurtainDefs.map((cfg, idx) => {
    const geo = createSkyCurtainGeometry(cfg.radius, cfg.arc, cfg.height, cfg.tilt);
    const { mat, uniforms } = createMorphingInkCurtainMaterial(cfg.tex, idx * 1.71, cfg.tint, cfg.opacity);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = cfg.y;
    mesh.rotation.set(0, cfg.yaw, 0);
    mesh.renderOrder = 3; // Behind both the 74m brush slashes (4-5) and the 44m Black Hole (8)!
    mesh.frustumCulled = false;
    skyInkRing.add(mesh);
    return { mesh, uniforms, delay: cfg.delay };
  });

  // =========================================================================
  // 3B. SUPERSIZED 3D CALLIGRAPHY SKY BRUSH-WRITING SLASHES (`72m–78m`)
  //     Rapid-fire sakuga brush whips whose horsehair bristles continue to flow & morph!
  // =========================================================================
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

      toCenter.set(-pt.x, 2.0 - pt.y, -pt.z).normalize();
      binormal.crossVectors(tangent, toCenter).normalize();

      const entrySwell = 1.0 + 0.28 * Math.exp(-Math.pow((u - 0.11) * 9.0, 2.0));
      const midFlex = 0.82 + 0.24 * Math.sin(u * Math.PI * 1.8);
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

  function createBrushStrokeMaterial(phase, tintHex = 0xf8fcff) {
    const uniforms = {
      uTime: { value: 0 },
      uWrite: { value: 0 },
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
        uniform float uTime;
        uniform float uPhase;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          // Slow living cosmic undulation along the giant sky stroke
          p.y += sin(uv.x * 4.2 - uTime * 0.65 + uPhase) * 1.15;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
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

        // Living, flowing horsehair brush bristles that writhe & shift shape over time!
        float bristleFibers(vec2 uv, float t) {
          float flowWarp = (texture2D(uNoiseTex, vec2(uv.x * 1.1 - t * 0.045, uv.y * 1.5 + t * 0.03)).r - 0.5) * 0.085;
          float y = uv.y + flowWarp;

          float f1 = 0.5 + 0.5 * sin(y * 85.0 + uPhase * 3.1 - t * 0.8);
          float f2 = 0.5 + 0.5 * sin(y * 190.0 - uPhase * 1.7 + uv.x * 5.0 + t * 1.1);
          float f3 = 0.5 + 0.5 * sin(y * 340.0 + uPhase * 5.3);
          return f1 * 0.50 + f2 * 0.32 + f3 * 0.18;
        }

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

          float fibers = bristleFibers(vUv, uTime);
          // Animated noise makes the brush edges actively morph & billow like living liquid ink!
          float nMed = texture2D(uNoiseTex, vec2(u * 3.0 - uTime * 0.04, v * 2.2 + uTime * 0.025 + uPhase)).r;
          float nFine = texture2D(uNoiseTex, vec2(u * 7.0 + uTime * 0.05, v * 4.2 - uTime * 0.03 - uPhase)).r;

          float nibSlant = (v - 0.5) * 0.055 + (fibers - 0.5) * 0.045 + (nFine - 0.5) * 0.03;
          float writeHead = mix(-0.04, 1.08, uWrite);
          float writtenMask = 1.0 - smoothstep(writeHead - 0.018, writeHead + 0.012, u - nibSlant);
          if (writtenMask <= 0.004) discard;

          float centerDist = abs(v - 0.5) * 2.0;
          float entryTaper = centerDist * centerDist * 0.13 + (1.0 - fibers) * 0.05 + (nMed - 0.5) * 0.06;
          float entryRound = smoothstep(0.005, 0.10, u - entryTaper);

          float edgeRagged = (nMed - 0.5) * 0.42 + (fibers - 0.5) * 0.26;
          float bodyMask = 1.0 - smoothstep(0.54, 0.90, centerDist + edgeRagged);

          float speedDryness = smoothstep(0.18, 0.62, u);
          float tailSplit = smoothstep(0.68, 0.98, u);
          float dryThreshold = 0.22 * speedDryness + 0.36 * tailSplit + centerDist * 0.22;
          float hairStreakMask = smoothstep(dryThreshold - 0.08, dryThreshold + 0.10, fibers * 0.72 + nFine * 0.28);

          float tailEnd = 1.0 - smoothstep(0.84 + fibers * 0.14, 0.995, u);

          float alpha = entryRound * bodyMask * hairStreakMask * tailEnd * writtenMask;
          if (alpha <= 0.01) discard;

          float nibGlow = smoothstep(writeHead - 0.07, writeHead - 0.005, u - nibSlant)
                        * (1.0 - smoothstep(0.96, 1.0, uWrite));
          vec3 col = uTint * (0.90 + 0.14 * fibers);
          col += vec3(0.75, 0.95, 1.0) * nibGlow * 0.65;

          float b = bubbleLayer(vec2(u * 2.2, v) + vec2(uTime * 0.008, 0.0), 8.0, uTime + uPhase);
          alpha *= (1.0 - b * 0.32);
          col += vec3(0.60, 0.88, 1.0) * b * 0.35;

          gl_FragColor = vec4(col, clamp(alpha * 0.95, 0.0, 1.0));
        }
      `,
    });

    return { mat, uniforms };
  }

  // Supersized 32m–36m wide calligraphy brush slashes (halfWidth = 16m–18m at radius 72m–78m!)
  const strokeDefs = [
    {
      startAt: 0.00,
      duration: 0.26,
      halfWidth: 17.5,
      waypoints: [
        [-0.85, -8.0, 72],
        [-0.25, 7.5, 72],
        [0.36, 23.0, 73],
        [1.05, 40.0, 75],
      ],
      splats: [
        { u: 0.08, tex: splatDropTex, size: 34.0, dy: -2.0 },
        { u: 0.56, tex: splatSprayTex, size: 42.0, dy: 3.5 },
        { u: 0.90, tex: splatImpactTex, size: 48.0, dy: 1.5 },
      ],
    },
    {
      startAt: 0.18,
      duration: 0.25,
      halfWidth: 16.0,
      waypoints: [
        [-0.42, 41.0, 74],
        [-0.98, 28.0, 74],
        [-1.52, 16.0, 75],
        [-2.12, 5.5, 76],
      ],
      splats: [
        { u: 0.08, tex: splatDropTex, size: 32.0, dy: 1.2 },
        { u: 0.74, tex: splatSprayTex, size: 40.0, dy: -2.4 },
      ],
    },
    {
      startAt: 0.34,
      duration: 0.26,
      halfWidth: 16.5,
      waypoints: [
        [0.52, 48.0, 78],
        [-0.12, 53.0, 78],
        [-0.76, 49.0, 78],
        [-1.35, 39.0, 78],
      ],
      splats: [
        { u: 0.12, tex: splatDropTex, size: 31.0, dy: 1.5 },
        { u: 0.85, tex: splatSprayTex, size: 38.0, dy: -1.5 },
      ],
    },
    {
      startAt: 0.48,
      duration: 0.25,
      halfWidth: 15.5,
      waypoints: [
        [0.82, 5.5, 73],
        [1.38, 15.0, 74],
        [1.95, 26.0, 75],
        [2.50, 34.0, 76],
      ],
      splats: [
        { u: 0.10, tex: splatDropTex, size: 33.0, dy: -1.2 },
        { u: 0.82, tex: splatImpactTex, size: 45.0, dy: 1.8 },
      ],
    },
    {
      startAt: 0.60,
      duration: 0.25,
      halfWidth: 17.5,
      waypoints: [
        [2.22, 4.5, 76],
        [2.78, 19.5, 76],
        [-2.92, 33.0, 77],
        [-2.38, 43.0, 78],
      ],
      splats: [
        { u: 0.08, tex: splatDropTex, size: 34.0, dy: 0.0 },
        { u: 0.78, tex: splatSprayTex, size: 44.0, dy: 2.4 },
      ],
    },
    {
      startAt: 0.72,
      duration: 0.24,
      halfWidth: 15.0,
      waypoints: [
        [-1.75, 31.0, 74],
        [-2.28, 21.0, 75],
        [-2.78, 10.0, 76],
        [3.05, 3.5, 76],
      ],
      splats: [
        { u: 0.15, tex: splatSprayTex, size: 38.0, dy: 1.2 },
      ],
    },
  ];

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

    // Morphing non-stretching splatter bursts that snap onto the sky & gently flow alive!
    def.splats.forEach((sp, sIdx) => {
      const pt = curve.getPointAt(sp.u);
      const tan = curve.getTangentAt(sp.u);
      const splatUniforms = {
        uTime: { value: 0 },
        uSnap: { value: 0 },
        uTex: { value: sp.tex },
        uFlowTex: { value: inkDissolveTex },
        uPhase: { value: idx * 2.1 + sIdx * 1.3 },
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
          uniform float uTime;
          uniform float uSnap;
          uniform sampler2D uTex;
          uniform sampler2D uFlowTex;
          uniform float uPhase;
          varying vec2 vUv;

          void main() {
            if (uSnap <= 0.002) discard;
            // Subtle living liquid-ink morphing drift on the splatter droplets too!
            float fx = texture2D(uFlowTex, vUv * 1.8 + vec2(uTime * 0.03, uPhase)).r - 0.5;
            float fy = texture2D(uFlowTex, vUv * 1.8 - vec2(uPhase, uTime * 0.028)).r - 0.5;
            vec2 warped = vUv + vec2(fx, fy) * 0.045;

            vec2 centered = (warped - 0.5) / mix(0.78, 1.0, uSnap) + 0.5;
            if (centered.x < 0.01 || centered.x > 0.99 || centered.y < 0.01 || centered.y > 0.99) discard;
            vec4 tex = texture2D(uTex, centered);
            if (tex.a <= 0.01) discard;
            float flash = (1.0 - uSnap) * 0.7;
            vec3 col = tex.rgb * (0.95 + flash);
            gl_FragColor = vec4(col, tex.a * smoothstep(0.0, 0.25, uSnap) * 0.92);
          }
        `,
      });

      const aspect = sp.tex === splatImpactTex ? 1.75 : sp.tex === splatSprayTex ? 1.35 : 1.0;
      const splatMesh = new THREE.Mesh(new THREE.PlaneGeometry(sp.size * aspect, sp.size), splatMat);
      splatMesh.position.set(pt.x, pt.y + sp.dy, pt.z);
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
  // =========================================================================
  const inkParticleCount = 520;
  const inkPartPos = new Float32Array(inkParticleCount * 3);
  const inkPartSeed = new Float32Array(inkParticleCount * 3);
  const inkPartMeta = [];

  for (let i = 0; i < inkParticleCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 2.5 + Math.pow(Math.random(), 1.15) * 19.5;
    const y = -0.6 + Math.random() * 13.5;

    inkPartPos[i * 3] = Math.cos(angle) * radius;
    inkPartPos[i * 3 + 1] = y;
    inkPartPos[i * 3 + 2] = Math.sin(angle) * radius;

    const isLargeDrop = Math.random() < 0.24;
    const sizeScale = isLargeDrop ? (0.58 + Math.random() * 0.80) : (0.16 + Math.random() * 0.36);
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
      swayAmp: 0.16 + Math.random() * 0.38,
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

        float wobble = 0.09 * sin(ang * 3.0 + uTime * 1.9 + vPhase)
                     + 0.06 * cos(ang * 5.0 - uTime * 1.4 + vPhase * 1.7);
        float dropMask = 1.0 - smoothstep(0.54 + wobble, 0.78 + wobble, r);
        if (dropMask <= 0.01) discard;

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
  // 5. DENSE 360° STAR CLUSTERS (Enriched Overhead Ceiling & Deep Bottom Abyss!)
  // =========================================================================
  const starCount = 2600;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const cWhite = new THREE.Color(0xffffff);
  const cIce = new THREE.Color(0x9be2ff);
  const cLavender = new THREE.Color(0xc4b5fd);

  for (let i = 0; i < starCount; i++) {
    const u = Math.random();
    let v = Math.random();
    // Bias 40% of stars toward the overhead zenith ceiling & bottom nadir galaxy clusters!
    if (i < 1050) {
      const sign = i % 2 === 0 ? 1 : -1;
      const polar = 1.0 - Math.pow(Math.random(), 2.2) * 0.35; // Cluster near |cos(phi)| -> 1
      v = (sign * polar + 1.0) * 0.5;
    }
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);
    const r = 112.0 + Math.random() * 58.0;

    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = 1.5 + r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const pick = Math.random();
    const c = pick < 0.62 ? cWhite : pick < 0.86 ? cIce : cLavender;
    starCol[i * 3] = c.r;
    starCol[i * 3 + 1] = c.g;
    starCol[i * 3 + 2] = c.b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({
    map: starFlareTex,
    size: 0.62,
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
  // 6. VAST RIPPLING COSMIC WAVE FLOOR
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
        float ripple = sin(dist * 2.2 - uTime * 1.8) * 0.5 + 0.5;
        float rings = smoothstep(0.88, 0.99, ripple) * exp(-dist * 0.11);
        float alpha = rings * 0.36 * uOpacity;
        vec3 col = mix(vec3(0.55, 0.84, 1.0), vec3(1.0), rings);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const voidFloor = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), floorMat);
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
    spaceUniforms.uTime.value = time;
    spaceUniforms.uReveal.value = blackHoleReveal;

    // 1. Planet-Scale Black Hole
    blackHoleMesh.visible = blackHoleReveal > 0.002;
    if (blackHoleMesh.visible) {
      blackHoleUniforms.uTime.value = time;
      blackHoleUniforms.uReveal.value = blackHoleReveal;
      blackHoleUniforms.uShockwave.value = blackHoleShock;
      blackHoleMesh.lookAt(camera.position);
    }

    // 2. Keep 360° Sky Ink Ring centered around camera & Y-axis anchored upright!
    skyInkRing.position.set(camera.position.x, 0, camera.position.z);
    if (inkSplashProgress >= 1) {
      skyInkRing.rotation.y += 0.00028;
    } else if (inkSplashProgress <= 0.001) {
      skyInkRing.rotation.set(0, 0, 0);
    }

    // 2A. Update Colossal Shape-Shifting Cosmic Ink Megastructures
    for (const mc of megaCurtains) {
      const localT = Math.max(0, Math.min(1, (inkSplashProgress - mc.delay) / Math.max(0.28, 1.0 - mc.delay)));
      const whip = animeWhipCurve(localT);
      mc.mesh.visible = whip > 0.002;
      if (mc.mesh.visible) {
        mc.uniforms.uTime.value = time;
        mc.uniforms.uReveal.value = whip;
      }
    }

    // 2B. Update Supersized Rapid-Fire Calligraphy Brush Slashes
    for (let i = 0; i < calligraphyStrokes.length; i++) {
      const s = calligraphyStrokes[i];
      const rawT = (inkSplashProgress - s.startAt) / s.duration;
      const clampedT = Math.max(0, Math.min(1, rawT));
      const writePos = animeWhipCurve(clampedT);
      strokeWriteValues[i] = writePos;

      s.mesh.visible = writePos > 0.002;
      if (s.mesh.visible) {
        s.uniforms.uTime.value = time;
        s.uniforms.uWrite.value = writePos;
      }
    }

    for (const sp of impactSplats) {
      const w = strokeWriteValues[sp.strokeIdx];
      const snap = Math.max(0, Math.min(1, (w - sp.triggerU) / 0.12));
      const snappedCurve = snap > 0 ? 1.0 - Math.pow(2.0, -12.0 * snap) : 0;
      sp.mesh.visible = snappedCurve > 0.002;
      if (sp.mesh.visible) {
        sp.uniforms.uTime.value = time;
        sp.uniforms.uSnap.value = snappedCurve;
      }
    }

    // 3. Animate Floating 3D Liquid Ink Particles
    const inkAppear = Math.min(1, inkSplashProgress * 1.35);
    floatingInkParticles.visible = inkAppear > 0.004;
    if (floatingInkParticles.visible) {
      inkPartUniforms.uTime.value = time;
      inkPartUniforms.uOpacity.value = inkAppear;

      const posAttr = inkPartGeo.getAttribute('position');
      const arr = posAttr.array;
      for (let i = 0; i < inkParticleCount; i++) {
        const m = inkPartMeta[i];
        const curY = ((m.y + time * m.riseSpeed + 1.0) % 14.5) - 1.0;
        const curA = m.angle + time * m.orbitSpeed;
        const swayR = m.radius + Math.sin(time * m.swaySpeed + m.phase) * m.swayAmp;

        arr[i * 3] = camera.position.x + Math.cos(curA) * swayR;
        arr[i * 3 + 1] = curY;
        arr[i * 3 + 2] = camera.position.z + Math.sin(curA) * swayR;
      }
      posAttr.needsUpdate = true;
    }

    // 4. Stars & Cosmic Wave Floor
    starField.rotation.y = time * 0.005;
    starMat.opacity = 0.88 * blackHoleReveal;

    floorMat.uniforms.uTime.value = time;
    floorMat.uniforms.uOpacity.value = 0.5 * blackHoleReveal + 0.5 * Math.min(1, inkSplashProgress * 2.0);
  }

  return {
    root,
    update,
  };
}
