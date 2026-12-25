import {
  Decor,
  DecorGround,
  MAX_DECOR,
  MAX_DECOR_KINDS,
  Sowing,
  clampDecor,
  decorAt,
  decorFault,
  decorProps,
  decorRoom,
  newDecor,
  scatter,
  standing,
  toDecor,
} from "./decor";
import { DECORS, decorInfo } from "./decor-catalog";
import { BARE, GRASS, landOf } from "./land";
import { LEVEL_HEIGHT, Piece } from "./pieces";
import { PLOT_SIZE, offShore } from "./plot-shape";
import { Shape, newShape } from "./shapes";
import { at, lay } from "./testing/tracks";
import { Aim } from "./track";
import { TRACK_LIFT } from "./track-line";

const groundOf = (pieces: Piece[] = [], shapes: Shape[] = []): DecorGround => ({
  land: landOf({ ...BARE, pieces, shapes }),
  pieces,
});
const BARREN = groundOf();
/** Une ligne droite du nord au sud, au milieu de l'île, à ce niveau */
const road = (level = 0) =>
  groundOf(lay(at(0, -128, 0, level), [["straight"]]));
const one = (kind: string, x: number, y: number, more = {}, id = 1) =>
  newDecor(kind, x, y, id, more);
const fault = (decor: Decor, ground = BARREN, others: readonly Decor[] = []) =>
  decorFault(decor, others, ground);

/** Un œil penché vers le nord : il voit ce point du sol plat */
const eye =
  (x: number, y: number): Aim =>
  (level) => ({ x, y: y + level * LEVEL_HEIGHT });

describe("un décor", () => {
  it("naît à sa taille de départ, la façade au sud", () => {
    const [min, max, start] = decorInfo("oak").scale;
    expect(newDecor("oak", 10, -20, 4)).toEqual({
      id: 4,
      kind: "oak",
      variant: 0,
      x: 10,
      y: -20,
      dir: 0,
      scale: start,
    });
    const loose = { ...newDecor("oak", 9999, 0, 1), variant: 8, dir: -90 };
    expect(clampDecor({ ...loose, scale: 50 })).toMatchObject({
      x: PLOT_SIZE / 2,
      variant: 0,
      dir: 270,
      scale: max,
    });
    expect(clampDecor({ ...loose, scale: 0 }).scale).toBe(min);
  });

  it("se pose partout sur l'herbe nue, à toutes ses tailles", () => {
    for (const { id, scale, on } of DECORS) {
      if (on === "water") {
        expect(fault(one(id, 300, 200)), id).toBe("dry");
        continue;
      }
      for (const size of scale) {
        expect(fault(one(id, 300, 200, { scale: size })), id).toBeNull();
      }
    }
  });
});

describe("la piste", () => {
  it("garde ses bords libres : la rambarde, puis un peu d'air", () => {
    const tree = one("oak", 0, 0);
    expect(fault(tree, road())).toBe("track");
    const wide = decorInfo("oak").reach * tree.scale;
    expect(fault({ ...tree, x: 62 + wide - 3 }, road())).toBe("track");
    expect(fault({ ...tree, x: 62 + wide + 3 }, road())).toBeNull();
  });

  it("laisse une barrière la longer de près, pas la couper", () => {
    // (de face, sa longueur va vers la piste ; de profil, le long d'elle)
    expect(fault(one("palisade", 76, 0, { dir: 90 }), road())).toBeNull();
    expect(fault(one("palisade", 76, 0, { dir: 0 }), road())).toBe("track");
  });

  it("passe au-dessus des décors bas", () => {
    for (const level of [1, 2, 3]) {
      const deck = TRACK_LIFT + level * LEVEL_HEIGHT;
      for (const { id, high, scale, on } of DECORS) {
        if (on === "water") {
          continue;
        }
        const under = high * scale[2] + 10 <= deck;
        const found = fault(one(id, 0, 0), road(level));
        expect(found, `${id} sous le niveau ${level}`).toBe(
          under ? null : "track"
        );
      }
    }
  });

  it("passe sous une arche assez grande", () => {
    const arch = one("torii", 0, 0, { scale: 2 });
    expect(fault(arch, road())).toBeNull();
    expect(fault({ ...arch, scale: 1.2 }, road())).toBe("track");
    // (un pied sur la piste ; une piste trop haute pour elle)
    expect(fault({ ...arch, x: 40 }, road())).toBe("track");
    expect(fault(arch, road(1))).toBe("track");
  });
});

