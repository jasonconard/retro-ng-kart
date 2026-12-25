import {
  CATALOG,
  LEVEL_TOP,
  Piece,
  PieceKind,
  Pose,
  endOf,
  lengthOf,
  pathOf,
  startOf,
  variantsOf,
} from "./pieces";

const piece = (kind: PieceKind, more: Partial<Piece> = {}): Piece => ({
  id: 1,
  kind,
  x: 0,
  y: 0,
  dir: 0,
  level: 0,
  side: 1,
  rise: 1,
  ...more,
});

/** Les pièces l'une au bout de l'autre, depuis l'origine : la pose au bout */
const chain = (...parts: [PieceKind, Partial<Piece>?][]): Pose => {
  let at: Pose = { x: 0, y: 0, dir: 0, level: 0 };
  for (const [kind, more] of parts) {
    at = endOf(piece(kind, { ...at, ...more }));
  }
  return at;
};

const near = (a: Pose, b: Pose) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
  expect(a.dir).toBeCloseTo(b.dir, 6);
  expect(a.level).toBeCloseTo(b.level, 6);
};

describe("les pièces de piste", () => {
  it("avance vers le sud au cap 0, vers l'est au cap 90", () => {
    near(endOf(piece("straight")), { x: 0, y: 256, dir: 0, level: 0 });
    near(endOf(piece("short", { dir: 90 })), {
      x: 128,
      y: 0,
      dir: 90,
      level: 0,
    });
  });

  it("tourne à gauche (vers l'est en allant au sud) et à droite", () => {
    near(endOf(piece("turn")), { x: 256, y: 256, dir: 90, level: 0 });
    near(endOf(piece("turn", { side: -1 })), {
      x: -256,
      y: 256,
      dir: 270,
      level: 0,
    });
    near(endOf(piece("tight")), { x: 144, y: 144, dir: 90, level: 0 });
    const half = endOf(piece("turn", { half: true }));
    expect(half.dir).toBe(45);
    expect(half.x).toBeCloseTo(256 * (1 - Math.SQRT1_2), 6);
    expect(half.y).toBeCloseTo(256 * Math.SQRT1_2, 6);
  });

  it("ferme un rond exactement : quatre virages, ou huit moitiés", () => {
    const origin = { x: 0, y: 0, dir: 0, level: 0 };
    near(chain(["turn"], ["turn"], ["turn"], ["turn"]), origin);
    const halves = Array.from(
      { length: 8 },
      () => ["tight", { half: true, side: -1 }] as [PieceKind, Partial<Piece>]
    );
    near(chain(...halves), origin);
  });

  it("monte ou descend d'un niveau, à plat aux deux bouts", () => {
    expect(endOf(piece("climb")).level).toBe(1);
    expect(endOf(piece("climb", { level: 2, rise: -1 })).level).toBe(1);
    expect(endOf(piece("climbTurn")).level).toBe(1);
    const path = pathOf(piece("climb"));
    const slope = (k: number) =>
      (path[k + 1].level - path[k].level) /
      Math.hypot(path[k + 1].x - path[k].x, path[k + 1].y - path[k].y);
    const middle = slope(path.length >> 1);
    expect(slope(0)).toBeLessThan(middle * 0.2);
    expect(slope(path.length - 2)).toBeLessThan(middle * 0.2);
  });

  it("décale une chicane de 128 px sans changer de cap", () => {
    near(endOf(piece("chicane")), { x: 128, y: 384, dir: 0, level: 0 });
    near(endOf(piece("chicane", { side: -1 })), {
      x: -128,
      y: 384,
      dir: 0,
      level: 0,
    });
  });

  it("suit un raccord jusqu'à sa pose d'arrivée", () => {
    const to = { x: 90, y: 300, dir: 30, level: 1 };
    const link = piece("link", { link: { ...to, pull: 200 } });
    near(endOf(link), to);
    const path = pathOf(link);
    expect(path[0].dir).toBeCloseTo(0, 0);
    expect(path.at(-1).dir).toBeCloseTo(30, 0);
  });

  it.each(CATALOG.map((entry) => entry.kind))(
    "donne à %s un tracé continu, de bout en bout, par pas de 16 px au plus",
    (kind) => {
      for (const variant of variantsOf(kind)) {
        const one = piece(kind, { x: 40, y: -70, dir: 135, level: 1 });
        const path = pathOf({ ...one, ...variant });
        const end = endOf({ ...one, ...variant });
        near({ ...path[0] }, startOf(one));
        near({ ...path.at(-1) }, end);
        let length = 0;
        for (let k = 1; k < path.length; k++) {
          const [a, b] = [path[k - 1], path[k]];
          const step = Math.hypot(b.x - a.x, b.y - a.y);
          expect(step).toBeLessThanOrEqual(16.001);
          // (deux points serrés gardent vive l'arête d'un tremplin)
          expect(step).toBeGreaterThan(kind === "ramp" ? 1.9 : 4);
          // (le cap est bien celui du tracé)
          const way = (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI;
          const turn = ((way - (a.dir + b.dir) / 2 + 540) % 360) - 180;
          expect(Math.abs(turn)).toBeLessThan(1.5);
          length += step;
        }
        expect(length).toBeCloseTo(lengthOf({ ...one, ...variant }), -1);
      }
    }
  );

  it("propose les variantes d'une pièce, et les niveaux de 0 à 4", () => {
    expect(variantsOf("straight")).toHaveLength(1);
    expect(variantsOf("turn")).toHaveLength(4);
    expect(variantsOf("chicane")).toHaveLength(2);
    expect(variantsOf("climb")).toHaveLength(2);
    expect(variantsOf("climbTurn")).toHaveLength(4);
    expect(LEVEL_TOP).toBe(4);
  });
});
