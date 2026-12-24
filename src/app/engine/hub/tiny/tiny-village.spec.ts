import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { PlaceGrid } from "../carnet/carnet-detect";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { SHRINK_SCALE, TINY_WORLD } from "../progression/shrink";
import { clashes, driving, propsAround, readIsland } from "./island-bench";
import { TINY_CLEARINGS } from "./tiny-ground";
import { TINY_FOLK, tinyNpcs } from "./tiny-folk";
import {
  LAMPS,
  LampRound,
  ROUND_START,
  TINY_MEDALS,
  lampFree,
  tinyCoins,
  tinyMedal,
} from "./tiny-round";
import {
  capTop,
  fromVillage,
  inVillage,
  TINY_HOUSES,
  TINY_INSET,
  TINY_TREASURE,
  TINY_VILLAGE as V,
  TinyVillage,
  villageFloor,
  wallDepth,
} from "./tiny-village";
import {
  lampGlow,
  tinyFolkModel,
  villageInside,
  villageShell,
} from "./tiny-village-models";

const village = new TinyVillage();

const kart = (u: number, v: number, size: number): Racer => {
  const at = fromVillage(u, v);
  return {
    ...at,
    h: villageFloor(at.x, at.y),
    rotation: V.way,
    speed: 1,
    size,
    airborne: false,
  } as unknown as Racer;
};

/** Avance de (du, dv) s'il le peut, sinon en glissant le long du mur */
function go(racer: Racer, du: number, dv: number): boolean {
  const { u, v } = inVillage(racer.x, racer.y);
  for (const [a, b] of [
    [du, dv],
    [0, dv],
    [du, 0],
  ]) {
    const to = fromVillage(u + a, v + b);
    if ((a || b) && !village.blocks(racer, to.x, to.y)) {
      racer.x = to.x;
      racer.y = to.y;
      return true;
    }
  }
  return false;
}

type Spot = { u: number; v: number };
const CELL = 2;
/** Le chemin d'un point à l'autre au large des murs (parcours en largeur) */
function route(from: Spot, to: Spot): Spot[] {
  const key = (i: number, j: number) => `${i},${j}`;
  const cell = (s: Spot) =>
    [Math.round(s.u / CELL), Math.round(s.v / CELL)] as const;
  const [si, sj] = cell(to);
  const [gi, gj] = cell(from);
  const came = new Map<string, [number, number] | null>([[key(si, sj), null]]);
  const queue: [number, number][] = [[si, sj]];
  for (let head = 0; head < queue.length && !came.has(key(gi, gj)); head++) {
    const [i, j] = queue[head];
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      const [a, b] = [i + di, j + dj];
      if (
        !came.has(key(a, b)) &&
        Math.hypot(a, b) * CELL < 100 &&
        wallDepth(a * CELL, b * CELL, 2.6) <= 0
      ) {
        came.set(key(a, b), [i, j]);
        queue.push([a, b]);
      }
    }
  }
  const out: Spot[] = [];
  // (contre un mur : d'abord vers la place libre la plus proche)
  let at = came.get(key(gi, gj)) ?? null;
  if (!at) {
    let least = Infinity;
    for (const name of came.keys()) {
      const [i, j] = name.split(",").map(Number);
      const d = Math.hypot(i * CELL - from.u, j * CELL - from.v);
      if (d < least) {
        least = d;
        at = [i, j];
      }
    }
  }
  while (at) {
    out.push({ u: at[0] * CELL, v: at[1] * CELL });
    at = came.get(key(...at)) ?? null;
  }
  return [...out, to];
}

/** Tout droit de l'un à l'autre, sans frôler un mur */
const clear = (a: Spot, b: Spot): boolean => {
  const n = Math.ceil(Math.hypot(b.u - a.u, b.v - a.v));
  for (let k = 2; k <= n; k++) {
    const t = k / n;
    if (wallDepth(a.u + (b.u - a.u) * t, a.v + (b.v - a.v) * t, 2) > 0) {
      return false;
    }
  }
  return true;
};

