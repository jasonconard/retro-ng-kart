import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";
import { LEVEL, polar } from "./bayou-layout";

/** Les gens du bayou : Gédéon et son dentier, les hôtes des trois défis, le batelier */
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

export const GEDEON_ID = "gedeon-sourire";

export const BAYOU_FOLK = [
  {
    id: GEDEON_ID,
    ...at(112, 92),
    h: LEVEL,
    turn: -1.4,
    size: 1.45,
    look: look("#c8453d", "#9c322c", "#ecd9a8", "#c9b27c", "crocodile"),
    name: "Gédéon Sourire, alligator retraité",
    nameEn: "Gédéon Grin, retired alligator",
    lines: [
      "Quatre-vingts dents, et pas une qui m'obéisse.",
      "Fe n'ai pas mordu perfonne depuis dix-neuf ans. Fans dents, f'est plus fafile.",
      "Tu veux voir mon sourire ? Tout le monde dit non. C'est curieux.",
    ],
    linesEn: [
      "Eighty teeth, and not one of them does as it's told.",
      "I haven't bitten anyone in nineteen yearf. Eavier without teef.",
      "Want to see my smile? Everybody says no. Funny, that.",
    ],
  },
  {
    id: "luciole-tamisee",
    ...at(266, 306),
    h: LEVEL,
    turn: 3.1,
    size: ADULT,
    look: look("#3f6f5c", "#2d5244", "#ffd24a", "#cfa22e", "frog"),
    name: "Luciole Tamisée, allumeuse du bayou",
    nameEn: "Luciole Dimley, bayou lamplighter",
    lines: [
      "J'allume tout le soir, j'éteins tout le matin. J'ai proposé l'inverse, on m'a dit non.",
      "Les lucioles sont en grève. Elles veulent des piles.",
      "Seize lanternes, une allumette. J'aime le danger.",
    ],
    linesEn: [
      "I light them all at dusk and snuff them at dawn. I suggested the reverse. They said no.",
      "The fireflies are on strike. They want batteries.",
      "Sixteen lanterns, one match. I like to live dangerously.",
    ],
  },
  {
    id: "gaspard-helice",
    ...at(146, 314),
    h: LEVEL,
    turn: -0.95,
    size: ADULT,
    look: look("#d8843a", "#a8622a", "#2f6f9f", "#22557c", "otter"),
    name: "Gaspard Hélice, pilote d'hydroglisseur",
    nameEn: "Gaspard Propeller, airboat pilot",
    lines: [
      "PARDON ? L'hélice m'a un peu abîmé les oreilles. PARDON ?",
      "Mon bateau n'a pas de frein. Il a des arbres.",
      "Le vent dans les moustaches, c'est tout un métier.",
    ],
    linesEn: [
      "WHAT? The propeller's done my ears in a bit. WHAT?",
      "My boat has no brakes. It has trees.",
      "Wind in the whiskers: it's a proper trade, you know.",
    ],
  },
  {
    id: "mamie-paletuve",
    ...at(355, 304),
    h: LEVEL,
    turn: 1.6,
    size: ADULT,
    look: look("#7a4fa3", "#5b3a7c", "#c0563f", "#93402f", "salamander"),
    name: "Mamie Palétuve, gardienne des racines",
    nameEn: "Granny Mangrove, keeper of the roots",
    lines: [
      "Un à gauche, un à droite. C'est comme ça que je tricote, et c'est comme ça qu'on roule.",
      "Ces arbres ont trois cents ans. Ils ont vu passer des tas de pare-chocs.",
      "Ne klaxonne pas les racines : elles s'enfoncent.",
    ],
    linesEn: [
      "One left, one right. That's how I knit, and that's how you drive.",
      "These trees are three hundred years old. They've met a lot of bumpers.",
      "Don't honk at the roots: they dig in.",
    ],
  },
  {
    id: "nenuphar-junior",
    ...at(70, 262),
    h: LEVEL,
    turn: 0.9,
    size: CHILD,
    look: look("#4fb8b0", "#3a8f89", "#ef6f9c", "#bd4c76", "frog"),
    name: "Nénuphar Junior, mousse",
    nameEn: "Lilypad Junior, cabin boy",
    lines: [
      "Embarquement immédiat ! Enfin, quand tu veux.",
      "Les gilets de sauvetage sont sous ton siège. Il n'y a pas de siège.",
      "Le capitaine ? C'est le bateau qui sait où il va.",
    ],
    linesEn: [
      "Boarding now! Well, whenever you like.",
      "Life jackets are under your seat. There is no seat.",
      "The captain? The boat knows where it's going.",
    ],
  },
] as const;

const npcs: IslandNpc[] = BAYOU_FOLK.map(
  ({ id, name, nameEn, x, y, h, size, lines, linesEn }) => ({
    id,
    name,
    nameEn,
    x,
    y,
    h,
    head: 9.6 * size,
    view: [x, y - 40],
    lines: [...lines],
    linesEn: [...linesEn],
  })
);
export const bayouNpcs = (): IslandNpc[] => npcs;
export const GEDEON = BAYOU_FOLK[0];
