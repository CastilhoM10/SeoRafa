/**
 * Where the visitor is "looking", -1…1 on both axes: the mouse on desktop, the tilt of the
 * phone where the browser exposes it without a permission prompt (Android). Shared by every
 * 3D stage; listeners are added once.
 */
export const pointer = { x: 0, y: 0 };

let users = 0;
const onMove = (e: PointerEvent) => {
  if (e.pointerType !== 'mouse') return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
};
const onTilt = (e: DeviceOrientationEvent) => {
  if (e.gamma === null || e.beta === null) return;
  pointer.x = Math.max(-1, Math.min(1, e.gamma / 30));
  pointer.y = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
};

export function trackPointer() {
  if (users++ === 0) {
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('deviceorientation', onTilt, { passive: true });
  }
  return () => {
    if (--users === 0) {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('deviceorientation', onTilt);
    }
  };
}
