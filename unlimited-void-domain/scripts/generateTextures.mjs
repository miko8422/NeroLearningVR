import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * Procedural VFX Texture Baker (Substance-Style, Zero Dependencies)
 * -----------------------------------------------------------------
 * Generates 4 real PNG textures into `public/textures/`:
 *   1. ink_dissolve.png   (1024x1024) - Seamless domain-warped sumi-e ink dissolve mask
 *   2. glass_shatter.png  (1024x1024) - Channel-packed Voronoi glass fracture mask
 *                                       (R = crack lines, G = shard ID/order, B = facet bevel)
 *   3. void_nebula.png    (2048x1024) - True 360° seamless equirectangular Unlimited Void skybox
 *   4. star_flare.png     (512x512)   - Crisp anime 4-point star flare particle sprite
 *
 * You can replace ANY of these PNGs later with Nano Banana / Photoshop / anime-derived
 * textures of the same filename and the shaders will automatically use them!
 */

const outDir = path.resolve(process.cwd(), 'public', 'textures');
fs.mkdirSync(outDir, { recursive: true });

// ---------------------------------------------------------------------------
// Minimal PNG Encoder (RGBA 8-bit using Node's built-in zlib)
// ---------------------------------------------------------------------------
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function writePNG(filePath, width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // Filter type 0 (None)
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 6 });
  const png = Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
  console.log(`Saved ${path.relative(process.cwd(), filePath)} (${width}x${height}, ${(png.length / 1024).toFixed(1)} KB)`);
}

// ---------------------------------------------------------------------------
// Math & Seamless Noise Helpers
// ---------------------------------------------------------------------------
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise3D(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);

  const c000 = hash3(xi, yi, zi);
  const c100 = hash3(xi + 1, yi, zi);
  const c010 = hash3(xi, yi + 1, zi);
  const c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1);
  const c101 = hash3(xi + 1, yi, zi + 1);
  const c011 = hash3(xi, yi + 1, zi + 1);
  const c111 = hash3(xi + 1, yi + 1, zi + 1);

  const x00 = c000 + (c100 - c000) * u;
  const x10 = c010 + (c110 - c010) * u;
  const x01 = c001 + (c101 - c001) * u;
  const x11 = c011 + (c111 - c011) * u;

  const y0 = x00 + (x10 - x00) * v;
  const y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
}

function fbm3D(x, y, z, octaves = 5) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise3D(px, py, pz);
    norm += amp;
    px = px * 2.03 + 11.7;
    py = py * 2.01 - 7.3;
    pz = pz * 2.05 + 5.1;
    amp *= 0.5;
  }
  return sum / norm;
}

// Tileable 2D FBM by sampling a 4D/3D torus-like periodic mapping
function tileableValueNoise(u, v, period) {
  const gx = u * period;
  const gy = v * period;
  const xi = Math.floor(gx);
  const yi = Math.floor(gy);
  const xf = gx - xi;
  const yf = gy - yi;
  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;

  const c00 = hash3(x0, y0, period);
  const c10 = hash3(x1, y0, period);
  const c01 = hash3(x0, y1, period);
  const c11 = hash3(x1, y1, period);

  const a = c00 + (c10 - c00) * sx;
  const b = c01 + (c11 - c01) * sx;
  return a + (b - a) * sy;
}

function tileableFbm(u, v, basePeriod = 5, octaves = 5) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableValueNoise(u, v, p);
    norm += amp;
    p *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