describe("Chapeau-Bas, ses murs", () => {
  it("le grand kart n'y entre d'aucun côté, le petit seulement par le passage", () => {
    for (const size of [1, 0.7, SHRINK_SCALE]) {
      for (let k = 0; k < 144; k++) {
        const a = (k / 144) * Math.PI * 2;
        const racer = kart(Math.sin(a) * 100, -Math.cos(a) * 100, size);
        let least = 100;
        for (let i = 0; i < 260; i++) {
          const { u, v } = inVillage(racer.x, racer.y);
          const d = Math.hypot(u, v) || 1;
          go(racer, (-u / d) * 0.8, (-v / d) * 0.8);
          const now = inVillage(racer.x, racer.y);
          least = Math.min(least, Math.hypot(now.u, now.v));
        }
        const straight = Math.abs(Math.sin(a) * V.outer) < 3 && Math.cos(a) > 0;
        if (size === SHRINK_SCALE && straight) {
          expect(least, `${size} ${k}`).toBeLessThan(V.inner);
        } else if (size > SHRINK_SCALE) {
          expect(least, `${size} ${k}`).toBeGreaterThan(V.outer);
        }
        // (jamais dans un mur)
        const end = inVillage(racer.x, racer.y);
        expect(wallDepth(end.u, end.v, 0), `${size} ${k}`).toBeLessThanOrEqual(
          0
        );
      }
    }
  });

  it("jamais coincé : posé n'importe où, à toute taille, il en sort", () => {
    for (const size of [1, SHRINK_SCALE]) {
      for (let u = -72; u <= 72; u += 4) {
        for (let v = -72; v <= 72; v += 4) {
          if (Math.hypot(u, v) > V.outer + 2) {
            continue;
          }
          const racer = kart(u, v, size);
          // (huit caps : un au moins le rapproche de la place, ou du dehors)
          for (let i = 0; i < 130; i++) {
            const at = inVillage(racer.x, racer.y);
            // (vers le dehors dans la terre pour un grand, vers la place pour un petit)
            const depth = (p: number, q: number) =>
              size === 1
                ? V.outer + 2 - Math.hypot(p, q)
                : Math.hypot(u, v) < 18
                  ? wallDepth(p, q, TINY_INSET)
                  : Math.hypot(p, q);
            const now = depth(at.u, at.v);
            if (wallDepth(at.u, at.v, TINY_INSET) <= 0) {
              break;
            }
            let best = [0, 0, now];
            for (let k = 0; k < 16; k++) {
              const a = (k / 16) * Math.PI * 2;
              const [du, dv] = [Math.sin(a) * 0.6, Math.cos(a) * 0.6];
              const to = fromVillage(at.u + du, at.v + dv);
              const deep = depth(at.u + du, at.v + dv);
              if (!village.blocks(racer, to.x, to.y) && deep < best[2]) {
                best = [du, dv, deep];
              }
            }
            expect(best[2], `${size} ${u} ${v}`).toBeLessThan(now);
            go(racer, best[0], best[1]);
          }
          const at = inVillage(racer.x, racer.y);
          expect(
            wallDepth(at.u, at.v, TINY_INSET),
            `${size} ${u} ${v}`
          ).toBeLessThanOrEqual(0);
        }
      }
    }
  });

  it("de partout sur la place on rejoint le passage, large assez pour un petit kart", () => {
    let spots = 0;
    for (let u = -54; u <= 54; u += 6) {
      for (let v = -54; v <= 54; v += 6) {
        if (Math.hypot(u, v) < V.inner && wallDepth(u, v, 2.6) <= 0) {
          spots++;
          const way = route({ u, v }, { u: 0, v: -84 });
          expect(way.length, `${u} ${v}`).toBeGreaterThan(8);
        }
      }
    }
    expect(spots).toBeGreaterThan(100);
  });

  it("un lieu étroit, tout entier : on n'y regrandit pas", () => {
    for (let r = 0; r <= 68; r += 4) {
      for (let k = 0; k < 24; k++) {
        const at = fromVillage(Math.sin(k) * r, Math.cos(k) * r);
        const h = villageFloor(at.x, at.y);
        expect(village.inside(at.x, at.y, h)).toBe(true);
        expect(village.room(at.x, at.y, h)).toBe(false);
      }
    }
    const out = kart(0, -V.outer - 13, SHRINK_SCALE);
    expect(village.inside(out.x, out.y, out.h)).toBe(false);
    expect(village.room(out.x, out.y, out.h)).toBe(true);
    // (sur le chapeau : dehors)
    expect(village.inside(V.x, V.y, capTop(0))).toBe(false);
    expect(village.room(V.x, V.y, capTop(0))).toBe(true);
    expect(village.at(V.x, V.y, capTop(0) + 5)).toBe(capTop(0));
    expect(village.at(V.x, V.y, V.base)).toBeNaN();
  });

  it("devant le passage : un mot au grand, une aide au petit", () => {
    expect(village.refused(kart(0, -V.outer - 4, 1))).toBe(true);
    expect(village.refused(kart(0, -V.outer - 4, SHRINK_SCALE))).toBe(false);
    const racer = kart(6, -V.outer - 8, SHRINK_SCALE);
    const aim = village.aim(racer)!;
    const at = inVillage(racer.x + aim.dx, racer.y + aim.dy);
    expect(at.u).toBeLessThan(6);
    expect(at.v).toBeCloseTo(-V.outer - 8);
    expect(village.aim(kart(6, -V.outer - 8, 1))).toBeNull();
  });

  it("la caméra ne passe pas dans un mur", () => {
    for (let u = -54; u <= 54; u += 6) {
      for (let v = -68; v <= 54; v += 6) {
        if (wallDepth(u, v, 1.2) > 0 || Math.hypot(u, v) > V.outer) {
          continue;
        }
        for (let turn = 0; turn < 360; turn += 45) {
          const at = fromVillage(u, v);
          const a = (turn * Math.PI) / 180;
          const h = villageFloor(at.x, at.y);
          const eye = {
            x: at.x + Math.sin(a) * 5,
            y: -(at.y + Math.cos(a) * 5),
            z: h + 9,
          };
          village.keepCamera({ ...at, h }, eye);
          const e = inVillage(eye.x, -eye.y);
          expect(wallDepth(e.u, e.v, 0.6), `${u} ${v} ${turn}`).toBeLessThan(
            0.01
          );
        }
      }
    }
  });
});

