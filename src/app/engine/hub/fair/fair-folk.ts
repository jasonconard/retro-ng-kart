import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";
import { BOOTHS, POLES, TENT, WHEEL, onAlley } from "./fair-layout";

/**
 * Le monde de la foire : des visiteurs arrêtés devant les baraques et au bord de la piste,
 * quelques promeneurs sur l'allée, trois forains qui parlent (hub-talk.ts). Le modèle des
 * habitants, à leurs couleurs.
 */

const look = (
  tunic: string,
  tunicDark: string,
  hat: string,
  hatDark: string
): VillagerLook => ({
  tunic,
  tunicDark,
  hat,
  hatDark,
});
const LOOKS = [
  look("#c0392b", "#8e2a20", "#f0d9a0", "#c4a55c"),
  look("#2f6fb0", "#24568a", "#e8dcc0", "#c4b48e"),
  look("#3d8b5f", "#2d6a48", "#d86a4a", "#a94a30"),
  look("#7a4fa0", "#5c3a7c", "#f0c64a", "#c09a30"),
  look("#e07a9a", "#b85a7a", "#5b8fb9", "#3f6c90"),
  look("#d8a531", "#ae8224", "#8a4a3a", "#643226"),
  look("#e6e2d6", "#bdb8a8", "#4a7a8c", "#355a68"),
];

export interface Visitor {
  x: number;
  y: number;
  /** Vers où il regarde (degrés, monde : 0 au nord, 90 à l'ouest) */
  turn: number;
  size: number;
  look: VillagerLook;
}

/** Tourné vers ce point de la carte */
const facing = (x: number, y: number, tx: number, ty: number) =>
  (Math.atan2(-(tx - x), -(ty - y)) * 180) / Math.PI;

/** Les forains qui parlent */
export const SHOWMEN = [
  {
    id: "foire-loyal",
    name: "Monsieur Pompon",
    nameEn: "Mister Pompom",
    x: TENT.x - 46,
    y: TENT.y - 62,
    towards: [TENT.x - 60, 13_430],
    look: look("#b3262e", "#7e1a20", "#24202a", "#e6b13c"),
    lines: [
      "Dix quilles, un kart, aucun règlement : entrez sous mon chapiteau !",
      "Vise la première quille, bien au milieu. Les autres suivent, elles sont très liées.",
      "Le lion est en congé. Le dompteur aussi, du coup : ils partent toujours ensemble.",
      "La nuit, on allume mille ampoules. Neuf cent quatre-vingt-dix-neuf : j'en cherche une.",
    ],
    linesEn: [
      "Ten pins, one kart, no rules: step inside my big top!",
      "Aim for the first pin, dead centre. The others follow, they are very close.",
      "The lion is on holiday. So is the tamer: they always travel together.",
      "At night we light a thousand bulbs. Nine hundred and ninety-nine: I am looking for one.",
    ],
  },
  {
    id: "foire-roue",
    name: "Ginette de la Roue",
    nameEn: "Ginette of the Wheel",
    x: WHEEL.x + 34,
    y: WHEEL.y - 52,
    towards: [WHEEL.x, 13_500],
    look: look("#2f7fc2", "#1f5c91", "#f7efdc", "#d8453a"),
    lines: [
      "Entre dans une nacelle quand elle passe en bas, et arrête-toi dedans. La roue fait le reste.",
      "Tout en haut, les barres s'ouvrent. Ne me demande pas pourquoi : c'était dans la notice.",
      "Un tour, soixante-dix secondes. Les amoureux trouvent ça court, les moutons trouvent ça long.",
      "Avec un planeur, on part de là-haut et on se pose où l'on veut. Sans planeur, on se pose aussi.",
    ],
    linesEn: [
      "Drive into a cabin as it passes at the bottom, and stop inside. The wheel does the rest.",
      "At the very top, the bars open. Do not ask me why: it was in the manual.",
      "One turn, seventy seconds. Lovers find it short, sheep find it long.",
      "With a glider, you leave from up there and land where you like. Without one, you land too.",
    ],
  },
  {
    id: "foire-tulipes",
    name: "Papi Bulbe",
    nameEn: "Grandpa Bulb",
    x: 11_826,
    y: 13_500,
    towards: [11_880, 13_415],
    look: look("#5d8a3f", "#43672d", "#e8c872", "#b8953f"),
    lines: [
      "Cinq champs de tulipes, tous droits. Enfin, je les ai plantés un soir de foire.",
      "Roule entre les rangs si tu veux : elles se poussent, elles ont l'habitude.",
      "Derrière la grande roue, le tremplin tombe dans le vallon. Vise la cible, pas mes fleurs.",
      "La foire devait rester trois jours. C'était il y a douze ans.",
    ],
    linesEn: [
      "Five tulip fields, all straight. Well, I planted them on a fair night.",
      "Drive between the rows if you like: they move aside, they are used to it.",
      "Behind the big wheel, the ramp drops into the valley. Aim for the target, not my flowers.",
      "The fair was meant to stay three days. That was twelve years ago.",
    ],
  },
] as const;

