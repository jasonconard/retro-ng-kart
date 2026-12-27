import { Mesh, Scene, Vector3 } from "three";
import { facadeModel } from "./gala-facade";
import { cut } from "./gala-floor";
import { balconyModel, bandModel, coupleModel } from "./gala-folk";
import { hallModel, panesModel } from "./gala-hall";
import {
  AXIS,
  ballroomLight,
  COLUMNS,
  DOMAIN,
  DOOR,
  GAP,
  GUESTS,
  inBallroom,
  offTrack,
  RAILS,
  STAGE,
  TRACK,
  WALTZ,
  waltzAt,
} from "./gala-layout";
import { galaBlocks } from "./gala-solids";
import { GalaView } from "./gala-view";

const map = (u: number, v: number) => [DOMAIN.x + u, DOMAIN.y + v] as const;
/** Un kart arrive-t-il de (u, v) à (a, b) sans rien toucher ? */
function free(u: number, v: number, a: number, b: number): boolean {
  const steps = Math.ceil(Math.hypot(a - u, b - v) / 2);
  for (let k = 0; k < steps; k++) {
    const at = (t: number) =>
      map(u + ((a - u) * t) / steps, v + ((b - v) * t) / steps);
    const [x, y] = at(k);
    if (galaBlocks({ x, y, h: DOMAIN.floor }, ...at(k + 1))) {
      return false;
    }
  }
  return true;
}
/** L'axe, un point tous les 4 px, son travers */
function* along() {
  for (let k = 1; k < AXIS.length; k++) {
    const [a, b] = [AXIS[k - 1], AXIS[k]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const side = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long] as const;
    for (let s = 0; s < long; s += 4) {
      const t = s / long;
      yield {
        u: a[0] + (b[0] - a[0]) * t,
        v: a[1] + (b[1] - a[1]) * t,
        side,
      };
    }
  }
}

