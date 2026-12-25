/**
 * La caméra de la construction : au-dessus de l'île, autour d'un point qu'on déplace.
 * Repères : px de la carte depuis le milieu de l'île, caps en degrés ; au cap 180 (le
 * nord), la caméra est au sud et regarde vers le nord.
 */
import type { PlotBase } from "./track-line";

export interface Eye {
  x: number;
  y: number;
  z: number;
}

const PITCH = { min: 28, max: 86 };
const DISTANCE = { min: 380, max: 2300 };
/** Le point regardé reste au-dessus de l'île (px depuis son milieu) */
const REACH = 900;
const HOME = { x: 0, y: 190, yaw: 180, pitch: 56, distance: 2150 };

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export class BuildCamera {
  x = HOME.x;
  y = HOME.y;
  yaw = HOME.yaw;
  pitch = HOME.pitch;
  distance = HOME.distance;
  /** Pas plus loin que ce que voit la caméra (un téléphone : moins) */
  limit = Infinity;

  /** Toute l'île dans l'image */
  home() {
    Object.assign(this, HOME);
  }

  turn(yaw: number, pitch = 0) {
    this.yaw = (((this.yaw + yaw) % 360) + 360) % 360;
    this.pitch = clamp(this.pitch + pitch, PITCH.min, PITCH.max);
  }

  /** Plus près (moins de 1) ou plus loin */
  zoom(factor: number) {
    this.distance = clamp(
      Math.min(this.distance, this.limit) * factor,
      DISTANCE.min,
      DISTANCE.max
    );
  }

  /** Vers la droite de l'image, vers son fond (px de la carte) */
  pan(right: number, forward: number) {
    const angle = (this.yaw * Math.PI) / 180;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    // (la droite d'un cap : l'opposé de sa gauche, (cos, -sin))
    this.x = clamp(this.x + sin * forward - cos * right, -REACH, REACH);
    this.y = clamp(this.y + cos * forward + sin * right, -REACH, REACH);
  }

  /** Où est l'œil (px de la carte, hauteur) */
  eye(base: PlotBase, out: Eye): Eye {
    const angle = (this.yaw * Math.PI) / 180;
    const pitch = (this.pitch * Math.PI) / 180;
    const distance = Math.min(this.distance, this.limit);
    const back = Math.cos(pitch) * distance;
    out.x = base.x + this.x - Math.sin(angle) * back;
    out.y = base.y + this.y - Math.cos(angle) * back;
    out.z = base.h + Math.sin(pitch) * distance;
    return out;
  }
}

/** Où un rayon parti de l'œil coupe le plan à la hauteur `h` ; null : jamais */
export function onPlane(
  eye: Eye,
  way: Eye,
  h: number
): { x: number; y: number } | null {
  if (way.z >= -1e-4) {
    return null;
  }
  const t = (h - eye.z) / way.z;
  return t > 0 ? { x: eye.x + way.x * t, y: eye.y + way.y * t } : null;
}
