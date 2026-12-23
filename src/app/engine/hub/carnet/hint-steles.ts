import { Injectable, inject, signal } from "@angular/core";
import { CarnetService } from "./carnet.service";
import { NoticeService } from "../notices/notice.service";

/*
 * The hint steles (tools/hub/hint_steles.py, island.json's "hintSteles"): a carved stone
 * by a road telling, in a short poem, where and when a rare animal shows itself. The
 * kart near (STELE_OPEN) opens its card by itself (no button: design « 11 · Faune rare,
 * stèles, PNJ », frame « 2 · Stèle d'indice »), it closes once the kart is away
 * (STELE_CLOSE: a margin between, no flicker at the edge). The first reading writes the
 * hint into the notebook (CarnetService.readHint) and tells it in the pile.
 */

/** The card opens with the kart this close to the stele (map px) */
export const STELE_OPEN = 80;
/** ...and closes once it is this far (map px) */
export const STELE_CLOSE = 110;

/** A stele as island.json has it */
export interface HintStele {
  id: string;
  /** The rare animal it hints at (carnet-catalog.ts' species id) */
  species: string;
  /** Its foot (map px) */
  x: number;
  y: number;
  /** The way its face turns (degrees, the props': toward its road) */
  direction: number;
}

/** A rare animal's hint: its name, its poem (a line each) */
export interface StelePoem {
  name: string;
  lines: readonly string[];
}

/** The hints, by species */
export const STELE_POEMS: Record<string, StelePoem> = {
  "renard-blanc": {
    name: "Renard blanc",
    lines: [
      "Quand la brume couvre les cerisiers endormis,",
      "une lueur d'azur veille au seuil du sanctuaire.",
      "Viens sans bruit, à l'heure où les lanternes s'éteignent.",
    ],
  },
  "mouton-nuage": {
    name: "Mouton nuage",
    lines: [
      "Le berger en compte un de trop, les jours gris.",
      "Il n'a jamais trouvé sa barrière :",
      "lève les yeux au-dessus de la laine.",
    ],
  },
  "yeti-timide": {
    name: "Yéti timide",
    lines: [
      "Au refuge, on laisse une tasse dehors.",
      "Le matin elle est vide, et le sapin a deux pieds.",
      "Fais-lui signe, il n'attend que ça.",
    ],
  },
  "macareux-pirate": {
    name: "Macareux pirate",
    lines: [
      "La colonie a son capitaine.",
      "Un seul œil, mais il a vu ta bourse.",
      "Rends-lui la pareille : vise son bec.",
    ],
  },
  "bebe-dinosaure": {
    name: "Bébé dinosaure",
    lines: [
      "L'œuf est vide, ce soir, sous les étoiles.",
      "Celui qui en est sorti cherche sa mère.",
      "Roule doucement : ce sera peut-être toi.",
    ],
  },
  "pigeon-dore": {
    name: "Pigeon doré",
    lines: [
      "Ils sont tous gris autour du banc,",
      "tous, sauf celui qui compte.",
      "Ralentis, ou tu n'en verras que les ailes.",
    ],
  },
  "dragon-bambou": {
    name: "Dragon de bambou",
    lines: [
      "Il pleut, et toutes les tiges se balancent.",
      "Toutes, sauf une, qui respire.",
      "Celle-là a des moustaches.",
    ],
  },
  "cerf-spores": {
    name: "Cerf aux mille spores",
    lines: [
      "La nuit, la forêt change de place :",
      "suis les lumières qui poussent une à une,",
      "au bout du chemin marche une couronne.",
    ],
  },
  "ours-moussu": {
    name: "Ours moussu",
    lines: [
      "Cette colline n'est sur aucune carte.",
      "Elle ronfle quand la brume se lève.",
      "Ne plante rien dessus.",
    ],
  },
  "mammouth-fantome": {
    name: "Mammouth fantôme",
    lines: [
      "Le sol tremble, et pourtant rien n'est passé.",
      "Le blizzard se souvient d'un ami immense.",
      "Cherche ses pas : il n'y en a pas.",
    ],
  },
  "phenix-cendre": {
    name: "Phénix de cendre",
    lines: [
      "Il neige gris sur la montagne qui gronde.",
      "Ne balaie pas ce tas de cendres au bord du vide :",
      "il attend seulement qu'on le regarde.",
    ],
  },
  "dragon-cascade": {
    name: "Dragon de cascade",
    lines: [
      "La cascade ne porte pas son nom pour rien.",
      "Quand la pluie la gonfle, regarde bien :",
      "une partie de l'eau monte.",
    ],
  },
  "singe-musicien": {
    name: "Singe d'or musicien",
    lines: [
      "Le jour finit, et la corniche fait silence.",
      "Un air monte entre les mille piliers.",
      "Coupe ton moteur : c'est impoli.",
    ],
  },
  "axolotl-lanterne": {
    name: "Axolotl lanterne",
    lines: [
      "Les feux du marais ne se perdent pas :",
      "ils rentrent tous au même endroit.",
      "Suis-les jusqu'au sourire sous l'eau.",
    ],
  },
  "baleine-etoiles": {
    name: "Baleine aux étoiles",
    lines: [
      "Le phare ne guide pas que les bateaux.",
      "Quand la marée s'allume, compte les étoiles :",
      "il y en a une poignée sous l'eau.",
    ],
  },
  "bernard-kart": {
    name: "Bernard-l'ermite au kart",
    lines: [
      "Une épave a changé de place depuis hier.",
      "Le pilote est parti, un autre s'est installé.",
      "Il conduit de côté.",
    ],
  },
  "tortue-ile": {
    name: "Tortue-île",
    lines: [
      "Un îlot manque à l'appel certains matins.",
      "Le palmier, lui, est toujours à l'heure.",
      "Demande-lui la route : il la connaît.",
    ],
  },
  "perroquet-fantome": {
    name: "Perroquet fantôme",
    lines: [
      "Le navire a coulé, pas les potins.",
      "Sur le mât, quelqu'un répète tout,",
      "même le bruit de ton moteur.",
    ],
  },
};

