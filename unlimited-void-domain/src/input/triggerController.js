/**
 * Unified Trigger Controller
 * --------------------------
 * Decouples "HOW the user triggers Domain Expansion" from "WHAT happens in the
 * 3D scene". This is a core game-dev design pattern:
 *
 * - v1 (Today): UI Button, Spacebar, and WebXR Controller Trigger.
 * - v2 (When PICO Space arrives): Plug in 25-joint WebXR Hand Pose +
 *   Hand Position (e.g., hand raised near chest/face) + Voice ("Domain Expansion")
 *   calling the exact same `onToggleDomain()` callback!
 */
export function setupTriggerController({ renderer, expandBtn, onToggleDomain, onResetCamera, onToggleMute, onToggleInspector }) {
  // 1. Desktop UI button trigger
  expandBtn.addEventListener('click', () => {
    onToggleDomain('ui-button');
  });

  // 2. Keyboard shortcuts (great for fast desktop testing)
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;

    if (event.code === 'Space') {
      event.preventDefault();
      onToggleDomain('keyboard-space');
    } else if (event.code === 'KeyR') {
      onResetCamera();
    } else if (event.code === 'KeyM') {
      onToggleMute();
    } else if (event.code === 'KeyD') {
      onToggleInspector();
    }
  });

  // 3. WebXR controller triggers (works out of the box on PICO controllers or WebXR emulator)
  const controller0 = renderer.xr.getController(0);
  const controller1 = renderer.xr.getController(1);
  controller0.addEventListener('selectstart', () => onToggleDomain('xr-controller-0'));
  controller1.addEventListener('selectstart', () => onToggleDomain('xr-controller-1'));

  /**
   * Future v2 Extension Hooks (Hand Pose + Hand Position + Voice):
   * --------------------------------------------------------------
   * When your PICO Space arrives, we will read:
   *   const hand = inputSource.hand; // 25 WebXR joints (wrist, index-finger-tip, etc.)
   * and check:
   *   1) Hand Position: Is the hand raised in front of the user's chest/eye line?
   *   2) Hand Pose:     Gojo's Unlimited Void sign (index + middle up/crossed, ring + pinky curled)
   *   3) Voice Trigger: Web Speech API or your Python Whisper/LLM backend hearing "Domain Expansion"
   * When matched, it simply calls `onToggleDomain('hand+voice')`!
   */
  return {
    controllers: [controller0, controller1],
  };
}
