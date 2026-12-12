/**
 * Unified Trigger Controller (Desktop + Controllers + Bare-Hand PICO Space Pro)
 * -----------------------------------------------------------------------------
 * Supports:
 *   1. Desktop UI Button & Spacebar
 *   2. WebXR System Pinch / Controller `selectstart` (works with bare-hand gaze+pinch!)
 *   3. Works seamlessly alongside `handTracker.js` (25-joint skeletal pinch & Gojo sign)
 */
export function setupTriggerController({
  renderer,
  expandBtn,
  onToggleDomain,
  onResetCamera,
  onToggleMute,
  onToggleInspector,
  onXRSelectNotify,
}) {
  // 1. Desktop UI button trigger
  expandBtn.addEventListener('click', () => {
    onToggleDomain('ui-button');
  });

  // 2. Keyboard shortcuts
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

  // 3. WebXR system select (fires on bare-hand pinch on PICO OS 6 AND on VR controllers!)
  const controller0 = renderer.xr.getController(0);
  const controller1 = renderer.xr.getController(1);

  const handleXRSelect = (label) => {
    if (onXRSelectNotify) onXRSelectNotify();
    onToggleDomain(label);
  };

  controller0.addEventListener('selectstart', () => handleXRSelect('xr-pinch-or-trigger-0'));
  controller1.addEventListener('selectstart', () => handleXRSelect('xr-pinch-or-trigger-1'));

  return {
    controllers: [controller0, controller1],
  };
}
