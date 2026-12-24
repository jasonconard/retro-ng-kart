import type { DeepGround } from "../deep-ground";
import type { DeepDecor } from "../deep-scatter";
import {
  AQUEDUCT,
  CITY_HIGH,
  CITY_TRACK,
  CITY_VENTS,
  FALLEN,
  SPIRAL,
  START_ARCH,
  WINDOW_TOWER,
  cityIndex,
  cityWay,
} from "./city-course";

/**
 * Où la Cité engloutie est bâtie : ses monuments, sur le tracé et tournés comme lui, et
 * ses quartiers en ruine, de part et d'autre. Pur, sans three.js.
 */

/** Le tour d'un modèle (rad) pour regarder dans le sens du tracé, là */
function along(u: number, v: number): number {
  const way = cityWay(CITY_TRACK, cityIndex(CITY_TRACK, u, v));
  return Math.atan2(-way.y, way.x);
}

type Quarter = readonly [
  kind:
    | "cite-maison"
    | "cite-rotonde"
    | "cite-obelisque"
    | "cite-facade"
    | "cite-soupirail",
  u: number,
  v: number,
  /** Son tour (degrés, dans le sens du compas inversé, 0 : l'est) */
  turn: number,
  scale?: number,
];

const QUARTERS: readonly Quarter[] = [
  // LE SUD, le long de la ligne droite du départ
  ["cite-facade", 2005, 1228, 270, 1.05],
  ["cite-maison", 1905, 1222, 12],
  ["cite-maison", 1752, 1196, 340, 0.9],
  ["cite-obelisque", 2150, 1218, 0],
  ["cite-maison", 2236, 1212, 24, 1.1],
  ["cite-maison", 2160, 1050, 165, 0.85],
  // L'OUEST, au-dessus du Dormeur et vers la tour aux fenêtres
  ["cite-rotonde", 1606, 1082, 0, 0.9],
  ["cite-obelisque", 1560, 980, 30, 1.15],
  ["cite-maison", 1548, 878, 82, 1.05],
  ["cite-obelisque", 1668, 742, 10, 0.9],
  ["cite-maison", 1660, 560, 100, 0.9],
  ["cite-facade", 1492, 600, 350, 0.9],
  ["cite-maison", 1512, 470, 60],
  // LE NORD, avant et après la colonne tombée
  ["cite-rotonde", 1640, 258, 0, 0.95],
  ["cite-maison", 1748, 238, 200, 0.95],
  ["cite-maison", 1826, 420, 15, 0.8],
  ["cite-facade", 1856, 246, 95, 0.9],
  ["cite-obelisque", 2030, 262, 0, 1.1],
  ["cite-maison", 2108, 256, 186],
  ["cite-maison", 2104, 430, 350, 0.85],
  // L'EST, autour de la tour de l'horloge et de l'aqueduc
  ["cite-obelisque", 2220, 262, 20],
  ["cite-maison", 2330, 288, 170, 0.9],
  ["cite-rotonde", 2478, 402, 0, 0.85],
  ["cite-maison", 2494, 520, 96, 0.95],
  ["cite-facade", 2514, 640, 176, 0.9],
  ["cite-maison", 2506, 760, 80],
  ["cite-obelisque", 2462, 838, 0, 1.05],
  ["cite-maison", 2408, 1020, 118, 0.95],
  ["cite-rotonde", 2362, 1130, 0, 0.8],
  ["cite-maison", 2250, 920, 250, 0.8],
];

export function cityBuilt(ground: DeepGround): DeepDecor[] {
  const flat = (kind: string, u: number, v: number, turn: number) => ({
    kind,
    u,
    v,
    // (les monuments comptent leurs hauteurs depuis CITY_FLOOR)
    z: -235,
    turn,
    scale: 1,
    seed: Math.round(u * 7 + v * 13),
  });
  const { from, to } = AQUEDUCT;
  return [
    flat("cite-depart", START_ARCH.u, START_ARCH.v, along(2090, 1140)),
    flat(
      "cite-fenetres",
      WINDOW_TOWER.u,
      WINDOW_TOWER.v,
      along(WINDOW_TOWER.u, WINDOW_TOWER.v)
    ),
    flat("cite-colosse", FALLEN.u, FALLEN.v, along(FALLEN.u, FALLEN.v)),
    flat("cite-horloge", SPIRAL.u, SPIRAL.v, 0),
    flat(
      "cite-aqueduc",
      (from.u + to.u) / 2,
      (from.v + to.v) / 2,
      Math.atan2(from.v - to.v, to.u - from.u)
    ),
    ...CITY_VENTS.map((vent) => ({
      ...flat("cite-soupirail", vent.u, vent.v, 0),
      z: ground.floorAt(vent.u, vent.v),
      scale: vent.r / 58,
    })),
    ...QUARTERS.map(([kind, u, v, turn, scale = 1]) => ({
      ...flat(kind, u, v, (turn * Math.PI) / 180),
      // (sur la pente : enfoncé jusqu'à son point le plus bas)
      z: Math.min(
        ...[-22, 0, 22].flatMap((a) =>
          [-22, 0, 22].map((b) => ground.floorAt(u + a, v + b))
        )
      ),
      scale,
    })),
  ];
}

/** Là où rien ne pousse : le long du tracé, quand il passe près du fond */
export function cityRooms(
  ground: DeepGround
): { u: number; v: number; r: number }[] {
  const out: { u: number; v: number; r: number }[] = [];
  for (const track of [CITY_TRACK, CITY_HIGH]) {
    for (let k = 0; k < track.length; k += 4) {
      const p = track[k];
      if (p.h - ground.floorAt(p.u, p.v) < 95) {
        out.push({ u: p.u, v: p.v, r: 44 });
      }
    }
  }
  return out;
}
