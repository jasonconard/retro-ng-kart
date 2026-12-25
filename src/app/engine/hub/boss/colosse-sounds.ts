import { gameSound, GameShot } from "../sounds/game-sounds";
import type { Colosse, ColosseEvents } from "./colosse";

/**
 * Les bruits du Colosse de givre : de vraies prises (Freesound, CC0,
 * choisies par le joueur : tools/sfx/game-sounds-7.json), chargées pour son combat.
 */
export interface ColosseShot extends GameShot {
  /** Joué si longtemps après (s) */
  delay?: number;
  /** Au kart, pas à lui : la distance n'y change rien */
  near?: boolean;
}

/** Le blizzard s'entend tant qu'il souffle (0..1) : sa boucle, à côté de celles du kart */
export function stormLoop(
  storm: number
): [string, { url: string; volume: number }][] {
  const sound = storm > 0.02 ? gameSound("colosse-blizzard") : null;
  return sound
    ? [["colosse-blizzard", { url: sound.url, volume: sound.volume * storm }]]
    : [];
}

/** Ce qu'il fait, en une ligne (hubDebug.bossState) */
export function colosseState(foe: Colosse): string {
  const heart = foe.bare
    ? ` · cœur ${Math.round(foe.heart.x)}, ${Math.round(foe.heart.y)}${foe.open(foe.clock) ? " (ouvert)" : ""}`
    : "";
  const down = foe.rocks.filter((one) => one.back > 0).length;
  const storm =
    foe.storm > 0 ? ` · blizzard, ${foe.litFires()} feux sur 4` : "";
  return `phase ${foe.phase + 1} · ${foe.state} · ${Math.round(foe.x)}, ${Math.round(foe.y)} · ${foe.hp} PV${heart} · rochers brisés ${down} · verglas ${Math.round(foe.frost.share * 100)} %${storm}`;
}

export function colosseShots(events: ColosseEvents): ColosseShot[] {
  const shots: ColosseShot[] = [];
  const add = (on: unknown, shot: ColosseShot) => {
    if (on) {
      shots.push(shot);
    }
  };
  add(events.stepped, { id: "colosse-pas" });
  add(events.lifted, { id: "colosse-leve" });
  add(events.threw, { id: "colosse-lance" });
  add(events.smashed, { id: "colosse-eclat" });
  add(events.slid, { id: "colosse-glisse" });
  add(events.shattered, { id: "colosse-eclat", rate: 1.12 });
  add(events.pounded, { id: "colosse-poings" });
  // (le givre qui gagne : après le coup)
  add(events.pounded, { id: "colosse-verglas", delay: 0.35, near: true });
  add(events.aimed, { id: "colosse-vise" });
  add(events.charged, { id: "colosse-charge" });
  add(events.skidded, { id: "colosse-rocher", rate: 1.2 });
  add(events.crashed, { id: "colosse-ecroule" });
  add(events.hurt, { id: "colosse-coeur", near: true });
  add(events.rebuilding && !events.died, { id: "colosse-rebati" });
  add(events.rebuilt && !events.howled, { id: "colosse-grogne" });
  add(events.howled, { id: "colosse-rugit" });
  add(events.lit, { id: "colosse-feu", near: true });
  add(events.regrown, { id: "colosse-rocher" });
  add(events.died, { id: "colosse-meurt" });
  return shots;
}