describe("Chapeau-Bas, ce qu'on y trouve", () => {
  it("habitants, lampions, départ et trésor à l'écart des murs et les uns des autres", () => {
    expect(TINY_FOLK.length).toBeGreaterThanOrEqual(4);
    expect(TINY_FOLK.length).toBeLessThanOrEqual(6);
    for (const one of TINY_FOLK) {
      expect(wallDepth(one.u, one.v, 0.8), one.id).toBeLessThanOrEqual(0);
      expect(Math.hypot(one.u, one.v), one.id).toBeLessThan(V.inner);
      expect(one.lines.length).toBeGreaterThan(2);
      for (const line of one.lines) {
        expect(line.length, line).toBeLessThan(120);
      }
      for (const lamp of LAMPS) {
        expect(
          Math.hypot(one.u - lamp.u, one.v - lamp.v),
          one.id
        ).toBeGreaterThan(3);
      }
    }
    expect(new Set(tinyNpcs().map((one) => one.id)).size).toBe(
      TINY_FOLK.length
    );
    for (const lamp of LAMPS) {
      expect(lampFree(lamp), JSON.stringify(lamp)).toBe(true);
      expect(Math.hypot(lamp.u, lamp.v)).toBeLessThan(V.inner);
    }
    expect(
      wallDepth(ROUND_START.u, ROUND_START.v, ROUND_START.r)
    ).toBeLessThanOrEqual(0);
    // (jamais lancé en entrant tout droit)
    expect(ROUND_START.u - ROUND_START.r).toBeGreaterThan(V.gate);
    expect(
      wallDepth(TINY_TREASURE.u, TINY_TREASURE.v, 1.5)
    ).toBeLessThanOrEqual(0);
  });

  it("les médailles et leurs pièces, une seule fois chacune", () => {
    const [gold, silver, bronze] = TINY_MEDALS;
    expect(tinyMedal(gold.time)).toBe("or");
    expect(tinyMedal(silver.time)).toBe("argent");
    expect(tinyMedal(bronze.time + 0.1)).toBeNull();
    expect(tinyCoins(bronze.time, null)).toBe(80);
    expect(tinyCoins(gold.time, bronze.time)).toBe(450);
    expect(tinyCoins(gold.time, gold.time)).toBe(0);
  });

  it("la tournée : le bouton la lance, la sortie l'arrête, sans repartir d'elle-même", () => {
    const run = new LampRound();
    expect(run.step(0, -40, 0.1)).toBeNull();
    expect(run.step(ROUND_START.u, ROUND_START.v, 0.1)).toBe("start");
    expect(run.step(LAMPS[0].u, LAMPS[0].v, 0.1)).toBe("lamp");
    expect(run.step(LAMPS[0].u, LAMPS[0].v, 0.1)).toBeNull();
    expect(run.step(0, -80, 0.1)).toBe("lost");
    expect(run.count).toBe(0);
    expect(run.step(ROUND_START.u, ROUND_START.v, 0.1)).toBeNull();
    run.step(0, -40, 0.1);
    expect(run.step(ROUND_START.u, ROUND_START.v, 0.1)).toBe("start");
    let last = null;
    for (const lamp of LAMPS) {
      last = run.step(lamp.u, lamp.v, 0.1);
    }
    expect(last).toBe("end");
    expect(run.count).toBe(LAMPS.length);
  });

  it("le carnet : trouvé de l'intérieur, jamais du dehors ni du chapeau", () => {
    const place = CARNET_PLACES.find((one) => one.id === V.id)!;
    expect(place.apart).toBe(true);
    const grid = new PlaceGrid(CARNET_PLACES);
    const found = (u: number, v: number, h: number) => {
      const { x, y } = fromVillage(u, v);
      return grid
        .near(x, y, h)
        .some((hit) => CARNET_PLACES[hit.place].id === V.id);
    };
    expect(found(0, -40, V.base)).toBe(true);
    expect(found(0, -40, capTop(40))).toBe(false);
    for (let k = 0; k < 36; k++) {
      expect(found(Math.sin(k) * 72, Math.cos(k) * 72, V.base)).toBe(false);
    }
  });

  it("léger : moins de 15 000 triangles de près, 700 de loin, rien sous le sol dessiné", () => {
    const count = (geometry: ReturnType<typeof lampGlow>) => {
      const n = geometry.getAttribute("position").count / 3;
      const { array } = geometry.getAttribute("position");
      expect(array.every((one) => Number.isFinite(one))).toBe(true);
      geometry.dispose();
      return n;
    };
    const folk = TINY_FOLK.map((one) => count(tinyFolkModel(one)));
    const near =
      count(villageShell(true)) +
      count(villageInside()) +
      count(lampGlow()) * LAMPS.length +
      folk.reduce((a, b) => a + b, 0);
    expect(near).toBeLessThan(15_000);
    expect(count(villageShell(false))).toBeLessThan(700);
  });
});

