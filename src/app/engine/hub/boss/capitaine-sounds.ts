import type { Point } from "../../models/point";
import type { GameShot } from "../sounds/game-sounds";
import type { Capitaine, CapitaineEvents } from "./capitaine";

/**
 * Les bruits du Capitaine fantôme : de vraies prises (Freesound, CC0,
 * choisies par le joueur :
 * tools/sfx/game-sounds-7.json), chargées pour son combat.
 */
export interface CapitaineShot extends GameShot {
  /** Joué si longtemps après (s) */
  delay?: number;
  /** D'où il vient ; sans : du kart */
  at?: Point;
}

/** Ce qu'on entend de ce pas */
export function capitaineShots(
  events: CapitaineEvents,
  foe: Pick<Capitaine, "x" | "y">
): CapitaineShot[] {
  const shots: CapitaineShot[] = [];
  const him = { x: foe.x, y: foe.y };
  const add = (on: unknown, id: string, more: Partial<CapitaineShot> = {}) => {
    if (on) {
      shots.push({ id, at: him, ...more } as CapitaineShot);
    }
  };
  const from = (at: Point | null) => (at ? { at } : {});
  add(events.ordered, "capitaine-ordre");
  add(events.fired !== null, "capitaine-canon", {
    // (cinq à la file, jamais les mêmes)
    rate: 0.88 + ((events.fired ?? 0) % 5) * 0.06,
  });
  add(events.splashed, "capitaine-boulet", from(events.splashed));
  add(events.thudded, "capitaine-baril", from(events.thudded));
  add(events.sent, "capitaine-pousse", { at: undefined });
  add(events.hulled, "capitaine-coque", from(events.hulled));
  add(events.blasted, "capitaine-explose", from(events.blasted));
  add(events.raised, "capitaine-marin", from(events.raised));
  add(events.boned, "capitaine-os", from(events.boned));
  add(events.slashed, "capitaine-lame", from(events.slashed));
  add(events.fizzed, "capitaine-meche", from(events.fizzed));
  add(events.tumbled, "capitaine-tombe", { delay: 0.7 });
  add(events.gateOpened || events.gateShut, "capitaine-grille");
  add(events.gusted, "capitaine-souffle", { at: undefined });
  add(events.phaseUp, "capitaine-rire");
  add(events.leapt || events.blinked, "capitaine-bond");
  add(events.landed, "capitaine-atterrit");
  add(events.whooshed || events.whirled, "capitaine-tourne");
  add(events.flung, "capitaine-lance");
  add(events.planted, "capitaine-plante", from(events.planted));
  add(events.yanked, "capitaine-tire");
  add(events.sabred || events.rallied, "capitaine-sabre");
  add(events.charged, "capitaine-charge");
  add(events.lodged, "capitaine-pont");
  add(events.rolled || events.kicked, "capitaine-roule");
  add(events.hurt, "capitaine-touche", { at: undefined });
  // (il se garde : sa lame tinte, plus grave que celle d'un marin)
  add(events.parried, "capitaine-lame", { rate: 0.8, at: undefined });
  add(events.died, "capitaine-meurt");
  return shots;
}
