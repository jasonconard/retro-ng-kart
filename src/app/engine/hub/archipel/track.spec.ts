import { Piece, PieceKind, Pose, endOf } from "./pieces";
import { shoreDistance } from "./plot-shape";
import {
  MAX_PIECES,
  Want,
  freeEnds,
  linkFor,
  loopOf,
  placeFault,
  runsOf,
  snap,
} from "./track";

type Part = [PieceKind, Partial<Piece>?];

/** Des pièces l'une au bout de l'autre, depuis `from` */
function lay(from: Pose, parts: Part[], id = 1): Piece[] {
  const pieces: Piece[] = [];
  let at = from;
  for (const [kind, more] of parts) {
    const piece: Piece = {
      id: id++,
      kind,
      side: 1,
      rise: 1,
      ...at,
      ...more,
    };
    pieces.push(piece);
    at = endOf(piece);
  }
  return pieces;
}

const at = (x: number, y: number, dir = 0, level = 0): Pose => ({
  x,
  y,
  dir,
  level,
});

const want = (kind: PieceKind, more: Partial<Want> = {}): Want => ({
  kind,
  side: 1,
  rise: 1,
  dir: 0,
  level: 0,
  ...more,
});

const RING: Part[] = [
  ["straight"],
  ["turn"],
  ["turn"],
  ["straight"],
  ["turn"],
  ["turn"],
];

/** Un huit : la branche est-ouest passe au-dessus de la branche nord-sud */
const EIGHT: Part[] = [
  ["straight"],
  ["straight"],
  ["turn"],
  ["climbTurn"],
  ["turn"],
  ["bridge"],
  ["bridge"],
  ["turn", { side: -1 }],
  ["climbTurn", { side: -1, rise: -1 }],
  ["turn", { side: -1 }],
];

