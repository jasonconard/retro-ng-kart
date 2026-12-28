import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";
import {
  BAYS,
  COLISEUM,
  FLOOR,
  HUTS,
  LOTTERY,
  POLES,
  PONTOON,
  STALLS,
  STANDS,
  STAND_DEEP,
  STEP,
  onAlley,
} from "./kermesse-layout";

/** Les gens de la kermesse : quatre bénévoles qui parlent, les clients, les gradins */
export interface Visitor {
  x: number;
  y: number;
  /** Sous ses pieds, au-dessus de la mer */
  z: number;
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

const LOOKS: readonly VillagerLook[] = [
  look("#d8453a", "#a3322a", "#f0d9a0", "#c9ac68"),
  look("#2f7fc2", "#1f5c91", "#e6d2a0", "#b89f6a"),
  look("#ecb732", "#b88c1f", "#7a5232", "#573a22"),
  look("#3f9a5b", "#2c7042", "#f7efdc", "#cfc09a"),
  look("#8a56b8", "#653d8a", "#e0699a", "#ab4a72"),
  look("#ef7d3c", "#b95a26", "#4a7fa0", "#345c76"),
  look("#6f8f9a", "#4d6771", "#d8453a", "#a3322a"),
];

/** Tourné vers ce point de la carte */
const facing = (x: number, y: number, tx: number, ty: number) =>
  Math.atan2(-(tx - x), -(ty - y));

const [WAFFLES, , , , , , BALLOONS] = STALLS;

export const HELPERS = [
  {
    id: "kermesse-gaufres",
    name: "Firmin des Gaufres",
    nameEn: "Firmin of the Waffles",
    x: WAFFLES.x + 17,
    y: WAFFLES.y + 13,
    towards: onAlley(330),
    look: LOOKS[2],
    lines: [
      "Bienvenue à la kermesse ! Ici, tout est gratuit, sauf les gaufres. Les gaufres aussi, en fait.",
      "Tu fais tout, tu ne fais rien, tu repars : le tunnel est ouvert jour et nuit.",
      "Mon gaufrier, c'est un ancien radiateur. Ça donne un petit goût de voyage.",
    ],
    linesEn: [
      "Welcome to the fair! Everything here is free, except the waffles. Well, the waffles too.",
      "Do it all, do nothing, leave: the tunnel is open day and night.",
      "My waffle iron is an old radiator. It adds a little taste of travel.",
    ],
  },
  {
    id: "kermesse-loterie",
    name: "Madame Tombola",
    nameEn: "Madam Raffle",
    x: LOTTERY.x + 22,
    y: LOTTERY.y + 20,
    towards: onAlley(620),
    look: LOOKS[4],
    lines: [
      "Ma roue a douze cases, et toutes gagnent. Je n'ai jamais compris le principe de perdre.",
      "Les gros lots sont dans les paquets. Ce qu'il y a dedans, personne ne l'a jamais su.",
      "La Loterie se joue au nord, dans le sable : deux minutes, et jamais deux fois le même objet.",
    ],
    linesEn: [
      "My wheel has twelve slots, and all of them win. I never understood the point of losing.",
      "The big prizes are in the parcels. Nobody has ever known what is inside.",
      "The Raffle is up north, on the sand: two minutes, and never the same item twice.",
    ],
  },
  {
    id: "kermesse-ponton",
    name: "Achille du Ponton",
    nameEn: "Achille of the Jetty",
    x: PONTOON.x + 13,
    y: PONTOON.y - 5,
    towards: { x: 12_200, y: 21_584 },
    look: LOOKS[1],
    lines: [
      "Chut. Ça mord. Bon, ce sont des canards en bois, mais ça mord.",
      "Le tremplin est juste là. Vise les cibles, de l'autre côté de l'eau.",
      "En trois ans, j'ai pêché onze karts. Je les rends à Rustine, elle les repeint.",
    ],
    linesEn: [
      "Hush. They are biting. Well, they are wooden ducks, but they are biting.",
      "The ramp is right there. Aim for the targets, across the water.",
      "In three years I have fished out eleven karts. I give them back to Rustine, she repaints them.",
    ],
  },
  {
    id: "kermesse-ballons",
    name: "Odette Ballon",
    nameEn: "Odette Balloon",
    x: BALLOONS.x - 15,
    y: BALLOONS.y + 13,
    towards: onAlley(2300),
    look: LOOKS[6],
    lines: [
      "Un ballon ? Tiens-le bien. Le dernier client l'a pris par la ficelle, on l'attend toujours.",
      "Le golem, dans l'arène derrière moi ? Une vedette. Il signe les rochers avant de les lancer.",
      "Lève les yeux vers les falaises : on habite là-haut. C'est calme, sauf les jours de kermesse.",
    ],
    linesEn: [
      "A balloon? Hold on tight. The last customer took it by the string, we are still waiting.",
      "The golem in the arena behind me? A star. It signs its rocks before throwing them.",
      "Look up at the cliffs: we live up there. It is quiet, except on fair days.",
    ],
  },
] as const;

/** Avec les autres personnages de l'île */
export function kermesseNpcs(): IslandNpc[] {
  return HELPERS.map(({ id, name, nameEn, x, y, towards, lines, linesEn }) => ({
    id,
    name,
    nameEn,
    x,
    y,
    head: 9.6 * ADULT,
    view: [towards.x, towards.y],
    lines: [...lines],
    linesEn: [...linesEn],
  }));
}

/** Autour de chaque stand : un à trois clients, tournés vers lui */
const clients: Visitor[] = STALLS.flatMap((stall, k) =>
  Array.from({ length: 1 + ((k * 2) % 3) }, (_, n) => {
    const a = k * 1.9 + n * 1.1 + 2.6;
    const away = stall.r + 6 + ((k + n) % 2) * 3;
    const x = stall.x + Math.cos(a) * away;
    const y = stall.y + Math.sin(a) * away;
    return {
      x,
      y,
      z: FLOOR,
      turn: facing(x, y, stall.x, stall.y),
      size: n === 1 ? CHILD : ADULT,
      look: LOOKS[(k * 3 + n) % LOOKS.length],
    };
  })
);

/** Sur les gradins : des rangs clairsemés, assis plus haut derrière */
const benches: Visitor[] = STANDS.flatMap((stand, k) => {
  const [c, s] = [Math.cos(stand.way), Math.sin(stand.way)];
  const count = Math.floor(stand.half / 3.2);
  return Array.from({ length: count }, (_, n) => {
    const row = (n * 2 + k) % STEP.count;
    const u = STAND_DEEP - (row + 0.5) * STEP.deep;
    const v =
      -stand.half + 8 + ((n + 0.3 * row) * (2 * stand.half - 16)) / count;
    return {
      x: stand.x + u * c - v * s,
      y: stand.y + u * s + v * c,
      z: FLOOR + (row + 1) * STEP.tall,
      turn: facing(0, 0, c, s),
      size: (n + k) % 4 === 0 ? CHILD : ADULT,
      look: LOOKS[(n * 5 + k) % LOOKS.length],
    };
  });
});

/** Sur les gradins du colisée : trois par travée (l'angle, le rayon, la hauteur) */
export const COLISEUM_CROWD = BAYS.flatMap(({ k, from, to }) =>
  [0, 1, 2].map((n) => {
    const row = (k * 3 + n * 2) % COLISEUM.steps;
    const { deep, tall } = COLISEUM.step;
    return {
      a: from + ((n + 0.3 + ((k * 7 + n) % 5) * 0.09) / 3) * (to - from),
      r: COLISEUM.inner + 4 + (row + 0.55) * deep,
      z: COLISEUM.podium + (row + 1) * tall,
      size: (k + n) % 5 === 0 ? 0.7 : 0.95,
      look: LOOKS[(k * 3 + n * 5) % LOOKS.length],
    };
  })
);

/** Une cabane sur deux a quelqu'un sur sa terrasse */
const neighbours: Visitor[] = HUTS.filter((_, k) => k % 2 === 0).map(
  (hut, k) => {
    const [c, s] = [Math.cos(hut.way), Math.sin(hut.way)];
    const v = (k % 2 ? 1 : -1) * 8;
    return {
      x: hut.x + 9 * c - v * s,
      y: hut.y + 9 * s + v * c,
      z: hut.z,
      turn: facing(0, 0, c, s),
      size: ADULT,
      look: LOOKS[(k * 2 + 1) % LOOKS.length],
    };
  }
);

const free = ({ x, y }: Visitor) =>
  POLES.every((pole) => Math.hypot(pole.x - x, pole.y - y) > 4);

export const KERMESSE_CROWD: readonly Visitor[] = [
  ...clients.filter(free),
  ...benches,
  ...neighbours,
  ...HELPERS.map(({ x, y, towards, look: worn }) => ({
    x,
    y,
    z: FLOOR,
    turn: facing(x, y, towards.x, towards.y),
    size: ADULT,
    look: worn,
  })),
];