describe("l'eau, la lave, la pente", () => {
  const { x, y } = offShore(0, 0, 60);

  it("laisse la mer aux décors d'eau", () => {
    expect(fault(one("oak", x, y))).toBe("water");
    expect(fault(one("buoy", x, y))).toBeNull();
    expect(fault(one("fishHut", x, y))).toBeNull();
    const edge = offShore(0, 0, -3);
    expect(fault(one("fishHut", edge.x, edge.y))).toBeNull();
    expect(fault(one("house", edge.x, edge.y))).toBe("water");
    expect(fault(one("buoy", edge.x, edge.y))).toBe("dry");
  });

  it("connaît les lacs, la lave d'un volcan", () => {
    const lake = groundOf([], [newShape("lake", 300, 200, 1)]);
    expect(fault(one("lilyPads", 300, 200), lake)).toBeNull();
    expect(fault(one("bush", 300, 200), lake)).toBe("water");
    const crater = groundOf([], [newShape("volcano", 200, 200, 1)]);
    for (const kind of ["rock", "reeds", "lilyPads"]) {
      expect(fault(one(kind, 200, 200), crater)).toBe("lava");
    }
  });

  it("refuse un grand décor sur un bord d'à-pic, pas un petit sur une colline", () => {
    const hill = groundOf([], [newShape("hill", 300, 200, 1)]);
    expect(fault(one("pine", 390, 200), hill)).toBeNull();
    const cliff = groundOf([], [newShape("cliff", 300, 200, 1)]);
    const edge = 300 + newShape("cliff", 0, 0, 1).size / 2 - 8;
    expect(fault(one("marsDome", edge, 200), cliff)).toBe("steep");
    expect(fault(one("marsDome", 300, 200), cliff)).toBeNull();
  });
});

describe("le ponton", () => {
  const foot = offShore(0, -Math.PI / 2, -24).y;

  it("garde son pied et son quai libres", () => {
    expect(fault(one("flowers", 0, foot + 40))).toBe("landing");
    expect(fault(one("oak", 60, foot + 40))).toBe("landing");
    expect(fault(one("oak", 120, foot + 40))).toBeNull();
    expect(fault(one("buoy", -60, foot - 100))).toBe("landing");
    expect(fault(one("buoy", 200, foot - 100))).toBeNull();
  });
});

