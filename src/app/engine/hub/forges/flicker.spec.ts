import type { BufferGeometry } from "three";
import { CITY, groundModel } from "./city-ground";
import { insideModel } from "./foundry-inside";
import { HALL, SITE, toHall } from "./foundry-layout";
import { outsideModel } from "./foundry-outside";

/** Une face dans le repère de la fonderie, et son axe s'il y en a un (0 = u, 1 = v, 2 = z) */
interface Face {
  points: number[][];
  axis: number;
  level: number;
}

/** Les faces d'un modèle posées à plat sur un des trois axes de la fonderie */
function faces(model: BufferGeometry, place: (p: number[]) => number[]) {
  const at = (model.index ? model.toNonIndexed() : model).getAttribute(
    "position"
  );
  const all: Face[] = [];
  for (let k = 0; k < at.count; k += 3) {
    const points = [k, k + 1, k + 2].map((n) =>
      place([at.getX(n), at.getY(n), at.getZ(n)])
    );
    const axis = [0, 1, 2].findIndex((a) =>
      points.every((p) => Math.abs(p[a] - points[0][a]) < 0.01)
    );
    if (axis >= 0) {
      all.push({ points, axis, level: points[0][axis] });
    }
  }
  return all;
}

/** Deux triangles à plat se recouvrent-ils de plus d'un rien ? (axes séparateurs) */
function overlap(a: Face, b: Face) {
  const [m, n] = [0, 1, 2].filter((k) => k !== a.axis);
  for (const face of [a, b]) {
    for (let k = 0; k < 3; k++) {
      const [p, q] = [face.points[k], face.points[(k + 1) % 3]];
      const [x, y] = [q[n] - p[n], p[m] - q[m]];
      const long = Math.hypot(x, y) || 1;
      const reach = (one: Face) =>
        one.points.map((r) => (r[m] * x + r[n] * y) / long);
      const [ra, rb] = [reach(a), reach(b)];
      if (
        Math.min(Math.max(...ra), Math.max(...rb)) -
          Math.max(Math.min(...ra), Math.min(...rb)) <
        0.3
      ) {
        return false;
      }
    }
  }
  return true;
}

describe("la fonderie ne clignote pas", () => {
  const inside = faces(insideModel(), (p) => p);
  const clash = (others: Face[]) =>
    others.flatMap((b) =>
      inside
        .filter(
          (a) =>
            a.axis === b.axis &&
            Math.abs(a.level - b.level) < 0.05 &&
            overlap(a, b)
        )
        .map((a) => [a.axis, a.level, a.points[0], b.points[0]])
    );

  it("aucun mur du dedans au ras d'une pierre du dehors (les deux portes)", () => {
    expect(clash(faces(outsideModel(false), (p) => p))).toEqual([]);
  });

  it("le sol passe au-dessus du pavé des rues", () => {
    const streets = faces(groundModel(), ([x, y, z]) => [
      ...toHall(CITY[0] + x, CITY[1] - y),
      z - SITE.floor,
    ]);
    expect(clash(streets.filter((face) => face.axis === 2))).toEqual([]);
  });

  it("rien n'est posé au ras d'un mur, dedans comme dehors", () => {
    const { long, half, nave, wall } = HALL;
    const flush = (all: Face[], way: number) => {
      const walls = [
        [0, way * wall],
        [0, long - way * wall],
        ...[half, nave].flatMap((v) => [
          [1, v - way * wall],
          [1, way * wall - v],
        ]),
      ];
      return walls.flatMap(([axis, level]) => {
        const plane = all.filter(
          (face) => face.axis === axis && Math.abs(face.level - level) < 0.05
        );
        return plane.flatMap((a, k) =>
          plane
            .slice(k + 1)
            .filter((b) => overlap(a, b))
            .map((b) => [axis, level, a.points, b.points].join(" | "))
        );
      });
    };
    expect(flush(inside, 1)).toEqual([]);
    expect(
      flush(
        faces(outsideModel(false), (p) => p),
        -1
      )
    ).toEqual([]);
  });
});
