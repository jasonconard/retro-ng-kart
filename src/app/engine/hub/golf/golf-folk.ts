import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";

/** Les joueurs : le villageois des îlots, en tenue de golf ; un seul parle (hub-talk.ts) */
export interface Golfer {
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

/** Le colonel Birdie, à côté du tableau des scores */
export const COLONEL = {
  id: "colonel-birdie",
  x: 7796,
  y: 9650,
  turn: Math.PI,
  size: 1.35,
  look: look("#c94f4a", "#96352f", "#f2efe2", "#cfc9b4"),
  name: "Colonel Birdie",
  nameEn: "Colonel Birdie",
  lines: [
    "Bienvenue au Golf des Géants ! Les géants sont partis. Ils ont oublié leurs balles, et la facture.",
    "Six trous, six coupes. Roulez sur chacune et votre nom reste au tableau. Enfin, votre petite lampe.",
    "Le Plongeoir du Canard se prend plein gaz. Le canard, lui, préfère qu'on le contourne.",
    "Au moulin, visez le milieu. Les ailes sont hautes, c'est votre conduite qui m'inquiète.",
    "Ne restez pas au fond de l'Évier. De toute façon, il ne vous garde pas.",
    "Il y a un septième trou, près de la dernière coupe. Une taupe y range une balle en or. Il faut être tout petit.",
  ],
  linesEn: [
    "Welcome to the Giants' Golf! The giants have left. They forgot their balls, and the bill.",
    "Six holes, six cups. Drive over each one and your name stays on the board. Well, your little lamp does.",
    "Take the Duck's Diving Board flat out. The duck would rather you went round.",
    "At the mill, aim for the middle. The sails are high enough. It's your driving that worries me.",
    "Don't linger at the bottom of the Sink. It won't keep you anyway.",
    "There is a seventh hole, by the last cup. A mole keeps a golden ball in it. You have to be very small.",
  ],
} as const;

const TWEED = look("#5d7a45", "#445a33", "#d8c07a", "#a8904e");
const SKY = look("#4c8fc4", "#35698f", "#f2efe2", "#cfc9b4");
const SUNNY = look("#e8b63f", "#b0852a", "#c94f4a", "#96352f");
const PLUM = look("#8a5a96", "#67416f", "#f2efe2", "#cfc9b4");

/** Ceux qui jouent : leur balle roule vers la coupe de ce trou (golf-view.ts) */
export const PUTTERS: readonly (Golfer & { hole: number })[] = [
  { x: 7508, y: 9484, turn: -0.75, size: 1.25, look: SKY, hole: 0 },
  { x: 8062, y: 9238, turn: -2.1, size: 1.3, look: TWEED, hole: 1 },
  { x: 8180, y: 10_092, turn: 0.75, size: 1.2, look: PLUM, hole: 3 },
  { x: 7374, y: 9858, turn: 0.8, size: 1.3, look: SUNNY, hole: 5 },
];

/** Ceux qui attendent leur tour, qui discutent, qui regardent passer les karts */
export const GOLFERS: readonly Golfer[] = [
  { x: 7822, y: 9632, turn: -2.6, size: 1.25, look: SKY },
  { x: 7834, y: 9636, turn: 1.4, size: 1.2, look: SUNNY },
  { x: 7884, y: 9632, turn: 3.1, size: 0.85, look: PLUM },
  { x: 7946, y: 9640, turn: 2.6, size: 1.3, look: TWEED },
  { x: 7180, y: 9500, turn: -1.6, size: 1.25, look: PLUM },
  { x: 8408, y: 9770, turn: 1.7, size: 1.25, look: SKY },
  { x: 8024, y: 10_004, turn: 1.9, size: 1.3, look: SUNNY },
];

/** Avec les autres personnages de l'île */
export function golfNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, size, lines, linesEn } = COLONEL;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [x + 22, y + 32],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
