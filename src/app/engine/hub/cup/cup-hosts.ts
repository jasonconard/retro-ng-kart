import { ADULT, type VillageFolk } from "../village/village-folk";
import { CUSTOM_CUP } from "./custom-cup";

/**
 * Les COMMISSAIRES DE COUPE : un par circuit de chaque coupe, au bord de sa grille de
 * départ, tous dans la même veste. Chez n'importe lequel, la coupe se lance (depuis sa
 * première course) et se reprend (hub-page). Dessinés et bavards comme les autres
 * habitants (hub-village.ts) ; leurs places sont contrôlées par zone-merchants.spec.ts.
 */
export interface CupHost extends VillageFolk {
  cup: string;
  /** Le circuit à côté duquel il se tient */
  circuit: string;
}

/**
 * Si près de lui (px), la touche d'action est à sa coupe ; plus loin, dans le cercle de
 * l'entrée du circuit, elle lance la course seule
 */
export const CUP_HOST_REACH = 85;

/** Au plus si haut au-dessus ou au-dessous de lui (px) : le vaisseau survole l'île */
const REACH_UP = 60;

/** La tenue d'une coupe : la même pour ses quatre commissaires */
const NEON = {
  cup: "neon",
  scale: ADULT,
  look: {
    tunic: "#ff2fa0",
    tunicDark: "#a81468",
    hat: "#25e6ff",
    hatDark: "#1489b8",
  },
  gesture: "call",
} as const;

const PRESTIGE = {
  cup: "prestige",
  scale: ADULT,
  look: {
    tunic: "#1d2f5c",
    tunicDark: "#121d3b",
    hat: "#f6ecd6",
    hatDark: "#d9a63a",
  },
  gesture: "call",
} as const;

const WILD = {
  cup: "wild",
  scale: ADULT,
  look: {
    tunic: "#ff8a1f",
    tunicDark: "#b4540c",
    hat: "#5fd13a",
    hatDark: "#2f7f1c",
  },
  gesture: "call",
} as const;

const GALAXY = {
  cup: "galaxy",
  scale: ADULT,
  look: {
    tunic: "#7a5cff",
    tunicDark: "#4530a8",
    hat: "#ffd23f",
    hatDark: "#b8860b",
  },
  gesture: "call",
} as const;

const MYSTERY = {
  cup: "mystery",
  scale: ADULT,
  look: {
    tunic: "#12b8a6",
    tunicDark: "#0b6f66",
    hat: "#c77dff",
    hatDark: "#7b3fb0",
  },
  gesture: "call",
} as const;

