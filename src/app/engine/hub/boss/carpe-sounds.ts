import type { Point } from "../../models/point";
import {
  GAME_SOUNDS,
  GameShot,
  gameSound,
  GameSoundId,
} from "../sounds/game-sounds";
import type { Carpe, CarpeEvents } from "./carpe";

/**
 * Les bruits de la Carpe céleste. Les siens attendent l'oreille du joueur
 * (tools/sfx/game-sounds-10.json, page tools/sfx/out/carpe-celeste.html) : tant qu'ils ne
 * sont pas dans le registre (game-sounds.ts), un bruit déjà validé joue à leur place.
 */
const STAND_INS = {
  // (le bruit qui le remplace, sa part de volume)
  "carpe-ombre": ["aigle-ombre", 0.7],
  "carpe-plonge": ["fond-plonge", 1],
  "carpe-surgit": ["kraken-gerbe", 1.4],
  "carpe-chant": ["dragon-gong", 0.6],
  "carpe-boit": ["fond-bulles", 1],
  "carpe-ecaille": ["dragon-ecaille", 1.4],
  "carpe-souffle": ["fond-sort", 0.8],
  "carpe-prison": ["kart-bouee-gonfle", 1],
  "carpe-creve": ["kart-bouee-degonfle", 0.9],
  "carpe-queue": ["kraken-claque", 0.9],
  "carpe-cascade": ["kraken-vague", 1],
  "carpe-vague": ["kraken-tourbillon", 0.5],
  "carpe-descend": ["aigle-pique", 0.8],
  "carpe-sommet": ["course-porte", 1.1],
  "carpe-meurt": ["dragon-gong", 1],
} as const satisfies Record<string, readonly [GameSoundId, number]>;

export type CarpeSoundId = keyof typeof STAND_INS;

/** Ce qui joue vraiment : le sien s'il est choisi, sinon celui qui le remplace */
function played(id: CarpeSoundId): { id: GameSoundId; share: number } {
  if (id in GAME_SOUNDS && gameSound(id as string as GameSoundId)) {
    return { id: id as string as GameSoundId, share: 1 };
  }
  const [other, share] = STAND_INS[id];
  return { id: other, share };
}

/** Leurs fichiers, à charger au début du combat */
export function carpeSounds(): string[] {
  const ids = Object.keys(STAND_INS) as CarpeSoundId[];
  return [...new Set(ids.map((id) => gameSound(played(id).id)!.url))];
}

export interface CarpeShot extends GameShot {
  /** Joué si longtemps après (s) */
  delay?: number;
  /** D'où il vient (depuis le milieu de l'arène) ; sans : du kart */
  at?: Point;
}

/** Ce qu'on entend de ce pas */
export function carpeShots(
  events: CarpeEvents,
  foe: Pick<Carpe, "head">
): CarpeShot[] {
  const shots: CarpeShot[] = [];
  const add = (
    on: unknown,
    own: CarpeSoundId,
    { volume = 1, ...more }: Omit<Partial<CarpeShot>, "id"> = {}
  ) => {
    if (on) {
      const { id, share } = played(own);
      shots.push({ id, volume: volume * share, ...more });
    }
  };
  const her = { at: { x: foe.head.x, y: foe.head.y } };
  add(events.locked, "carpe-ombre");
  add(events.plunged, "carpe-plonge", { at: events.plunged ?? undefined });
  add(events.surfaced, "carpe-surgit", {
    at: events.surfaced ?? undefined,
    volume: 0.8,
  });
  add(events.landed, "carpe-surgit", { at: events.landed ?? undefined });
  add(events.leapWarned || events.called, "carpe-chant");
  add(events.phaseUp && !events.called, "carpe-chant", { rate: 1.12 });
  add(events.drinking, "carpe-boit", her);
  add(events.scale && !events.died, "carpe-ecaille");
  add(events.blew, "carpe-souffle", her);
  add(events.trapped, "carpe-prison");
  add(events.freed, "carpe-creve");
  add(events.popped && !events.freed, "carpe-creve", {
    at: events.popped ?? undefined,
    volume: 0.7,
  });
  add(events.slapped, "carpe-queue", { at: events.slapped ?? undefined });
  add(events.poured, "carpe-cascade");
  add(events.crest, "carpe-vague");
  add(events.laneWarned, "carpe-ombre");
  add(events.dashed, "carpe-descend");
  add(events.station || events.summit, "carpe-sommet");
  add(events.died, "carpe-meurt");
  return shots;
}
