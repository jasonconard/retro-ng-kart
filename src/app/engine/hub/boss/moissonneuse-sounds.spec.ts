import { gameSound } from "../sounds/game-sounds";
import { Moissonneuse } from "./moissonneuse";
import { SIM_ARENA, sequence } from "./moissonneuse-sim";
import {
  harvestLoop,
  harvestShots,
  harvestSounds,
  harvestState,
} from "./moissonneuse-sounds";

const foe = new Moissonneuse(SIM_ARENA, 0, sequence(3));
const quiet = foe.tick(1, { x: 1900, y: 2000, vx: 0, vy: 0, airborne: false });
const heard = (some: Partial<typeof quiet>): string[] =>
  harvestShots({ ...quiet, ...some }).map((shot) => shot.id);
const at = { x: 0, y: 0 };

describe("les bruits de la Moissonneuse", () => {
  it("un pas calme ne fait aucun bruit ; chaque moment a le sien", () => {
    expect(heard({})).toEqual([]);
    for (const name of [
      "loaded",
      "lobbed",
      "turned",
      "rolled",
      "aimed",
      "charged",
      "braked",
      "restarted",
      "phaseUp",
      "died",
    ] as const) {
      expect(heard({ [name]: true })).toHaveLength(1);
    }
    // (la première lame aussi : son rang est zéro)
    expect(heard({ crashed: at, blade: 0 })).toEqual([
      "colosse-ecroule",
      "dragon-ecaille",
    ]);
    expect(heard({ crashed: at, stalled: true })).toContain("kart-cale");
  });

  it("rien que des sons du jeu, chargés avant le combat", () => {
    const ready = harvestSounds();
    for (const id of ["colosse-ecroule", "lieu-bateau", "dragon-ecaille"]) {
      expect(ready).toContain(gameSound(id as "lieu-bateau")?.url);
    }
    // (ni ceux du Titan, ni ceux du Capitaine : le joueur ne les a pas encore choisis)
    expect(ready.some((url) => /titan|capitaine/.test(url))).toBe(false);
  });

  it("son moteur tourne, plus fort de près ; calée, il se tait", () => {
    const loud = (x: number) =>
      harvestLoop(foe, { x: foe.x + x, y: foe.y })[0]?.[1].volume ?? 0;
    expect(loud(60)).toBeGreaterThan(loud(300));
    expect(loud(900)).toBe(0);
    foe.state = "stalled";
    expect(loud(60)).toBe(0);
    expect(harvestLoop(null, at)).toEqual([]);
    expect(harvestState(foe)).toContain("phase 1 · stalled");
  });
});
