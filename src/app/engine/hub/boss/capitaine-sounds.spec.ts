import { gameSound, readySounds } from "../sounds/game-sounds";
import { Capitaine, CapitaineEvents } from "./capitaine";
import { capitaineShots } from "./capitaine-sounds";
import { CAPITAINE_ARENA } from "./ghost-ship";

const foe = new Capitaine(CAPITAINE_ARENA, 0, () => 0.5);
const { x, y } = CAPITAINE_ARENA;
const quiet = foe.tick(1, { x, y, vx: 0, vy: 0, airborne: false });
const heard = (some: Partial<CapitaineEvents>): string[] =>
  capitaineShots({ ...quiet, ...some }, foe).map((shot) => shot.id);
const at = { x: 10, y: 20 };

describe("les bruits du Capitaine fantôme", () => {
  it("un pas calme ne fait aucun bruit ; chaque moment a le sien", () => {
    expect(heard({})).toEqual([]);
    expect(heard({ ordered: true })).toEqual(["capitaine-ordre"]);
    expect(heard({ fired: 0 })).toEqual(["capitaine-canon"]);
    expect(heard({ splashed: at })).toEqual(["capitaine-boulet"]);
    expect(heard({ hulled: { ...at, z: 25 } })).toEqual(["capitaine-coque"]);
    expect(heard({ boned: at })).toEqual(["capitaine-os"]);
    expect(heard({ gateOpened: true })).toEqual(["capitaine-grille"]);
    expect(heard({ planted: at })).toEqual(["capitaine-plante"]);
    expect(heard({ hurt: { ...at, z: 0 } })).toEqual(["capitaine-touche"]);
    expect(heard({ parried: { ...at, z: 0 } })).toEqual(["capitaine-lame"]);
    expect(heard({ died: true })).toEqual(["capitaine-meurt"]);
  });

  it("ses prises existent toutes, chargées pour le combat, pas dès l'île", () => {
    const own = readySounds("capitaine");
    expect(own).toHaveLength(27);
    expect(readySounds()).not.toContain(gameSound("capitaine-canon")?.url);
    expect(readySounds()).toContain(gameSound("kart-lanterne")?.url);
  });
});