// ---------------------------------------------------------------------------
// 1. INK DISSOLVE MASK (1024x1024, Seamless Sumi-e Ink Tendrils)
// ---------------------------------------------------------------------------
function generateInkDissolve() {
  const W = 1024;
  const H = 1024;
  const buf = Buffer.alloc(W * H * 4);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;

      // Double domain-warping creates sweeping liquid sumi-e ink brush strokes!
      const wx1 = tileableFbm(u + 0.13, v + 0.27, 4, 4) - 0.5;
      const wy1 = tileableFbm(u + 0.61, v + 0.83, 4, 4) - 0.5;

      const wx2 = tileableFbm(u + wx1 * 0.32 + 0.41, v + wy1 * 0.32 + 0.19, 6, 4) - 0.5;
      const wy2 = tileableFbm(u + wx1 * 0.32 + 0.77, v + wy1 * 0.32 + 0.53, 6, 4) - 0.5;

      const inkBase = tileableFbm(u + wx2 * 0.36, v + wy2 * 0.36, 5, 5);
      // Ridged ink-brush filaments for sharp anime splatter wisps
      const ridgeRaw = tileableFbm(u + wx1 * 0.22, v + wy1 * 0.22, 10, 4);
      const ridge = 1.0 - Math.abs(ridgeRaw * 2.0 - 1.0);

      let val = inkBase * 0.76 + Math.pow(ridge, 2.2) * 0.34 - 0.08;
      val = clamp01(smoothstep(0.12, 0.88, val));

      const c = Math.round(val * 255);
      const idx = (y * W + x) * 4;
      buf[idx] = c;
      buf[idx + 1] = c;
      buf[idx + 2] = c;
      buf[idx + 3] = 255;
    }
  }
  writePNG(path.join(outDir, 'ink_dissolve.png'), W, H, buf);
}

// ---------------------------------------------------------------------------
// 2. GLASS SHATTER / VORONOI CRACK MASK (1024x1024, Channel-Packed!)
//    R = sharp glowing crack lines
//    G = per-shard shatter sequence value [0..1] (individual shards drop out!)
//    B = faceted crystal edge highlight
// ---------------------------------------------------------------------------
function generateGlassShatter() {
  const W = 1024;
  const H = 1024;
  const buf = Buffer.alloc(W * H * 4);
  const grid = 14; // 14x14 tileable Voronoi cells

  // Deterministic jittered feature points
  const ptsX = new Float32Array(grid * grid);
  const ptsY = new Float32Array(grid * grid);
  const cellId = new Float32Array(grid * grid);
  for (let cy = 0; cy < grid; cy++) {
    for (let cx = 0; cx < grid; cx++) {
      const i = cy * grid + cx;
      ptsX[i] = cx + 0.14 + hash3(cx, cy, 101) * 0.72;
      ptsY[i] = cy + 0.14 + hash3(cx, cy, 202) * 0.72;
      cellId[i] = hash3(cx, cy, 303);
    }
  }

  for (let y = 0; y < H; y++) {
    const gy = (y / H) * grid;
    const cy0 = Math.floor(gy);
    for (let x = 0; x < W; x++) {
      const gx = (x / W) * grid;
      const cx0 = Math.floor(gx);

      // Slight organic jagged crack warp so glass fractures look sharp & real
      const warpX = (tileableFbm(x / W, y / H, 12, 3) - 0.5) * 0.14;
      const warpY = (tileableFbm(x / W + 0.37, y / H + 0.61, 12, 3) - 0.5) * 0.14;
      const px = gx + warpX;
      const py = gy + warpY;

      let d1 = 1e9;
      let d2 = 1e9;
      let bestId = 0;

      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const ncx = ((cx0 + ox) % grid + grid) % grid;
          const ncy = ((cy0 + oy) % grid + grid) % grid;
          const idxCell = ncy * grid + ncx;

          const fx = ptsX[idxCell] + (cx0 + ox - ncx);
          const fy = ptsY[idxCell] + (cy0 + oy - ncy);

          const dx = fx - px;
          const dy = fy - py;
          const dist = Math.hypot(dx, dy);

          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            bestId = cellId[idxCell];
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }

      const edgeDist = d2 - d1;
      // Razor-sharp crack line (R channel)
      const crackLine = 1.0 - smoothstep(0.015, 0.062, edgeDist);
      // Shard shatter sequence (G channel)
      const shardOrder = bestId;
      // Crystal facet bevel sheen (B channel)
      const bevel = clamp01(1.0 - smoothstep(0.0, 0.24, edgeDist)) * 0.65 + (bestId * 0.35);

      const idx = (y * W + x) * 4;
      buf[idx] = Math.round(clamp01(crackLine) * 255);
      buf[idx + 1] = Math.round(clamp01(shardOrder) * 255);
      buf[idx + 2] = Math.round(clamp01(bevel) * 255);
      buf[idx + 3] = 255;
    }
  }
  writePNG(path.join(outDir, 'glass_shatter.png'), W, H, buf);
}

