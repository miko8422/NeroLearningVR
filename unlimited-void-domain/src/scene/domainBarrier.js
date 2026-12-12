import * as THREE from 'three';

/**
 * Texture-Driven Domain Expansion Barrier (GLSL Shader)
 * -----------------------------------------------------
 * Fixes depth ordering (`depthTest: false`, `renderOrder: 50`) so the barrier
 * visibly sweeps RIGHT OVER your desk, walls, or real-world passthrough room!
 *
 * Uses two real VFX textures from `public/textures/`:
 *   1. `ink_dissolve.png`  -> Dual-scrolling anime sumi-e black ink tendrils
 *                             swallowing reality when expanding the Domain.
 *   2. `glass_shatter.png` -> Channel-packed Voronoi glass fracture mask
 *                             (R = glowing white-cyan cracks, G = shard break order,
 *                              B = crystal bevel) when shattering back to reality!
 */
export function createDomainBarrier(textureLoader) {
  const inkTex = textureLoader.load('/textures/ink_dissolve.png');
  inkTex.wrapS = THREE.RepeatWrapping;
  inkTex.wrapT = THREE.RepeatWrapping;

  const shatterTex = textureLoader.load('/textures/glass_shatter.png');
  shatterTex.wrapS = THREE.RepeatWrapping;
  shatterTex.wrapT = THREE.RepeatWrapping;

  const geometry = new THREE.SphereGeometry(10, 72, 48);

  const uniforms = {
    uTime: { value: 0 },
    uCoverage: { value: 0 },     // 0 = reality visible, 1 = barrier fully closed
    uRevealVoid: { value: 0 },   // 0 = solid ink barrier, 1 = barrier dissolved open to Void
    uShatterMode: { value: 0 },  // 0 = Ink Expansion, 1 = Shattering Glass Release
    uShatterProgress: { value: 0 }, // 0 = intact dome, 1 = fully shattered back to reality
    uOriginDir: { value: new THREE.Vector3(0, 0.05, -1).normalize() },
    uInkTex: { value: inkTex },
    uShatterTex: { value: shatterTex },
  };

  const vertexShader = /* glsl */ `
    varying vec3 vDir;
    varying vec2 vUv;

    void main() {
      vDir = normalize(position);
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform float uCoverage;
    uniform float uRevealVoid;
    uniform float uShatterMode;
    uniform float uShatterProgress;
    uniform vec3 uOriginDir;
    uniform sampler2D uInkTex;
    uniform sampler2D uShatterTex;

    varying vec3 vDir;
    varying vec2 vUv;

    // Seamless spherical UV projection with minimal pole stretching
    vec2 sphereUV(vec3 d) {
      float u = atan(d.z, d.x) / 6.2831853 + 0.5;
      float v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5;
      return vec2(u * 2.0, v);
    }

    void main() {
      vec3 dir = normalize(vDir);
      vec2 suv = sphereUV(dir);

      // =====================================================================
      // MODE B: SHATTERED GLASS RELEASE (Void cracks & shatters back to Reality!)
      // =====================================================================
      if (uShatterMode > 0.5) {
        if (uShatterProgress <= 0.001 || uShatterProgress >= 0.999) {
          discard;
        }

        // Sample channel-packed Voronoi fracture texture:
        //   R = sharp crack web, G = per-shard random drop-out order, B = crystal bevel
        vec3 shatterData = texture2D(uShatterTex, suv * 2.2).rgb;
        float crackLine = shatterData.r;
        float shardOrder = shatterData.g;
        float bevel = shatterData.b;

        // First 30%: glowing cracks spiderweb across the dark glass dome
        float crackAppear = smoothstep(0.0, 0.28, uShatterProgress);
        // Remaining 70%: individual shards break away by their shardOrder ID!
        float dropProgress = smoothstep(0.22, 0.98, uShatterProgress);
        float shardAlive = step(dropProgress, shardOrder);

        // Bright flash right before each shard vanishes
        float aboutToBreak = smoothstep(dropProgress - 0.02, dropProgress + 0.08, shardOrder)
                           * (1.0 - smoothstep(dropProgress + 0.08, dropProgress + 0.18, shardOrder));

        if (shardAlive < 0.5 && crackLine < 0.15) {
          discard;
        }

        vec3 obsidianGlass = vec3(0.015, 0.025, 0.048) + vec3(0.08, 0.16, 0.26) * bevel * 0.45;
        vec3 crackGlow = mix(vec3(0.35, 0.86, 1.0), vec3(1.0, 1.0, 1.0), crackLine);

        // Glowing fracture seams + shattering shard edge flash
        float crackIntensity = crackLine * crackAppear * (1.0 - smoothstep(0.75, 1.0, uShatterProgress));
        vec3 col = obsidianGlass * shardAlive;
        col += crackGlow * (crackIntensity * 2.6 + aboutToBreak * shardAlive * 1.4);

        float alpha = max(shardAlive * 0.94, crackIntensity * 0.95);
        if (alpha <= 0.01) discard;
        gl_FragColor = vec4(col, alpha);
        return;
      }

      // =====================================================================
      // MODE A: SUMI-E INK BARRIER EXPANSION (Sweeps right over Reality!)
      // =====================================================================
      if (uCoverage <= 0.001 || uRevealVoid >= 0.999) {
        discard;
      }

      // Angular distance: 0.0 directly in front of player -> 1.0 directly behind
      float angleNorm = acos(clamp(dot(dir, normalize(uOriginDir)), -1.0, 1.0)) / 3.14159265;

      // Dual scrolling sumi-e ink mask layers -> living, organic liquid-ink tendrils!
      float ink1 = texture2D(uInkTex, suv * 1.6 + vec2(uTime * 0.05, -uTime * 0.035)).r;
      float ink2 = texture2D(uInkTex, suv * 2.8 - vec2(uTime * 0.04, uTime * 0.06)).r;
      float inkNoise = ink1 * 0.65 + ink2 * 0.35;

      // Distort the expanding wavefront with our sumi-e ink texture
      float distortedDist = angleNorm + (inkNoise - 0.5) * 0.30;
      float waveFront = mix(-0.22, 1.28, uCoverage);

      // Sharp organic ink silhouette
      float edgeSoftness = 0.032;
      float inkMask = 1.0 - smoothstep(waveFront - edgeSoftness, waveFront + edgeSoftness, distortedDist);

      if (inkMask <= 0.002) {
        discard;
      }

      // Blazing white-hot + electric-cyan cursed energy rim along the advancing ink front
      float rimOuter = smoothstep(waveFront - 0.11, waveFront - 0.012, distortedDist)
                     * (1.0 - smoothstep(waveFront - 0.008, waveFront + 0.036, distortedDist));
      float rimCore = smoothstep(waveFront - 0.03, waveFront - 0.002, distortedDist)
                    * (1.0 - smoothstep(waveFront - 0.002, waveFront + 0.022, distortedDist));

      // Subtle white-ink cursed filaments swirling inside the dark barrier
      float innerWisps = smoothstep(0.68, 0.90, inkNoise) * 0.24;

      vec3 inkBlack = vec3(0.006, 0.009, 0.016);
      vec3 cyanEnergy = vec3(0.32, 0.84, 1.0);
      vec3 pureWhite = vec3(1.0, 1.0, 1.0);

      vec3 col = inkBlack;
      col += cyanEnergy * innerWisps;
      col += cyanEnergy * rimOuter * 1.9;
      col += pureWhite * rimCore * 2.8;

      // Dissolve barrier cleanly with ink texture as Unlimited Void opens underneath!
      float revealMask = smoothstep(uRevealVoid - 0.22, uRevealVoid + 0.18, inkNoise);
      float revealEdge = smoothstep(uRevealVoid - 0.14, uRevealVoid, inkNoise)
                       * (1.0 - smoothstep(uRevealVoid, uRevealVoid + 0.14, inkNoise))
                       * step(0.01, uRevealVoid);

      col += mix(cyanEnergy, pureWhite, 0.6) * revealEdge * 1.6;

      float alpha = inkMask * mix(1.0, revealMask, smoothstep(0.0, 0.12, uRevealVoid));
      alpha *= (1.0 - smoothstep(0.88, 1.0, uRevealVoid));
      if (alpha <= 0.005) discard;

      gl_FragColor = vec4(col, alpha);
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    transparent: true,
    depthTest: false,  // Key fix! Always draws OVER the desktop room / reality so ink sweeps across desk & walls!
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'DomainBarrierSphere';
  mesh.renderOrder = 50;
  mesh.frustumCulled = false;

  return {
    mesh,
    uniforms,
    update(time, coverage, revealVoid, shatterMode = 0, shatterProgress = 0) {
      uniforms.uTime.value = time;
      uniforms.uCoverage.value = coverage;
      uniforms.uRevealVoid.value = revealVoid;
      uniforms.uShatterMode.value = shatterMode;
      uniforms.uShatterProgress.value = shatterProgress;

      const activeInk = shatterMode < 0.5 && coverage > 0.001 && revealVoid < 0.999;
      const activeShatter = shatterMode >= 0.5 && shatterProgress > 0.001 && shatterProgress < 0.999;
      mesh.visible = activeInk || activeShatter;
    },
  };
}
