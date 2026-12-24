import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { climbSite, ClimbSiteId, onMap } from "./climb-sites";

/**
 * Les habitants des lieux qu'on n'atteint qu'en grimpant : le villageois des îlots
 * (hub-props.ts), à leurs couleurs, dessiné avec son lieu (climb-site-models.ts), leur
 * bulle par hub-talk.ts.
 */
export interface ClimbFolk {
  id: string;
  site: ClimbSiteId;
  /** Où il se tient (repère du lieu), le sens où il regarde (degrés, 0 : le fond) */
  x: number;
  y: number;
  turn: number;
  look: VillagerLook;
  name: string;
  nameEn: string;
  lines: string[];
  linesEn: string[];
}

/** Leur taille (le modèle fait 9,6 px de haut) */
export const FOLK_SIZE = 1.3;
const HEAD = 9.6 * FOLK_SIZE;

export const CLIMB_FOLK: readonly ClimbFolk[] = [
  {
    id: "gaston-piolet",
    site: "ermitage",
    x: -40,
    y: 214,
    turn: 215,
    look: {
      tunic: "#c8442f",
      tunicDark: "#96301f",
      hat: "#f0e6d2",
      hatDark: "#c9b998",
    },
    name: "Gaston Piolet",
    nameEn: "Gaston Piolet",
    lines: [
      "Je campe ici une petite nuit, avant le sommet. Ça fait trois ans.",
      "J'ai fait la moitié. La moitié la plus basse. C'est la plus dure, on me l'a dit.",
      "Un conseil : garde les gaz. Moi j'ai lâché les gaz. Regarde où j'en suis.",
      "La paroi suivante est à gauche, au fond. Je le sais, je la regarde tous les matins.",
      "Tu redescends quand tu veux : tu te laisses tomber. Ça ne fait mal qu'à l'orgueil.",
    ],
    linesEn: [
      "Just camping here for one night before the summit. It's been three years.",
      "I've done half of it. The lower half. That's the hardest one, I'm told.",
      "A tip: keep the gas on. I let go of the gas. Look where that got me.",
      "The next wall is on the left, at the back. I look at it every morning.",
      "You can go down whenever you like: just drop. It only hurts your pride.",
    ],
  },
  {
    id: "frere-mousqueton",
    site: "ermitage",
    x: -62,
    y: 506,
    turn: 170,
    look: {
      tunic: "#d98a2b",
      tunicDark: "#a5611a",
      hat: "#7a3b24",
      hatDark: "#552716",
    },
    name: "Frère Mousqueton",
    nameEn: "Brother Carabiner",
    lines: [
      "Bienvenue ! Ici nous avons fait vœu de silence. Sauf moi. Et la cloche.",
      "Je suis venu chercher la paix intérieure. Elle était au troisième replat, je l'ai dépassée.",
      "Le secret de la sagesse ? De bons pneus.",
      "La livraison de pizza met onze mois. Elle arrive froide. Nous méditons là-dessus.",
      "Regarde la vue. C'est gratuit. Le coffre aussi, mais une seule fois.",
    ],
    linesEn: [
      "Welcome! We have taken a vow of silence here. Except me. And the bell.",
      "I came looking for inner peace. It was on the third ledge, I drove past it.",
      "The secret of wisdom? Good tyres.",
      "Pizza delivery takes eleven months. It arrives cold. We meditate on that.",
      "Look at the view. It's free. So is the chest, but only once.",
    ],
  },
  {
    id: "mamie-liseron",
    site: "jardin",
    x: -78,
    y: 116,
    turn: 215,
    look: {
      tunic: "#7a4fa3",
      tunicDark: "#583578",
      hat: "#ffb7cf",
      hatDark: "#e088a8",
    },
    name: "Mamie Liseron",
    nameEn: "Granny Bindweed",
    lines: [
      "Un jardin secret, et voilà qu'on y fait du kart. Essuie tes roues, au moins.",
      "Le lierre, je l'ai planté pour qu'on me laisse tranquille. Tu vois comme il pousse bien.",
      "Je parle à mes escargots. Ils répondent, mais lentement. J'attends une réponse de mardi.",
      "Ne roule pas sur les navets ! Il n'y a pas de navets ? Exactement. À cause de qui ?",
    ],
    linesEn: [
      "A secret garden, and now there are karts in it. Wipe your wheels, at least.",
      "I planted that ivy to be left alone. See how well it grows.",
      "I talk to my snails. They answer, but slowly. I'm still waiting on Tuesday's reply.",
      "Don't drive over the turnips! There are no turnips? Exactly. And whose fault is that?",
    ],
  },
  {
    id: "glagla",
    site: "grotte",
    x: 37,
    y: 124,
    turn: 150,
    look: {
      tunic: "#3f8fc4",
      tunicDark: "#2b678f",
      hat: "#ffffff",
      hatDark: "#cfe4f0",
    },
    name: "Glagla",
    nameEn: "Brrrnard",
    lines: [
      "Je suis glacier. Les gens entendent le mot, ils grimpent, ils sont déçus deux fois.",
      "Une boule ou deux ? J'ai glace, glace, et eau. L'eau, c'est quand il fait bon.",
      "Le trésor est congelé. Comme tout ici. Comme moi, d'ailleurs.",
      "Ne crie pas, la voûte est fragile. Éternuer, c'est non plus.",
    ],
    linesEn: [
      "I sell ice cream on a glacier. People climb all this way, then ask for soup.",
      "One scoop or two? I have ice, ice, and water. Water is for warm days.",
      "The treasure is frozen. Like everything here. Like me, actually.",
      "Don't shout, the vault is fragile. Sneezing is out too.",
    ],
  },
  {
    id: "professeur-ocre",
    site: "fresques",
    x: 34,
    y: 62,
    turn: 170,
    look: {
      tunic: "#c9a86a",
      tunicDark: "#9c7d45",
      hat: "#8a6a3a",
      hatDark: "#604823",
    },
    name: "Professeur Ocre",
    nameEn: "Professor Ochre",
    lines: [
      "Ces fresques ont dix mille ans. Celle du kart, surtout. Je préfère ne pas y penser.",
      "Ici, un chasseur poursuit un bison. Là, le bison a pris le volant. C'est un tournant de l'histoire.",
      "On voit bien la carapace en vol, et le pilote qui pleure. Rien n'a changé.",
      "J'ai mis six ans à monter cet échafaudage. Tu es venu par le mur ? Ah. Oui. Bien sûr.",
    ],
    linesEn: [
      "These paintings are ten thousand years old. Even the kart one. I try not to think about it.",
      "Here a hunter chases a bison. There, the bison is driving. A turning point in history.",
      "You can clearly see the missile in flight, and the driver crying. Nothing has changed.",
      "It took me six years to build this scaffold. You drove up the wall? Ah. Yes. Of course.",
    ],
  },
];

/** Leurs bulles, avec les autres personnages de l'île */
export function climbNpcs(): IslandNpc[] {
  return CLIMB_FOLK.map((one) => {
    const site = climbSite(one.site);
    const at = onMap(site, one.x, one.y);
    const a = (one.turn * Math.PI) / 180;
    // (la vue d'essai : devant lui)
    const view = onMap(
      site,
      one.x - Math.sin(a) * 34,
      one.y + Math.cos(a) * 34
    );
    return {
      id: one.id,
      name: one.name,
      nameEn: one.nameEn,
      ...at,
      head: HEAD,
      view: [view.x, view.y],
      lines: one.lines,
      linesEn: one.linesEn,
    };
  });
}
