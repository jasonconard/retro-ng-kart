import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";
import { onMap, TURN } from "./relay-layout";

/** Ceux du relais : le villageois de l'île, en tenue de route ; deux parlent (hub-talk.ts) */
export interface Traveller {
  u: number;
  v: number;
  /** Où il regarde (rad, dans le repère du relais : 0 vers +v, + vers -u) */
  turn: number;
  size: number;
  look: VillagerLook;
}

const look = (
  tunic: string,
  tunicDark: string,
  hat: string,
  hatDark: string
): VillagerLook => ({ tunic, tunicDark, hat, hatDark });

const APRON = look("#c8443c", "#963029", "#fff1d6", "#d8c49c");
const OVERALL = look("#2f77a8", "#235a80", "#f2c23e", "#bf942a");
const GREEN = look("#5b8f4a", "#436c37", "#c98a4a", "#986535");
const PLUM = look("#7d5291", "#5e3d6e", "#e6d8b6", "#bdaf8c");
const SAND = look("#d9a857", "#ab8140", "#8a4a35", "#663627");
const SKY = look("#5fb0c9", "#458499", "#e0574b", "#ab4037");

/** Rosalie, l'aubergiste, au bord de la cour ; Gaston, à ses pompes */
export const ROSALIE = {
  id: "relais-rosalie",
  u: 74,
  v: -106,
  turn: 0.64,
  size: ADULT,
  look: APRON,
  name: "Rosalie Bourrasque",
  nameEn: "Rosalie Squall",
  lines: [
    "Bienvenue au Relais des Quatre Vents ! Tout le monde passe devant. Certains s'arrêtent, ce sont les meilleurs.",
    "Le poteau ne ment jamais : chaque flèche vise son lieu, au pas près. Mon grand-père a mis onze ans à le régler. Il pleuvait.",
    "Vers le sud, un ver des sables ronfle si fort que ma vaisselle se range toute seule. Va rouler sur son dos, il ne dit rien.",
    "La Foire allume mille ampoules tous les soirs. D'ici on croit à une ville. De là-bas on croit à un rêve.",
    "Ixcalune, à l'est : une pyramide que la jungle essayait de garder pour elle. On la monte en kart, on en redescend en l'air.",
    "Un avion plein d'oreillers s'est posé dans les arbres, plus loin encore. Mes clients dorment très bien depuis.",
    "Au nord-ouest, des portes rouges dans la mer. Au sud-ouest, un village qui a les pieds dans l'eau. Choisis une flèche, l'autre attendra.",
    "Les grilles de la cour ? Les quatre vents. Roule dessus, ils te portent chacun dans leur jardin. Fais les quatre, la girouette est généreuse.",
  ],
  linesEn: [
    "Welcome to the Four Winds Relay! Everyone drives past. Some stop, and those are the best ones.",
    "The signpost never lies: every arrow aims at its place, to the step. My grandfather took eleven years to set it. It was raining.",
    "To the south, a sand worm snores so loudly that my dishes put themselves away. Go and drive on his back, he won't say a word.",
    "The Fair lights a thousand bulbs every evening. From here it looks like a town. From there it looks like a dream.",
    "Ixcalune, to the east: a pyramid the jungle was trying to keep for itself. You climb it by kart, you come down by air.",
    "A plane full of pillows landed in the trees, further still. My guests have been sleeping very well since.",
    "To the north-west, red gates in the sea. To the south-west, a village with its feet in the water. Pick an arrow, the other can wait.",
    "The grates in the yard? The four winds. Drive over them, each carries you to its own garden. Do all four, the weathervane is generous.",
  ],
} as const;
export const GASTON = {
  id: "relais-gaston",
  u: -72,
  v: -138,
  turn: 0.8,
  size: ADULT,
  look: OVERALL,
  name: "Gaston Plein-Gaz",
  nameEn: "Gaston Full-Throttle",
  lines: [
    "Le plein ? Un kart de l'île ne consomme rien. J'ai trois pompes et beaucoup de temps libre.",
    "Le garage se traverse, dans les deux sens. Si une roue tombe en route, je la garde, c'est le règlement.",
    "Slalome donc entre mes éoliennes. Elles pompent l'eau de l'auberge et elles adorent le public.",
    "Le facteur est minuscule et sa boîte aussi. Elle est derrière la cour, au nord-est. Rapetisse avant de frapper.",
  ],
  linesEn: [
    "Fill her up? Karts on this island burn nothing. I have three pumps and plenty of spare time.",
    "You can drive through the garage, both ways. If a wheel drops off on the way, I keep it, those are the rules.",
    "Go on, weave between my windpumps. They draw the inn's water and they love an audience.",
    "The postman is tiny and so is his box. It's behind the yard, to the north-east. Shrink before you knock.",
  ],
} as const;

export const TRAVELLERS: readonly Traveller[] = [
  { u: 72, v: -133, turn: 3.4, size: ADULT, look: PLUM },
  { u: 102, v: -132, turn: 2.3, size: ADULT, look: GREEN },
  { u: 126, v: -135, turn: 2.36, size: CHILD, look: SKY },
  { u: 133, v: -133, turn: -2.24, size: ADULT, look: SAND },
  { u: -232, v: -62, turn: 1.18, size: ADULT, look: GREEN },
  { u: -236, v: 44, turn: 1, size: ADULT, look: PLUM },
  { u: 109, v: 103, turn: -0.98, size: CHILD, look: APRON },
  { u: 148, v: 84, turn: 0.78, size: ADULT, look: SKY },
  { u: -171, v: 178, turn: 0.4, size: CHILD, look: SAND },
  { u: -240, v: -120, turn: 1.6, size: ADULT, look: OVERALL },
];

/** Avec les autres personnages de l'île */
export function relayNpcs(): IslandNpc[] {
  return [ROSALIE, GASTON].map(
    ({ id, name, nameEn, u, v, size, turn, lines, linesEn }) => {
      const [x, y] = onMap(u, v);
      // (vus de face)
      const a = turn + TURN;
      return {
        id,
        name,
        nameEn,
        x,
        y,
        head: 9.6 * size,
        view: [x - Math.sin(a) * 38, y - Math.cos(a) * 38],
        lines: [...lines],
        linesEn: [...linesEn],
      };
    }
  );
}
