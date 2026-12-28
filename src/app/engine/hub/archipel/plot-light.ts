import type { Glow } from "../hub-glow";
import type { Decor } from "./decor";
import { decorInfo } from "./decor-catalog";
import type { PlotBase } from "./track-line";

/**
 * La lumière des décors posés sur une île construite : une flaque par décor lumineux,
 * dans la carte des lueurs (hub-glow.ts). Douce de jour, forte la nuit, comme celles de
 * l'île.
 */

type Rgb = readonly [number, number, number];
interface Lamp {
  color: Rgb;
  power: number;
  /** À la taille de départ (px) */
  spread: number;
  /** Le milieu de sa flaque, devant lui (px) : un projecteur éclaire où il regarde */
  ahead?: number;
  /** La couleur de chaque variante (son rang), si elle change */
  hues?: readonly Rgb[];
}

const WARM: Rgb = [255, 190, 104];
const FLAME: Rgb = [255, 160, 84];
const PAPER: Rgb = [255, 158, 108];
const WHITE: Rgb = [255, 236, 200];
const GREEN: Rgb = [57, 255, 122];
const CYAN: Rgb = [46, 230, 214];
const VIOLET: Rgb = [155, 92, 255];
const PINK: Rgb = [255, 79, 216];
const ORANGE: Rgb = [255, 138, 42];
const YELLOW: Rgb = [255, 225, 74];

const lamp = (
  color: Rgb,
  power: number,
  spread: number,
  more: Pick<Lamp, "ahead" | "hues"> = {}
): Lamp => ({ color, power, spread, ...more });

export const DECOR_LIGHTS: Readonly<Record<string, Lamp>> = {
  // Les luminaires
  roadLantern: lamp(WARM, 1, 58),
  paperLantern: lamp(PAPER, 1.1, 56),
  orangeLantern: lamp(ORANGE, 1, 54),
  fireBowl: lamp(FLAME, 1.2, 62),
  workLight: lamp(WHITE, 1.5, 80, { ahead: 62 }),
  streetLamp: lamp(WHITE, 1.5, 78),
  trafficLight: lamp(YELLOW, 0.35, 36),
  neonEdge: lamp(CYAN, 0.6, 34, { hues: [CYAN, PINK] }),
  neonArrows: lamp(CYAN, 0.6, 38, { hues: [CYAN, PINK] }),
  buoy: lamp(YELLOW, 0.4, 40),
  // La fête
  bulbs: lamp(WARM, 1, 62),
  dancefloor: lamp(WARM, 1, 66),
  campfire: lamp(FLAME, 1.4, 70),
  tiki: lamp(FLAME, 0.8, 48),
  gazebo: lamp(WARM, 0.8, 60),
  // Ce qui luit
  giantShroom: lamp(CYAN, 0.9, 74, {
    hues: [VIOLET, CYAN, GREEN, PINK, ORANGE, YELLOW],
  }),
  crystals: lamp(CYAN, 0.7, 50, {
    hues: [VIOLET, CYAN, PINK, GREEN, [255, 70, 70], [74, 134, 255]],
  }),
  shroomTree: lamp(CYAN, 0.9, 110),
  // Les fenêtres
  house: lamp(WARM, 0.45, 58),
  cottage: lamp(WARM, 0.45, 52),
  chalet: lamp(WARM, 0.45, 56),
  diner: lamp(PINK, 0.7, 58),
  marsDome: lamp(CYAN, 0.5, 58),
  shop: lamp(WHITE, 0.6, 70),
  townHouses: lamp(WARM, 0.5, 66),
  grandstand: lamp(WHITE, 1, 100, { ahead: 40 }),
  lighthouse: lamp(WHITE, 1, 100),
};

/** Les flaques d'une île (px de la carte) */
export function plotGlows(base: PlotBase, decor: readonly Decor[]): Glow[] {
  return decor.flatMap((one) => {
    const light = DECOR_LIGHTS[one.kind];
    if (!light) {
      return [];
    }
    const size = one.scale / decorInfo(one.kind).scale[2];
    const ahead = (light.ahead ?? 0) * size;
    const angle = (one.dir * Math.PI) / 180;
    return [
      {
        x: Math.round(base.x + one.x + Math.sin(angle) * ahead),
        y: Math.round(base.y + one.y + Math.cos(angle) * ahead),
        color: light.hues?.[one.variant] ?? light.color,
        power: light.power,
        spread: Math.round(light.spread * size),
      },
    ];
  });
}