describe("la piste en pièces", () => {
  it("reconnaît une boucle fermée, et ouverte dès qu'il manque une pièce", () => {
    const ring = lay(at(-256, -128), RING);
    expect(freeEnds(ring)).toHaveLength(0);
    const loop = loopOf(ring);
    expect(loop.parts).toHaveLength(6);
    expect(loop.length).toBeCloseTo(512 + 2 * Math.PI * 256, 3);
    const open = ring.filter((piece) => piece.id !== 3);
    expect(loopOf(open)).toBeNull();
    expect(freeEnds(open)).toHaveLength(2);
    expect(runsOf(open)).toHaveLength(1);
  });

  it("ferme un huit à deux niveaux", () => {
    const eight = lay(at(0, -256), EIGHT);
    expect(loopOf(eight)?.parts).toHaveLength(10);
    // (chaque pièce se pose, dans l'ordre comme à la fin)
    for (const [k, piece] of eight.entries()) {
      expect(placeFault(eight.slice(0, k), piece)).toBeNull();
      expect(placeFault(eight, piece)).toBeNull();
    }
  });

  it("suit une pièce posée dans l'autre sens", () => {
    const ring = lay(at(-256, -128), RING);
    const [first] = ring;
    // (la première droite, retournée : du bout vers le départ)
    const flipped: Piece = { ...first, ...endOf(first), dir: 180 };
    const loop = loopOf([flipped, ...ring.slice(1)]);
    expect(loop.parts).toHaveLength(6);
    const backs = loop.parts.filter((part) => part.back).length;
    expect([1, 5]).toContain(backs);
  });

  it("aimante une pièce au bout libre, par l'un ou l'autre bout", () => {
    const line = lay(at(0, 0), [["straight"]]);
    const after = snap(line, want("turn"), { x: 20, y: 330 }, 9);
    expect(after.to?.at).toBe("end");
    expect(after.piece).toMatchObject({ x: 0, y: 256, dir: 0, level: 0 });
    const before = snap(line, want("short"), { x: 10, y: -60 }, 9);
    expect(before.to?.at).toBe("start");
    expect(before.piece).toMatchObject({ x: 0, y: 0, dir: 180 });
  });

  it("prend le niveau du bout, et redescend au dernier niveau", () => {
    const up = lay(at(0, 0, 0, 3), [["climb"]]);
    const { piece } = snap(up, want("climb"), { x: 0, y: 400 }, 9);
    expect(piece.level).toBe(4);
    expect(piece.rise).toBe(-1);
    const down = snap([], want("climb", { rise: -1 }), { x: 0, y: 0 }, 9);
    expect(down.piece.rise).toBe(1);
  });

  it("pose à l'écart, sur la grille et au cap demandé", () => {
    const line = lay(at(0, 0), [["straight"]]);
    const { piece, to } = snap(
      line,
      want("straight", { dir: 50, level: 2 }),
      { x: 500, y: 100 },
      9
    );
    expect(to).toBeNull();
    expect(piece.dir).toBe(45);
    expect(piece.level).toBe(2);
    expect(Math.abs(piece.x % 64)).toBe(0);
    expect(Math.abs(piece.y % 64)).toBe(0);
  });

  it("refuse deux pistes l'une dans l'autre, accepte un croisement en hauteur", () => {
    const line = lay(at(0, -128), [["straight"]]);
    const across = (level: number): Piece => ({
      ...lay(at(-128, 0, 90, level), [["straight"]], 9)[0],
    });
    expect(placeFault(line, across(0))).toBe("overlap");
    expect(placeFault(line, across(1))).toBeNull();
    // (une montée encore au ras de la piste, puis à mi-hauteur au-dessus d'elle)
    const climb = (x: number) => lay(at(x, 0, 90), [["climb"]], 9)[0];
    expect(placeFault(line, climb(-200))).toBe("overlap");
    expect(placeFault(line, climb(-330))).toBe("low");
  });

  it("refuse la mer, un pont au sol, un niveau de trop, une pièce de trop", () => {
    const one = (kind: PieceKind, pose: Pose, more?: Partial<Piece>) =>
      lay(pose, [[kind, more]], 999)[0];
    expect(placeFault([], one("straight", at(0, 700)))).toBe("sea");
    expect(placeFault([], one("bridge", at(0, 0)))).toBe("ground");
    expect(placeFault([], one("climb", at(0, 0, 0, 4)))).toBe("level");
    expect(placeFault([], one("climb", at(0, 0), { rise: -1 }))).toBe("level");
    const many = Array.from(
      { length: MAX_PIECES },
      (_, k) => lay(at(0, 0), [["short"]], k + 1)[0]
    );
    expect(placeFault(many, one("short", at(500, 0)))).toBe("full");
  });

  it("propose la pièce du tiroir qui ferme juste", () => {
    const ring = lay(at(-256, -128), RING);
    const found = linkFor(ring.slice(0, -1), 50);
    expect(found).toMatchObject({ piece: { kind: "turn", side: 1 } });
    const closed = [...ring.slice(0, -1), (found as { piece: Piece }).piece];
    expect(loopOf(closed)).not.toBeNull();
  });

  it("propose un raccord qui ferme exactement un trou quelconque", () => {
    const ring = lay(at(-256, -128), [
      ["straight"],
      ["short"],
      ["turn"],
      ["turn"],
      ["straight"],
      ["turn", { half: true }],
    ]);
    const found = linkFor(ring, 50) as { piece: Piece };
    expect(found.piece.kind).toBe("link");
    expect(loopOf([...ring, found.piece])?.parts).toHaveLength(7);
  });

  it("dit pourquoi un trou ne se ferme pas", () => {
    // (un quart de tour sur 128 px : trop serré)
    const narrow = lay(at(-256, -128), [
      ["straight"],
      ["short"],
      ["turn"],
      ["turn"],
      ["straight"],
      ["turn"],
    ]);
    expect(linkFor(narrow, 50)).toEqual({ fault: "tight" });
    // (l'arrivée deux niveaux plus haut, à une droite du départ)
    const high = lay(at(-256, -128), [
      ["turn"],
      ["climbTurn"],
      ["climb"],
      ["turn"],
      ["turn"],
    ]);
    expect(linkFor(high, 50)).toEqual({ fault: "height" });
    // (rien à fermer tant que les bouts sont loin)
    expect(
      linkFor(lay(at(0, -700), [["straight"], ["straight"], ["straight"]]), 50)
    ).toBeNull();
    expect(linkFor([], 50)).toBeNull();
  });

  it("garde la mer au bord de la case", () => {
    for (let k = -1024; k <= 1024; k += 16) {
      expect(shoreDistance(1024, k)).toBeLessThan(-64);
      expect(shoreDistance(k, -1024)).toBeLessThan(-64);
    }
    expect(shoreDistance(0, 0)).toBeGreaterThan(850);
  });
});
