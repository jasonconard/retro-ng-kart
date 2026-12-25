import { readySounds } from "../sounds/game-sounds";
import { DjNeon, NeonEvents } from "./dj-neon";
import { neonShots } from "./dj-neon-sounds";
import { NEON_ARENA } from "./neon-stage";

const foe = new DjNeon(NEON_ARENA, 0, () => 0.5);
const { x, y } = NEON_ARENA;
const quiet = foe.tick(1, { x, y, vx: 0, vy: 0, airborne: false });
const heard = (some: Partial<NeonEvents>): string[] =>
  neonShots({ ...quiet, ...some }, foe).map((shot) => shot.id);
const at = { x: 10, y: 20 };

describe("les bruits de DJ Néon", () => {
  it("un pas calme ne fait aucun bruit ; chaque moment a le sien, un seul à la fois", () => {
    expect(heard({ bar: true })).toEqual([]);
    expect(heard({ warned: true })).toEqual(["neon-dalles"]);
    expect(heard({ zapped: true })).toEqual(["neon-claque"]);
    expect(heard({ gold: at })).toEqual(["neon-dore"]);
    expect(heard({ unplugged: at })).toEqual(["neon-arrache"]);
    expect(heard({ blurred: true, blinked: at })).toEqual(["neon-brouille"]);
    expect(heard({ hurt: at, blinked: at })).toEqual([
      "neon-touche",
      "neon-saute",
    ]);
    expect(heard({ hurt: at, healed: true, phaseUp: true })).toEqual([
      "neon-touche",
      "neon-scratch",
    ]);
    expect(heard({ hurt: at, died: true })).toEqual(["neon-meurt"]);
  });

  it("ses quinze prises sont chargées pour le combat, pas dès l'île", () => {
    expect(readySounds("neon")).toHaveLength(15);
    expect(readySounds().some((url) => url.includes("/neon-"))).toBe(false);
  });
});
