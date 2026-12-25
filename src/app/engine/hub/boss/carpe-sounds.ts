import type { Point } from "../../models/point";
import type { GameShot, GameSoundId } from "../sounds/game-sounds";
import type { Carpe, CarpeEvents } from "./carpe";

/**
 * Les bruits de la Carpe céleste : de vraies prises (Freesound, CC0) choisies par le joueur
 * (tools/sfx/game-sounds-10.json), chargées pour son combat.
 */
type CarpeSoundId = Extract<GameSoundId, `carpe-${string}`>;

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
    id: CarpeSoundId,
    more: Omit<CarpeShot, "id"> = {}
  ) => {
    if (on) {
      shots.push({ id, ...more });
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