export const CUP_HOSTS: readonly CupHost[] = [
  {
    ...NEON,
    id: "coupe-neon",
    circuit: "city",
    name: "Ziggy Damier",
    x: 3367,
    y: 12_393,
    rotation: 34,
    lines: [
      "Quatre courses, une coupe, zéro sieste ! Je suis commissaire, et ma veste éclaire mieux que les lampadaires.",
      "J'agite le drapeau à damier même au petit déjeuner. Mes tartines finissent toujours premières.",
      "La ville, le port, la glace, la lave : prends un pull. Puis retire-le. Vite.",
    ],
    linesEn: [
      "Four races, one cup, zero naps! I'm the marshal, and my jacket outshines the street lamps.",
      "I wave the chequered flag even at breakfast. My toast always comes first.",
      "City, harbour, ice, lava: bring a jumper. Then take it off. Quickly.",
    ],
  },
  {
    ...NEON,
    id: "coupe-neon-port",
    circuit: "harbour",
    name: "Marina Fluo",
    x: 2585,
    y: 9300,
    rotation: 90,
    lines: [
      "La Coupe Néon passe par ici ! Les mouettes aussi, mais elles ne respectent aucun drapeau.",
      "On m'a dit de porter une veste discrète. J'ai pris la moins rose du magasin.",
      "Inscris-toi ici, la coupe commence à Retro City. Le trajet est offert, pas le café.",
    ],
    linesEn: [
      "The Neon Cup comes through here! So do the seagulls, but they ignore every flag.",
      "They told me to wear something discreet. This was the least pink jacket in the shop.",
      "Sign up here, the cup starts in Retro City. The ride is free, the coffee isn't.",
    ],
  },
  {
    ...NEON,
    id: "coupe-neon-glace",
    circuit: "frost-peak",
    name: "Hector Givre",
    x: 16_148,
    y: 5488,
    rotation: 22,
    lines: [
      "La Coupe Néon, c'est ici ! Enfin, je crois. Mon panneau est quelque part sous la neige.",
      "Je ne tremble pas, j'échauffe mon bras pour le drapeau à damier.",
      "Après Frost Peak, la coupe file dans la lave. J'ai demandé à échanger ma place : refusé.",
    ],
    linesEn: [
      "The Neon Cup is right here! I think. My sign is somewhere under the snow.",
      "I'm not shivering, I'm warming up my flag arm.",
      "After Frost Peak, the cup heads into the lava. I asked to swap places: denied.",
    ],
  },
  {
    ...NEON,
    id: "coupe-neon-lave",
    circuit: "lava-works",
    name: "Brigitte Braise",
    x: 23_618,
    y: 6307,
    rotation: 34,
    lines: [
      "Dernière étape de la Coupe Néon ! Si ma veste fume, c'est normal. Si elle flambe, préviens-moi.",
      "Le drapeau à damier était en tissu. Celui-ci est en tôle. Une longue histoire, très courte.",
      "Inscris-toi ici, la coupe commence à Retro City. Il y fait bon, il paraît.",
    ],
    linesEn: [
      "Last stop of the Neon Cup! If my jacket smokes, that's fine. If it burns, tell me.",
      "The chequered flag used to be cloth. This one is sheet metal. A long story, very short.",
      "Sign up here, the cup starts in Retro City. I hear it's cool there.",
    ],
  },
  {
    ...PRESTIGE,
    id: "coupe-prestige",
    circuit: "tina",
    name: "Honoré Gazon",
    x: 6736,
    y: 12_070,
    rotation: 158,
    lines: [
      "La Coupe Prestige part d'ici ! Essuie tes pneus : l'herbe a été coiffée ce matin, brin par brin.",
      "Ma veste a des boutons dorés. Une vache en a mangé deux. Une vache très chic, maintenant.",
      "Un circuit, une ville, un palais, un port : prévois un nœud papillon et de l'essence.",
    ],
    linesEn: [
      "The Prestige Cup starts here! Wipe your tyres: the grass was combed this morning, blade by blade.",
      "My jacket has gold buttons. A cow ate two of them. A very classy cow, now.",
      "A track, a city, a palace, a harbour: bring a bow tie, and some petrol.",
    ],
  },
  {
    ...PRESTIGE,
    id: "coupe-prestige-ville",
    circuit: "urban-tour",
    name: "Blanche Trottoir",
    x: 4031,
    y: 14_056,
    rotation: 150,
    lines: [
      "La Coupe Prestige traverse le restaurant. Le chef demande de klaxonner avant le dessert.",
      "J'ai agité mon drapeau à damier au café. On m'a apporté une nappe et la carte.",
      "Inscris-toi ici, la coupe commence au Circuit Tina. Je garde ta table en terrasse.",
    ],
    linesEn: [
      "The Prestige Cup goes through the restaurant. The chef asks you to honk before dessert.",
      "I waved my chequered flag at the café. They brought me a tablecloth and the menu.",
      "Sign up here, the cup starts at Circuit Tina. I'll keep your table outside.",
    ],
  },
  {
    ...PRESTIGE,
    id: "coupe-prestige-gala",
    circuit: "gala",
    name: "Aristide Courbette",
    x: 9654,
    y: 15_104,
    rotation: 338,
    lines: [
      "Bienvenue à la Coupe Prestige ! Je fais la révérence depuis ce matin. Mon dos est resté en bas.",
      "Au bal, on valse à gauche. En kart, on évite les valseurs. C'est tout le règlement.",
      "Inscris-toi ici, la coupe commence au Circuit Tina. Ton carrosse est avancé, il a un moteur.",
    ],
    linesEn: [
      "Welcome to the Prestige Cup! I've been bowing since this morning. My back stayed down there.",
      "At the ball, waltz to the left. In a kart, dodge the waltzers. Those are all the rules.",
      "Sign up here, the cup starts at Circuit Tina. Your carriage awaits, and it has an engine.",
    ],
  },
  {
    ...PRESTIGE,
    id: "coupe-prestige-riviera",
    circuit: "riviera",
    name: "Capucine Bouée-d'Or",
    // (sur le quai, derrière les tribunes, du côté du paddock)
    x: 3310,
    y: 11_180,
    rotation: 300,
    lines: [
      "Dernière course de la Coupe Prestige ! Le grand saut passe au-dessus des yachts. Rentre les roues.",
      "Un yacht m'appartient, là-bas. Enfin, la bouée du yacht. Enfin, elle est à louer.",
      "Inscris-toi ici, la coupe commence au Circuit Tina. Si tu tombes à l'eau, reste élégant.",
    ],
    linesEn: [
      "Last race of the Prestige Cup! The big jump goes over the yachts. Tuck your wheels in.",
      "One of those yachts is mine. Well, its lifebuoy is. Well, I'm renting it.",
      "Sign up here, the cup starts at Circuit Tina. If you fall in the water, stay elegant.",
    ],
  },
  {
    ...WILD,
    id: "coupe-sauvage",
    circuit: "soup-forest",
    name: "Roland Rondin",
    x: 9881,
    y: 6999,
    rotation: 293,
    lines: [
      "La Coupe Sauvage part d'ici ! De la forêt, du bambou, un volcan et des vikings. Prévois des chaussettes.",
      "Un écureuil m'a volé mon sifflet. Depuis, c'est lui qui donne les départs.",
      "Ma veste est orange pour qu'on me voie de loin. Les sangliers me voient très bien.",
    ],
    linesEn: [
      "The Wild Cup starts here! A forest, bamboo, a volcano and vikings. Pack spare socks.",
      "A squirrel stole my whistle. He's been starting the races ever since.",
      "My jacket is orange so people see me from afar. The boars see me very well.",
    ],
  },
  {
    ...WILD,
    id: "coupe-sauvage-ninja",
    circuit: "ninja-maze",
    name: "Kenji Zigzag",
    x: 6531,
    y: 4389,
    rotation: 11,
    lines: [
      "Un bon commissaire est invisible. D'où la veste orange : personne ne se méfie.",
      "La Coupe Sauvage passe par le dédale. Je connais la sortie. Enfin, je connaissais.",
      "Inscris-toi ici, la coupe commence à la Forêt Potage. Je t'y envoie en un clin d'œil.",
    ],
    linesEn: [
      "A good marshal is invisible. Hence the orange jacket: nobody suspects a thing.",
      "The Wild Cup runs through the maze. I know the way out. Well, I used to.",
      "Sign up here, the cup starts in the Soup Forest. I'll get you there in a blink.",
    ],
  },
  {
    ...WILD,
    id: "coupe-sauvage-volcan",
    circuit: "volcano-jungle",
    name: "Liane Tamtam",
    x: 24_104,
    y: 8712,
    rotation: 34,
    lines: [
      "La Coupe Sauvage, troisième course ! Le grondement, c'est le volcan. Ou mon ventre.",
      "J'annonce les résultats au tam-tam. Hier, j'ai commandé une pizza sans le vouloir.",
      "Inscris-toi ici, la coupe commence à la Forêt Potage. Ne nourris pas les plantes.",
    ],
    linesEn: [
      "Wild Cup, race three! That rumble is the volcano. Or my stomach.",
      "I announce the results by drum. Yesterday I ordered a pizza by accident.",
      "Sign up here, the cup starts in the Soup Forest. Don't feed the plants.",
    ],
  },
  {
    ...WILD,
    id: "coupe-sauvage-viking",
    circuit: "valhalla",
    name: "Astrid Casque-Fendu",
    x: 11_054,
    y: 4280,
    rotation: 34,
    lines: [
      "Ici finit la Coupe Sauvage ! Les vainqueurs festoient, les autres font la vaisselle.",
      "Mon casque est fendu depuis le dernier podium. Le bouchon est parti très fort.",
      "Inscris-toi ici, la coupe commence à la Forêt Potage. Reviens avec ton bouclier !",
    ],
    linesEn: [
      "The Wild Cup ends here! Winners feast, the others wash up.",
      "My helmet cracked at the last podium. That cork flew hard.",
      "Sign up here, the cup starts in the Soup Forest. Come back with your shield!",
    ],
  },
  {
    ...GALAXY,
    id: "coupe-galaxie",
    circuit: "robot-factory",
    name: "Odile Rivet",
    x: 6625,
    y: 15_653,
    rotation: 11,
    lines: [
      "La Coupe Galaxie part de l'usine ! Les robots ont voté pour toi. Ils votent pour tout le monde.",
      "J'ai demandé un drapeau à damier aux robots. Ils m'en ont livré quatre mille.",
      "Une usine, un labo, un vaisseau, une station : la coupe monte, monte, monte.",
    ],
    linesEn: [
      "The Galaxy Cup starts at the factory! The robots voted for you. They vote for everyone.",
      "I asked the robots for a chequered flag. They delivered four thousand.",
      "A factory, a lab, a ship, a station: this cup goes up, and up, and up.",
    ],
  },
  {
    ...GALAXY,
    id: "coupe-galaxie-labo",
    circuit: "toxic-lab",
    name: "Fiona Fiole",
    x: 11_156,
    y: 18_049,
    rotation: 191,
    lines: [
      "Ma veste était blanche en arrivant au labo. Le violet, c'est depuis mardi.",
      "La Coupe Galaxie passe par ici. Ne bois rien, ne touche rien, double tout le monde.",
      "Inscris-toi ici, la coupe commence à l'usine de robots. L'air y est presque pur.",
    ],
    linesEn: [
      "My jacket was white when I came to the lab. The purple dates from Tuesday.",
      "The Galaxy Cup comes through here. Drink nothing, touch nothing, overtake everyone.",
      "Sign up here, the cup starts at the robot factory. The air is almost clean there.",
    ],
  },
  {
    ...GALAXY,
    id: "coupe-galaxie-vaisseau",
    circuit: "alien-ship",
    name: "Zorblax, en stage",
    x: 19_150,
    y: 14_580,
    h: 1500,
    rotation: 0,
    lines: [
      "Bonjour, Terrien ! Je suis en stage de commissaire. Le drapeau, on le mange avant ou après ?",
      "La Coupe Galaxie passe par notre vaisseau. Essuie tes roues, on vient de laver.",
      "Inscris-toi ici, la coupe commence à l'usine de robots. Je t'y téléporte, presque entier.",
    ],
    linesEn: [
      "Hello, Earthling! I'm a trainee marshal. Do we eat the flag before or after?",
      "The Galaxy Cup runs through our ship. Wipe your wheels, we just mopped.",
      "Sign up here, the cup starts at the robot factory. I'll beam you there, mostly whole.",
    ],
  },
  {
    ...GALAXY,
    id: "coupe-galaxie-station",
    circuit: "orbital-station",
    name: "Stella Apesanteur",
    x: 2760,
    y: 22_995,
    h: 2600,
    rotation: 180,
    lines: [
      "Dernière course de la Coupe Galaxie ! Si tu lâches ton trophée, il part vers Saturne.",
      "J'ai lancé mon drapeau à damier en l'air ce matin. Il devrait repasser vers midi.",
      "Inscris-toi ici, la coupe commence à l'usine de robots. C'est tout en bas, à gauche.",
    ],
    linesEn: [
      "Last race of the Galaxy Cup! Drop your trophy and it's off to Saturn.",
      "I threw my chequered flag up this morning. It should be back around noon.",
      "Sign up here, the cup starts at the robot factory. All the way down, on the left.",
    ],
  },
  {
    ...MYSTERY,
    id: "coupe-mystere",
    circuit: "crystal-mine",
    name: "Gemma Lampion",
    x: 26_407,
    y: 14_931,
    rotation: 202,
    lines: [
      "La Coupe Mystère part d'ici. Je peux tout te dire, sauf le mystère. Je l'ai perdu.",
      "Tous ces cristaux brillent, et moi, on m'a donné une lampe de poche.",
      "Une mine, des champignons, des rouages, puis plouf. J'en ai déjà trop dit.",
    ],
    linesEn: [
      "The Mystery Cup starts here. I can tell you everything but the mystery. I lost it.",
      "All these crystals glow, and they gave me a torch.",
      "A mine, mushrooms, cogwheels, then splash. I've said too much.",
    ],
  },
  {
    ...MYSTERY,
    id: "coupe-mystere-champignon",
    circuit: "mushroom-forest",
    name: "Agathe Spore",
    x: 14_942,
    y: 8639,
    rotation: 202,
    lines: [
      "La Coupe Mystère passe sous les chapeaux. Le mien est le seul qui ne rebondit pas.",
      "J'ai noté les résultats sur un champignon. Quelqu'un en a fait une omelette.",
      "Inscris-toi ici, la coupe commence à la mine de cristaux. Chut, c'est un mystère.",
    ],
    linesEn: [
      "The Mystery Cup runs under the caps. Mine is the only one that doesn't bounce.",
      "I wrote the results on a mushroom. Someone made an omelette of it.",
      "Sign up here, the cup starts at the crystal mine. Hush, it's a mystery.",
    ],
  },
  {
    ...MYSTERY,
    id: "coupe-mystere-rouage",
    circuit: "gear-city",
    name: "Anselme Tic-Tac",
    x: 20_292,
    y: 18_257,
    rotation: 22,
    lines: [
      "Tu as trois secondes d'avance. Ou deux heures de retard. Mes montres ne sont pas d'accord.",
      "La Coupe Mystère passe par la gorge. J'ai huilé la piste. On me dit qu'il ne fallait pas.",
      "Inscris-toi ici, la coupe commence à la mine de cristaux. À l'heure pile, si possible.",
    ],
    linesEn: [
      "You're three seconds early. Or two hours late. My watches disagree.",
      "The Mystery Cup runs through the gorge. I oiled the track. Apparently I shouldn't have.",
      "Sign up here, the cup starts at the crystal mine. On the dot, if you can.",
    ],
  },
  {
    ...MYSTERY,
    id: "coupe-mystere-cite",
    circuit: "sunken-city",
    name: "Ondine Palourde",
    x: 18_189,
    y: 19_372,
    rotation: 308,
    lines: [
      "La dernière course de la Coupe Mystère est au fond de l'eau. Moi, je garde les serviettes.",
      "J'ai agité le drapeau sous l'eau une fois. Une pieuvre l'a pris. Elle arbitre mieux que moi.",
      "Inscris-toi ici, la coupe commence à la mine de cristaux. Le maillot attendra.",
    ],
    linesEn: [
      "The last race of the Mystery Cup is at the bottom of the sea. I'll mind the towels.",
      "I waved the flag underwater once. An octopus took it. It referees better than me.",
      "Sign up here, the cup starts at the crystal mine. The swimsuit can wait.",
    ],
  },
];

