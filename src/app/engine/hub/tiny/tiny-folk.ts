import type { IslandNpc } from "../island";
import { fromVillage } from "./tiny-village";

/**
 * Le petit peuple de Chapeau-Bas : dessiné avec son village (tiny-village-models.ts), ses
 * bulles par hub-talk.ts quand on est dedans (hub-tiny.ts).
 */
export interface TinyFolk {
  id: string;
  /** Sa place, où il regarde (degrés dans le repère du village : 0 vers l'entrée) */
  u: number;
  v: number;
  turn: number;
  /** Sa taille (1 : un adulte, TINY_TALL px) */
  size: number;
  /** Son habit, son chapeau */
  tunic: string;
  hat: string;
  /** Il sautille, il dort debout, ou il se balance */
  gesture: "hop" | "sleep" | "idle";
  name: string;
  nameEn: string;
  lines: string[];
}

/** Un adulte du petit peuple (px) : un kart rapetissé et demi */
export const TINY_TALL = 3.6;

export const TINY_FOLK: readonly TinyFolk[] = [
  {
    id: "chapeau-gardien",
    u: 8,
    v: -48,
    turn: 330,
    size: 1.05,
    tunic: "#4f7a45",
    hat: "#8a5a34",
    gesture: "idle",
    name: "Gontran Gland-Duc",
    nameEn: "Gontran Gland-Duc",
    lines: [
      "Halte ! Mot de passe ? … Tu es passé par la porte ? Alors c'est bon, c'était ça.",
      "Bienvenue à Chapeau-Bas. Ici, on regarde les fourmis dans les yeux.",
      "Un géant a voulu entrer hier. Il a passé un doigt. On lui a mis une amende.",
      "Je monte la garde depuis trois pluies. Personne n'attaque. Je dois être très impressionnant.",
    ],
  },
  {
    id: "chapeau-mairesse",
    u: 12,
    v: 33,
    turn: 0,
    size: 1.05,
    tunic: "#7a3f8a",
    hat: "#c8433a",
    gesture: "idle",
    name: "Bolette, la mairesse",
    nameEn: "Bolette, the mayoress",
    lines: [
      "Bienvenue ! Nous sommes quarante-deux habitants. Quarante-trois quand le hérisson dort devant la porte.",
      "Un bouton est tombé du ciel un jour de grand vent. En or ! On l'a rangé derrière la mairie. Chut.",
      "Le vieux roi à couronne habite à l'est. Trop grand pour son chapeau. Nous, c'est l'inverse.",
      "On vote à main levée. Avec notre taille, il faut bien regarder.",
    ],
  },
  {
    id: "chapeau-allumeur",
    u: 25,
    v: -30,
    turn: 300,
    size: 1,
    tunic: "#c98a2b",
    hat: "#f0c64a",
    gesture: "sleep",
    name: "Loupiote l'allumeur",
    nameEn: "Loupiote the lamplighter",
    lines: [
      "Rrrr… hein ? Les lampions ? Dix, oui… Roule sur le bouton doré et fais ma tournée… rrrr…",
      "Je les allume tous les soirs. Enfin, un soir sur… rrrr… dix.",
      "Le secret d'une bonne tournée : ne pas faire deux fois le tour du pied. Je l'ai lu en dormant.",
      "Passe tout près du lampion, il s'allume tout seul. Pourquoi crois-tu que je dors ?",
    ],
  },
  {
    id: "chapeau-boulangere",
    u: -28,
    v: -23,
    turn: 66,
    size: 0.95,
    tunic: "#d9d2c0",
    hat: "#d98a4a",
    gesture: "idle",
    name: "Noisette la boulangère",
    nameEn: "Noisette the baker",
    lines: [
      "Un pain de gland ? Avec une miette, tu tiens la semaine. Avec deux, tu ne passes plus la porte.",
      "J'ai fait un gâteau d'anniversaire dans une framboise. Sept étages. Un par grain.",
      "Mon four, c'est un rayon de soleil. Les jours de pluie, je fais des tartares.",
      "Une goutte de rosée, c'est un litre et demi. Ne te gare pas sous une feuille.",
    ],
  },
  {
    id: "chapeau-ancien",
    u: -36,
    v: 20,
    turn: 39,
    size: 0.9,
    tunic: "#5b6f8a",
    hat: "#9a7a5a",
    gesture: "idle",
    name: "Papi Cèpe",
    nameEn: "Papi Cèpe",
    lines: [
      "De mon temps, on allait au bout de la clairière à dos d'escargot. Je pars demain, d'ailleurs.",
      "J'ai connu ce champignon tout petit. Il m'arrivait à la cheville. Maintenant j'habite dessous.",
      "Les géants croient que la forêt est silencieuse. C'est qu'ils parlent plus fort que nous.",
      "Tu cherches la sortie ? C'est l'entrée, mais dans l'autre sens. Gratuit, le conseil.",
    ],
  },
  {
    id: "chapeau-pilote",
    u: 32,
    v: 20,
    turn: 324,
    size: 0.7,
    tunic: "#d8412f",
    hat: "#4a9bd0",
    gesture: "hop",
    name: "Pistil, future championne",
    nameEn: "Pistil, champion-to-be",
    lines: [
      "Un vrai kart ! À ma taille ! Je peux klaxonner ? Pouet ! Je l'ai fait avec la bouche.",
      "Plus tard, je serai pilote. Ou coccinelle. J'hésite.",
      "J'ai fait le tour du village en noix. Record : une sieste et demie.",
      "Vroum ! … Pardon, j'étais dans un virage.",
    ],
  },
];

export const tinyNpcs = (): IslandNpc[] =>
  TINY_FOLK.map((one) => {
    const at = fromVillage(one.u, one.v);
    const view = fromVillage(
      one.u + Math.sin((one.turn * Math.PI) / 180) * 6,
      one.v - Math.cos((one.turn * Math.PI) / 180) * 6
    );
    return {
      id: one.id,
      name: one.name,
      nameEn: one.nameEn,
      x: at.x,
      y: at.y,
      head: TINY_TALL * one.size,
      view: [view.x, view.y],
      lines: one.lines,
    };
  });
