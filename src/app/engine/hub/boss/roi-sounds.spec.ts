import { gameSound, readySounds } from "../sounds/game-sounds";
import { RoiChampignon } from "./roi-champignon";
import { SIM_ARENA, sequence } from "./roi-champignon-sim";
import { kingShots } from "./roi-sounds";

const quiet = () => {
  const foe = new RoiChampignon(SIM_ARENA, 0, sequence(3));
  const events = foe.tick(1, {
    x: 1900,
    y: 2000,
    vx: 0,
    vy: 0,
    airborne: false,
  });
  return { ...events, crouched: false };
};
const heard = (some: Partial<ReturnType<typeof quiet>>, phase = 0): string[] =>
  kingShots({ ...quiet(), ...some }, phase).map((shot) => shot.id);
const at = { x: 0, y: 0 };

describe("les bruits du Roi champignon", () => {
  it("un pas calme ne fait aucun bruit", () => {
    expect(heard({})).toEqual([]);
  });

  it("chaque moment a le sien ; le géant touché s'écroule", () => {
    expect(heard({ crouched: true })).toEqual(["roi-bond"]);
    expect(heard({ landed: true })).toEqual(["roi-retombe"]);
    expect(heard({ stomped: true }, 2)).toEqual(["roi-pas"]);
    expect(heard({ bounced: true })).toEqual(["roi-rebond"]);
    expect(heard({ popped: at }, 1)).toEqual(["roi-faux"]);
    expect(heard({ crowned: at })).toEqual(["roi-touche"]);
    expect(heard({ crowned: at }, 2)).toEqual(["roi-touche", "roi-trebuche"]);
    expect(heard({ phaseUp: true, growing: true }, 2)).toEqual([
      "roi-grogne",
      "roi-grandit",
    ]);
    expect(heard({ phaseUp: true, shrinking: true }, 3)).toEqual([
      "roi-grogne",
      "kart-rapetisse",
    ]);
    expect(heard({ died: true }, 3)).toEqual(["roi-fuite"]);
  });

  it("ses treize prises sont chargées pour le combat, pas dès l'île", () => {
    expect(readySounds("roi")).toHaveLength(13);
    expect(readySounds()).not.toContain(gameSound("roi-pas")?.url);
    expect(readySounds()).toContain(gameSound("kart-rapetisse")?.url);
  });
});
