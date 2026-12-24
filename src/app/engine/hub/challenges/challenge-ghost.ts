/**
 * Le fantôme d'un contre-la-montre : le meilleur passage du joueur, rejoué en kart
 * translucide pendant les suivants (désactivable : la pause, Progression).
 *
 * Enregistré 10 fois par seconde (x, y, hauteur, cap), gardé compact : le départ en
 * clair, puis 4 octets par point (les écarts arrondis au px en x, y, hauteur, sur un
 * octet signé chacun, et le cap sur un octet), en base64 : ~40 octets par seconde,
 * ~4 Ko pour un parcours de 100 s (localStorage `retro-ng-kart.ghosts.v1`).
 */

export const GHOSTS_STORAGE_KEY = "retro-ng-kart.ghosts.v1";
/** Un point tous les… (s) */
export const GHOST_STEP = 0.1;
/** Au plus (s) : au-delà, l'enregistrement s'arrête (le fantôme s'arrête là) */
export const GHOST_MAX = 300;

export interface GhostPoint {
  x: number;
  y: number;
  h: number;
  /** Cap (degrés, celui du kart) */
  rotation: number;
}

export interface GhostSave {
  v: 1;
  x: number;
  y: number;
  h: number;
  /** Les points suivants, codés (base64) */
  data: string;
}

/** Le passage en cours : un point tous les GHOST_STEP s de son chrono */
export class GhostRecorder {
  readonly points: GhostPoint[] = [];

  /** Le kart à `elapsed` s du départ : gardé s'il est temps d'un nouveau point */
  record(elapsed: number, point: GhostPoint) {
    const due = Math.round(elapsed / GHOST_STEP);
    if (due >= this.points.length && elapsed <= GHOST_MAX) {
      while (this.points.length <= due) {
        this.points.push({ ...point });
      }
    }
  }
}

const clamp8 = (v: number) => Math.max(-127, Math.min(127, v));

export function encodeGhost(points: readonly GhostPoint[]): GhostSave | null {
  if (points.length === 0) {
    return null;
  }
  const first = points[0];
  let x = Math.round(first.x);
  let y = Math.round(first.y);
  let h = Math.round(first.h);
  const bytes = new Uint8Array((points.length - 1) * 4);
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const dx = clamp8(Math.round(p.x) - x);
    const dy = clamp8(Math.round(p.y) - y);
    const dh = clamp8(Math.round(p.h) - h);
    x += dx;
    y += dy;
    h += dh;
    const k = (i - 1) * 4;
    bytes[k] = dx & 0xff;
    bytes[k + 1] = dy & 0xff;
    bytes[k + 2] = dh & 0xff;
    bytes[k + 3] =
      Math.round((((p.rotation % 360) + 360) % 360) * (256 / 360)) & 0xff;
  }
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return {
    v: 1,
    x: Math.round(first.x),
    y: Math.round(first.y),
    h: Math.round(first.h),
    data: btoa(binary),
  };
}

export function decodeGhost(save: unknown): GhostPoint[] | null {
  const s = save as Partial<GhostSave> | null;
  if (
    !s ||
    s.v !== 1 ||
    ![s.x, s.y, s.h].every(Number.isFinite) ||
    typeof s.data !== "string"
  ) {
    return null;
  }
  let binary: string;
  try {
    binary = atob(s.data);
  } catch {
    return null;
  }
  const signed = (b: number) => (b > 127 ? b - 256 : b);
  let x = s.x!;
  let y = s.y!;
  let h = s.h!;
  const out: GhostPoint[] = [{ x, y, h, rotation: 0 }];
  for (let k = 0; k + 3 < binary.length; k += 4) {
    x += signed(binary.charCodeAt(k));
    y += signed(binary.charCodeAt(k + 1));
    h += signed(binary.charCodeAt(k + 2));
    out.push({ x, y, h, rotation: (binary.charCodeAt(k + 3) * 360) / 256 });
  }
  // (le premier point regarde comme le deuxième)
  out[0].rotation = out[1]?.rotation ?? 0;
  return out;
}

/** Où est le fantôme à `elapsed` s (entre deux points) ; null : fini */
export function ghostAt(
  points: readonly GhostPoint[],
  elapsed: number
): GhostPoint | null {
  const at = elapsed / GHOST_STEP;
  const i = Math.floor(at);
  if (i < 0 || i >= points.length - 1) {
    return null;
  }
  const a = points[i];
  const b = points[i + 1];
  const t = at - i;
  const turn = ((((b.rotation - a.rotation) % 360) + 540) % 360) - 180;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    h: a.h + (b.h - a.h) * t,
    rotation: (a.rotation + turn * t + 360) % 360,
  };
}
