import {
  aboard,
  CAPITAINE_ARENA,
  CASTLE_Z,
  DECK_END,
  DECK_HALF,
  DECK_Z,
  deckZ,
  ghostBoxes,
  onShip,
  RAMP_LONG,
  shipDeck,
  shipPoint,
  shipWall,
  withGhostShip,
} from "./ghost-ship";

describe("le galion du Capitaine fantôme (ghost-ship.ts)", () => {
  const at = (s: number, t: number) => shipPoint(CAPITAINE_ARENA, s, t);

  it("sa rampe monte en pente douce jusqu'au pont, tenu par sa coque", () => {
    expect(deckZ(0)).toBe(0);
    for (let s = 0; s < DECK_END; s += 2) {
      const rise = deckZ(s + 2) - deckZ(s);
      expect(rise).toBeGreaterThanOrEqual(0);
      // (un kart grimpe jusqu'à 6 px d'un coup ; ici, bien moins)
      expect(rise).toBeLessThan(1.2);
    }
    expect(deckZ(RAMP_LONG)).toBeCloseTo(DECK_Z);
  });

  it("un aller-retour du repère du navire à la carte", () => {
    for (const [s, t] of [
      [0, 0],
      [180, -40],
      [400, 55],
    ]) {
      const { x, y } = at(s, t);
      const back = onShip(CAPITAINE_ARENA, x, y);
      expect(back.s).toBeCloseTo(s);
      expect(back.t).toBeCloseTo(t);
    }
  });

  it("on y est à bord à la hauteur du pont, pas dessous", () => {
    const { x, y } = at(250, 10);
    expect(aboard(CAPITAINE_ARENA, x, y, DECK_Z)).not.toBeNull();
    expect(aboard(CAPITAINE_ARENA, x, y, 0)).toBeNull();
  });

  it("sa coque arrête depuis la plage, le château à la poupe ; ni la rampe, ni le pont", () => {
    const wall = (s: number, t: number, z: number) => {
      const { x, y } = at(s, t);
      return shipWall(CAPITAINE_ARENA, x, y, z);
    };
    expect(wall(220, 40, 0)).toBe(true);
    expect(wall(220, 40, DECK_Z)).toBe(false);
    expect(wall(6, 0, 0)).toBe(false);
    expect(wall(220, 90, 0)).toBe(false);
    expect(wall(DECK_END + 20, 0, DECK_Z)).toBe(true);
    expect(CASTLE_Z).toBeGreaterThan(DECK_Z + 20);
  });

  it("son pont de l'île suit la même pente, à la hauteur du sable de l'arène", () => {
    const deck = shipDeck();
    expect(deck.half).toBe(DECK_HALF);
    const [[, , low]] = deck.line;
    expect(low).toBeCloseTo(CAPITAINE_ARENA.floor!, 0);
    expect(Math.max(...deck.line.map(([, , h]) => h))).toBeCloseTo(
      CAPITAINE_ARENA.floor! + DECK_Z,
      0
    );
  });

  it("ses caisses sur la plage, dans l'arène, loin de la coque", () => {
    const boxes = ghostBoxes(CAPITAINE_ARENA);
    expect(boxes.length).toBeGreaterThan(3);
    for (const box of boxes) {
      const { s, t } = onShip(CAPITAINE_ARENA, box.x, box.y);
      expect(t > 90 || s < -20).toBe(true);
      expect(
        Math.hypot(box.x - CAPITAINE_ARENA.x, box.y - CAPITAINE_ARENA.y)
      ).toBeLessThan(CAPITAINE_ARENA.radius);
    }
  });

  it("l'arène de l'île reçoit son appel, devant le navire ; les autres, intactes", () => {
    const other = { ...CAPITAINE_ARENA, id: "autre", x: 0, y: 0 };
    const mine = { ...CAPITAINE_ARENA };
    const list = withGhostShip([other, mine]);
    expect(list[0]).toEqual(other);
    const { door } = list.find((arena) => arena.id === mine.id)!;
    expect(door).toBeDefined();
    expect(onShip(CAPITAINE_ARENA, door!.x, door!.y).t).toBeGreaterThan(90);
  });
});
