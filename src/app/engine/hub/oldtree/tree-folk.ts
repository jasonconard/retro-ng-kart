import type { IslandNpc } from "../island";
import { TINY_WORLD } from "../progression/shrink";
import { BRANCH, fromTree } from "./old-tree";

/**
 * Le peuple de Sous-Écorce, dans les racines du vieil arbre : dessiné avec ses galeries
 * (old-tree-models.ts), ses bulles par hub-talk.ts à l'étage où l'on est (hub-oldtree.ts).
 */
export type Insect =
  "coccinelle" | "scarabee" | "fourmi" | "grillon" | "chenille";

export interface RootFolk {
  id: string;
  kind: Insect;
  /** Son étage : en bas, ou sur la branche */
  level: 0 | 2;
  u: number;
  v: number;
  /** Où il regarde (degrés dans le repère de l'arbre : 0 vers −v) */
  turn: number;
  size: number;
  color: string;
  name: string;
  nameEn: string;
  lines: string[];
}

/** La taille d'un adulte (unités de l'arbre) */
export const INSECT_TALL = 5;

export const ROOT_FOLK: readonly RootFolk[] = [
  {
    id: "racines-coccinelle",
    kind: "coccinelle",
    level: 0,
    u: 60,
    v: 90,
    turn: 170,
    size: 1.1,
    color: "#d8402f",
    name: "Pépita Sept-Points",
    nameEn: "Pépita Seven-Spots",
    lines: [
      "Bienvenue à Sous-Écorce ! Loyer modéré, vue sur racine, voisins à six pattes.",
      "Sept points, oui. J'en avais huit. J'ai grillé une priorité à droite.",
      "Tu veux monter ? Le puits est tout droit, derrière la petite place. Il faut des griffes. Ou des ailes, mais je dis ça pour te narguer.",
      "Un géant s'est assis sur l'arbre, hier. On a eu un mardi très sombre.",
    ],
  },
  {
    id: "racines-chenille",
    kind: "chenille",
    level: 0,
    u: 12,
    v: 94,
    turn: 225,
    size: 0.9,
    color: "#8fc34a",
    name: "Ourlet la chenille",
    nameEn: "Hem the caterpillar",
    lines: [
      "Plus tard, je serai papillon. Ou autobus. On m'a dit que ça dépendait du dossier.",
      "J'ai seize chaussures et je ne retrouve jamais la quatorzième.",
      "J'ai mangé une feuille, puis une feuille, puis une feuille. C'est l'histoire de ma vie, elle se lit vite.",
    ],
  },
  {
    id: "racines-fourmi",
    kind: "fourmi",
    level: 0,
    u: -106,
    v: 116,
    turn: 40,
    size: 1.1,
    color: "#7a3b22",
    name: "Contremaître Mille-Deux-Cent-Six",
    nameEn: "Foreman Twelve-Oh-Six",
    lines: [
      "À gauche, les feuilles ! À droite, les miettes ! Au milieu, toi. Tu n'es sur aucun plan.",
      "Nous sommes quarante mille. Je connais tous les prénoms. C'est facile, ce sont des numéros.",
      "Derrière la fourmilière, il y a une petite chambre. Une goutte de soleil y dort depuis mille ans. Nous, on l'a classée « encombrant ».",
      "Pause ? J'ai lu ce mot quelque part.",
    ],
  },
  {
    id: "racines-scarabee",
    kind: "scarabee",
    level: 0,
    u: -52,
    v: 24,
    turn: 330,
    size: 1.35,
    color: "#3d6f86",
    name: "Maître Élytre, le vieux scarabée",
    nameEn: "Master Elytron, the old beetle",
    lines: [
      "L'arbre est creux, oui. Lui dit qu'il a bon appétit et qu'il ne garde rien sur l'estomac.",
      "Prends le lierre, monte. Au premier palier, fais le tour. Au second, tu sentiras le vent.",
      "J'ai grimpé jusqu'en haut, une fois. J'avais oublié pourquoi. Je suis redescendu demander.",
      "Au bout de la branche, saute sans crainte : on grandit toujours en tombant de là. C'est un vieil arbre, il fait bien les choses.",
    ],
  },
  {
    id: "racines-grillon",
    kind: "grillon",
    level: 2,
    u: BRANCH.points[2][0] + 6.5,
    v: BRANCH.points[2][1] + 14,
    turn: 100,
    size: 1.15,
    color: "#5f7f35",
    name: "Archet le grillon",
    nameEn: "Bow the cricket",
    lines: [
      "Chut… Écoute. Non, là c'était moi.",
      "D'ici on voit toute la forêt. Et personne ne nous voit. C'est ce qu'on appelle une bonne place.",
      "Le bout de la branche ? Un tremplin. On y entre petit, on en sort grand. Comme moi le jour de mon premier concert.",
      "Je joue tous les soirs. Le public est debout. Enfin, perché.",
    ],
  },
];

export const rootNpcs = (level: 0 | 2): IslandNpc[] =>
  ROOT_FOLK.filter((one) => one.level === level).map((one) => {
    const at = fromTree(one.u, one.v);
    const a = (one.turn * Math.PI) / 180;
    const view = fromTree(one.u + Math.sin(a) * 9, one.v - Math.cos(a) * 9);
    return {
      id: one.id,
      name: one.name,
      nameEn: one.nameEn,
      x: at.x,
      y: at.y,
      head: INSECT_TALL * one.size * TINY_WORLD * 1.2,
      view: [view.x, view.y],
      lines: one.lines,
    };
  });

/** Le tour des ouvrières : de la fourmilière au village et retour (elles le longent) */
export const ANT_TRAIL: readonly (readonly [number, number])[] = [
  [-128, 122],
  [-100, 132],
  [-90, 148],
  [-52, 165],
  [-14, 152],
  [6, 142],
  [4, 136],
  [-18, 144],
  [-52, 156],
  [-84, 138],
  [-104, 121],
  [-122, 116],
];
export const ANT_COUNT = 11;
/** Une ouvrière fait le tour en tant de secondes */
export const ANT_LAP = 46;
