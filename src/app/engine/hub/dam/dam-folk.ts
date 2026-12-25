import type { IslandNpc } from "../island";
import { GROUND, LOW, onMap } from "./dam-layout";

/** Maître Quenotte, le chef de chantier : un castor de la taille des gens, casque et plan */
const [X, Y] = onMap(GROUND.beavers.chief.x, GROUND.beavers.chief.y);
export const CHIEF = {
  id: "quenotte-barrage",
  x: X,
  y: Y,
  z: LOW,
  /** Où il regarde (rad, monde : 0 vers l'est, + vers le nord) */
  turn: 1.9,
  /** Sa hauteur, casque compris (px) */
  tall: 13,
  name: "Maître Quenotte, chef de chantier",
  nameEn: "Master Quenotte, site foreman",
  lines: [
    "Bienvenue au Grand Barrage ! Quatre mille rondins, zéro clou, et un seul plan. Je l'ai mangé.",
    "La crête se roule d'un bout à l'autre. Les fuites sont d'origine : un barrage qui ne fuit pas, c'est un mur.",
    "Au milieu de la crête, vers l'est, prenez la gouttière à rondins. En sept secondes et bien posé dans la cible de sciure, je vous signe un bon de sortie. En or.",
    "La hutte a deux portes. Une pour entrer, une pour dire qu'on n'est pas là.",
    "Le grand qui dort sur la berge, c'est l'équipe de nuit. Celui qui tape l'eau, c'est la sirène de midi. Il est rarement midi.",
    "Le garde-manger est creusé dans la berge de l'est. Trop petit pour un kart. Enfin, pour un kart de cette taille.",
  ],
  linesEn: [
    "Welcome to the Great Dam! Four thousand logs, no nails, and a single blueprint. I ate it.",
    "You can drive the crest from end to end. The leaks are original: a dam that doesn't leak is a wall.",
    "Halfway along the crest, to the east, take the log flume. Seven seconds and a clean landing on the sawdust target, and I'll sign you off. In gold.",
    "The lodge has two doors. One to come in, one to say we're not home.",
    "The big one asleep on the bank is the night shift. The one slapping the water is the noon whistle. It is rarely noon.",
    "The larder is dug into the east bank. Too small for a kart. Well, for a kart that size.",
  ],
} as const;

/** Avec les autres personnages de l'île */
export function damNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, tall, lines, linesEn } = CHIEF;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: tall,
      view: [x - 12, y - 28],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
