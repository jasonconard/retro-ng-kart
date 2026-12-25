import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";
import { type OnWay, WAY_HALF, along } from "./torii-layout";

/**
 * Le monde de l'allée : deux gardiens qui parlent (hub-talk.ts), des promeneurs au bord
 * du chemin, une ombrelle de papier sur la tête. Le modèle des habitants, à leurs couleurs.
 */

const look = (
  tunic: string,
  tunicDark: string,
  hat: string,
  hatDark: string
): VillagerLook => ({ tunic, tunicDark, hat, hatDark });

export interface Keeper {
  id: string;
  name: string;
  nameEn: string;
  x: number;
  y: number;
  z: number;
  /** Où il regarde (rad, monde : 0 vers le nord, + vers l'ouest) */
  turn: number;
  size: number;
  look: VillagerLook;
  lines: readonly string[];
  linesEn: readonly string[];
}

export const KEEPERS: readonly Keeper[] = [
  // (au bord de la plage, en face du gué et du torii géant)
  {
    id: "toriis-suzu",
    name: "Grand-mère Suzu",
    nameEn: "Granny Suzu",
    x: 8640,
    y: 1457,
    z: 14,
    turn: -0.4,
    size: 0.95,
    look: look("#c23b2a", "#93291c", "#f3e9d2", "#c9b994"),
    lines: [
      "Mille toriis ? J'en ai compté cent quarante, puis je me suis endormie. Ça marche mieux que les moutons.",
      "Il y a sept cloches sur la côte. Passe dessous, elles font le reste. Le gong, lui, attend sur son îlot.",
      "Quand les sept ont sonné, le grand torii se réveille. La dernière fois, il a payé en pièces.",
      "Le gué est juste là. L'eau est froide, mais elle ne mord pas. Les crabes, si.",
      "Pourquoi un torii dans la mer ? Il était à sec quand on l'a commencé. On a eu du retard.",
    ],
    linesEn: [
      "A thousand torii? I counted a hundred and forty, then fell asleep. Works better than sheep.",
      "There are seven bells along the coast. Drive under, they do the rest. The gong waits on its islet.",
      "Once all seven have rung, the great torii wakes up. Last time, it paid in coins.",
      "The ford is right there. The water is cold, but it does not bite. The crabs do.",
      "Why a torii in the sea? It was dry when we started. We ran a little late.",
    ],
  },
  // (dans la cour de la pagode)
  {
    id: "toriis-koma",
    name: "Frère Koma",
    nameEn: "Brother Koma",
    x: 6826,
    y: 1899,
    z: 48,
    turn: -1.9,
    size: 0.85,
    look: look("#e0a53a", "#b07d24", "#5a4636", "#3f3026"),
    lines: [
      "Bienvenue à la pagode du cap. Cinq étages, aucun escalier. L'architecte n'aimait pas monter.",
      "Au bout de la cour, des rochers plats traversent la baie. Plein gaz jusqu'au bout, ou plouf.",
      "Un pilier sur trois penche. Les deux autres font semblant de ne rien voir.",
      "Sur la plage, un rocher garde une offrande tout en haut. Il faut des griffes, ou beaucoup de foi.",
      "La nuit, on pose des lanternes sur l'eau. Le matin, on les cherche.",
    ],
    linesEn: [
      "Welcome to the pagoda on the cape. Five floors, no stairs. The architect disliked climbing.",
      "Past the courtyard, flat rocks cross the bay. Full throttle to the end, or splash.",
      "One pillar in three is leaning. The other two pretend not to notice.",
      "On the beach, a rock keeps an offering right at the top. You need claws, or a lot of faith.",
      "At night we set lanterns on the water. In the morning we go looking for them.",
    ],
  },
];

/** Avec les autres personnages de l'île */
export function toriiNpcs(): IslandNpc[] {
  return KEEPERS.map(
    ({ id, name, nameEn, x, y, turn, size, lines, linesEn }) => ({
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [x - Math.sin(turn) * 30, y - Math.cos(turn) * 30],
      lines: [...lines],
      linesEn: [...linesEn],
    })
  );
}

/** Un promeneur : de `from` à `to` le long de l'allée, et retour, à son pas (px par s) */
export interface Stroller {
  from: number;
  to: number;
  off: number;
  speed: number;
  start: number;
  size: number;
  look: VillagerLook;
}
const SIDE = WAY_HALF + 2;
export const STROLLERS: readonly Stroller[] = [
  {
    from: 440,
    to: 680,
    off: SIDE,
    speed: 6,
    start: 0,
    size: ADULT,
    look: look("#5b7fb8", "#4a6a9e", "#f3e9d2", "#c9b994"),
  },
  {
    from: 1171,
    to: 1561,
    off: -SIDE,
    speed: 5,
    start: 120,
    size: ADULT,
    look: look("#8a4f7d", "#693a5f", "#e8b64a", "#b98c30"),
  },
  {
    from: 1181,
    to: 1281,
    off: SIDE,
    speed: 9,
    start: 30,
    size: CHILD,
    look: look("#e07a9a", "#b85a7a", "#c23b2a", "#93291c"),
  },
  {
    from: 2131,
    to: 2561,
    off: -SIDE,
    speed: 5.5,
    start: 60,
    size: ADULT,
    look: look("#3d8b5f", "#2d6a48", "#d8c07a", "#a8904e"),
  },
  {
    from: 2601,
    to: 3001,
    off: SIDE,
    speed: 6.5,
    start: 200,
    size: ADULT,
    look: look("#c9573a", "#9a3f28", "#5b6a78", "#434f5a"),
  },
];

/** Où il en est, à cet instant ; son cap (il fait demi-tour au bout) */
export function strollerAt(one: Stroller, time: number): OnWay {
  const long = one.to - one.from;
  const d = (one.start + time * one.speed) % (2 * long);
  const back = d > long;
  const at = along(one.from + (back ? 2 * long - d : d), one.off);
  return back ? { ...at, way: at.way + Math.PI } : at;
}
