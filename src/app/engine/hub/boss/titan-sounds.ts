import type { Point } from "../../models/point";
import type { GameShot } from "../sounds/game-sounds";
import type { TitanEvents, TitanLave } from "./titan-lave";

/**
 * Les bruits du Titan de lave : de vraies prises (Freesound, CC0,
 * choisies par le joueur :
 * tools/sfx/game-sounds-6.json), chargées pour son combat.
 */
export interface TitanShot extends GameShot {
  /** Joué si longtemps après (s) */
  delay?: number;
  /** D'où il vient (depuis le milieu de l'arène) ; sans : du kart */
  at?: Point;
}

/** Ce qu'on entend de ce pas */
export function titanShots(
  events: TitanEvents,
  foe: Pick<TitanLave, "at">
): TitanShot[] {
  const shots: TitanShot[] = [];
  const add = (on: unknown, shot: TitanShot) => {
    if (on) {
      shots.push(shot);
    }
  };
  const him = { x: foe.at.x, y: foe.at.y };
  add(events.raised, { id: "titan-leve", at: him });
  add(events.slammed, { id: "titan-poing", at: events.slammed ?? him });
  add(events.smashed, { id: "titan-poing", at: events.smashed ?? him });
  add(events.cracked, { id: "titan-fissure", at: events.slammed ?? him });
  add(events.steamed, { id: "titan-vapeur", at: events.steamed ?? him });
  add(events.shattered && !events.died, {
    id: "titan-brise",
    at: events.shattered ?? him,
  });
  // (annoncée, puis rappelée tout bas quand elle monte vraiment)
  add(events.tideWarned, { id: "titan-maree" });
  add(events.tideUp, { id: "titan-maree", rate: 1.12, volume: 0.6 });
  add(events.ember, {
    id: "titan-braise",
    at: events.ember ?? him,
    // (cinq à la fois, jamais la même)
    rate: 0.9 + (Math.abs(Math.round(events.ember?.x ?? 0)) % 5) * 0.05,
  });
  add(events.padded, { id: "titan-dalle" });
  add(events.burned, { id: "titan-brule" });
  add(events.phaseUp || events.roared, { id: "titan-rugit" });
  add(events.opened, { id: "titan-corniche" });
  add(events.died, { id: "titan-meurt" });
  add(events.died, { id: "titan-rugit", rate: 0.8, volume: 0.7 });
  return shots;
}
