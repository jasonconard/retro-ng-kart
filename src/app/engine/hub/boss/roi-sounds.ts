import type { GameShot } from "../sounds/game-sounds";
import { DEATH_TIME, KingEvents } from "./roi-champignon";

/**
 * Les bruits du Roi champignon : de vraies prises (Freesound, CC0 : tools/sfx/
 * game-sounds-5.json) choisies par le joueur, chargées pour son combat.
 */
export interface KingShot extends GameShot {
  /** Joué si longtemps après (s) */
  delay?: number;
  /** Au kart, pas au roi : la distance n'y change rien */
  near?: boolean;
}

/** Ce qu'on entend de ce pas ; `phase` : la sienne (0 à 3) quand il arrive */
export function kingShots(events: KingEvents, phase: number): KingShot[] {
  const shots: KingShot[] = [];
  const add = (on: unknown, shot: KingShot) => {
    if (on) {
      shots.push(shot);
    }
  };
  // (un rebond sur un chapeau, ou celui de sa couronne)
  add(events.bounced, { id: "roi-rebond", near: true });
  add(events.crowned, { id: "roi-touche" });
  add(events.popped, { id: "roi-faux" });
  add(events.crouched, { id: "roi-bond", rate: phase === 2 ? 0.85 : 1 });
  add(events.landed && !events.stomped, { id: "roi-retombe" });
  add(events.stomped, { id: "roi-pas" });
  add(events.spores, { id: "roi-spores" });
  add(events.capsUp, { id: "roi-chapeaux" });
  add(events.vanished, { id: "roi-disparait" });
  add(events.appeared, { id: "roi-disparait", rate: 1.12 });
  // (le géant touché s'écroule ; tout petit, il s'emmêle les pieds)
  add(events.crowned && phase === 2, {
    id: "roi-trebuche",
    delay: 0.25,
  });
  add(events.tripped, { id: "roi-trebuche", volume: 0.7, rate: 1.25 });
  // (son grognement, puis ce qui change)
  add(events.phaseUp, { id: "roi-grogne", delay: 0.15 });
  add(events.growing, { id: "roi-grandit", delay: 0.9 });
  add(events.shrinking, { id: "kart-rapetisse", near: true });
  add(events.died, { id: "roi-fuite", delay: (DEATH_TIME * 0.6) / 1000 });
  return shots;
}
