import { gameSound, readySounds } from "../sounds/game-sounds";
import { Colosse } from "./colosse";
import { SIM_ARENA, sequence } from "./colosse-sim";
import { colosseShots, colosseState, stormLoop } from "./colosse-sounds";

const foe = new Colosse(SIM_ARENA, 0, sequence(3));
const quiet = foe.tick(1, { x: 1900, y: 2000, vx: 0, vy: 0, airborne: false });
const heard = (some: Partial<typeof quiet>): string[] =>
  colosseShots({ ...quiet, ...some }).map((shot) => shot.id);
const at = { x: 0, y: 0 };

describe("les bruits du Colosse de givre", () => {
  it("un pas calme ne fait aucun bruit ; chaque moment a le sien", () => {
    expect(heard({})).toEqual([]);
    expect(heard({ crashed: at })).toEqual(["colosse-ecroule"]);
    expect(heard({ hurt: at })).toEqual(["colosse-coeur"]);
    expect(heard({ pounded: true })).toEqual([
      "colosse-poings",
      "colosse-verglas",
    ]);
    // (il se relève en hurlant : un seul cri)
    expect(heard({ rebuilt: true, howled: true })).toEqual(["colosse-rugit"]);
    expect(heard({ died: true })).toEqual(["colosse-meurt"]);
  });

  it("le blizzard en boucle, plus fort quand il se lève", () => {
    expect(stormLoop(0)).toEqual([]);
    const [[, low]] = stormLoop(0.3);
    const [[, high]] = stormLoop(1);
    expect(high.volume).toBeGreaterThan(low.volume);
  });

  it("ses prises sont chargées pour le combat, pas dès l'île", () => {
    expect(readySounds("colosse")).toHaveLength(18);
    expect(readySounds()).not.toContain(gameSound("colosse-pas")?.url);
    expect(readySounds()).toContain(gameSound("kart-crampons")?.url);
    expect(colosseState(foe)).toContain("phase 1");
  });
});
