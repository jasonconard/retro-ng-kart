/**
 * A point of the 3D world on the HUD's layer (the arena's marks, the pilots' tags):
 * where it projects, or pinned on the screen's edge toward it when out of view (behind
 * the camera: the other way). Shared so the marks and the tags agree; no allocation
 * (the caller's `pin` filled in).
 */
export interface ScreenPin {
  /** On the layer (px) */
  x: number;
  y: number;
  /** Out of view (pinned on the edge) */
  out: boolean;
  /** Pinned: the way to it from the screen's middle (degrees, 0 to the right) */
  toward: number;
}

export function newPin(): ScreenPin {
  return { x: 0, y: 0, out: false, toward: 0 };
}

/**
 * `nx`, `ny`, `nz`: the point projected (Vector3.project: -1..1 in view, nz > 1 behind
 * the camera); `box` the canvas, `host` the layer (their client rects' left, top);
 * `margin` kept from the edges when pinned
 */
export function pinToScreen(
  nx: number,
  ny: number,
  nz: number,
  box: { left: number; top: number; width: number; height: number },
  host: { left: number; top: number },
  margin: number,
  pin: ScreenPin
): ScreenPin {
  const behind = nz > 1;
  const x = behind ? -nx : nx;
  const y = behind ? -ny : ny;
  const out = behind || Math.abs(x) > 1 || Math.abs(y) > 1;
  let px = box.left - host.left + (x + 1) * 0.5 * box.width;
  let py = box.top - host.top + (1 - y) * 0.5 * box.height;
  if (out) {
    // Pinned on the edge, toward it
    const cx = box.width / 2;
    const cy = box.height / 2;
    const dx = px - cx;
    const dy = py - cy;
    const k = Math.min(
      (cx - margin) / Math.max(1, Math.abs(dx)),
      (cy - margin) / Math.max(1, Math.abs(dy))
    );
    px = cx + dx * k;
    py = cy + dy * k;
    pin.toward = (Math.atan2(dy, dx) * 180) / Math.PI;
  }
  pin.x = px;
  pin.y = py;
  pin.out = out;
  return pin;
}