// ---------------------------------------------------------------------------
// 3. 360° EQUIRECTANGULAR UNLIMITED VOID COSMOS (2048x1024, Zero Seams!)
//    Evaluated directly on the 3D unit sphere so left/right & poles wrap seamlessly!
// ---------------------------------------------------------------------------
function generateVoidNebula() {
  const W = 2048;
  const H = 1024;
  const buf = Buffer.alloc(W * H * 4);

  // Pre-generate crisp bright star clusters in 2D equirectangular space
  const starGrid = new Float32Array(W * H);
  const starTint = new Float32Array(W * H);
  let seed = 421337;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 4200; i++) {
    const sx = Math.floor(rand() * W);
    const sy = Math.floor(rand() * H);
    const bright = Math.pow(rand(), 3.2) * 1.45 + 0.2;
    const tint = rand();
    const rad = bright > 0.95 ? 2 : 1;
    for (let dy = -rad; dy <= rad; dy++) {
      const py = sy + dy;
      if (py < 0 || py >= H) continue;
      for (let dx = -rad; dx <= rad; dx++) {
        const px = (sx + dx + W) % W;
        const d = Math.hypot(dx, dy);
        const falloff = Math.max(0, 1 - d / (rad + 0.65));
        const pIdx = py * W + px;
        starGrid[pIdx] = Math.min(2.0, starGrid[pIdx] + bright * falloff * falloff);
        starTint[pIdx] = tint;
      }
    }
  }

  for (let y = 0; y < H; y++) {
    const phi = ((y + 0.5) / H) * Math.PI; // 0 (top pole) -> PI (bottom pole)
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let x = 0; x < W; x++) {
      const theta = ((x + 0.5) / W) * Math.PI * 2;
      const dx = sinPhi * Math.cos(theta);
      const dy = cosPhi;
      const dz = sinPhi * Math.sin(theta);

      // Domain-warped 3D noise on unit sphere -> sweeping white-ink galactic streams
      const wx = fbm3D(dx * 2.2 + 3.1, dy * 2.2 - 1.7, dz * 2.2 + 2.4, 3) - 0.5;
      const wy = fbm3D(dx * 2.2 - 4.3, dy * 2.2 + 2.9, dz * 2.2 - 1.2, 3) - 0.5;
      const wz = fbm3D(dx * 2.2 + 1.5, dy * 2.2 + 4.1, dz * 2.2 - 3.6, 3) - 0.5;

      const swirl = fbm3D(dx * 3.1 + wx * 1.55, dy * 3.1 + wy * 1.55, dz * 3.1 + wz * 1.55, 5);
      const filamentRaw = fbm3D(dx * 5.2 - wx * 1.2, dy * 3.8 + wy * 1.2, dz * 5.2 + wz * 1.2, 4);
      const filament = Math.pow(1.0 - Math.abs(filamentRaw * 2.0 - 1.0), 3.6);

      // Tilted galactic ribbon of luminous white-ink & cyan currents
      const ribbonPlane = Math.abs(dy * 0.85 + dx * 0.35 - dz * 0.25 + wx * 0.35);
      const ribbonMask = Math.exp(-ribbonPlane * 3.2);

      // Base obsidian-black abyss
      let r = 0.005;
      let g = 0.008;
      let b = 0.018;

      // Deep indigo cosmic depth
      const indigo = smoothstep(0.42, 0.82, swirl) * (0.28 + 0.55 * ribbonMask);
      r += 0.06 * indigo;
      g += 0.11 * indigo;
      b += 0.34 * indigo;

      // Electric cyan astral currents
      const cyan = smoothstep(0.48, 0.86, swirl) * filament * (0.45 + 0.9 * ribbonMask);
      r += 0.18 * cyan;
      g += 0.64 * cyan;
      b += 1.0 * cyan;

      // Pure pearl-white sumi-e ink strokes
      const whiteInk = smoothstep(0.32, 0.92, filament) * smoothstep(0.50, 0.84, swirl) * (0.35 + 0.85 * ribbonMask);
      r += 0.92 * whiteInk;
      g += 0.97 * whiteInk;
      b += 1.0 * whiteInk;

      // Add crisp stars
      const sVal = starGrid[y * W + x];
      if (sVal > 0.001) {
        const tint = starTint[y * W + x];
        r += sVal * (tint < 0.7 ? 0.95 : 0.65);
        g += sVal * (tint < 0.7 ? 0.98 : 0.92);
        b += sVal * 1.0;
      }

      const idx = (y * W + x) * 4;
      buf[idx] = Math.round(clamp01(r) * 255);
      buf[idx + 1] = Math.round(clamp01(g) * 255);
      buf[idx + 2] = Math.round(clamp01(b) * 255);
      buf[idx + 3] = 255;
    }
  }
  writePNG(path.join(outDir, 'void_nebula.png'), W, H, buf);
}

