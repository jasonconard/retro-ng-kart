import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT, CHILD } from "../village/village-folk";
import { LEVEL } from "./airport-layout";

/** Les gens de l'aéroport : trois parlent ; les autres attendent leur avion */
export interface Traveller {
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
  hatDark: string,
  species?: VillagerLook["species"]
): VillagerLook => ({ tunic, tunicDark, hat, hatDark, species });
const CREW = look("#2f6f9f", "#235578", "#f4efe2", "#d3cbb6", "gull");
const PORTER = look("#c8453d", "#9c322c", "#f0bf3a", "#c6972a", "pelican");
const MECHANIC = look("#e08a3c", "#b86c28", "#3c4658", "#2a3240");
const LADY = look("#8a5db0", "#68458a", "#f7d774", "#cfae4c", "fox");
const PILOT = look("#3c4a6b", "#2b3650", "#fbf7ec", "#d9d2c1", "penguin");
const JUDGE = look("#df4a43", "#ab342f", "#fffdf5", "#d9d2c1", "gull");
/** La voyageuse de la valise fugueuse, sur la place de l'horloge ; sa valise, rendue */
export const ODETTE_ID = "odette-plumard";
export const ODETTE = { x: 1130, y: 13_556, turn: -0.9 } as const;
export const CASE_HOME = { x: 1150, y: 13_566, h: LEVEL, turn: 0.5 } as const;
export const LOOKS: readonly VillagerLook[] = [
  look("#e27a92", "#b95a72", "#fff3d6", "#dccfae"),
  look("#4fa3a0", "#3a7e7c", "#f0c25a", "#c99b3b"),
  look("#7d6bb8", "#5f4f93", "#e9e2f5", "#c3b9d8"),
];

const talker = <T extends string>(
  id: T,
  spot: Traveller,
  names: readonly [string, string],
  lines: readonly string[],
  linesEn: readonly string[]
) => ({ id, ...spot, name: names[0], nameEn: names[1], lines, linesEn });

