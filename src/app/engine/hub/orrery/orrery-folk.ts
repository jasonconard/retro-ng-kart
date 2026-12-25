import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";

/** Ceux qui regardent le ciel : le villageois de l'île, en manteau ; une seule parle */
export interface Stargazer {
  x: number;
  y: number;
  /** Où il regarde (rad, monde : 0 vers le nord, + vers l'ouest) */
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

const NIGHT = look("#2c3a78", "#1f2a5a", "#e2b84a", "#b48e30");
const RED = look("#b8433c", "#87302c", "#efe3cc", "#cbbd9f");
const PINE = look("#3d7a63", "#2b5847", "#d9824a", "#a85f33");
const PLUM = look("#7a4a86", "#573361", "#9fd0dc", "#75a5b2");
const WOOL = look("#d9cdb2", "#b3a68a", "#4a6fa5", "#365280");

/** Céleste Lorgnon, l'astronome, entre la coupole et l'anneau */
export const CELESTE = {
  id: "astronome-celeste",
  x: 20_390,
  y: 1478,
  turn: Math.PI,
  size: ADULT,
  look: NIGHT,
  name: "Céleste Lorgnon, astronome",
  nameEn: "Céleste Lorgnon, astronomer",
  lines: [
    "Bienvenue au bout du monde. Après, il y a la mer, et après la mer, il y a la Lune.",
    "Les planètes tournent toutes seules. Les deux petites roulent par terre : elles poussent, mais elles s'excusent.",
    "La Grande Casserole : sept étoiles au sol, du bout du manche au bord. Allume-les dans l'ordre, sans traîner, et je te donne ma plus belle.",
    "L'anneau se prend au sud-est, là où il touche terre. De là-haut, on voit tout le système solaire. Il est petit, mais il est à nous.",
    "La piste d'envol vise la lande en contrebas. Avec un planeur, garde la main sur la voile : un courant remonte la falaise.",
    "J'ai demandé une lunette géante, on m'a livré la coupole d'abord. Trois ans. J'ai regardé la coupole.",
    "Un lièvre habite sous la terrasse. Il dit qu'il vient de la Lune. Il est tout petit, son trou aussi.",
  ],
  linesEn: [
    "Welcome to the end of the world. After this there's the sea, and after the sea there's the Moon.",
    "The planets go round by themselves. The two little ones roll on the ground: they push, but they apologise.",
    "The Big Saucepan: seven stars on the ground, from the tip of the handle to the rim. Light them in order, no dawdling, and I'll give you my finest one.",
    "You get onto the ring at the south-east, where it touches the ground. From up there you can see the whole solar system. It's small, but it's ours.",
    "The runway aims at the moor down below. With a glider, keep a hand on the sail: there's a draught coming up the cliff.",
    "I ordered a giant telescope and they delivered the dome first. Three years. I watched the dome.",
    "A hare lives under the terrace. He says he's from the Moon. He's tiny, and so is his hole.",
  ],
} as const;

/** Les visiteurs : au campement, aux lunettes, au bord du cadran */
export const STARGAZERS: readonly Stargazer[] = [
  { x: 20_016, y: 1494, turn: -1.9, size: ADULT, look: RED },
  { x: 20_042, y: 1510, turn: 0.9, size: ADULT, look: PINE },
  { x: 20_030, y: 1516, turn: 0.1, size: CHILD, look: WOOL },
  { x: 20_012, y: 1434, turn: 0.3, size: ADULT, look: PLUM },
  { x: 20_066, y: 1426, turn: 0, size: ADULT, look: WOOL },
  { x: 20_074, y: 1430, turn: 0.4, size: CHILD, look: RED },
  { x: 20_106, y: 1518, turn: -0.3, size: ADULT, look: PINE },
  { x: 19_982, y: 1578, turn: 1.6, size: CHILD, look: PLUM },
  { x: 20_350, y: 1408, turn: 0.3, size: ADULT, look: WOOL },
  { x: 20_458, y: 1654, turn: 1.2, size: ADULT, look: RED },
  { x: 20_465, y: 1660, turn: 1, size: CHILD, look: PINE },
  { x: 20_556, y: 1614, turn: -0.9, size: ADULT, look: PLUM },
];

/** Avec les autres personnages de l'île */
export function orreryNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, size, lines, linesEn } = CELESTE;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [x - 16, y + 36],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
