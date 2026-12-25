import { TestBed } from "@angular/core/testing";
import { type BufferGeometry, Scene } from "three";
import { Driver } from "../../models/driver";
import type { Racer } from "../../models/racer";
import { DriverService } from "../../services/driver.service";
import { RacerService } from "../../services/racer.service";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { SHRINK_SCALE, TINY_WORLD } from "../progression/shrink";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { type Spot, alongLine } from "../tiny/hollow";
import { RoamBench } from "../tiny/testing/roam-bench";
import { HubOldTree } from "./hub-oldtree";
import { inTheWay } from "../testing/hollow-rays";
import {
  at as drawnAt,
  insectModel,
  treeInside,
  treeShell,
} from "./old-tree-models";
import { ANT_TRAIL, ROOT_FOLK } from "./tree-folk";
import {
  AMBER,
  AMBER_TREASURE,
  ANTS,
  BRANCH,
  CRACK,
  DROP,
  FLOORS,
  MOUTH,
  OLD_TREE as T,
  OldTree,
  ROOT_SOLIDS,
  SHAFT,
  SHAFT2,
  TREE_CLEARING,
  TREE_HOLLOW,
  TREE_WALLS,
  VILLAGE,
  barkDepth,
  fromTree,
  inTree,
  treeH,
  treeZ,
} from "./old-tree";

const tree = new OldTree();
const [F0, F1, F2] = FLOORS;
const at = (a: number, r: number): Spot => [Math.sin(a) * r, -Math.cos(a) * r];

/** Le chemin de tous : de la fente à la branche */
const IN: Spot[] = [
  at(CRACK, 300),
  at(CRACK, 236),
  [-46, -168],
  [-32, -150],
  [0, -140],
  [38, -146],
  [74, -132],
  [100, -96],
  [DROP.u, DROP.v],
  [142, 0],
  [132, 48],
  [100, 82],
  [VILLAGE.u + 34, VILLAGE.v - 18],
];
const TO_ANTS: Spot[] = [
  [64, 134],
  [36, 150],
  [VILLAGE.u - 40, VILLAGE.v + 26],
  [-52, 158],
  [-92, 142],
  [ANTS.u + 6, ANTS.v + 20],
];
const TO_AMBER: Spot[] = [
  [-122, 80],
  [-146, 56],
  [-178, 30],
  [AMBER_TREASURE.u, AMBER_TREASURE.v],
];
const FROM_AMBER: Spot[] = [
  [-178, 30],
  [-150, 52],
  [ANTS.u + 24, ANTS.v - 22],
  [-94, 26],
  [SHAFT.u - 24, SHAFT.v + 6],
];

