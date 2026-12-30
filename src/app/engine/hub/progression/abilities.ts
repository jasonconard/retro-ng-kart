import type { HubReturn } from "../hub-state.service";

/**
 * Les CAPACITÉS du kart (étape 2 des défis : le système seulement, aucune capacité
 * construite). Le joueur, 2026-12-21/22 :
 * - pas une capacité par biome ; la première : le KART AMPHIBIE (flotter, rouler sur
 *   l'eau), gagné en battant le boss d'une région d'EAU (côte de basalte, marais ou
 *   port) ; il ouvre lacs, bras de mer et îlots secrets ;
 * - un boss rapporte UNE capacité, OU un véhicule, OU un personnage ;
 * - quelques VERROUS sur la grande île demandent une capacité (PASSAGE_LOCKS) ;
 * - MULTIJOUEUR : un invité dans une course ou une arène hors de sa portée (capacité
 *   manquante, prélude pas fini…) revient en sortie À L'ENDROIT OÙ IL ÉTAIT avant
 *   (la course ne lui débloque rien) ; si le tracé demande une capacité, TOUS les
 *   participants (joueurs et IA) l'ont, prêtée le temps de la course (RaceLoan).
 */
export type AbilityId =
  | "amphibie"
  | "plongee"
  | "planeur"
  | "grimpeur"
  | "rapetisser"
  | "crampons"
  | "obsidienne"
  | "lanterne"
  | "super-saut"
  | "vol";

export interface KartAbility {
  id: AbilityId;
  name: string;
  nameEn: string;
  /** Ce qu'elle permet (le carnet le dira) */
  text: string;
  textEn: string;
  /** D'où elle vient : le boss d'une région (son id une fois créé) */
  from:
    | { kind: "boss"; region: string; boss: string | null }
    /** Toutes les autres, et tous les boss de l'île */
    | { kind: "all" };
}

export const ABILITIES: readonly KartAbility[] = [
  {
    id: "amphibie",
    name: "Kart amphibie",
    nameEn: "Amphibious kart",
    text: "Flotte et roule sur l'eau : lacs, bras de mer, îlots secrets.",
    textEn: "Floats and drives on water: lakes, sea straits, secret islets.",
    from: {
      kind: "boss",
      region: "le marais",
      boss: "bourbeux",
    },
  },
  {
    id: "plongee",
    name: "Plongée",
    nameEn: "Diving",
    text: "Plonge sous la mer : coraux, épaves, ruines et village caché.",
    textEn: "Dives under the sea: corals, wrecks, ruins and a hidden village.",
    from: { kind: "boss", region: "la côte de basalte", boss: "kraken" },
  },
  {
    id: "planeur",
    name: "Planeur",
    nameEn: "Glider",
    text: "S'ouvre en plein saut, touche gardée : on plane et les courants d'air remontent.",
    textEn:
      "Opens in mid-jump while the button is held: glide, and ride the updrafts.",
    from: { kind: "boss", region: "les piliers de grès", boss: "dragon-azur" },
  },
  {
    id: "grimpeur",
    name: "Pneus à griffes",
    nameEn: "Claw tyres",
    text: "Grimpe à la verticale sur les parois marquées.",
    textEn: "Climbs straight up the marked walls.",
    from: { kind: "boss", region: "les montagnes", boss: "aigle" },
  },
  {
    id: "rapetisser",
    name: "Rapetisser",
    nameEn: "Shrinking",
    text: "Une touche, et le kart devient minuscule quelques secondes : terriers, trous de souris, tuyaux.",
    textEn:
      "One button and the kart turns tiny for a few seconds: burrows, mouse holes, pipes.",
    from: {
      kind: "boss",
      region: "les forêts du nord",
      boss: "roi-champignon",
    },
  },
  {
    id: "crampons",
    name: "Pneus à crampons",
    nameEn: "Studded tyres",
    text: "Tient sur la glace et le verglas, et monte les langues de glace balisées de bleu.",
    textEn: "Grips on ice, and climbs the frozen slopes marked in blue.",
    from: { kind: "boss", region: "la toundra", boss: "colosse" },
  },
  {
    id: "obsidienne",
    name: "Roues d'obsidienne",
    nameEn: "Obsidian wheels",
    text: "Roule sur la lave quelques secondes : la jauge se vide, reviens sur la terre ferme.",
    textEn:
      "Drive on lava for a few seconds: the gauge drains, get back to solid ground.",
    from: { kind: "boss", region: "le volcan", boss: "titan-lave" },
  },
  {
    id: "lanterne",
    name: "Lanterne spectrale",
    nameEn: "Spectral lantern",
    text: "La nuit, elle révèle autour du kart des ponts, des chemins et des coffres invisibles. Le jour, cherche les bornes qui luisent un peu.",
    textEn:
      "At night it reveals invisible bridges, paths and chests around the kart. By day, look for the faintly glowing markers.",
    from: { kind: "boss", region: "le littoral", boss: "capitaine" },
  },
  {
    id: "super-saut",
    name: "Super saut",
    nameEn: "Super jump",
    text: "Garde la touche de saut : le kart se charge, puis bondit à la hauteur d'un toit quand tu la relâches. Pendant la charge, gauche et droite servent à viser.",
    textEn:
      "Hold the jump button: the kart charges up, then leaps as high as a rooftop when you let go. While it charges, left and right let you aim.",
    from: { kind: "boss", region: "la bambouseraie", boss: "wukong" },
  },
  {
    id: "vol",
    name: "Vol",
    nameEn: "Flight",
    text: "Deux appuis rapides sur saut : les roues deviennent des hélices. Saut gardé pour monter, frein pour descendre, deux appuis pour les ranger.",
    textEn:
      "Tap jump twice: the wheels turn into propellers. Hold jump to climb, brake to descend, tap twice to stow them.",
    from: { kind: "all" },
  },
];

