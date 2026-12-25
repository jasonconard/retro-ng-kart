/**
 * La caméra de l'accueil de l'archipel : les cinq emplacements d'un coup, vus du sud,
 * dans la part de l'image que laissent la barre et les panneaux. Repères : px de la
 * carte, hauteurs en px ; dans l'image, de 0 à 1 depuis son coin haut gauche.
 */
import type { Eye } from "./build-camera";
import { PLOTS, plotMiddle } from "./plot";
import { offShore } from "./plot-shape";

/** La part libre de l'image */
export interface FreePart {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const HOME_FOV = 40;
const PITCH = (56 * Math.PI) / 180;
const [SIN, COS] = [Math.sin(PITCH), Math.cos(PITCH)];
const TAN = Math.tan((HOME_FOV * Math.PI) / 360);
/** L'eau montrée autour des îles (px) */
const AROUND = 130;
const CORNERS = 24;
const TRIES = 24;

/** Le tour d'un emplacement, à `past` px de sa côte */
export const plotRing = (
  at: number,
  past: number,
  corners = CORNERS
): { x: number; y: number }[] => {
  const middle = plotMiddle(at);
  return Array.from({ length: corners }, (_, k) => {
    const { x, y } = offShore(at, (k / corners) * 2 * Math.PI, past);
    return { x: middle.x + x, y: middle.y + y };
  });
};

const RINGS = PLOTS.flatMap((_, k) => plotRing(k, AROUND));

export class HomeCamera {
  /** Le point regardé, sur la mer ; la distance de l'œil */
  x = 0;
  y = 0;
  distance = 1;
  private aspect = 1;

  constructor() {
    this.frame({ left: 0, top: 0, right: 1, bottom: 1 }, 16 / 9);
  }

  /** Les cinq emplacements dans cette part d'une image de ces proportions */
  frame(free: FreePart, aspect: number) {
    this.aspect = aspect;
    const middle = { x: 0, y: 0 };
    for (const { x, y } of RINGS) {
      middle.x += x / RINGS.length;
      middle.y += y / RINGS.length;
    }
    this.x = middle.x;
    this.y = middle.y;
    this.distance = 9000;
    const wide = free.right - free.left;
    const tall = free.bottom - free.top;
    const at = { x: 0, y: 0 };
    for (let k = 0; k < TRIES; k++) {
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const point of RINGS) {
        this.seen(point.x, point.y, at);
        x0 = Math.min(x0, at.x);
        x1 = Math.max(x1, at.x);
        y0 = Math.min(y0, at.y);
        y1 = Math.max(y1, at.y);
      }
      this.distance *= Math.max((x1 - x0) / wide, (y1 - y0) / tall);
      const image = 2 * TAN * this.distance;
      this.x += ((x0 + x1 - free.left - free.right) / 2) * image * aspect;
      this.y += (((y0 + y1 - free.top - free.bottom) / 2) * image) / SIN;
    }
  }

  /** Où se voit un point de la mer, dans l'image */
  seen(x: number, y: number, out: { x: number; y: number }) {
    const [dx, dy] = [x - this.x, y - this.y];
    const image = 2 * TAN * (this.distance - COS * dy);
    out.x = 0.5 + dx / (image * this.aspect);
    out.y = 0.5 + (SIN * dy) / image;
  }

  /** Où est l'œil */
  eye(out: Eye): Eye {
    out.x = this.x;
    out.y = this.y + COS * this.distance;
    out.z = SIN * this.distance;
    return out;
  }
}
