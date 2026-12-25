import { gameSound, readySounds } from "../sounds/game-sounds";
import { TitanEvents, TitanLave } from "./titan-lave";
import { titanShots } from "./titan-sounds";

const foe = new TitanLave({ x: 0, y: 0, radius: 330 }, 0, () => 0.5);
const quiet = foe.tick(1, { x: 0, y: 200, vx: 0, vy: 0, airborne: false });
const heard = (some: Partial<TitanEvents>): string[] =>
  titanShots({ ...quiet, ...some }, foe).map((shot) => shot.id);
const at = { x: 10, y: 20 };

describe("les bruits du Titan de lave", () => {
  it("un pas calme ne fait aucun bruit ; chaque moment a le sien", () => {
    expect(heard({})).toEqual([]);
    expect(heard({ raised: true })).toEqual(["titan-leve"]);
    expect(heard({ slammed: at, cracked: true })).toEqual([
      "titan-poing",
      "titan-fissure",
    ]);
    expect(heard({ slammed: at, steamed: at })).toEqual([
      "titan-poing",
      "titan-vapeur",
    ]);
    expect(heard({ shattered: at })).toEqual(["titan-brise"]);
    expect(heard({ tideWarned: true })).toEqual(["titan-maree"]);
    expect(heard({ tideUp: true })).toEqual(["titan-maree"]);
    expect(heard({ ember: at })).toEqual(["titan-braise"]);
    expect(heard({ padded: true })).toEqual(["titan-dalle"]);
    expect(heard({ burned: true, burn: true })).toEqual(["titan-brule"]);
    expect(heard({ opened: true })).toEqual(["titan-corniche"]);
    expect(heard({ died: true, shattered: at })).toEqual([
      "titan-meurt",
      "titan-rugit",
    ]);
  });

  it("ses douze prises sont chargées pour le combat, pas dès l'île", () => {
    expect(readySounds("titan")).toHaveLength(12);
    expect(readySounds()).not.toContain(gameSound("titan-poing")?.url);
    expect(readySounds()).toContain(gameSound("kart-lave")?.url);
  });
});