describe("Chapeau-Bas sur la vraie île", () => {
  let island: Island;
  let terrain: TunnelTerrain;
  let read: (name: string) => unknown;

  beforeAll(async () => {
    ({ island, read } = await readIsland([{ x: V.x, y: V.y, r: 300 }]));
    terrain = new TunnelTerrain(island);
  }, 60_000);

  it("sur un sol plat du bon biome, hors des routes et de l'eau", () => {
    for (let u = -120; u <= 120; u += 5) {
      for (let v = -120; v <= 120; v += 5) {
        const r = Math.hypot(u, v);
        const { x, y } = fromVillage(u, v);
        if (r > 120) {
          continue;
        }
        if (r <= V.cap) {
          expect(
            Math.abs(terrain.heightAt(x, y) - villageFloor(x, y)),
            `${u} ${v}`
          ).toBeLessThan(0.6);
        }
        expect(island.isRoad(x, y)).toBe(false);
        expect(island.isWater(x, y)).toBe(false);
        expect(island.waterDepth(x, y)).toBeLessThanOrEqual(0);
        expect(r < 98 && island.solidAt(x, y), `${u} ${v}`).toBe(false);
        expect(island.biomeAt(x, y).id).toBe(V.biome);
      }
    }
  });

  it("aucun décor dessous, la clairière vide", () => {
    const [{ x, y, r }] = TINY_CLEARINGS;
    expect(propsAround(island, x, y, r)).toEqual([]);
    expect(propsAround(island, x, y, 400).length).toBeGreaterThan(0);
  });

  it("hors des domaines des circuits, des arènes, des toits, des défis, des parois et des autres lieux", () => {
    expect(clashes(island, read, { x: V.x, y: V.y, r: V.cap, own: [V.id] })) //
      .toEqual([]);
  });

  it("se conduit : on entre de travers, la Tournée se gagne, on prend le trésor, on ressort", () => {
    const { service, drivers } = driving(read);
    terrain.nooks = village;
    service.terrain = terrain;
    service.obstacle = (one, x, y) => village.blocks(one, x, y);
    const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
    // (l'ordre d'un tour de village)
    const order = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
    const times: number[] = [];
    for (const [side, slant] of [
      [0, 0],
      [5, -12],
      [-5, 12],
    ]) {
      const at = fromVillage(side, -110);
      const racer = gridRacer(
        [],
        Difficulty.cc100,
        drivers[0],
        at,
        V.way + slant,
        {}
      );
      racer.x = racer.prevX = at.x;
      racer.y = racer.prevY = at.y;
      racer.size = SHRINK_SCALE;
      terrain.attend(V.base);
      service.resetHeight(racer);
      let stuck = 0;
      let backing = false;
      let k = 0;
      const drive = (goal: Spot, done: () => boolean) => {
        const until = k + 60 * 30;
        for (; k < until && !done(); k++) {
          const me = inVillage(racer.x, racer.y);
          const way = route(me, goal);
          const next =
            [...way].reverse().find((one) => clear(me, one)) ?? way[0];
          const to = fromVillage(next.u, next.v);
          const aim =
            (Math.atan2(to.x - racer.x, to.y - racer.y) * 180) / Math.PI;
          const left = wrap(aim - racer.rotation);
          // (trop de travers : il recule en se tournant)
          backing = Math.abs(left) > (backing ? 25 : 75);
          terrain.attend(racer.h);
          const [px, py] = [racer.x, racer.y];
          service.move(
            racer,
            backing ? MoveAction.go_backward : MoveAction.go_forward
          );
          service.rotate(
            racer,
            Math.abs(left) < 4
              ? RotateDirection.front
              : left > 0
                ? RotateDirection.left
                : RotateDirection.right
          );
          service.updateHeight(racer);
          const aid = village.aim(racer);
          if (
            aid &&
            !service.blocked(racer, racer.x + aid.dx, racer.y + aid.dy)
          ) {
            racer.x += aid.dx;
            racer.y += aid.dy;
          }
          stuck = Math.hypot(racer.x - px, racer.y - py) < 0.02 ? stuck + 1 : 0;
          expect(stuck, `coincé ${me.u} ${me.v}`).toBeLessThan(90);
        }
        expect(done(), `${side} : ${goal.u} ${goal.v}`).toBe(true);
      };
      const spot = () => inVillage(racer.x, racer.y);
      drive({ u: 0, v: -40 }, () => spot().v > -46);
      const run = new LampRound();
      const step = () => {
        const { u, v } = spot();
        run.step(u, v, 1 / 60);
        return run.running;
      };
      // (l'élan pris à gauche de l'entrée)
      drive({ u: -18, v: -34 }, () => spot().u < -14);
      drive(ROUND_START, step);
      for (const lamp of order) {
        drive(LAMPS[lamp], () => {
          step();
          return run.lit[lamp];
        });
      }
      expect(run.running).toBe(false);
      times.push(run.time);
      drive(TINY_TREASURE, () => village.treasureAt(racer));
      drive({ u: 0, v: -90 }, () => village.room(racer.x, racer.y, racer.h));
    }
    service.terrain = null;
    service.obstacle = null;
    // (le pilote d'essai, sans dérapage : autour de 9 s, l’argent ; l'or se cherche)
    for (const time of times) {
      expect(tinyMedal(time)).toBe("argent");
    }
  }, 120_000);

  it("le dessus du chapeau porte qui s'y pose ; dessous, le sol reste celui de l'île", () => {
    terrain.nooks = village;
    terrain.attend(capTop(30) + 5);
    expect(terrain.heightAt(V.x + 30 * TINY_WORLD, V.y)).toBeCloseTo(
      capTop(30)
    );
    terrain.attend(V.base);
    expect(
      Math.abs(
        terrain.heightAt(V.x + 30 * TINY_WORLD, V.y) -
          villageFloor(V.x + 30 * TINY_WORLD, V.y)
      )
    ).toBeLessThan(0.6);
    expect(TINY_HOUSES.length).toBeGreaterThan(5);
  });
});