/** Leurs icônes (menu/ui/icon.component.ts) : le garage, la victoire sur un boss */
export const ABILITY_ICONS: Record<AbilityId, string> = {
  amphibie: "sailboat",
  plongee: "waves",
  planeur: "plane",
  grimpeur: "mountain",
  rapetisser: "shrink",
  crampons: "snow",
  obsidienne: "gem",
  lanterne: "lightbulb",
  "super-saut": "rocket",
  vol: "fan",
};

/** Le pouvoir ultime est à qui a toutes les autres capacités et battu tous les boss */
export function flightEarned(
  owned: ReadonlySet<AbilityId>,
  bosses: readonly string[],
  beaten: readonly string[]
): boolean {
  return (
    ABILITIES.every(({ id }) => id === "vol" || owned.has(id)) &&
    bosses.every((id) => beaten.includes(id))
  );
}

/**
 * Un verrou de passage : un endroit qu'on ne franchit qu'avec une capacité (un
 * cercle de la carte, px). Aucun encore : les premiers viendront avec le kart amphibie
 */
export interface PassageLock {
  id: string;
  name: string;
  ability: AbilityId;
  x: number;
  y: number;
  radius: number;
}

export const PASSAGE_LOCKS: readonly PassageLock[] = [];

/** Le verrou sous un point, s'il demande une capacité qu'on n'a pas (null : libre) */
export function lockedAt(
  x: number,
  y: number,
  has: (id: AbilityId) => boolean,
  locks: readonly PassageLock[] = PASSAGE_LOCKS
): PassageLock | null {
  return (
    locks.find(
      (lock) =>
        !has(lock.ability) && Math.hypot(x - lock.x, y - lock.y) <= lock.radius
    ) ?? null
  );
}

/**
 * Les capacités qu'un tracé de course ou d'arène demande (son id : celui du circuit
 * ou de l'arène)
 */
export const COURSE_NEEDS: Readonly<Record<string, readonly AbilityId[]>> = {
  // (sur la mer : les bouées à tous, waves/wave-course.ts)
  "wave-race": ["amphibie"],
  // (entre les brins d'herbe : tous rapetissés, tiny/tiny-course.ts)
  "tiny-race": ["rapetisser"],
  // (sous la mer : tous plongent, deep/city/city-course.ts)
  "sunken-city": ["plongee"],
  // (l'arène du Kraken, en pleine mer ; sa plongée : prêtée par le combat lui-même)
  kraken: ["amphibie"],
};

/** Les capacités du kart : celles gagnées, celles prêtées le temps d'une course */
export class AbilitySet {
  readonly owned = new Set<AbilityId>();
  readonly lent = new Set<AbilityId>();

  constructor(owned: Iterable<AbilityId> = []) {
    for (const id of owned) {
      this.owned.add(id);
    }
  }

  has(id: AbilityId): boolean {
    return this.owned.has(id) || this.lent.has(id);
  }
}

/**
 * Une course (ou une arène) sur l'île, vue des capacités et du retour : à son départ,
 * l'endroit d'où le kart part (son retour) et les capacités que le tracé demande,
 * prêtées, même déjà gagnées (la course ne lit que le prêt) ; à sa fin, le retour à cet
 * endroit et le prêt repris.
 * Le même pour l'hôte, un invité et une course seul.
 */
export class RaceLoan {
  private back: HubReturn | null = null;

  constructor(private readonly abilities: AbilitySet) {}

  /** La course part d'ici (`back` : où le kart était avant), elle demande `needs` */
  start(back: HubReturn | null, needs: readonly AbilityId[] = []) {
    this.back = back;
    for (const id of needs) {
      this.abilities.lent.add(id);
    }
  }

  /** La course finie (ou quittée) : où remettre le kart ; le prêt repris */
  finish(): HubReturn | null {
    const back = this.back;
    this.back = null;
    this.abilities.lent.clear();
    return back;
  }

  /** Celles prêtées que le joueur n'a pas gagnées : ce qu'on lui annonce au départ */
  get news(): AbilityId[] {
    return [...this.abilities.lent].filter(
      (id) => !this.abilities.owned.has(id)
    );
  }

  /** Un prêt en cours */
  get active(): boolean {
    return this.back !== null || this.abilities.lent.size > 0;
  }
}
