import type { IslandNpc } from "../island";
import type { VillagerLook } from "../hub-props";
import { aloftSpot } from "./aloft-places";

/**
 * Les habitants des îles du ciel : dessinés avec leur île (aloft-models.ts), leurs
 * bulles par hub-talk.ts quand le kart est à leur hauteur (hub-aloft.ts).
 */
export interface AloftFolk {
  id: string;
  /** Son île, sa place dessus, où il regarde (radians : 0 vers l'est, monde) */
  islet: string;
  u: number;
  v: number;
  turn: number;
  size: number;
  /** Un villageois à ces couleurs ; sans : la cigogne */
  look?: VillagerLook;
  name: string;
  nameEn: string;
  lines: string[];
  linesEn: string[];
}

export const ALOFT_FOLK: readonly AloftFolk[] = [
  {
    id: "ciel-jardiniere",
    islet: "gres-jardin",
    u: 26,
    v: -30,
    turn: 0.4,
    size: 1.9,
    look: {
      tunic: "#5fa04a",
      tunicDark: "#3f7a34",
      hat: "#f0d27a",
      hatDark: "#d3ab4c",
    },
    name: "Mamie Pétale",
    nameEn: "Granny Petal",
    lines: [
      "Attention aux salades ! La dernière tombée d'ici a assommé un singe doré.",
      "Je n'arrose jamais : je gare le jardin sous un nuage et j'attends.",
      "Pour monter plus haut, mets-toi au bord, dans le vent, et garde la touche de saut.",
      "Des limaces, ici ? Une seule. Elle a mis onze ans à grimper. Respect.",
    ],
    linesEn: [
      "Mind the lettuces! The last one to fall off knocked out a golden monkey.",
      "I never water: I park the garden under a cloud and wait.",
      "To go higher, stand at the edge, in the wind, and hold the jump button.",
      "Slugs, up here? Just one. It took eleven years to climb. Respect.",
    ],
  },
  {
    id: "ciel-meunier",
    islet: "gres-moulin",
    u: 14,
    v: 46,
    turn: 1.2,
    size: 1.9,
    look: {
      tunic: "#e9e4d6",
      tunicDark: "#b9b09a",
      hat: "#c8553d",
      hatDark: "#933a2a",
    },
    name: "Barnabé Courant-d'Air",
    nameEn: "Barnaby Draught",
    lines: [
      "Fermez la porte, ça fait des courants d'air ! Ah non, c'est mon métier.",
      "Je mouds du vent. Le vent complet, c'est meilleur pour la santé.",
      "Mon moulin tourne même la nuit. Moi aussi, depuis que j'habite dedans.",
      "Lâche la touche, tu tombes. Freine, tu piques. Ne fais rien, tu planes. Comme moi le lundi.",
    ],
    linesEn: [
      "Shut the door, there's a draught! Oh wait, that's my job.",
      "I mill wind. Wholemeal wind, it's better for you.",
      "My mill turns all night long. So do I, since I moved in.",
      "Let go and you drop. Brake and you dive. Do nothing and you glide. Like me on Mondays.",
    ],
  },
  {
    id: "ciel-cigogne",
    islet: "nid",
    u: -14,
    v: 40,
    turn: 2.4,
    size: 1.5,
    name: "Dame Cigogne",
    nameEn: "Lady Stork",
    lines: [
      "Je couve une montgolfière. Le médecin dit que c'est pour bientôt.",
      "Livrer des bébés, c'est fini. Trop de réclamations. Je fais dans le ballon.",
      "Ne klaxonne pas près de l'œuf ! S'il naît surpris, il restera gonflé toute sa vie.",
      "Tu repars en sautant ? Très bien. C'est ce que je dis à tous mes petits.",
    ],
    linesEn: [
      "I'm hatching a hot-air balloon. The doctor says any day now.",
      "Delivering babies is over. Too many complaints. I'm in balloons now.",
      "No honking near the egg! Startle it and it'll be full of hot air for life.",
      "Leaving with a jump? Good. That's what I tell all my little ones.",
    ],
  },
  {
    id: "ciel-gardien",
    islet: "phare-perche",
    u: 12,
    v: 22,
    turn: 5.4,
    size: 1.9,
    look: {
      tunic: "#f2c230",
      tunicDark: "#c4931c",
      hat: "#f2c230",
      hatDark: "#c4931c",
    },
    name: "Nestor Lanterne",
    nameEn: "Nestor Lantern",
    lines: [
      "Un phare dans le ciel, c'est pour les nuages. Depuis, aucun accident de nuage.",
      "On m'avait promis une vue sur la mer. On ne m'avait pas dit d'où.",
      "L'escalier ? Trois cents marches. Elles commencent ici et s'arrêtent dans le vide.",
      "Les mouettes me demandent leur chemin. Je réponds toujours : « tout droit ».",
    ],
    linesEn: [
      "A lighthouse in the sky is for the clouds. Not one cloud crash since.",
      "They promised me a sea view. They didn't say from where.",
      "The stairs? Three hundred steps. They start here and end in mid-air.",
      'Seagulls ask me for directions. I always say: "straight ahead".',
    ],
  },
  {
    id: "ciel-professeure",
    islet: "observatoire",
    u: 24,
    v: 6,
    turn: 0.6,
    size: 1.9,
    look: {
      tunic: "#4a4a9c",
      tunicDark: "#32326e",
      hat: "#6d5fc4",
      hatDark: "#473c8e",
    },
    name: "Professeure Cumulus",
    nameEn: "Professor Cumulus",
    lines: [
      "J'étudie les nuages. Celui-ci ressemble à un kart. Celui-là aussi. J'ai besoin de vacances.",
      "Demain : soleil, ou pluie, ou autre chose. Je ne me trompe jamais.",
      "J'ai découvert une étoile ! C'était ton phare. Je l'ai nommée quand même.",
      "Mon télescope est si puissant que je vois mardi prochain.",
    ],
    linesEn: [
      "I study clouds. This one looks like a kart. So does that one. I need a holiday.",
      "Tomorrow: sun, or rain, or something else. I'm never wrong.",
      "I discovered a star! It was your headlight. I named it anyway.",
      "My telescope is so powerful I can see next Tuesday.",
    ],
  },
];

/** Un villageois fait 9,6 de haut (hub-props.ts VILLAGER), la cigogne 15 */
const TALL = { villager: 9.6, stork: 15 } as const;

export const aloftNpcs = (): IslandNpc[] =>
  ALOFT_FOLK.map((one) => {
    const at = aloftSpot(one.islet, one.u, one.v);
    return {
      id: one.id,
      name: one.name,
      nameEn: one.nameEn,
      x: at.x,
      y: at.y,
      head: (one.look ? TALL.villager : TALL.stork) * one.size,
      view: [at.x + 40, at.y + 30],
      lines: one.lines,
      linesEn: one.linesEn,
    };
  });