describe("les décors entre eux", () => {
  const house = one("house", 300, 200);

  it("ne se rentrent pas dedans", () => {
    const tree = one("oak", 310, 205, {}, 2);
    expect(fault(tree, BARREN, [house])).toBe("tight");
    expect(fault(one("flowers", 310, 205, {}, 2), BARREN, [house])).toBe(
      "tight"
    );
    expect(fault({ ...tree, x: 345 }, BARREN, [house])).toBeNull();
    // (lui-même, déplacé un peu : pas gêné par son ancienne place)
    expect(fault({ ...house, x: 304 }, BARREN, [house])).toBeNull();
  });

  it("se mêlent quand on les traverse, sans se doubler", () => {
    const grass = one("tallGrass", 300, 200);
    const more = one("flowers", 306, 200, {}, 2);
    expect(fault(more, BARREN, [grass])).toBeNull();
    expect(fault({ ...more, x: 301 }, BARREN, [grass])).toBe("tight");
  });

  it("se mettent bout à bout, en angle : des barrières, des haies", () => {
    for (const kind of ["fence", "hedge", "logWall"]) {
      const first = one(kind, 300, 200);
      const { foot } = decorInfo(kind);
      const half = (foot as readonly number[])[0] * first.scale;
      const next = one(kind, 300 + 2 * half, 200, {}, 2);
      expect(fault(next, BARREN, [first]), kind).toBeNull();
      const corner = one(kind, 300 + half, 200 + half, { dir: 90 }, 2);
      expect(fault(corner, BARREN, [first]), kind).toBeNull();
      expect(fault({ ...next, x: 300 + half }, BARREN, [first])).toBe("tight");
    }
  });

  it("s'arrêtent à la limite, les lourds plus tôt", () => {
    const many = (kind: string, count: number) =>
      Array.from({ length: count }, (_, k) =>
        one(kind, -700 + (k % 30) * 12, -400 + Math.floor(k / 30) * 12, {}, k)
      );
    const full = many("tallGrass", MAX_DECOR);
    expect(decorRoom(full)).toBe(MAX_DECOR);
    const next = one("oak", 300, 200, {}, 9999);
    expect(fault(next, BARREN, full)).toBe("full");
    expect(fault(next, BARREN, full.slice(1))).toBeNull();
    const heavy = one("grandstand", 300, 200, {}, 9999);
    expect(decorInfo("grandstand").room).toBeGreaterThan(1);
    expect(fault(heavy, BARREN, full.slice(1))).toBe("full");
    // (déplacer un décor d'une île pleine reste permis)
    expect(fault({ ...full[0], x: 300, y: 200 }, BARREN, full)).toBeNull();
  });

  it("ne sont pas trop de sortes à la fois", () => {
    const kinds = DECORS.filter(({ id }) => id !== "oak").slice(
      0,
      MAX_DECOR_KINDS
    );
    const others = kinds.map(({ id }, k) => one(id, -600, k * 8, {}, k + 1));
    const tree = one("oak", 300, 200, {}, 99);
    expect(fault(tree, BARREN, others)).toBe("kinds");
    expect(fault(tree, BARREN, others.slice(1))).toBeNull();
    const known = one(others[0].kind, 300, 200, {}, 99);
    expect(fault(known, BARREN, others)).toBeNull();
  });
});

describe("le décor sous le pointeur", () => {
  const { land } = BARREN;
  const tower = one("lighthouse", 0, 100, {}, 1);
  const bush = one("bush", 0, 60, {}, 2);
  const pebble = one("tallGrass", 200, 100, {}, 3);
  const all = [tower, bush, pebble];

  it("prend celui de devant, même visé par son sommet", () => {
    expect(decorAt(all, eye(0, 100), land)).toBe(tower);
    // (le haut du phare cache le buisson derrière lui)
    expect(decorAt(all, eye(0, 60), land)).toBe(tower);
    expect(decorAt([bush, pebble], eye(0, 60), land)).toBe(bush);
  });

  it("attrape un petit décor sans viser juste, rien dans le vide", () => {
    expect(decorAt(all, eye(206, 104), land)).toBe(pebble);
    expect(decorAt(all, eye(260, 104), land)).toBeNull();
    expect(decorAt(all, () => null, land)).toBeNull();
  });
});

describe("le pinceau qui sème", () => {
  const sowing: Sowing = {
    kind: "sakura",
    variant: 0,
    scale: 1,
    x: 60,
    y: 0,
    radius: 220,
    count: 12,
    seed: 5,
  };

  it("sème toujours pareil, autrement avec un autre tirage", () => {
    const ground = road();
    const trees = scatter(sowing, [], ground, 7);
    expect(trees).toHaveLength(12);
    expect(trees.map(({ id }) => id)).toEqual(
      Array.from({ length: 12 }, (_, k) => 7 + k)
    );
    expect(scatter(sowing, [], ground, 7)).toEqual(trees);
    expect(scatter({ ...sowing, seed: 6 }, [], ground, 7)).not.toEqual(trees);
    expect(new Set(trees.map(({ scale }) => scale)).size).toBeGreaterThan(6);
  });

  it("espace, respecte la piste, s'arrête quand il n'y a plus de place", () => {
    const ground = road();
    const first = scatter({ ...sowing, count: 200 }, [], ground, 1);
    expect(first.length).toBeGreaterThan(12);
    expect(first.length).toBeLessThan(200);
    for (const [k, tree] of first.entries()) {
      const others = first.filter((other) => other !== tree);
      expect(decorFault(tree, others, ground)).toBeNull();
      expect(Math.hypot(tree.x - sowing.x, tree.y - sowing.y)).toBeLessThan(
        sowing.radius + 1
      );
      for (const other of first.slice(k + 1)) {
        expect(Math.hypot(other.x - tree.x, other.y - tree.y)).toBeGreaterThan(
          20
        );
      }
    }
    const more = scatter(
      { ...sowing, kind: "flowers", count: 30 },
      first,
      ground,
      first.length + 1
    );
    expect(more).toHaveLength(30);
  });

  it("ne dépasse pas la limite de l'île", () => {
    const wide = { ...sowing, kind: "tallGrass", x: 0, radius: 600 };
    let grown: Decor[] = [];
    for (let seed = 0; seed < 4; seed++) {
      grown = [
        ...grown,
        ...scatter(
          { ...wide, count: 100, seed },
          grown,
          BARREN,
          1 + seed * 100
        ),
      ];
    }
    expect(decorRoom(grown)).toBe(MAX_DECOR);
  });
});

