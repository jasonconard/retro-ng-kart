import type { IslandNpc } from "../island";
import { DEEP_ORIGIN } from "./deep-layout";

/** Les habitants du grand fond et les pages de son carnet : leurs places, leurs mots */

export interface DeepFolk {
  id: string;
  /** Son modèle (deep-folk.ts) */
  model: string;
  name: string;
  nameEn: string;
  u: number;
  v: number;
  /** Où il regarde quand personne n'est là (degrés : 0 sud, 90 est) */
  way: number;
  /** Il nage à cette hauteur du sol (px), 0 : posé */
  up: number;
  scale: number;
  /** Le haut de sa tête (px du modèle) */
  head: number;
  /**
   * Personne près de lui : il fait les cent pas (px de part et d'autre de sa place), ou
   * un petit tour en nageant. Le kart approche : il revient à sa place et l'attend
   */
  stroll?: number;
  lines: string[];
}

export const DEEP_FOLK: readonly DeepFolk[] = [
  {
    id: "fond-luciole",
    model: "lanterne",
    name: "Luciole, poisson-lanterne perdu",
    nameEn: "Luciole, a lost lanternfish",
    u: 640,
    v: 2700,
    way: 300,
    up: 8,
    scale: 0.8,
    head: 27,
    stroll: 14,
    lines: [
      "Je cherche ma maison. Elle est tout au fond du noir, derrière des rubans rouges. Le comble : j'ai peur du noir !",
      "Au carrefour, un poteau a une planche par chemin. La mienne est violette. Je n'ai pas osé la suivre.",
      "Chez moi, il y a une perle grosse comme un soleil. Descends dans la fosse, à l'est, et suis les lumières roses…",
      "Une baleine montre le chemin. Enfin, ce qu'il en reste. Elle a toujours eu un bon sens de l'orientation.",
    ],
  },
  {
    id: "fond-ermite",
    model: "ermite",
    name: "Ermeline, bernard-l'ermite",
    nameEn: "Ermeline, a hermit crab",
    u: 966,
    v: 1044,
    way: 322,
    up: 0,
    scale: 1,
    head: 20,
    stroll: 14,
    lines: [
      "Un scaphandrier a laissé sa cloche ouverte. Il a dit « je reviens ». C'était en 1911. Je lui garde son courrier.",
      "J'ai aussi son casque de rechange. Il me grossit la tête, mais il y a une fenêtre.",
      "Perdu dans les algues ? Suis les coquillages : les bleu clair mènent aux bulles, et les bulles, chez toi.",
      "Mes salades poussent d'un demi-mètre par jour. Je les mange d'un quart. Je perds du terrain.",
    ],
  },
  {
    id: "fond-archeologue",
    model: "petit-poulpe",
    name: "Professeure Octavie, archéologue",
    nameEn: "Professor Octavie, archaeologist",
    u: 1888,
    v: 900,
    way: 70,
    up: 0,
    scale: 1,
    head: 19,
    lines: [
      "Cette mosaïque a trois mille ans. J'ai compté les carreaux avec mes huit bras : j'ai trouvé huit résultats.",
      "Les anciens adoraient un hippocampe. Ou alors ils manquaient de chevaux. Les avis divergent.",
      "La grande main, là-bas, va avec le Dormeur. Des raies ont fait leur nid dedans : il n'ose plus fermer le poing.",
      "Les stèles gravées montrent toutes la même direction : la fosse. Moi, je n'y descends pas, j'ai un rapport à finir.",
    ],
  },
  {
    id: "fond-ferrailleur",
    model: "crabe",
    name: "Bigorneau, ferrailleur",
    nameEn: "Bigorneau, scrap dealer",
    u: 2690,
    v: 1545,
    way: 330,
    up: 0,
    scale: 1,
    head: 18,
    stroll: 12,
    lines: [
      "Tout ce qui coule est à moi. Ton kart ? Pas encore. Je suis patient.",
      "Le galion ? Coulé par un iceberg. Sous les tropiques. L'assurance n'a jamais voulu payer.",
      "Le piano ? Le capitaine n'a pas voulu partir sans. Maintenant, aucun des deux ne part. Il lui manque un la.",
      "Le vieux kart, là-bas ? Il a pris le virage un peu large. De quarante kilomètres.",
    ],
  },
  {
    id: "fond-garde-galop",
    model: "hippocampe",
    name: "Sergent Galop, garde",
    nameEn: "Sergeant Galop, guard",
    u: 3058,
    v: 2802,
    way: 265,
    up: 1,
    scale: 1,
    head: 36,
    lines: [
      "Halte ! Mot de passe ? … Tu ne sais pas ? Moi non plus, je l'ai oublié. Passe.",
      "Personne n'a jamais trouvé Coquilleville. À part toi. Et le facteur.",
      "Je monte la garde jour et nuit. Je dors debout : je n'ai pas de genoux.",
    ],
  },
  {
    id: "fond-garde-trot",
    model: "hippocampe-bleu",
    name: "Caporal Trot, garde",
    nameEn: "Corporal Trot, guard",
    u: 3040,
    v: 2890,
    way: 245,
    up: 1,
    scale: 0.9,
    head: 36,
    lines: [
      "Chez nous, ce sont les papas qui portent les bébés. J'en ai deux cents. Je suis volontaire pour toutes les gardes.",
      "Seize sont sortis jouer, là, au-dessus de ma tête. Les autres font la sieste. Ne klaxonne pas.",
      "Le sergent a oublié le mot de passe. C'était « mot de passe ».",
    ],
  },
  {
    id: "fond-chef",
    model: "poulpe",
    name: "Chef Tentacule, cuisinier",
    nameEn: "Chef Tentacule, cook",
    u: 3163,
    v: 2770,
    way: 340,
    up: 0,
    scale: 1.15,
    head: 27,
    stroll: 6,
    lines: [
      "Le linge derrière la cuisine ? Huit chaussettes par jour. Et il en manque toujours une.",
      "Huit bras, huit casseroles, et toujours personne pour la vaisselle !",
      "Le plat du jour : la salade d'algues. Celui de demain aussi. Celui d'hier, il en reste.",
      "Non, il n'y a pas de poulpe à la carte. On me le demande une fois. Pas deux.",
    ],
  },
  {
    id: "fond-marmiton",
    model: "petit-poulpe",
    name: "Encrier, marmiton",
    nameEn: "Encrier, kitchen hand",
    u: 3120,
    v: 2762,
    way: 10,
    up: 0,
    scale: 0.7,
    head: 18,
    stroll: 22,
    lines: [
      "Quand j'ai peur, je fais de l'encre. Le chef appelle ça « la sauce noire ». Ça part très bien.",
      "Un jour, j'aurai ma toque. Pour l'instant, j'ai un bernard-l'ermite sur la tête. Il est parti faire une course.",
    ],
  },
  {
    id: "fond-doyenne",
    model: "tortue",
    name: "Doyenne Écaille",
    nameEn: "Elder Écaille",
    u: 3134,
    v: 2966,
    way: 180,
    up: 5,
    scale: 1.15,
    head: 18,
    lines: [
      "J'ai quatre cents ans. La première moitié, je cherchais mes lunettes. Elles étaient sur ma carapace.",
      "Autrefois, le temple était au sec. Puis quelqu'un a laissé un robinet ouvert.",
      "De mon temps, les karts avaient des nageoires… et on allait moins vite, et on arrivait avant.",
    ],
  },
  {
    id: "fond-mecano",
    model: "crabe",
    name: "Pince-Douce, mécano",
    nameEn: "Pince-Douce, mechanic",
    u: 3176,
    v: 2906,
    way: 240,
    up: 0,
    scale: 1.15,
    head: 18,
    stroll: 9,
    lines: [
      "Ton moteur tousse ? Normal : il boit la tasse.",
      "Je répare tout. De côté, mais je répare.",
      "La Ronde des perles part du grand anneau doré. Douze anneaux, un chrono. Mon record ? Je suis toujours parti de travers.",
    ],
  },
  {
    id: "fond-allumeur",
    model: "lanterne",
    name: "Watt, allumeur de lampions",
    nameEn: "Watt, lamplighter",
    u: 3078,
    v: 2905,
    way: 60,
    up: 16,
    scale: 0.8,
    head: 27,
    stroll: 16,
    lines: [
      "Pour rentrer à la surface, prends la colonne de bulles, derrière le garage. Elle ne marche que dans un sens : c'est pour ça que personne ne nous trouve.",
      "J'allume les lampions le soir. Ici, c'est toujours le soir. Je suis un peu fatigué.",
      "Tu as vu Luciole, ma cousine ? Partie acheter une ampoule, il y a trois ans.",
    ],
  },
];