/**
 * L'ORGANISATEUR, au bord de la place du village de départ, devant son tableau
 * (cup-stand.ts) : chez lui on compose sa coupe, et on la reprend
 */
export const CUP_ORGANISER: VillageFolk & { cup: string } = {
  id: "coupe-organisateur",
  cup: CUSTOM_CUP,
  name: "Barnabé Programme",
  nameEn: "Barnaby Bracket",
  x: 10_879,
  y: 11_794,
  rotation: 157,
  scale: ADULT,
  look: {
    tunic: "#ffc83d",
    tunicDark: "#b8860b",
    hat: "#1d2a44",
    hatDark: "#ffc83d",
  },
  gesture: "call",
  lines: [
    "Tu choisis les circuits, je m'occupe du reste ! Le reste, c'est surtout agiter les bras.",
    "Huit fois le même circuit ? Le règlement l'autorise. Je l'ai écrit ce matin, en pyjama.",
    "Mon tableau montre la dernière coupe. La craie est offerte, l'éponge a été volée.",
  ],
  linesEn: [
    "You pick the tracks, I handle the rest! The rest is mostly waving my arms.",
    "The same track eight times? The rules allow it. I wrote them this morning, in pyjamas.",
    "My board shows the last cup. The chalk is free, the sponge was stolen.",
  ],
};

const EVERY_HOST: readonly (VillageFolk & { cup: string })[] = [
  ...CUP_HOSTS,
  CUP_ORGANISER,
];

/** La coupe de cet habitant (null : un autre habitant) */
export function cupOfHost(id: string | null | undefined): string | null {
  return EVERY_HOST.find((host) => host.id === id)?.cup ?? null;
}

/**
 * Le commissaire à portée de main du kart (px de la carte, `h` sa hauteur ; null :
 * aucun) ; `ground` : le sol où se tiennent ceux qui n'ont pas de hauteur à eux
 */
export function cupHostAt(
  x: number,
  y: number,
  h: number,
  ground: (x: number, y: number) => number
): string | null {
  for (const host of EVERY_HOST) {
    if (
      Math.hypot(host.x - x, host.y - y) < CUP_HOST_REACH &&
      Math.abs((host.h ?? ground(host.x, host.y)) - h) < REACH_UP
    ) {
      return host.id;
    }
  }
  return null;
}
