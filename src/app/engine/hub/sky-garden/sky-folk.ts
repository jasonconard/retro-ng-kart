import type { IslandNpc } from "../island";
import { type SkyIsleId, skySpot } from "./sky-isles";

/**
 * LES LÉGERS, le petit peuple des Jardins : plus légers que l'air. Chacun flotte au bout
 * d'une corde, attaché à ce qu'il a trouvé de plus lourd ; sans lest, ils s'envolent.
 * Dessinés par sky-models.ts (lightfolkModel, ballastModel), leurs bulles par hub-talk.ts.
 */

export type SkyBallast = "valise" | "fer" | "arrosoir" | "caisse" | "buste";
export type SkyHat = "voyage" | "chignon" | "paille" | "visiere" | "plume";

export interface SkyFolk {
  id: string;
  isle: SkyIsleId;
  u: number;
  v: number;
  /** Où il regarde (radians : 0 vers l'est, monde) */
  turn: number;
  /** Sa peau, son habit, sa teinte d'accent */
  skin: string;
  coat: string;
  trim: string;
  hat: SkyHat;
  ballast: SkyBallast;
  name: string;
  nameEn: string;
  lines: string[];
  linesEn: string[];
}

export const SKY_FOLK: readonly SkyFolk[] = [
  {
    id: "jardins-plumette",
    isle: "seuil",
    u: 34,
    v: -22,
    turn: 2.4,
    skin: "#ffd9c2",
    coat: "#ff9fb8",
    trim: "#ffffff",
    hat: "voyage",
    ballast: "valise",
    name: "Plumette",
    nameEn: "Featherly",
    lines: [
      "Bienvenue ! Ma valise est pleine de cailloux. Je pars en vacances depuis neuf ans.",
      "Pour les Grands Jardins : passe sous l'arche, saute, et garde la touche. Moi je lâche, je monte.",
      "On nous appelle les Légers. Rien à voir avec le régime.",
      "Si tu tombes, pas grave ! En bas c'est tout mou. Enfin, c'est ce que dit l'herbe.",
    ],
    linesEn: [
      "Welcome! My suitcase is full of pebbles. I've been leaving on holiday for nine years.",
      "To the Great Gardens: go under the arch, jump and hold the button. If I let go, I go up.",
      "They call us the Lightfolk. Nothing to do with our diet.",
      "If you fall, no worries! It's all soft down there. Well, so says the grass.",
    ],
  },
  {
    id: "jardins-basilic",
    isle: "jardins",
    u: -66,
    v: 118,
    turn: 0.5,
    skin: "#cdeec4",
    coat: "#5f9ed0",
    trim: "#ffd45e",
    hat: "paille",
    ballast: "arrosoir",
    name: "Basilic Rosée",
    nameEn: "Basil Dew",
    lines: [
      "Plus j'arrose, plus je m'allège, plus je monte. Le jardinage, c'est un métier d'altitude.",
      "Cet escargot de marbre ? Notre plus grand champion. Il court encore. Il arrive jeudi.",
      "J'ai perdu une fourche hier. Si quelqu'un en bas a crié, dis-lui que je m'excuse.",
      "Reste une seconde sans tourner, le saut gardé : tu verras mes tulipes d'en haut.",
    ],
    linesEn: [
      "The more I water, the lighter I get, the higher I float. Gardening is a high-altitude job.",
      "That marble snail? Our greatest champion. He's still racing. He's due on Thursday.",
      "I dropped a pitchfork yesterday. If anyone screamed down there, tell them I'm sorry.",
      "Hold the jump for a second without turning: you'll see my tulips from above.",
    ],
  },
  {
    id: "jardins-oscar",
    isle: "jardins",
    u: 91,
    v: -90,
    turn: 3.4,
    skin: "#ffe6a3",
    coat: "#4aa58f",
    trim: "#e9b949",
    hat: "visiere",
    ballast: "caisse",
    name: "Oscar Contrepoids",
    nameEn: "Oscar Counterweight",
    lines: [
      "Je n'accepte que les pièces. Les billets s'envolent, et moi avec.",
      "Chez moi, tout est léger, sauf l'addition.",
      "Ma caisse me retient au sol. C'est la seule commerçante qui tienne à moi.",
      "J'ai mis le lever du soleil en pot. Depuis, il se lève plus tard. Personne n'a rien vu.",
    ],
    linesEn: [
      "Coins only, please. Banknotes fly away, and me with them.",
      "Everything here is light, except the bill.",
      "My till keeps me on the ground. No one else is so attached to me.",
      "I potted the sunrise as paint. The sun gets up later now. Nobody has noticed.",
    ],
  },
  {
    id: "jardins-nimbe",
    isle: "verger",
    u: 58,
    v: -34,
    turn: 3.9,
    skin: "#d9ccf5",
    coat: "#8f7ac8",
    trim: "#ffffff",
    hat: "chignon",
    ballast: "fer",
    name: "Tante Nimbe",
    nameEn: "Aunt Nimbus",
    lines: [
      "Mon fer à repasser me tient au sol. Depuis, je n'ai plus un pli.",
      "Mes poires sont en or. C'est très joli. C'est surtout très dur.",
      "J'élève des nuages. Il y en a toujours un qui boude.",
      "Vers la Source, au sud, il y a un escalier. Les marches sont pour les géants, ou pour toi.",
    ],
    linesEn: [
      "My flat iron keeps me grounded. I haven't had a single crease since.",
      "My pears are solid gold. Very pretty. Mostly very hard.",
      "I raise clouds. There's always one that sulks.",
      "There's a stairway by the Spring, to the south. Built for giants, or for you.",
    ],
  },
  {
    id: "jardins-ulysse",
    isle: "theatre",
    u: 0,
    v: -30,
    turn: -Math.PI / 2,
    skin: "#ffc9b0",
    coat: "#b8323c",
    trim: "#ffd45e",
    hat: "plume",
    ballast: "buste",
    name: "Ulysse Tirade",
    nameEn: "Ulysse Tirade",
    lines: [
      "Être ou ne pas être... attaché. Telle est la question. J'ai essayé sans. J'ai fait mars.",
      "Mon lest est mon propre buste. Il joue mieux que moi, mais il a moins de texte.",
      "Salle comble ce soir ! Un pigeon, et toi. Le pigeon a payé.",
      "Tu veux bien tomber dans la scène trois ? Toi, tu le fais avec un tel naturel.",
    ],
    linesEn: [
      "To be tied, or not to be. I tried it untied once. I missed all of March.",
      "My ballast is my own bust. A better actor than me, but with fewer lines.",
      "Full house tonight! One pigeon, and you. The pigeon paid.",
      "Would you fall off in scene three? You do it so naturally.",
    ],
  },
];

/** Il flotte à cette hauteur (px), et sa tête monte jusque-là */
export const FOLK_FLOAT = 5.4;
const FOLK_HEAD = 16;

export const skyGardenNpcs = (): IslandNpc[] =>
  SKY_FOLK.map((one) => {
    const { x, y, h } = skySpot(one.isle, one.u, one.v);
    return {
      id: one.id,
      name: one.name,
      nameEn: one.nameEn,
      x,
      y,
      h,
      head: FOLK_HEAD,
      view: [x + 40, y + 30],
      lines: one.lines,
      linesEn: one.linesEn,
    };
  });