describe("La salle de bal de la Soirée de Gala", () => {
  it("laisse la piste libre sur toute sa largeur, portes comprises", () => {
    for (const { u, v, side } of along()) {
      const door = Math.abs(v - 900) < 24 || Math.abs(u - 480) < 24;
      const reach = door ? DOOR.half - 4 : TRACK.half;
      for (const off of [-reach, 0, reach]) {
        const [a, b] = [u + side[0] * off, v + side[1] * off];
        const [x, y] = map(a, b);
        const from = map(a - 0.5, b - 0.5);
        const back = map(a + 0.5, b + 0.5);
        for (const [fx, fy] of [from, back]) {
          expect(galaBlocks({ x: fx, y: fy, h: DOMAIN.floor }, x, y)).toBe(
            false
          );
        }
      }
    }
  });

  it("ferme les raccourcis : une seule entrée sur la piste de danse", () => {
    const middle = (GAP[0] + GAP[1]) / 2;
    expect(free(100, middle, 220, middle)).toBe(true);
    expect(free(240, 960, 320, 1040)).toBe(false);
    expect(free(330, 1080, 330, 1200)).toBe(false);
    expect(free(300, 1200, 300, 1262)).toBe(false);
  });

  it("arrête aux murs et ne gêne pas ailleurs", () => {
    expect(free(240, 850, 240, 940)).toBe(true);
    expect(free(420, 1200, 520, 1200)).toBe(true);
    expect(free(60, 850, 60, 940)).toBe(false);
    expect(free(100, 1100, 20, 1100)).toBe(false);
    expect(inBallroom(...map(240, 1100), DOMAIN.floor)).toBe(true);
    expect(inBallroom(...map(600, 1100), DOMAIN.floor)).toBe(false);
  });

  it("éclaire les karts de ses lustres, dedans seulement", () => {
    expect(ballroomLight(...map(240, 1100), DOMAIN.floor)).toBe(1);
    expect(ballroomLight(...map(240, 860), DOMAIN.floor)).toBe(0);
    expect(ballroomLight(...map(240, 1100), DOMAIN.floor + 200)).toBe(0);
    const door = ballroomLight(...map(240, 900), DOMAIN.floor);
    expect(door).toBeGreaterThan(0);
    expect(door).toBeLessThan(1);
  });

  it("garde invités, colonnes et garde-corps hors de la piste", () => {
    const spots = [
      ...COLUMNS,
      ...RAILS.flat(),
      ...GUESTS.map(({ u, v }) => [u, v] as const),
    ];
    for (const [u, v] of spots) {
      expect(offTrack(u, v)).toBeGreaterThan(TRACK.half + 3);
    }
    expect(offTrack(STAGE.u, STAGE.v)).toBeGreaterThan(TRACK.half + STAGE.r);
  });

  it("fait valser les couples loin de la piste et de l'estrade", () => {
    const at = { u: 0, v: 0, way: 0 };
    for (let t = 0; t < 40; t += 0.5) {
      for (let k = 0; k < WALTZ.couples; k++) {
        waltzAt(t, k, at);
        expect(offTrack(at.u, at.v)).toBeGreaterThan(TRACK.half + 10);
        expect(Math.hypot(at.u - STAGE.u, at.v - STAGE.v)).toBeGreaterThan(
          STAGE.r + 5
        );
      }
    }
  });

  it("ne dessine rien à la hauteur des karts au-dessus de la piste", () => {
    const geometry = hallModel();
    const at = geometry.getAttribute("position");
    const p = new Vector3();
    for (let k = 0; k < at.count; k++) {
      p.fromBufferAttribute(at, k);
      const [u, v] = [240 + p.x, 1110 - p.y];
      const inside = u > 5 && u < 475 && v > 905 && v < 1315;
      if (inside && p.z > 1 && p.z < 38) {
        expect(offTrack(u, v)).toBeGreaterThan(DOOR.half - 1);
        if (v > 912 && u < 468) {
          expect(offTrack(u, v)).toBeGreaterThan(TRACK.half);
        }
      }
    }
  });

  it("ne laisse rien du toit entrer dans la salle", () => {
    const at = facadeModel(false).getAttribute("position");
    for (let k = 0; k < at.count; k++) {
      const [u, v, z] = [240 + at.getX(k), 1110 - at.getY(k), at.getZ(k)];
      const deep = Math.min(u, 480 - u, v - 900, 1320 - v);
      if (z > 60 && z < 76) {
        // (la voussure : un quart de rond de 22 px)
        const curve = 3 + 22 * (1 - Math.sqrt(1 - ((z - 60) / 18) ** 2));
        expect(deep).toBeLessThanOrEqual(curve + 0.6);
      } else if (z <= 60) {
        expect(deep).toBeLessThanOrEqual(3.01);
      }
    }
  });

  it("coupe le sol au trait, sans trou ni recouvrement", () => {
    const square = [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ] as const;
    const area = (p: readonly (readonly [number, number])[]) =>
      Math.abs(
        p.reduce((sum, [x, y], k) => {
          const [a, b] = p[(k + 1) % p.length];
          return sum + x * b - a * y;
        }, 0) / 2
      );
    const field = ([u]: readonly [number, number]) => u - 1;
    expect(area(cut(square, field))).toBeCloseTo(12);
    expect(area(cut(square, (p) => -field(p)))).toBeCloseTo(4);
  });

  it("tient dans son budget de triangles", () => {
    const count = (g: { getAttribute(n: string): { count: number } }) =>
      g.getAttribute("position").count / 3;
    const room =
      count(hallModel()) +
      count(panesModel()) +
      count(balconyModel(0)) +
      count(balconyModel(1)) +
      count(bandModel(0)) +
      count(bandModel(1)) +
      count(coupleModel(0)) * WALTZ.couples;
    const sizes = {
      room,
      near: count(facadeModel(false)),
      far: count(facadeModel(true)),
    };
    expect(sizes.room).toBeLessThan(130_000);
    expect(sizes.near).toBeLessThan(30_000);
    expect(sizes.far).toBeLessThan(1500);
  });

  it("montre la salle de près, sa silhouette de loin, et rend tout", () => {
    const [scene, far] = [new Scene(), new Scene()];
    const view = new GalaView(scene, far, 2000);
    const seen = (from: Scene) =>
      from.children.filter((one) => one.visible).length;
    view.render(0.016, ...map(240, 1100), ...map(306, 1090), false);
    expect([seen(scene), seen(far)]).toEqual([6, 0]);
    let finite = true;
    scene.traverse((one) => {
      if (one instanceof Mesh) {
        const values = one.geometry.getAttribute("position").array;
        finite &&= values.every((value: number) => Number.isFinite(value));
      }
    });
    expect(finite).toBe(true);
    view.render(0.016, 0, 0, 0, 0, false);
    expect([seen(scene), seen(far)]).toEqual([0, 4]);
    view.dispose();
    expect(scene.children.length + far.children.length).toBe(0);
  });
});
