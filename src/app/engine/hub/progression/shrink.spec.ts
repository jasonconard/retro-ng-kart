import { ABILITIES } from "./abilities";
import {
  SHRINK_EASE,
  SHRINK_FITS,
  SHRINK_PACE,
  SHRINK_SCALE,
  SHRINK_TIME,
  SHRINK_WAIT,
  Shrink,
  ShrinkEvent,
  ShrinkInput,
  shrunkPace,
} from "./shrink";

const FREE: ShrinkInput = { held: false, may: true, room: true, narrow: false };

/** `ticks` pas, et ce qu'ils ont fait */
function run(
  shrink: Shrink,
  ticks: number,
  input: Partial<ShrinkInput> = {}
): ShrinkEvent[] {
  const events: ShrinkEvent[] = [];
  for (let k = 0; k < ticks; k++) {
    const event = shrink.tick({ ...FREE, ...input });
    if (event) {
      events.push(event);
    }
  }
  return events;
}

const press = (shrink: Shrink, input: Partial<ShrinkInput> = {}) => {
  const event = shrink.tick({ ...FREE, ...input, held: true });
  shrink.tick({ ...FREE, ...input });
  return event;
};

describe("rapetisser", () => {
  it("la capacité vient du Roi champignon", () => {
    const ability = ABILITIES.find((one) => one.id === "rapetisser");
    expect(ability?.from).toEqual({
      kind: "boss",
      region: "les forêts du nord",
      boss: "roi-champignon",
    });
  });

  it("un appui : petit 8 s, puis il regrandit, puis une courte attente", () => {
    const shrink = new Shrink();
    expect(shrink.scale).toBe(1);
    expect(shrink.gauge).toBe(1);
    expect(press(shrink)).toBe("shrink");
    run(shrink, SHRINK_EASE);
    expect(shrink.scale).toBeCloseTo(SHRINK_SCALE);
    expect(shrink.fits).toBe(true);
    const events = run(shrink, SHRINK_TIME - SHRINK_EASE - 2);
    expect(events).toEqual([]);
    expect(run(shrink, 2)).toEqual(["grow"]);
    run(shrink, SHRINK_EASE);
    expect(shrink.scale).toBe(1);
    expect(shrink.active).toBe(false);
    expect(press(shrink)).toBe("refused");
    run(shrink, SHRINK_WAIT);
    expect(shrink.gauge).toBe(1);
    expect(press(shrink)).toBe("shrink");
  });

  it("la touche gardée ne compte qu'une fois ; de nouveau : il regrandit", () => {
    const shrink = new Shrink();
    expect(run(shrink, 100, { held: true })).toEqual(["shrink"]);
    run(shrink, 1);
    expect(press(shrink)).toBe("grow");
  });

  it("sans la capacité, rien ; reprise en route, il regrandit", () => {
    const shrink = new Shrink();
    expect(press(shrink, { may: false })).toBeNull();
    expect(shrink.active).toBe(false);
    press(shrink);
    expect(run(shrink, 3, { may: false })).toEqual(["grow"]);
  });

  it("jamais où il n'a pas la place : il attend, aussi longtemps qu'il faut", () => {
    const shrink = new Shrink();
    press(shrink);
    const inside = { room: false, narrow: true };
    expect(run(shrink, SHRINK_TIME * 10, inside)).toEqual(["waits"]);
    expect(shrink.waiting).toBe(true);
    expect(shrink.scale).toBeCloseTo(SHRINK_SCALE);
    // (la touche n'y change rien, ni la capacité reprise)
    expect(press(shrink, inside)).toBeNull();
    expect(run(shrink, 60, { ...inside, may: false })).toEqual([]);
    expect(shrink.scale).toBeCloseTo(SHRINK_SCALE);
    // (tout près de la sortie : pas encore)
    expect(run(shrink, 60, { room: false })).toEqual([]);
    expect(run(shrink, 1)).toEqual(["grow"]);
  });

  it("posé à sa taille dans un endroit étroit, il devient petit, capacité ou non", () => {
    const shrink = new Shrink();
    const inside = { may: false, room: false, narrow: true };
    expect(run(shrink, SHRINK_EASE, inside)).toEqual(["shrink"]);
    expect(shrink.scale).toBeCloseTo(SHRINK_SCALE);
    expect(run(shrink, SHRINK_EASE + 1, { may: false })).toEqual(["grow"]);
    expect(shrink.scale).toBe(1);
  });

  it("prêté par un combat : petit tant que ça dure, sans touche ni capacité", () => {
    const shrink = new Shrink();
    shrink.lend(true);
    expect(run(shrink, SHRINK_TIME * 3, { may: false })).toEqual([]);
    expect(shrink.scale).toBeCloseTo(SHRINK_SCALE);
    expect(press(shrink)).toBeNull();
    shrink.release();
    run(shrink, 60);
    expect(shrink.fits).toBe(true);
    shrink.lend(false);
    // (rendu entre deux racines : pas avant d'en être sorti)
    expect(run(shrink, 60, { may: false, room: false })).toEqual(["waits"]);
    expect(run(shrink, SHRINK_EASE, { may: false })).toEqual(["grow"]);
    expect(shrink.scale).toBe(1);
  });

  it("un vol, une plongée le finissent en douceur ; un voyage, d'un coup", () => {
    const shrink = new Shrink();
    press(shrink);
    run(shrink, SHRINK_EASE);
    shrink.release();
    expect(run(shrink, 1)).toEqual(["grow"]);
    expect(shrink.scale).toBeLessThan(1);
    run(shrink, SHRINK_EASE);
    expect(shrink.scale).toBe(1);
    shrink.lend(true);
    run(shrink, SHRINK_EASE);
    shrink.reset();
    expect(shrink.scale).toBe(1);
    expect(shrink.at(0)).toBe(1);
    expect(shrink.isLent).toBe(false);
    expect(run(shrink, 60)).toEqual([]);
  });

  it("une seule valeur, sans à-coup ; le dessin la lit entre deux pas", () => {
    const shrink = new Shrink();
    let last = 1;
    shrink.tick({ ...FREE, held: true });
    for (let k = 0; k < SHRINK_TIME + 60; k++) {
      expect(Math.abs(shrink.scale - last)).toBeLessThan(0.08);
      const [from, half, to] = [shrink.at(0), shrink.at(0.5), shrink.at(1)];
      expect(from).toBeCloseTo(last);
      expect(to).toBe(shrink.scale);
      expect((half - from) * (to - half)).toBeGreaterThanOrEqual(0);
      last = shrink.scale;
      shrink.tick(FREE);
    }
  });

  it("minuscule, il passe les ouvertures ; son allure suit sa taille", () => {
    expect(SHRINK_SCALE).toBeLessThan(SHRINK_FITS);
    expect(shrunkPace(1)).toBeCloseTo(1);
    expect(shrunkPace(SHRINK_SCALE)).toBeCloseTo(SHRINK_PACE);
  });
});
