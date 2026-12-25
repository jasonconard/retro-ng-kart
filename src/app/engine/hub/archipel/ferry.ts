/**
 * La navette de l'archipel : un ponton sur la plage du sud de la grande île, un autre
 * sur la plage nord de l'île construite, en face ; un bateau amarré à chacun. Les
 * pontons sont des tabliers de planches comme ceux de l'île (hub-decks.ts,
 * hub-tunnels.ts) ; les bateaux : ferry-view.ts.
 */
import type { IslandDeck } from "../hub-platforms";
import { PLOTS } from "./plot";
import { PLOT_SIZE, offShore } from "./plot-shape";

export type DockId = "home" | "plot";

export interface Dock {
  id: DockId;
  /** Son pied sur la plage (px de la carte), la hauteur du sable là */
  x: number;
  y: number;
  h: number;
  /** Vers le large (degrés, 0 = sud) */
  dir: 0 | 180;
}

const HALF = 20;
const RIM = 2;
const STEP = 16;
const SEGMENTS = 15;
/** La hauteur des planches au-dessus de l'eau, atteinte sur les premiers segments */
const DECK = 6.5;
const RAMP = 5;
/** On embarque passé ce segment */
const BOARD = 4;
const FOOT_BACK = 24;
/** Le bout d'un ponton, au large de la côte (px) */
export const PIER_REACH = SEGMENTS * STEP;

/** Le milieu de l'île construite, le haut de sa case (px de la carte) */
export const PLOT_AT = {
  x: (PLOTS[0].rx + 0.5) * PLOT_SIZE,
  y: (PLOTS[0].ry + 0.5) * PLOT_SIZE,
};

const north = offShore(-Math.PI / 2, -FOOT_BACK);

export const DOCKS: readonly Dock[] = [
  { id: "home", x: PLOT_AT.x, y: 18_640, h: 2.7, dir: 0 },
  {
    id: "plot",
    x: PLOT_AT.x + north.x,
    y: PLOT_AT.y + north.y,
    h: 4.4,
    dir: 180,
  },
];

const seaward = (dock: Dock) => (dock.dir === 0 ? 1 : -1);

function pier(dock: Dock): IslandDeck {
  const way = seaward(dock);
  const line = Array.from({ length: SEGMENTS + 1 }, (_, k) => {
    const t = Math.min(1, k / RAMP);
    const h = dock.h - 0.4 + (DECK - dock.h + 0.4) * t * t * (3 - 2 * t);
    return [dock.x, dock.y + way * k * STEP, h] as [number, number, number];
  });
  const out = HALF + 1;
  return {
    id: `navette-${dock.id}`,
    style: "trestle",
    half: HALF,
    rim: RIM,
    line,
    // (ouvert au pied ; le bout fermé par la rambarde des deux côtés seulement)
    rails: [[RAMP, SEGMENTS, 3]],
    piers: [6, 9, 12, 15].map((k) => {
      const [x, y, h] = line[k];
      return [x, y, h, x + way * out, y, -9, x - way * out, y, -9];
    }),
  };
}

export const ferryDecks = (): IslandDeck[] => DOCKS.map((dock) => pier(dock));

/** Le ponton où se trouve le kart, assez loin pour embarquer ; null : aucun */
export function dockAt(x: number, y: number): DockId | null {
  for (const dock of DOCKS) {
    const along = (y - dock.y) * seaward(dock);
    if (
      Math.abs(x - dock.x) <= HALF + RIM &&
      along >= BOARD * STEP &&
      along <= (SEGMENTS + 1) * STEP
    ) {
      return dock.id;
    }
  }
  return null;
}

/** Où l'on débarque : au pied du ponton, le dos à la mer */
export function landing(id: DockId): {
  x: number;
  y: number;
  rotation: number;
} {
  const dock = DOCKS.find((one) => one.id === id);
  return {
    x: dock.x,
    y: dock.y - seaward(dock) * 20,
    rotation: (dock.dir + 180) % 360,
  };
}

/** Le bateau de chaque ponton : le long du bout, l'avant vers le large */
export const BERTHS = DOCKS.map((dock) => ({
  x: dock.x + seaward(dock) * (HALF + RIM + 21),
  y: dock.y + seaward(dock) * (SEGMENTS - 3) * STEP,
  /** Son avant (rad, monde : 0 = nord) */
  turn: dock.dir === 0 ? Math.PI : 0,
}));
