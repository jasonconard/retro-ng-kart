import { ADULT, CHILD, VillageFolk } from "./village-folk";

/**
 * Les habitants du hameau au pied de la corniche, « Le Bout-du-Tunnel »
 * (tools/hub/prelude_island.py HAMLET_* : cinq maisons autour d'un puits, sur le replat
 * du marais à l'est de la route qui descend de la sortie du tunnel du prélude). Comme
 * ceux du village de départ (village-folk.ts) : le modèle de Vieux Brumaire à leurs
 * couleurs, à l'échelle réaliste, une bulle en français et en anglais.
 *
 * - Mère Honorine, au coin de la ruelle près du panneau : elle accueille le joueur
 *   qui sort du tunnel, lui indique la route du village et l'école des armes ;
 * - Barnabé le pêcheur, devant sa chaumière à l'est de la place : les défis, les
 *   relais et les sceaux ;
 * - la petite Lili, qui fait le tour du puits en courant.
 *
 * Points contrôlés sur les données de l'île : tools/challenges/plan-village.ts.
 */

/** Le puits du hameau (px de la carte : prelude_island.py HAMLET_SQUARE) */
export const HAMLET_WELL = { x: 12_045, y: 18_385 } as const;

export const HAMLET_FOLK: readonly VillageFolk[] = [
  {
    id: "hamlet-greeter",
    name: "Mère Honorine",
    nameEn: "Mother Honorine",
    x: 11_966,
    y: 18_360,
    rotation: 300,
    scale: ADULT,
    look: {
      tunic: "#16a085",
      tunicDark: "#0e6655",
      hat: "#f0e6d2",
      hatDark: "#0e6655",
    },
    gesture: "idle",
    lines: [
      "Te voilà sorti du tunnel ! Bienvenue au Bout-du-Tunnel, petit pilote : la grande île commence ici.",
      "Le village ? Suis la route vers le nord jusqu'au carrefour, puis prends à gauche. C'est loin : regarde le panneau !",
      "L'école des armes est juste au sud du village : Commandante Mirabelle y fait passer les permis.",
      "Tante Rustine t'a bien appris ? Ici, plus de cuvette : toute l'île est à toi !",
    ],
    linesEn: [
      "There you are, out of the tunnel! Welcome to Tunnel's End, young driver: the big island starts here.",
      "The village? Follow the road north to the crossroads, then turn left. It's a long way: check the signpost!",
      "The weapons school is just south of the village: Commander Mirabelle runs the licences there.",
      "Did Aunt Rustine teach you well? No more basin here: the whole island is yours!",
    ],
  },
  {
    id: "hamlet-fisher",
    name: "Barnabé le pêcheur",
    nameEn: "Barnabé the fisherman",
    x: 12_122,
    y: 18_428,
    rotation: 290,
    scale: ADULT,
    look: {
      tunic: "#34495e",
      tunicDark: "#22313f",
      hat: "#f39c12",
      hatDark: "#22313f",
    },
    gesture: "idle",
    lines: [
      "Tu vois les cercles lumineux au sol ? Ce sont des défis. Chaque zone en a 3 : décroche le bronze aux trois et son relais de cristal s'allume.",
      "Un relais allumé, et tu voyages d'un relais à l'autre depuis le menu Progression. Moi, je reste avec mes anguilles.",
      "Chaque médaille rapporte des sceaux : bronze 1, argent 2, or 3. Ils ouvrent les grandes étapes de l'aventure.",
      "Les habitants de l'île te lanceront des défis, eux aussi : duels, poursuites, livraisons…",
    ],
    linesEn: [
      "See the glowing circles on the ground? Those are challenges. Every zone has 3: get bronze on all three and its crystal relay lights up.",
      "A lit relay, and you travel from relay to relay from the Challenges tab. Me, I'm staying with my eels.",
      "Every medal earns seals: bronze 1, silver 2, gold 3. They open the great steps of the adventure.",
      "Folks all over the island will challenge you too: duels, chases, deliveries…",
    ],
  },
  {
    id: "hamlet-child",
    name: "Petite Lili",
    nameEn: "Little Lili",
    x: 12_073,
    y: 18_385,
    rotation: 0,
    scale: CHILD,
    look: {
      tunic: "#e84393",
      tunicDark: "#a8306a",
      hat: "#fdcb6e",
      hatDark: "#a8306a",
    },
    gesture: "idle",
    walk: {
      path: [
        [12_073, 18_385],
        [12_065, 18_405],
        [12_045, 18_413],
        [12_025, 18_405],
        [12_017, 18_385],
        [12_025, 18_365],
        [12_045, 18_357],
        [12_065, 18_365],
      ],
      speed: 18,
    },
    lines: [
      "Tu viens de sous la mer ?! Trop fort ! Moi, je n'ai jamais osé entrer dans le tunnel.",
      "D'en haut, sur la corniche, on voit tout le marais ! Et la nuit, la lanterne de la place.",
    ],
    linesEn: [
      "You came from under the sea?! So cool! I've never dared go into the tunnel.",
      "From up on the ledge you can see the whole marsh! And at night, the lantern on the square.",
    ],
  },
];