// ---------------------------------------------------------------------------
// 4. ANIME 4-POINT STAR FLARE SPRITE (512x512, Additive Blending Ready)
// ---------------------------------------------------------------------------
function generateStarFlare() {
  const W = 512;
  const H = 512;
  const buf = Buffer.alloc(W * H * 4);

  for (let y = 0; y < H; y++) {
    const ny = (y / (H - 1)) * 2 - 1;
    for (let x = 0; x < W; x++) {
      const nx = (x / (W - 1)) * 2 - 1;
      const dist = Math.hypot(nx, ny);

      // Guaranteed zero at edges so there are NEVER visible quad seams!
      const edgeFade = 1.0 - smoothstep(0.76, 0.99, dist);

      // Bright circular core + soft halo
      const core = Math.exp(-dist * 9.5);
      const halo = Math.exp(-dist * 3.6) * 0.42;

      // Crisp 4-point anime star spikes
      const spikeX = Math.exp(-Math.abs(ny) * 34.0) * Math.exp(-Math.abs(nx) * 2.4);
      const spikeY = Math.exp(-Math.abs(nx) * 34.0) * Math.exp(-Math.abs(ny) * 2.4);
      const spikes = (spikeX + spikeY) * 0.78;

      const intensity = clamp01((core * 1.25 + halo + spikes) * edgeFade);
      const cyanMix = clamp01(1.0 - core * 1.3);

      const r = intensity * (1.0 - cyanMix * 0.45);
      const g = intensity * (1.0 - cyanMix * 0.12);
      const b = intensity;

      const idx = (y * W + x) * 4;
      buf[idx] = Math.round(clamp01(r) * 255);
      buf[idx + 1] = Math.round(clamp01(g) * 255);
      buf[idx + 2] = Math.round(clamp01(b) * 255);
      buf[idx + 3] = Math.round(clamp01(intensity) * 255);
    }
  }
  writePNG(path.join(outDir, 'star_flare.png'), W, H, buf);
}