describe("Les racines du vieil arbre, leurs murs", () => {
  const kart = (u: number, v: number, z: number, size: number) =>
    ({
      ...fromTree(u, v),
      h: treeH(z),
      rotation: 0,
      speed: 1,
      size,
      airborne: false,
    }) as unknown as Racer;

  /** Il sort du bois, un pas après l'autre, là où `score` monte */
  const leaves = (
    racer: Racer,
    score: (q: { u: number; v: number }) => number
  ): boolean => {
    const size = racer.size!;
    for (let i = 0; i < 700; i++) {
      const p = inTree(racer.x, racer.y);
      if (
        barkDepth(p.u, p.v, F0 + 3, 10 * size) <= 0 ||
        (size < 1 && TREE_HOLLOW.clear(p.u, p.v, F0 + 3) > 1.6)
      ) {
        return true;
      }
      let best = score(p);
      let go: { x: number; y: number } | null = null;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const q = { u: p.u + Math.sin(a), v: p.v + Math.cos(a) };
        const to = fromTree(q.u, q.v);
        if (score(q) > best && !tree.blocks(racer, to.x, to.y)) {
          best = score(q);
          go = to;
        }
      }
      if (!go) {
        return false;
      }
      racer.x = go.x;
      racer.y = go.y;
    }
    return false;
  };

  it("un grand kart n'y entre d'aucun côté ; un petit seulement par la fente", () => {
    for (const size of [1, 0.6, SHRINK_SCALE]) {
      let entered = 0;
      for (let k = 0; k < 360; k++) {
        const a = (k / 360) * Math.PI * 2;
        const racer = kart(...at(a, 540), 0, size);
        for (let i = 0; i < 500; i++) {
          const { u, v } = inTree(racer.x, racer.y);
          const r = Math.hypot(u, v) || 1;
          const to = fromTree(u - (u / r) * 1.2, v - (v / r) * 1.2);
          if (tree.blocks(racer, to.x, to.y)) {
            break;
          }
          racer.x = to.x;
          racer.y = to.y;
        }
        const { u, v } = inTree(racer.x, racer.y);
        if (barkDepth(u, v, 3, -4) > 0) {
          entered++;
          expect(size, `${k}`).toBe(SHRINK_SCALE);
          expect(Math.abs(a - Math.PI * 2 - CRACK), `${k}`).toBeLessThan(0.05);
        }
      }
      expect(entered > 0).toBe(size === SHRINK_SCALE);
    }
  });

  it("la fente : moins de deux pixels et demi de haut, trois de large, pour un kart de dix", () => {
    expect(MOUTH.tall * TINY_WORLD).toBeLessThan(2.5);
    expect(MOUTH.half * 2 * TINY_WORLD).toBeLessThan(3);
    expect(T.top * TINY_WORLD).toBeGreaterThan(250);
  });

  it("partout dedans, un lieu étroit : on n'y regrandit pas ; la branche non plus", () => {
    for (const floor of FLOORS) {
      for (let u = -210; u <= 210; u += 7) {
        for (let v = -210; v <= 210; v += 7) {
          if (
            TREE_HOLLOW.clear(u, v, floor + 3) < 1.6 ||
            barkDepth(u, v, floor + 3, 0) < 4
          ) {
            continue;
          }
          const { x, y } = fromTree(u, v);
          expect(tree.inside(x, y, treeH(floor)), `${floor} ${u} ${v}`).toBe(
            true
          );
          expect(tree.room(x, y, treeH(floor))).toBe(false);
        }
      }
    }
    for (const spot of BRANCH.points.slice(2)) {
      const { x, y } = fromTree(...spot);
      expect(tree.at(x, y, treeH(F2))).toBeCloseTo(treeH(F2));
      expect(tree.room(x, y, treeH(F2))).toBe(false);
      expect(tree.room(x, y, treeH(F2 - 30))).toBe(true);
      expect(tree.at(x, y, treeH(F2 - 30))).toBeNaN();
    }
  });

  it("jamais coincé : posé dans le bois à toute taille, il en sort", () => {
    for (const size of [1, SHRINK_SCALE]) {
      for (let u = -250; u <= 250; u += 14) {
        for (let v = -250; v <= 250; v += 14) {
          // (un grand posé dans une galerie : il rapetisse, shrink.ts)
          if (size === 1 && TREE_HOLLOW.clear(u, v, F0 + 3) > 0) {
            continue;
          }
          // (un chemin au moins : vers la galerie d'à côté, ou vers le dehors)
          const ways = [
            (q: { u: number; v: number }) => Math.hypot(q.u, q.v),
            (q: { u: number; v: number }) => -barkDepth(q.u, q.v, F0 + 3, 1),
            (q: { u: number; v: number }) =>
              TREE_HOLLOW.clear(q.u, q.v, F0 + 3),
          ];
          expect(
            ways.some((score) => leaves(kart(u, v, F0, size), score)),
            `${size} : ${u} ${v}`
          ).toBe(true);
        }
      }
    }
  });

  it("la caméra reste hors du bois", () => {
    for (const floor of FLOORS) {
      for (let u = -200; u <= 200; u += 11) {
        for (let v = -200; v <= 200; v += 11) {
          if (
            TREE_HOLLOW.clear(u, v, floor + 3) < 2 ||
            barkDepth(u, v, floor, 0) < 0
          ) {
            continue;
          }
          for (let k = 0; k < 8; k++) {
            const from = fromTree(u, v);
            const a = (k * Math.PI) / 4;
            const eye = {
              x: from.x + Math.sin(a) * 3,
              y: -(from.y + Math.cos(a) * 3),
              z: treeH(floor) + 1.6,
            };
            tree.keepCamera({ ...from, h: treeH(floor) }, eye);
            const p = inTree(eye.x, -eye.y);
            const z = treeZ(eye.z);
            expect(
              Math.max(
                TREE_HOLLOW.clear(p.u, p.v, z),
                -barkDepth(p.u, p.v, z, 0)
              ),
              `${floor} ${u} ${v} ${k}`
            ).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});

describe("Le vieil arbre dessiné, son peuple", () => {
  const triangles = (geometry: BufferGeometry) =>
    geometry.getAttribute("position").count / 3;

  it("de la dernière galerie à la branche : aucun muret à la sortie de l'écorce", () => {
    const drawn = [treeInside(), treeShell(true)];
    const spots = BRANCH.points
      .slice(0, 3)
      .map(([u, v]) => [u, v, FLOORS[2]] as const);
    for (const [k, from] of spots.slice(0, -1).entries()) {
      expect(
        inTheWay(
          drawn,
          from,
          spots[k + 1],
          { half: 5, low: 1, high: 9 },
          drawnAt
        )
      ).toEqual([]);
    }
  });

  it("le budget : de près, dedans, de loin", () => {
    expect(triangles(treeShell(true))).toBeLessThan(7500);
    expect(triangles(treeInside())).toBeLessThan(29_000);
    expect(triangles(treeShell(false))).toBeLessThan(1800);
    for (const one of ROOT_FOLK) {
      expect(triangles(insectModel(one))).toBeLessThan(400);
    }
  });

  it("chacun debout dans une salle, sur la branche, jamais dans le chemin d'un mur", () => {
    for (const one of ROOT_FOLK) {
      if (one.level === 0) {
        expect(TREE_HOLLOW.clear(one.u, one.v, F0 + 5), one.id).toBeGreaterThan(
          3
        );
      } else {
        expect(
          alongLine(BRANCH.points, one.u, one.v).away,
          one.id
        ).toBeLessThan(BRANCH.half);
      }
      expect(one.lines.length, one.id).toBeGreaterThan(2);
      for (const solid of ROOT_SOLIDS) {
        expect(
          Math.hypot(one.u - solid.u, one.v - solid.v),
          one.id
        ).toBeGreaterThan(solid.r + 2);
      }
    }
  });

  it("les ouvrières suivent leur tour sans traverser un mur ni une maison", () => {
    for (const [k, [u, v]] of ANT_TRAIL.entries()) {
      const [nu, nv] = ANT_TRAIL[(k + 1) % ANT_TRAIL.length];
      for (let t = 0; t < 1; t += 0.1) {
        const [x, y] = [u + (nu - u) * t, v + (nv - v) * t];
        expect(TREE_HOLLOW.clear(x, y, F0 + 3), `${x} ${y}`).toBeGreaterThan(1);
        for (const one of ROOT_SOLIDS) {
          expect(
            Math.hypot(x - one.u, y - one.v),
            `${one.kind} ${x} ${y}`
          ).toBeGreaterThan(one.r);
        }
      }
    }
  });

  it("le trésor une seule fois ; on se parle à son étage", () => {
    let found = false;
    const won: string[] = [];
    const hub = new HubOldTree({
      claim: () => !found && (found = true),
      found: () => found,
      award: (name) => won.push(name),
      refuse: () => won.push("refus"),
      chest: () => undefined,
    });
    const [near, far] = [new Scene(), new Scene()];
    hub.show(near, far, 2600);
    const kart = {
      ...fromTree(AMBER_TREASURE.u, AMBER_TREASURE.v),
      h: treeH(F0),
      rotation: 0,
      speed: 0,
      size: SHRINK_SCALE,
      airborne: false,
    } as unknown as Racer;
    hub.tick(kart);
    hub.tick(kart);
    expect(won).toEqual([AMBER_TREASURE.name]);
    expect(hub.talker?.npcs.length).toBe(4);
    Object.assign(kart, fromTree(...BRANCH.points[2]), { h: treeH(F2) });
    hub.tick(kart);
    expect(hub.talker?.npcs.map((one) => one.id)).toEqual(["racines-grillon"]);
    expect(hub.zoneName(false)).toBe(T.name);
    hub.render(0.02, kart.x, kart.y, treeH(F2));
    hub.render(0.02, T.x + 3000, T.y, 100);
    hub.hide();
    expect(near.children.length + far.children.length).toBe(0);
    expect(hub.blocks(kart, T.x, T.y)).toBe(false);
  });

  it("les départs d'essai sont posés sur du libre", () => {
    for (const [name, spot] of Object.entries(HubOldTree.spots())) {
      const z = treeZ(spot.h);
      const { u, v } = inTree(spot.x, spot.y);
      expect(
        barkDepth(u, v, z + 3, 0) <= 0 || TREE_HOLLOW.clear(u, v, z + 5) > 3,
        name
      ).toBe(true);
    }
  });
});

describe("Les racines du vieil arbre sur la vraie île", () => {
  let island: Island;
  let terrain: TunnelTerrain;
  let read: (name: string) => unknown;
  let service: RacerService;
  let drivers: Driver[];

  vi.setConfig({ testTimeout: 60_000 });

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ x: T.x, y: T.y, r: 400 }]));
  }, 60_000);

  beforeEach(() => {
    ({ service, drivers } = driving(read));
    terrain = new TunnelTerrain(island);
    terrain.nooks = tree;
    service.terrain = terrain;
    service.obstacle = (one, x, y) => tree.blocks(one, x, y);
  });

  const bench = (who = 0) =>
    new RoamBench(
      service,
      TestBed.inject(DriverService),
      terrain,
      tree,
      drivers[who]
    );

  it("sur un sol plat du bon biome, hors des routes et de l'eau, la clairière vide", () => {
    let [low, high] = [Infinity, -Infinity];
    for (let u = -500; u <= 500; u += 20) {
      for (let v = -500; v <= 500; v += 20) {
        const r = Math.hypot(u, v);
        const { x, y } = fromTree(u, v);
        if (r > 500) {
          continue;
        }
        expect(island.isRoad(x, y)).toBe(false);
        expect(island.isWater(x, y)).toBe(false);
        // (au bord de la forêt : de la prairie, on le voit)
        expect(["forest", "meadow"]).toContain(island.biomeAt(x, y).id);
        if (r < 262) {
          expect(island.biomeAt(x, y).id).toBe(T.biome);
          const h = island.heightAt(x, y);
          low = Math.min(low, h);
          high = Math.max(high, h);
        }
      }
    }
    // (le sol de l'île ne perce jamais celui des galeries)
    expect(high).toBeLessThan(treeH(F0) - 0.4);
    expect(low).toBeGreaterThan(T.base - 1);
    const mouth = fromTree(...at(CRACK, MOUTH.r + 6));
    expect(island.heightAt(mouth.x, mouth.y)).toBeCloseTo(T.base, 1);
    expect(
      propsAround(island, T.x, T.y, TREE_CLEARING.r).map((one) => one.type)
    ).toEqual([]);
  });

  it("hors des circuits, des arènes, des toits, des défis, des parois et des autres lieux", () => {
    expect(
      clashes(island, read, {
        x: T.x,
        y: T.y,
        r: T.reach * TINY_WORLD,
        own: [T.id],
      })
    ).toEqual([]);
  });

  /** Suit les points, l'un après l'autre */
  const follow = (
    kart: RoamBench,
    path: readonly Spot[],
    near = 9,
    seconds = 30
  ) => {
    kart.still = 0;
    for (const [u, v] of path) {
      const to = fromTree(u, v);
      const until = kart.ticks + seconds * 60;
      for (;;) {
        const p = inTree(kart.racer.x, kart.racer.y);
        if (Math.hypot(p.u - u, p.v - v) < near) {
          break;
        }
        const where = `vers ${u} ${v}, à ${p.u.toFixed(0)} ${p.v.toFixed(0)}`;
        expect(kart.ticks, where).toBeLessThan(until);
        expect(kart.still, `coincé ${where}`).toBeLessThan(60);
        kart.toward(to.x, to.y);
      }
    }
  };

  it("en 200cc, le parcours entier : la fente, le village, l'ambre, les deux puits, la branche, le saut", () => {
    for (const [slant, who] of [
      [0, 0],
      [14, 3],
      [-14, 5],
      [28, 8],
      [-28, 11],
      [20, 1],
      [-20, 7],
      [5, 9],
    ]) {
      const kart = bench(who);
      const { racer } = kart;
      const from = fromTree(...at(CRACK, 420));
      kart.put(from.x, from.y, T.way - MOUTH.way + slant, T.base);
      kart.step({ shrink: true });
      for (let k = 0; k < 20; k++) {
        kart.step({});
      }
      expect(racer.size).toBeCloseTo(SHRINK_SCALE);
      follow(kart, [...IN, ...TO_ANTS]);
      expect(tree.treasureAt(racer)).toBe(false);
      follow(kart, TO_AMBER, 6);
      expect(tree.treasureAt(racer)).toBe(true);
      follow(kart, FROM_AMBER);
      // (ses huit secondes sont finies depuis longtemps : il attend la sortie)
      expect(kart.events).toContain("waits");
      expect(kart.events).not.toContain("grow");
      const climb = (wall: number, floor: number) => {
        const to = TREE_WALLS[wall];
        kart.events.length = 0;
        const until = kart.ticks + 60 * 20;
        while (!kart.events.includes("top") && kart.ticks < until) {
          kart.toward(to.x, to.y, kart.climb.on ? { steer: 0 } : {});
        }
        expect(kart.events.splice(0)).toEqual(
          expect.arrayContaining(["grip", "top"])
        );
        expect(treeZ(racer.h)).toBeCloseTo(floor, 0);
      };
      climb(0, F1);
      follow(kart, [
        [38, -6],
        [64, 14],
        [70, 50],
        [48, 84],
        [SHAFT2.u + 16, SHAFT2.v],
      ]);
      expect(treeZ(racer.h)).toBeCloseTo(F1, 0);
      climb(1, F2);
      follow(kart, BRANCH.points);
      expect(racer.size).toBeCloseTo(SHRINK_SCALE);
      const [u, v] = BRANCH.points.at(-1)!;
      const beyond = fromTree(u + 60, v + 180);
      const until = kart.ticks + 60 * 12;
      do {
        kart.toward(beyond.x, beyond.y);
      } while ((racer.airborne || racer.size !== 1) && kart.ticks < until);
      expect(kart.events).toContain("grow");
      expect(racer.size).toBe(1);
      expect(Math.abs(racer.h - T.base)).toBeLessThan(3);
      expect(tree.room(racer.x, racer.y, racer.h)).toBe(true);
    }
  });

  it("sans les griffes : pas plus haut que le premier puits, et l'on ressort par la fente", () => {
    const kart = bench();
    const { racer } = kart;
    const from = fromTree(SHAFT.u - 20, SHAFT.v);
    kart.put(from.x, from.y, T.way + 90, treeH(F0));
    kart.powers.climb = false;
    for (let k = 0; k < 240; k++) {
      kart.toward(TREE_WALLS[0].x, TREE_WALLS[0].y);
      expect(treeZ(racer.h)).toBeLessThan(F0 + 3);
    }
    expect(racer.size).toBeCloseTo(SHRINK_SCALE);
    expect(kart.events).toContain("refused");
    follow(kart, [
      [SHAFT.u - 4, SHAFT.v + 26],
      [2, 52],
      [VILLAGE.u - 22, VILLAGE.v - 48],
      [VILLAGE.u + 8, VILLAGE.v - 30],
      ...IN.slice(1).reverse(),
      at(CRACK, 330),
    ]);
    expect(racer.size).toBeGreaterThan(SHRINK_SCALE);
  });

  it("sans rapetisser : dehors, contre l'écorce", () => {
    const kart = bench();
    kart.powers.shrink = false;
    const from = fromTree(...at(CRACK, 480));
    kart.put(from.x, from.y, T.way - MOUTH.way, T.base);
    let told = false;
    for (let k = 0; k < 400; k++) {
      kart.toward(...(Object.values(fromTree(0, 0)) as [number, number]));
      const p = inTree(kart.racer.x, kart.racer.y);
      expect(barkDepth(p.u, p.v, 3, 0)).toBeLessThan(0);
      told ||= tree.refused(kart.racer);
    }
    expect(told).toBe(true);
    expect(kart.racer.size).toBe(1);
  });

  it("au hasard dans les galeries, jamais hors d'elles, jamais bloqué", () => {
    const kart = bench();
    const { racer } = kart;
    let seed = 7;
    const random = () =>
      (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    for (const [u, v, z] of [
      [DROP.u, DROP.v, F0],
      [VILLAGE.u, VILLAGE.v - 20, F0],
      [AMBER.u, AMBER.v, F0],
      [64, 14, F1],
      [SHAFT2.u, SHAFT2.v, F1],
    ]) {
      const from = fromTree(u, v);
      kart.put(from.x, from.y, random() * 360, treeH(z));
      racer.size = SHRINK_SCALE;
      let far = 0;
      for (let k = 0; k < 40; k++) {
        const keys = {
          gas: random() < 0.75,
          back: false,
          steer: Math.round(random() * 2 - 1),
          jump: random() < 0.2,
        };
        keys.back = !keys.gas;
        const [x, y] = [racer.x, racer.y];
        for (let i = 0; i < 45; i++) {
          kart.step(keys);
          const p = inTree(racer.x, racer.y);
          const zz = Math.max(0, treeZ(racer.h)) + 3;
          const ok =
            barkDepth(p.u, p.v, zz, 0) <= 0 ||
            kart.climb.on ||
            TREE_HOLLOW.clear(p.u, p.v, zz) > 0 ||
            alongLine(BRANCH.points, p.u, p.v).away < BRANCH.half;
          expect(ok, `${u} ${v} : ${p.u} ${p.v} ${zz}`).toBe(true);
        }
        far = Math.max(far, Math.hypot(racer.x - x, racer.y - y));
      }
      expect(far, `${u} ${v}`).toBeGreaterThan(3);
    }
  });

  it("les maisons laissent passer, loin du chemin", () => {
    for (const one of ROOT_SOLIDS) {
      for (const path of [IN, TO_ANTS, TO_AMBER, FROM_AMBER]) {
        expect(
          alongLine(path, one.u, one.v).away,
          `${one.kind} ${one.u}`
        ).toBeGreaterThan(one.r + 3);
      }
    }
  });
});
