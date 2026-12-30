import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";
import { LEVEL, PODIUM, SULKER, polar } from "./balloons-layout";

/** Les gens du camp : la dompteuse de ballons, le maire, les hôtes des deux défis */
const look = (
  tunic: string,
  tunicDark: string,
  hat: string,
  hatDark: string,
  species: VillagerLook["species"]
): VillagerLook => ({ tunic, tunicDark, hat, hatDark, species });
const at = (a: number, r: number) => {
  const [x, y] = polar(a, r);
  return { x: Math.round(x), y: Math.round(y) };
};

export const CELESTINE_ID = "celestine-nacelle";
export const MAYOR_ID = "honore-parlotte";
/** Le maire à son pupitre */
export const MAYOR = {
  x: PODIUM.x,
  y: PODIUM.y - 20,
  h: LEVEL + 5,
  turn: Math.PI,
} as const;

export const CAMP_FOLK = [
  {
    id: CELESTINE_ID,
    x: SULKER.x + 34,
    y: SULKER.y + 16,
    h: LEVEL,
    turn: 2.4,
    size: ADULT,
    look: look("#c8453d", "#9c322c", "#f3b53a", "#c6902a", "fennec"),
    name: "Célestine Nacelle, dompteuse de ballons",
    nameEn: "Célestine Basket, balloon tamer",
    lines: [
      "Un ballon, c'est comme un chat : ça monte où ça veut, et ça ne redescend jamais pour toi.",
      "Trente-huit ballons au ciel, et je connais le prénom de chacun. Sauf celui-là, il refuse.",
      "On ne pilote pas une montgolfière. On lui fait des suggestions.",
    ],
    linesEn: [
      "Balloons are like cats: up wherever they please, and never down when you call.",
      "Thirty-eight balloons up there and I know every name. Except that one: it won't say.",
      "You don't steer a hot-air balloon. You make suggestions.",
    ],
  },
  {
    id: MAYOR_ID,
    ...MAYOR,
    size: ADULT,
    look: look("#2f4a7a", "#22365a", "#2a2030", "#1c1622", "camel"),
    name: "Honoré Parlotte, maire du camp",
    nameEn: "Honoré Chatterley, camp mayor",
    lines: [
      "Mes chers concitoyens, je serai bref. Premièrement. Deuxièmement. Cent-quatorzièmement…",
      "Mon dernier discours a duré trois jours. Le public dormait debout, par respect.",
      "On dit que je brasse de l'air. C'est faux : je le chauffe.",
    ],
    linesEn: [
      "Dear fellow citizens, I'll be brief. Firstly. Secondly. Hundred-and-fourteenthly…",
      "My last speech ran for three days. The crowd slept standing up, out of respect.",
      "They say I'm full of hot air. Quite right, and it keeps the camp flying.",
    ],
  },
  {
    id: "isidore-rebond",
    ...at(163, 252),
    h: LEVEL,
    turn: -1.7,
    size: CHILD,
    look: look("#5fae5a", "#458343", "#ef6f9c", "#bd4c76", "fennec"),
    name: "Isidore Rebond, acrobate",
    nameEn: "Isidore Bounce, acrobat",
    lines: [
      "Boing ! Pardon, je m'entraîne à parler ballon.",
      "Le secret du rebond, c'est de regarder le suivant. Le précédent, il s'en remettra.",
      "Une fois, j'ai rebondi jusqu'à mardi.",
    ],
    linesEn: [
      "Boing! Sorry, I'm practising my balloon.",
      "The secret of bouncing is to look at the next one. The last one will get over it.",
      "I once bounced all the way to Tuesday.",
    ],
  },
  {
    id: "lucette-meche",
    ...at(91, 286),
    h: LEVEL,
    turn: 0.2,
    size: ADULT,
    look: look("#7a4fa3", "#5b3a7c", "#ffd24a", "#cfa22e", "camel"),
    name: "Lucette Mèche, allumeuse de lampions",
    nameEn: "Lucette Wick, lantern lighter",
    lines: [
      "Chaque lampion porte un vœu. La plupart demandent un briquet qui marche.",
      "Je les lâche, tu les rattrapes. On appelle ça une carrière.",
      "Les dorés sont plus loin. C'est toujours comme ça, les dorés.",
    ],
    linesEn: [
      "Every lantern carries a wish. Most of them wish for a lighter that works.",
      "I let them go, you catch them. We call that a career.",
      "The golden ones are further off. Golden ones always are.",
    ],
  },
] as const;

const npcs: IslandNpc[] = CAMP_FOLK.map(
  ({ id, name, nameEn, x, y, h, size, lines, linesEn }) => ({
    id,
    name,
    nameEn,
    x,
    y,
    h,
    head: 9.6 * size,
    view: [x - 20, y - 36],
    lines: [...lines],
    linesEn: [...linesEn],
  })
);
export const balloonNpcs = (): IslandNpc[] => npcs;
/** Le maire voyage : sa bulle le suit (balloons.ts) */
export const MAYOR_NPC = npcs.find(({ id }) => id === MAYOR_ID)!;