/** Les habitants comme ceux de l'île (hub-talk.ts), à la hauteur `floorAt` */
export function deepNpcs(): IslandNpc[] {
  return DEEP_FOLK.map((one) => ({
    id: one.id,
    name: one.name,
    nameEn: one.nameEn,
    x: DEEP_ORIGIN.x + one.u,
    y: DEEP_ORIGIN.y + one.v,
    head: one.up + one.head * one.scale,
    view: [DEEP_ORIGIN.x + one.u, DEEP_ORIGIN.y + one.v],
    lines: one.lines,
  }));
}

/** Une page du carnet des profondeurs : ce qu'on voit là, écrit en y passant */
export interface DeepPage {
  id: string;
  name: string;
  text: string;
  u: number;
  v: number;
  r: number;
}

export const DEEP_PAGES: readonly DeepPage[] = [
  {
    id: "corail",
    name: "Les coraux tables",
    text: "Des plateaux de corail larges comme une place de parking. On peut rouler dessus. Eux préfèrent qu'on roule dessous.",
    u: 780,
    v: 2560,
    r: 240,
  },
  {
    id: "laminaires",
    name: "Les laminaires géantes",
    text: "Elles poussent d'un demi-mètre par jour et s'écartent quand un kart passe. Question de politesse.",
    u: 820,
    v: 1150,
    r: 240,
  },
  {
    id: "cloche",
    name: "La cloche du scaphandrier",
    text: "Une cloche à plongeur de 1911, la lampe allumée, un potager devant. La seule boîte aux lettres du fond est là. Elle est pleine.",
    u: 985,
    v: 1000,
    r: 90,
  },
  {
    id: "poteau",
    name: "Le poteau des courants",
    text: "Cinq planches, cinq couleurs, comme les coquillages au bord des chemins. Quelqu'un a gravé « surface » avec une flèche vers le haut.",
    u: 1760,
    v: 1600,
    r: 90,
  },
  {
    id: "temple",
    name: "Le temple de l'Hippocampe",
    text: "Six colonnes de front, un autel qui luit encore. La date de sa construction est gravée, mais une étoile de mer est assise dessus.",
    u: 1980,
    v: 560,
    r: 110,
  },
  {
    id: "cite",
    name: "La Cité engloutie",
    text: "Ses habitants entraient chez eux par la fenêtre, à la nage. Depuis, on y fait la course : trois tours, une spirale, et un aqueduc où l'eau coule encore, même sous l'eau.",
    u: 2090,
    v: 1140,
    r: 130,
  },
  {
    id: "mosaique",
    name: "La mosaïque du Soleil",
    text: "Un soleil au fond de la mer : ceux qui l'ont posée le voyaient donc encore. Huit poissons rouges en font le tour.",
    u: 1980,
    v: 860,
    r: 80,
  },
  {
    id: "visage",
    name: "Le Dormeur",
    text: "Un visage de pierre, couronné, enfoui jusqu'au menton. Il ronfle quand le courant tourne.",
    u: 1660,
    v: 860,
    r: 90,
  },
  {
    id: "galion",
    name: "Le galion L'Insubmersible",
    text: "Cassé en deux au premier voyage. Une lampe brûle toujours au château arrière, et personne ne sait qui paie l'huile.",
    u: 2780,
    v: 1310,
    r: 100,
  },
  {
    id: "sous-marin",
    name: "Le petit sous-marin",
    text: "Il est descendu tout seul, il n'est jamais remonté. Les hublots sont allumés : quelqu'un joue aux cartes à l'intérieur.",
    u: 3060,
    v: 1560,
    r: 90,
  },
  {
    id: "meduses",
    name: "Les méduses lampions",
    text: "Elles s'allument quand il fait noir, donc tout le temps. Elles dansent très lentement et ne font mal à personne.",
    u: 2100,
    v: 2450,
    r: 200,
  },
  {
    id: "baleine",
    name: "La vieille baleine",
    text: "Son squelette repose au fond de la fosse. Sa tête montre encore la direction qu'elle suivait : l'est. Sa petite-fille passe souvent, là-haut, près de la surface.",
    u: 1960,
    v: 2590,
    r: 120,
  },
  {
    id: "coquilleville",
    name: "Coquilleville",
    text: "Un village de coquillages au bout d'un tunnel, sous la roche. Des poulpes, des tortues, des crabes, et pas une seule boîte aux lettres.",
    u: 3110,
    v: 2850,
    r: 160,
  },
];