describe("les décors dans la région", () => {
  const base = { x: 15_360, y: 21_504, h: GRASS, coast: 0 };

  it("s'écrivent comme les décors de l'île", () => {
    const info = { propTypes: ["pine", "house", "crystal"] };
    const rows = decorProps(info, base, [
      one("house", 100.4, -50, { dir: 90, scale: 1.25 }),
      one("crystals", 0, 0, { variant: 2, dir: 180 }),
      // (absent de cette île-là)
      one("oak", 0, 0),
    ]);
    expect(rows).toEqual([
      [1, 15_460, 21_454, 125, 270, 0],
      [2, 15_360, 21_504, 100, 0, 4],
    ]);
  });

  it("regardent là où ils disent regarder", () => {
    // (island.ts : la façade d'un modèle, son +y, va vers (-sin, -cos) sur la carte)
    for (const [dir, x, y] of [
      [0, 0, 1],
      [90, 1, 0],
      [225, -Math.SQRT1_2, -Math.SQRT1_2],
    ]) {
      const [[, , , , rot]] = decorProps({ propTypes: ["house"] }, base, [
        one("house", 0, 0, { dir }),
      ]);
      const angle = (rot * Math.PI) / 180;
      expect(-Math.sin(angle)).toBeCloseTo(x, 5);
      expect(-Math.cos(angle)).toBeCloseTo(y, 5);
    }
  });

  it("couvrent ce que dit leur emprise, tournés avec leur cap", () => {
    const wall = one("palisade", 0, 0, { scale: 1 });
    expect(toDecor(wall, 20, 0)).toBeLessThan(0);
    expect(toDecor(wall, 0, 20)).toBeGreaterThan(10);
    expect(toDecor({ ...wall, dir: 90 }, 20, 0)).toBeGreaterThan(10);
    expect(toDecor({ ...wall, dir: 90 }, 0, 20)).toBeLessThan(0);
  });

  it("laisse partir ce que l'eau, la piste ou une paroi prend, garde le reste", () => {
    const house = newDecor("house", 0, 0, 1);
    const far = newDecor("oak", 600, 600, 2);
    const both = [house, far];
    expect(standing(both, BARREN)).toBe(both);
    const lake = newShape("lake", 0, 0, 1);
    expect(standing(both, groundOf([], [lake]))).toEqual([far]);
    const cliff = { ...newShape("cliff", 0, 0, 1), height: 400 };
    const { heights } = groundOf([], [cliff]).land;
    expect(Math.max(...heights)).toBeGreaterThan(GRASS + 100);
    // (une maison tous les 20 px, d'un bord à l'autre : celle de la paroi s'en va)
    const row = Array.from({ length: 41 }, (_, k) =>
      newDecor("house", 0, (k - 20) * 20, k + 1)
    );
    const left = standing(row, groundOf([], [cliff]));
    expect(left.length).toBeLessThan(row.length);
    expect(left.length).toBeGreaterThan(20);
  });
});