export const TALKERS = [
  talker(
    "colette-escale",
    { x: 1086, y: 13_448, turn: -1.2, size: ADULT, look: CREW },
    ["Colette Escale, hôtesse d'accueil", "Colette Layover, ground hostess"],
    [
      "Bienvenue à l'aéroport de Retro City ! Les départs sont devant, les arrivées aussi, les retards sont partout.",
      "La route traverse l'aérogare. L'architecte avait oublié le parking.",
      "Moi, prendre l'avion ? Je suis une mouette. J'ai mes propres ailes, et moins d'attente.",
    ],
    [
      "Welcome to Retro City Airport! Departures ahead, arrivals too, delays everywhere.",
      "The road goes right through the terminal. The architect forgot the car park.",
      "Me, take a plane? I'm a gull. I've got my own wings, and shorter queues.",
    ]
  ),
  talker(
    ODETTE_ID,
    { x: ODETTE.x, y: ODETTE.y, turn: ODETTE.turn, size: ADULT, look: LADY },
    ["Odette Plumard, voyageuse", "Odette Plumard, traveller"],
    [
      "Je voyage toujours léger : une valise, trois poules. Enfin, d'habitude.",
      "Elles m'ont fait visiter le tarmac. Très bien organisé, comme circuit.",
      "Destination : là où la valise voudra bien aller.",
    ],
    [
      "I always travel light: one suitcase, three hens. Well, usually.",
      "They took me round the tarmac. A very well-run tour.",
      "Destination: wherever the suitcase feels like going.",
    ]
  ),
  talker(
    "fernand-turbine",
    { x: 714, y: 13_424, turn: 2, size: ADULT, look: PILOT },
    ["Fernand Turbine, pilote pressé", "Fernand Turbine, pilot in a hurry"],
    [
      "Mon avion part toujours à l'heure. C'est moi qui suis en retard : regarde, il s'en va.",
      "Il connaît le chemin. Moi, je lui fais confiance, il a plus d'heures de vol.",
      "Bats-le jusqu'au bout de la piste, il sera vexé, et il m'attendra peut-être.",
    ],
    [
      "My plane always leaves on time. I'm the late one: look, there it goes.",
      "It knows the way. I trust it, it's got more flying hours than me.",
      "Beat it to the end of the runway: it'll sulk, and maybe wait for me.",
    ]
  ),
  talker(
    "berangere-plumet",
    { x: 1222, y: 14_322, turn: 1.9, size: CHILD, look: JUDGE },
    ["Bérangère Plumet, juge de cible", "Bérangère Plumet, target judge"],
    [
      "Je note les atterrissages. Hier, un pigeon a eu cent points. Il s'en moquait.",
      "Je mesure avec une règle d'écolier. Quand c'est loin, je mesure longtemps.",
      "Vise le rouge du milieu. À côté, c'est de la pelouse, et la pelouse ne rapporte rien.",
    ],
    [
      "I score the landings. Yesterday a pigeon got a hundred. It didn't care.",
      "I measure with a school ruler. When it's far, I measure for ages.",
      "Aim for the red in the middle. Next to it is grass, and grass scores nothing.",
    ]
  ),
  talker(
    "gaston-soute",
    { x: 962, y: 14_128, turn: -1.9, size: ADULT, look: PORTER },
    ["Gaston Soute, bagagiste", "Gaston Hold, baggage handler"],
    [
      "Je peux porter onze valises. Douze, si j'ouvre le bec.",
      "Rouge avec rouge, bleu avec bleu. Le reste part au hasard, et ça se passe très bien.",
      "Le hangar est ouvert des deux côtés. Traverse, mais laisse les tapis tranquilles : ils dorment.",
    ],
    [
      "I can carry eleven suitcases. Twelve, if I open my beak.",
      "Red with red, blue with blue. The rest goes wherever, and it works out fine.",
      "The hangar's open at both ends. Drive through, but leave the belts alone: they're asleep.",
    ]
  ),
  talker(
    "helene-helice",
    { x: 712, y: 12_936, turn: -0.7, size: ADULT, look: MECHANIC },
    ["Hélène Hélice, mécanicienne", "Helen Propeller, mechanic"],
    [
      "Le Grand Tour fait le tour de toute l'île. Enfin, il le fera : il me reste trois boulons en trop.",
      "Quatre hélices, dix-huit tonnes, et il a peur des pigeons.",
      "Reviens bientôt. Je le peins, je le graisse, je le rassure, et on décolle.",
    ],
    [
      "The Grand Tour flies round the whole island. Well, it will: I've got three bolts left over.",
      "Four propellers, eighteen tonnes, and it's scared of pigeons.",
      "Come back soon. I paint it, grease it, comfort it, and off we go.",
    ]
  ),
] as const;

const wait = (
  x: number,
  y: number,
  turn: number,
  kind: number,
  size: number = ADULT
): Traveller => ({ x, y, turn, size, look: LOOKS[kind] });
export const TRAVELLERS: readonly Traveller[] = [
  wait(1086, 13_300, -1.6, 0),
  wait(1090, 13_310, -1.9, 1, CHILD),
  wait(1088, 13_392, -1.4, 2),
  wait(1082, 13_560, -0.6, 1),
  wait(1090, 13_572, 1.2, 0),
  wait(1086, 13_690, -1.7, 2),
  wait(1080, 13_700, -1.5, 0, CHILD),
  wait(896, 13_560, 1.6, 2),
  wait(900, 13_574, 1.4, 1),
];

export const airportNpcs = (): IslandNpc[] =>
  TALKERS.map(({ id, name, nameEn, x, y, size, lines, linesEn }) => ({
    id,
    name,
    nameEn,
    x,
    y,
    h: LEVEL,
    head: 9.6 * size,
    view: [x - 20, y - 36],
    lines: [...lines],
    linesEn: [...linesEn],
  }));