// ---------------------------------------------------------------------------
// 5. CRISP SUMI-E INK SPLATTER & CALLIGRAPHY BRUSH MASK (1024x1024)
//    High-contrast organic ink blotches + fine flung ink droplets for Ref Image 2!
//    R = jagged ink edge noise (broad splatters + medium blotches)
//    G = crisp scattered ink droplets (isolated round/elongated flecks)
//    B = dry-brush bristle streak texture
// ---------------------------------------------------------------------------
function generateInkSplatter() {
  const W = 1024;
  const H = 1024;
  const buf = Buffer.alloc(W * H * 4);

  // Pre-bake scattered circular & elliptical ink droplets into a tileable field
  const dropField = new Float32Array(W * H);
  let seed = 991731;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Mix of medium ink blotches and tiny flung spray droplets (just like Ref Image 2!)
  for (let i = 0; i < 620; i++) {
    const cx = rand() * W;
    const cy = rand() * H;
    const isBig = rand() < 0.14;
    const rx = isBig ? (12 + rand() * 24) : (2.5 + rand() * 9.5);
    const ry = rx * (0.65 + rand() * 0.7);
    const angle = rand() * Math.PI;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const maxR = Math.ceil(Math.max(rx, ry)) + 2;

    for (let dy = -maxR; dy <= maxR; dy++) {
      const py = ((Math.floor(cy) + dy) % H + H) % H;
      for (let dx = -maxR; dx <= maxR; dx++) {
        const px = ((Math.floor(cx) + dx) % W + W) % W;
        const lx = dx * cosA + dy * sinA;
        const ly = -dx * sinA + dy * cosA;
        const d = Math.hypot(lx / rx, ly / ry);
        if (d < 1.0) {
          const v = 1.0 - smoothstep(0.55, 1.0, d);
          const pIdx = py * W + px;
          if (v > dropField[pIdx]) dropField[pIdx] = v;
        }
      }
    }
  }

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;

      // R: Bold organic sumi-e blotch noise (domain-warped high-frequency edge!)
      const wx = tileableFbm(u + 0.21, v + 0.43, 6, 4) - 0.5;
      const wy = tileableFbm(u + 0.73, v + 0.17, 6, 4) - 0.5;
      const blotchLarge = tileableFbm(u + wx * 0.22, v + wy * 0.22, 6, 5);
      const blotchFine = tileableFbm(u + wx * 0.12, v + wy * 0.12, 18, 4);
      const edgeNoise = clamp01(blotchLarge * 0.62 + blotchFine * 0.38);

      // G: Crisp scattered ink droplets
      const drops = clamp01(dropField[y * W + x]);

      // B: Directional calligraphy dry-brush bristles (stretched along U)
      const bristles = clamp01(tileableFbm(u * 0.5, v * 3.0 + wx * 0.08, 12, 4));

      const idx = (y * W + x) * 4;
      buf[idx] = Math.round(edgeNoise * 255);
      buf[idx + 1] = Math.round(drops * 255);
      buf[idx + 2] = Math.round(bristles * 255);
      buf[idx + 3] = 255;
    }
  }
  writePNG(path.join(outDir, 'ink_splatter.png'), W, H, buf);
}

