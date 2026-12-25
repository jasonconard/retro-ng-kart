/**
 * La navette de l'archipel : un ponton sur la plage du sud de la grande île, un autre
 * sur la plage nord de chaque île construite ; un bateau amarré à chacun. Les pontons
 * sont des tabliers de planches comme ceux de l'île (hub-decks.ts, hub-tunnels.ts) ;
 * celui d'une île construite n'est là que si elle est à soi (hub-archipel.ts). Les
 * bateaux : ferry-view.ts.
 */
import type { IslandDeck } from "../hub-platforms";
import { PLOTS, plotMiddle } from "./plot";
import { DOCK_Y, shoreDistance } from "./plot-shape";

/** La grande île, ou l'île construite (son id, plot.ts) */
export type DockId = string;
export const HOME = "home";

export interface Dock {
  id: DockId;
  /** Son pied sur la plage (px de la carte), la hauteur du sable là */
  x: number;
  y: number;
  h: number;
  /** Vers le large (degrés, 0 = sud) */
  dir: 0 | 180;
  /** Sa longueur, en morceaux de STEP px */
  segments: number;
}

const HALF = 20;
const RIM = 2;
const STEP = 16;
const SEGMENTS = 15;
/** Une autre île en face : un ponton de la moitié, tant de mer libre au bout (px) */
const SHORT = 8;
const STRAIT = 160;
/** La hauteur des planches au-dessus de l'eau, atteinte sur les premiers segments */
const DECK = 6.5;
const RAMP = 5;
/** On embarque passé ce segment */
const BOARD = 4;
/** Un pilier à ces morceaux-là, et un au bout */
const PIERS = [6, 9, 12];
/** Le bout d'un ponton, au large de la côte (px) */
export const PIER_REACH = SEGMENTS * STEP;

/** L'île du prélude : son milieu, d'ouest en est, et sa côte sud (px de la carte) */
const PRELUDE = { from: 9500, to: 12_600, middle: 21_260, south: 22_640 };

export const HOME_DOCK: Dock = {
  id: HOME,
  x: 15_360,
  y: 18_640,
  h: 2.7,
  dir: 0,
  segments: SEGMENTS,
};

/** Le ponton de chaque emplacement, dans leur ordre */
export const PLOT_DOCKS: readonly Dock[] = PLOTS.map((plot, k) => {
  const { x, y } = plotMiddle(k);
  // (une autre île juste au nord, ou le prélude : le détroit reste ouvert aux bateaux)
  const end = y + DOCK_Y - SEGMENTS * STEP;
  const { from, to, middle, south } = PRELUDE;
  const strait =
    (x > from && x < to && end > middle && end < south + STRAIT) ||
    PLOTS.some(
      (other) =>
        other !== plot &&
        shoreDistance(other.coast, x - other.x, end - other.y) > -STRAIT
    );
  return {
    id: plot.id,
    x,
    y: y + DOCK_Y,
    h: 4.4,
    dir: 180,
    segments: strait ? SHORT : SEGMENTS,
  };
});

export const DOCKS: readonly Dock[] = [HOME_DOCK, ...PLOT_DOCKS];

const seaward = (dock: Dock) => (dock.dir === 0 ? 1 : -1);

/** Le tablier d'un ponton */
export function pier(dock: Dock): IslandDeck {
  const way = seaward(dock);
  const { segments } = dock;
  const line = Array.from({ length: segments + 1 }, (_, k) => {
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
    rails: [[RAMP, segments, 3]],
    piers: [...PIERS.filter((k) => k < segments - 1), segments].map((k) => {
      const [x, y, h] = line[k];
      return [x, y, h, x + way * out, y, -9, x - way * out, y, -9];
    }),
  };
}

/** Celui de la grande île : là dès le chargement */
export const ferryDecks = (): IslandDeck[] => [pier(HOME_DOCK)];

/**
 * Le ponton où se trouve le kart, assez loin pour embarquer (`count` : autant d'îles à
 * soi) ; null : aucun
 */
export function dockAt(x: number, y: number, count: number): DockId | null {
  for (let k = 0; k <= count && k < DOCKS.length; k++) {
    const dock = DOCKS[k];
    const along = (y - dock.y) * seaward(dock);
    if (
      Math.abs(x - dock.x) <= HALF + RIM &&
      along >= BOARD * STEP &&
      along <= (dock.segments + 1) * STEP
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

/** Le bateau d'un ponton : le long du bout, l'avant vers le large */
export const berthOf = (dock: Dock) => ({
  x: dock.x + seaward(dock) * (HALF + RIM + 21),
  y: dock.y + seaward(dock) * (dock.segments - 3) * STEP,
  /** Son avant (rad, monde : 0 = nord) */
  turn: dock.dir === 0 ? Math.PI : 0,
});
