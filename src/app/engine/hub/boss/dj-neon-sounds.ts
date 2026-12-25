import type { Point } from "../../models/point";
import type { GameShot } from "../sounds/game-sounds";
import type { DjNeon, NeonEvents } from "./dj-neon";

/**
 * Les bruits de DJ Néon : de vraies prises (Freesound, CC0) choisies par le joueur
 * (tools/sfx/game-sounds-8.json), chargées pour son combat. Sa musique : neon-music.ts.
 */
export interface NeonShot extends GameShot {
  /** Joué si longtemps après (s) */
  delay?: number;
  /** D'où il vient (depuis le milieu de l'arène) ; sans : du kart */
  at?: Point;
}

/** Ce qu'on entend de ce pas */
export function neonShots(
  events: NeonEvents,
  foe: Pick<DjNeon, "x" | "y" | "groove">
): NeonShot[] {
  const shots: NeonShot[] = [];
  const add = (on: unknown, id: string, more: Partial<NeonShot> = {}) => {
    if (on) {
      shots.push({ id, ...more } as NeonShot);
    }
  };
  const him = { at: { x: foe.x, y: foe.y } };
  add(events.warned, "neon-dalles");
  add(events.zapped, "neon-claque");
  // (chaque dorée, un peu plus haut que la précédente)
  add(events.gold, "neon-dore", { rate: 0.94 + 0.06 * foe.groove });
  add(events.missed, "neon-rate");
  add(events.plugged, "neon-prises");
  add(events.unplugged, "neon-arrache", { at: events.unplugged ?? undefined });
  add(events.rewired || (events.healed && !events.phaseUp), "neon-rebranche");
  add(events.blurred, "neon-brouille", { delay: 0.12 });
  add(events.hurt && !events.died, "neon-touche", {
    at: events.hurt ?? undefined,
  });
  add(events.blinked && !events.blurred, "neon-saute", {
    at: events.blinked ?? undefined,
    delay: 0.1,
  });
  add(events.phaseUp, "neon-scratch", { delay: 0.25 });
  add(events.vinyl, "neon-vinyle", { at: events.vinyl ?? undefined });
  add(events.laserWarned, "neon-vise");
  add(events.laserOn, "neon-laser");
  add(events.died, "neon-meurt", him);
  return shots;
}
