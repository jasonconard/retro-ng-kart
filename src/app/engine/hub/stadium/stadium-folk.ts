import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT } from "../village/village-folk";
import { LEVEL } from "./stadium-layout";

/** Les gens du stade et de la casse */
const look = (
  tunic: string,
  tunicDark: string,
  hat: string,
  hatDark: string,
  species: VillagerLook["species"]
): VillagerLook => ({ tunic, tunicDark, hat, hatDark, species });

export const STADIUM_FOLK = [
  {
    id: "paulette-strapontin",
    x: 5926,
    y: 9742,
    turn: 0.5,
    look: look("#c8453d", "#9c322c", "#f0bf3a", "#c6972a", "hen"),
    name: "Paulette Strapontin, ouvreuse",
    nameEn: "Paulette Folding-Seat, usher",
    lines: [
      "Une place assise, une place debout ? De toute façon, au premier choc, tout le monde se lève.",
      "Le programme est simple : huit karts entrent, un seul ressort en roulant.",
      "Interdit de jeter des œufs sur la piste. Je dis ça pour moi.",
    ],
    linesEn: [
      "Seated or standing? Doesn't matter: first big hit, everyone's on their feet.",
      "The programme's simple: eight karts go in, one drives out.",
      "No throwing eggs on the track. That one's mostly for me.",
    ],
  },
  {
    id: "marcel-crochet",
    x: 6510,
    y: 10_114,
    turn: 1.2,
    look: look("#e08a3c", "#b86c28", "#3c4658", "#2a3240", "bear"),
    name: "Marcel Crochet, dépanneur",
    nameEn: "Marcel Hook, tow driver",
    lines: [
      "Entre deux manches, j'emporte les épaves. Je n'ai jamais eu un client qui refuse.",
      "Ma dépanneuse est tombée en panne une fois. J'ai dû m'appeler moi-même.",
      "Un kart, ça se remorque par l'arrière. Un pilote, par la conversation.",
    ],
    linesEn: [
      "I haul off the wrecks between rounds. Never had a customer say no.",
      "My tow truck broke down once. I had to call myself.",
      "You tow a kart by the back. You tow a driver by chatting.",
    ],
  },
  {
    id: "ginette-tole",
    x: 6646,
    y: 10_070,
    turn: -0.8,
    look: look("#6f7f8c", "#54616c", "#d8453a", "#a8332a", "hedgehog"),
    name: "Ginette Tôle, reine de la casse",
    nameEn: "Ginette Sheetmetal, scrapyard queen",
    lines: [
      "Cette pile, là, c'est ma collection. Il y a quatre voitures, ou une très épaisse.",
      "Fonce en marche arrière : le coffre encaisse, le moteur te dit merci.",
      "Je recycle tout. Même mes blagues, celle-ci a trente ans.",
    ],
    linesEn: [
      "That stack is my collection. It's four cars, or one really thick one.",
      "Ram them in reverse: the boot takes it, the engine says thanks.",
      "I recycle everything. Even my jokes: this one's thirty years old.",
    ],
  },
] as const;

export const stadiumNpcs = (): IslandNpc[] =>
  STADIUM_FOLK.map(({ id, name, nameEn, x, y, lines, linesEn }) => ({
    id,
    name,
    nameEn,
    x,
    y,
    h: LEVEL,
    head: 9.6 * ADULT,
    view: [x - 20, y - 36],
    lines: [...lines],
    linesEn: [...linesEn],
  }));