const SHOW_SIZE = 0.82;

/** Avec les autres personnages de l'île */
export function fairNpcs(): IslandNpc[] {
  return SHOWMEN.map(({ id, name, nameEn, x, y, towards, lines, linesEn }) => ({
    id,
    name,
    nameEn,
    x,
    y,
    head: 9.6 * SHOW_SIZE,
    view: [towards[0], towards[1]],
    lines: [...lines],
    linesEn: [...linesEn],
  }));
}

/** Devant une baraque : un ou deux clients, tournés vers elle, un enfant parfois */
const clients: Visitor[] = BOOTHS.flatMap((booth, k) => {
  if (k % 4 === 3) {
    return [];
  }
  return Array.from({ length: 1 + (k % 2) }, (_, n) => {
    const u = (n ? 5 : -3) + ((k * 3) % 5);
    const away = 11.5 + ((k + n) % 3);
    const [c, s] = [Math.cos(booth.way), Math.sin(booth.way)];
    const x = booth.x + u * c + booth.side * away * s;
    const y = booth.y + u * s - booth.side * away * c;
    return {
      x,
      y,
      turn: facing(x, y, booth.x + u * c, booth.y + u * s) + n * 18,
      size: n && k % 3 === 0 ? CHILD : ADULT,
      look: LOOKS[(k * 3 + n) % LOOKS.length],
    };
  });
});

/** Autour de la piste, hors d'elle, et devant la roue */
const watchers: Visitor[] = [0.35, 0.62, 1.4, 2.5, 2.72, 3.5].map((a, k) => {
  const x = TENT.x + Math.cos(a) * 49;
  const y = TENT.y + Math.sin(a) * 49;
  return {
    x,
    y,
    turn: facing(x, y, TENT.x, TENT.y),
    size: k % 3 === 1 ? CHILD : ADULT,
    look: LOOKS[(k * 2 + 1) % LOOKS.length],
  };
});

/** Pas dans un poteau de guirlande */
const besidePoles = ({ x, y }: Visitor) =>
  POLES.every((pole) => Math.hypot(pole.x - x, pole.y - y) > 4);

export const FAIR_CROWD: readonly Visitor[] = [
  ...clients.filter(besidePoles),
  ...watchers,
  ...SHOWMEN.map(({ x, y, towards, look: worn }) => ({
    x,
    y,
    turn: facing(x, y, towards[0], towards[1]),
    size: SHOW_SIZE,
    look: worn,
  })),
];

/** Les promeneurs : leur boucle sur les bords de l'allée, leur pas (px par s) */
const stroll = (from: number, to: number, off: number) => {
  const at = (s: number, side: number) => {
    const { x, y } = onAlley(s, side);
    return [x, y] as const;
  };
  const steps = 7;
  const go = Array.from({ length: steps }, (_, k) =>
    at(from + ((to - from) * k) / (steps - 1), off)
  );
  const back = Array.from({ length: steps }, (_, k) =>
    at(to - ((to - from) * k) / (steps - 1), off + Math.sign(off) * 4)
  );
  return [...go, ...back];
};
export const STROLLERS = [
  {
    path: stroll(100, 380, -21),
    speed: 6.5,
    from: 0,
    look: LOOKS[3],
    size: ADULT,
  },
  {
    path: stroll(420, 640, -20),
    speed: 5.2,
    from: 90,
    look: LOOKS[0],
    size: ADULT,
  },
  {
    path: stroll(230, 330, 21),
    speed: 9,
    from: 30,
    look: LOOKS[4],
    size: CHILD,
  },
  {
    path: stroll(470, 800, 21),
    speed: 6,
    from: 200,
    look: LOOKS[6],
    size: ADULT,
  },
] as const;