/** The steles read from island.json (none: an older island); their poem known */
export function decodeHintSteles(raw: unknown): HintStele[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .filter(
      (entry): entry is HintStele =>
        !!entry &&
        typeof entry.id === "string" &&
        typeof entry.species === "string" &&
        !!STELE_POEMS[entry.species] &&
        Number.isFinite(entry.x) &&
        Number.isFinite(entry.y)
    )
    .map(({ id, species, x, y, direction }) => ({
      id,
      species,
      x,
      y,
      direction: Number.isFinite(direction) ? direction : 0,
    }));
}

/**
 * Which stele's card is open: the nearest within STELE_OPEN opens, it stays open until
 * the kart is beyond STELE_CLOSE
 */
export class HintSteleWatch {
  private open: HintStele | null = null;

  constructor(private readonly steles: readonly HintStele[]) {}

  /** The kart at (x, y) (map px): the stele open now (null: none) */
  update(x: number, y: number): HintStele | null {
    const open = this.open;
    if (open && Math.hypot(open.x - x, open.y - y) <= STELE_CLOSE) {
      return open;
    }
    let best: HintStele | null = null;
    let bestDistance = STELE_OPEN;
    for (const stele of this.steles) {
      const distance = Math.hypot(stele.x - x, stele.y - y);
      if (distance <= bestDistance) {
        best = stele;
        bestDistance = distance;
      }
    }
    this.open = best;
    return best;
  }

  /** Closed at once (a race, the island left) */
  close() {
    this.open = null;
  }
}

/**
 * The point of its road it faces (map px): `away` px in front of it (the props' turn:
 * hint_steles.py facing)
 */
export function steleFront(
  stele: HintStele,
  away: number
): {
  x: number;
  y: number;
} {
  const a = (stele.direction * Math.PI) / 180;
  return { x: stele.x - Math.sin(a) * away, y: stele.y - Math.cos(a) * away };
}

/** A stele's card on screen */
export interface SteleCard {
  stele: HintStele;
  poem: StelePoem;
  /** Its hint written into the notebook by this reading (its gold line says so) */
  fresh: boolean;
}

/**
 * The steles' cards: the hub tells where the kart is (observe, 4 times a second); the
 * card open (`card`), the hub's page shows it. Not in a race (closed), nor during a
 * challenge (`blocked`, set by the hub's page), held as it is while the game waits.
 */
@Injectable({ providedIn: "root" })
export class HintSteleService {
  private readonly carnet = inject(CarnetService);
  private readonly notices = inject(NoticeService);
  private watch = new HintSteleWatch([]);
  private list: readonly HintStele[] = [];

  /** The card open (null: none) */
  readonly card = signal<SteleCard | null>(null);
  /** A challenge running: no card */
  readonly blocked = signal(false);

  /** The island's steles (its load) */
  setSteles(steles: readonly HintStele[]) {
    this.list = steles;
    this.watch = new HintSteleWatch(steles);
    this.card.set(null);
  }

  /** The island's steles */
  steles(): readonly HintStele[] {
    return this.list;
  }

  /**
   * The kart at (x, y) (map px). `mode`: "drive" (free ride: the cards open and close),
   * "hold" (the game waits: as it is), "off" (a race: closed)
   */
  observe(x: number, y: number, mode: "drive" | "hold" | "off") {
    if (mode === "off" || this.blocked()) {
      this.close();
      return;
    }
    if (mode === "hold") {
      return;
    }
    const stele = this.watch.update(x, y);
    const card = this.card();
    if (stele === (card?.stele ?? null)) {
      return;
    }
    if (!stele) {
      this.card.set(null);
      return;
    }
    const poem = STELE_POEMS[stele.species];
    const fresh = this.carnet.readHint(stele.species);
    this.card.set({ stele, poem, fresh });
    if (fresh) {
      this.notices.push({
        kind: "hint",
        eyebrow: "Indice trouvé",
        name: poem.name,
        waiting: `Indice : ${poem.name}`,
      });
    }
  }

  /** Closed at once (a race, a challenge, the island left) */
  close() {
    this.watch.close();
    if (this.card()) {
      this.card.set(null);
    }
  }
}
