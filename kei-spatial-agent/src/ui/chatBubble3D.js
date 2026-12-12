import * as THREE from 'three';

/**
 * World-Space / Diegetic 3D Anime Chat Bubble (`chatBubble3D.js`)
 * ---------------------------------------------------------------
 * Teaches Diegetic 3D UI in VR/WebXR:
 * - Flat 2D HTML HUDs break stereoscopic depth inside VR headsets.
 * - Instead, we draw crisp rounded anime dialogue cards onto a high-DPI 2D
 *   offscreen `<canvas>` and attach it as a 3D `THREE.Sprite` floating ~14cm
 *   above Kei's head bone in world space!
 * - Shows both what YOU asked (`You: ...`) and Kei's typewriter reply + mood badge!
 */
export function createChatBubble3D(scene) {
  const W = 680;
  const H = 320;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.40, 0.40 * (H / W), 1);
  sprite.renderOrder = 30;
  sprite.visible = false;
  scene.add(sprite);

  let userLine = '';
  let fullReply = '';
  let moodBadge = '🤖 KEI // MILLENNIUM AI';
  let visibleChars = 0;
  let holdTimer = 0;
  let targetOpacity = 0;
  let currentOpacity = 0;
  let dirty = true;

  function wrapLines(text, maxWidth, font) {
    ctx.font = font;
    const words = text.split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 4);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function redrawCanvas() {
    ctx.clearRect(0, 0, W, H);

    const cardX = 24;
    const cardY = 16;
    const cardW = W - 48;
    const cardH = H - 54;

    // High-contrast frosted Millennium dialogue card with bright cyan border
    ctx.save();
    roundRect(cardX, cardY, cardW, cardH, 24);
    ctx.fillStyle = 'rgba(20, 34, 62, 0.96)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#7be3ff';
    ctx.stroke();

    // Pointer triangle pointing down toward Kei's head
    ctx.beginPath();
    ctx.moveTo(W / 2 - 16, cardY + cardH);
    ctx.lineTo(W / 2, cardY + cardH + 22);
    ctx.lineTo(W / 2 + 16, cardY + cardH);
    ctx.closePath();
    ctx.fillStyle = 'rgba(20, 34, 62, 0.96)';
    ctx.fill();
    ctx.strokeStyle = '#7be3ff';
    ctx.stroke();

    // Header badge
    ctx.font = '700 18px "Segoe UI", sans-serif';
    ctx.fillStyle = '#56ccf2';
    ctx.fillText(moodBadge, cardX + 24, cardY + 34);

    let cursorY = cardY + 66;

    // Optional User transcript pill
    if (userLine) {
      const trimmedUser = userLine.length > 52 ? `${userLine.slice(0, 50)}…` : userLine;
      ctx.font = '600 18px "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(186, 224, 255, 0.78)';
      ctx.fillText(`You: "${trimmedUser}"`, cardX + 24, cursorY);
      cursorY += 32;
    }

    // Kei's typewriter reply
    const shown = fullReply.slice(0, Math.floor(visibleChars));
    const lines = wrapLines(shown, cardW - 48, '500 22px "Segoe UI", sans-serif');
    ctx.font = '500 22px "Segoe UI", sans-serif';
    ctx.fillStyle = '#f8fbff';
    for (const ln of lines) {
      ctx.fillText(ln, cardX + 24, cursorY);
      cursorY += 30;
    }

    ctx.restore();
    texture.needsUpdate = true;
    dirty = false;
  }

  function showMessage({ userText = '', replyText = '', badge = '🤖 KEI // MILLENNIUM AI', holdSeconds = 5.5 }) {
    userLine = userText;
    fullReply = replyText;
    moodBadge = badge;
    visibleChars = 0;
    holdTimer = holdSeconds;
    targetOpacity = 1;
    sprite.visible = true;
    dirty = true;
  }

  function update(dt, headWorldPos) {
    if (!sprite.visible) return;

    // Anchor floating smoothly above Kei's live head bone!
    sprite.position.set(headWorldPos.x, headWorldPos.y + 0.165, headWorldPos.z);

    if (visibleChars < fullReply.length) {
      const prev = Math.floor(visibleChars);
      visibleChars = Math.min(fullReply.length, visibleChars + dt * 42);
      if (Math.floor(visibleChars) !== prev) dirty = true;
    } else if (holdTimer > 0) {
      holdTimer -= dt;
      if (holdTimer <= 0) targetOpacity = 0;
    }

    currentOpacity += (targetOpacity - currentOpacity) * Math.min(1, dt * 8.0);
    material.opacity = currentOpacity;

    if (dirty) redrawCanvas();

    if (targetOpacity === 0 && currentOpacity < 0.02) {
      sprite.visible = false;
    }
  }

  return {
    sprite,
    showMessage,
    update,
  };
}