// ---------------------------------------------------------------------------
// 6. FLOATING SUMI-E CALLIGRAPHY BRUSH SPLASH TEXTURE (1024x512, RGBA Alpha!)
//    Designed specifically for floating 3D ink objects in pure black space:
//    - Bold wet brush splash sweeping left -> right with tapered dry-brush bristles
//    - Flung organic droplets around the stroke silhouette
//    - Guaranteed alpha = 0 at all 4 borders (ZERO rectangular plane edges!)
// ---------------------------------------------------------------------------
function generateInkBrushStroke() {
  const W = 1024;
  const H = 512;
  const buf = Buffer.alloc(W * H * 4);

  // Pre-bake flung splatter droplets clustered organically along the stroke spine
  const dropAlpha = new Float32Array(W * H);
  let seed = 774219;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 260; i++) {
    // Cluster droplets near the stroke's middle spine & trailing splash edge
    const u = 0.08 + rand() * 0.84;
    const spineY = 0.5 + Math.sin(u * Math.PI * 1.4 - 0.3) * 0.08;
    const spread = (rand() - 0.5) * (0.28 + 0.24 * Math.sin(u * Math.PI));
    const v = spineY + spread;
    if (v < 0.07 || v > 0.93) continue;

    const cx = u * W;
    const cy = v * H;
    const isMed = rand() < 0.18;
    const rx = isMed ? (6 + rand() * 14) : (1.8 + rand() * 6.5);
    const ry = rx * (0.55 + rand() * 0.65);
    const ang = (rand() - 0.5) * 0.8;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const maxR = Math.ceil(Math.max(rx, ry)) + 2;

    for (let dy = -maxR; dy <= maxR; dy++) {
      const py = Math.floor(cy) + dy;
      if (py < 4 || py >= H - 4) continue;
      for (let dx = -maxR; dx <= maxR; dx++) {
        const px = Math.floor(cx) + dx;
        if (px < 4 || px >= W - 4) continue;
        const lx = dx * cosA + dy * sinA;
        const ly = -dx * sinA + dy * cosA;
        const d = Math.hypot(lx / rx, ly / ry);
        if (d < 1.0) {
          const val = 1.0 - smoothstep(0.45, 1.0, d);
          const idxP = py * W + px;
          if (val > dropAlpha[idxP]) dropAlpha[idxP] = val;
        }
      }
    }
  }

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;

      // Safe margin fade at all 4 image edges so floating 3D planes NEVER show borders
      const safeX = smoothstep(0.02, 0.10, u) * (1.0 - smoothstep(0.90, 0.98, u));
      const safeY = smoothstep(0.04, 0.15, v) * (1.0 - smoothstep(0.85, 0.96, v));
      const safeEdge = safeX * safeY;

      // Graceful curved calligraphy spine
      const spineY = 0.5 + Math.sin(u * Math.PI * 1.4 - 0.3) * 0.08;
      const distY = Math.abs(v - spineY);

      // Stroke thickness: heavy expressive splash on entry, sweeping broad middle, tapered dry-brush tail!
      const envProfile = smoothstep(0.04, 0.18, u) * (1.0 - smoothstep(0.62, 0.95, u));
      const halfThickness = (0.04 + 0.19 * Math.pow(envProfile, 0.72));

      // Horizontal brush bristle streaks & organic wet-ink turbulence
      const warpX = (tileableFbm(u * 1.2, v * 2.0, 5, 4) - 0.5) * 0.10;
      const warpY = (tileableFbm(u * 1.2 + 0.4, v * 2.0 + 0.7, 5, 4) - 0.5) * 0.11;
      const bristles = tileableFbm(u * 0.45 + warpX, v * 5.2 + warpY * 0.5, 8, 5);
      const roughEdge = tileableFbm(u * 1.8 + warpX, v * 3.0 + warpY, 10, 4);

      // Main brush stroke body mask
      const perturbedDist = distY + (roughEdge - 0.5) * 0.14 + (bristles - 0.5) * 0.09;
      let stroke = 1.0 - smoothstep(halfThickness - 0.035, halfThickness + 0.035, perturbedDist);

      // Dry-brush bristle gaps near the tail end (u > 0.58)
      const tailFactor = smoothstep(0.50, 0.92, u);
      const dryMask = smoothstep(0.28 + tailFactor * 0.38, 0.52 + tailFactor * 0.32, bristles);
      stroke *= (1.0 - tailFactor * 0.75) + tailFactor * 0.75 * dryMask;

      // Combine main calligraphy stroke + flung droplets
      const drops = dropAlpha[y * W + x];
      const alpha = clamp01(Math.max(stroke, drops * 0.95) * safeEdge);

      // Subtle internal ink-wash density variation (bright core + airy bristle edges)
      const lum = clamp01(0.76 + 0.24 * smoothstep(0.25, 0.85, bristles) + (1.0 - clamp01(distY / (halfThickness + 0.01))) * 0.15);

      const idx = (y * W + x) * 4;
      buf[idx] = Math.round(lum * 255);
      buf[idx + 1] = Math.round(clamp01(lum * 1.01) * 255);
      buf[idx + 2] = Math.round(clamp01(lum * 1.04) * 255);
      buf[idx + 3] = Math.round(alpha * 255);
    }
  }

  writePNG(path.join(outDir, 'ink_brush_stroke.png'), W, H, buf);
}

console.log('Baking procedural VFX textures...');
generateStarFlare();
generateInkDissolve();
generateGlassShatter();
generateVoidNebula();
generateInkSplatter();
generateInkBrushStroke();
console.log('Done!');
