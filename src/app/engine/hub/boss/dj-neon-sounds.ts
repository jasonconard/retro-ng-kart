import type { Point } from "../../models/point";
import {
  GameShot,
  gameSound,
  GameSoundId,
  readySounds,
} from "../sounds/game-sounds";
import type { DjNeon, NeonEvents } from "./dj-neon";

/**
 * Les bruits de DJ Néon, chargés pour son combat. Les siens attendent l'oreille du joueur
 * (tools/sfx/game-sounds-8.json, page tools/sfx/out/dj-neon.html) : tant que leur volume
 * est null dans game-sounds.ts, un bruit déjà validé joue à leur place. Sa musique :
 * neon-music.ts.
 */
const STAND_INS: Readonly<
  Partial<Record<GameSoundId, readonly [GameSoundId, number]>>
> = {
  // (le bruit qui le remplace, sa part de volume)
  "neon-dalles": ["dragon-charge", 0.5],
  "neon-claque": ["dragon-eclat", 0.8],
  "neon-dore": ["course-porte", 1],
  "neon-rate": ["kart-voile-replie", 0.8],
  "neon-prises": ["roi-chapeaux", 1],
  "neon-arrache": ["dragon-ecaille", 1],
  "neon-rebranche": ["lieu-robot", 1],
  "neon-brouille": ["kart-bouee-degonfle", 1],
  "neon-touche": ["roi-touche", 1],
  "neon-saute": ["roi-disparait", 1],
  "neon-scratch": ["kart-voile", 1],
  "neon-vinyle": ["aigle-pique", 0.7],
  "neon-vise": ["aigle-ombre", 0.7],
  "neon-laser": ["dragon-perle", 0.7],
  "neon-meurt": ["lieu-teleporteur", 1],
};

/** Ce qui joue vraiment : le sien s'il est choisi, sinon celui qui le remplace */
function chosen(shot: NeonShot): NeonShot {
  const other = gameSound(shot.id) ? undefined : STAND_INS[shot.id];
  return other
    ? { ...shot, id: other[0], volume: (shot.volume ?? 1) * other[1] }
    : shot;
}

/** Leurs fichiers, à charger au début du combat */
export function neonSounds(): string[] {
  const own = readySounds("neon");
  const others = Object.entries(STAND_INS).flatMap(([id, [other]]) =>
    gameSound(id as GameSoundId) ? [] : [gameSound(other)!.url]
  );
  return [...own, ...others];
}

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
  return shots.map(chosen);
}
