import { TestBed } from "@angular/core/testing";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { MoveAction, Racer, RotateDirection } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { decodeBossArenas } from "../boss/boss-catalog";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { CHALLENGES } from "../challenges/challenge-catalog";
import { TunnelTerrain } from "../hub-tunnels";
import { Island } from "../island";
import { CLIMB_WALLS } from "./climb-places";
import { skyThrough } from "../testing/hollow-rays";
import { nookModel } from "./nook-models";
import {
  bodyDepth,
  fromNook,
  inGallery,
  inNook,
  Nook,
  nookFloor,
  nookOf,
  NOOKS,
  Nooks,
  nookTop,
  PIPE_SWAP,
} from "./nooks";
import { SHRINK_SCALE, TINY_WORLD } from "./shrink";

const DIR = "src/assets/hub/island1/";
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as {
    readFileSync(path: string): Uint8Array;
    readFileSync(path: string, encoding: string): string;
  };
/** La dernière section avant `v` */
const before = (nook: Nook, v: number) =>
  [...nook.path].reverse().find((one) => one.v < v);

const kart = (nook: Nook, u: number, v: number, size: number): Racer =>
  ({
    ...fromNook(nook, u, v),
    h: nookFloor(nook, u, v),
    rotation: nook.way,
    speed: 1,
    size,
    airborne: false,
  }) as unknown as Racer;

const nooks = new Nooks();
/** Avance de (du, dv) s'il le peut, sinon en glissant le long du mur */
function go(racer: Racer, nook: Nook, du: number, dv: number): boolean {
  const { u, v } = inNook(nook, racer.x, racer.y);
  for (const [a, b] of [
    [du, dv],
    [0, dv],
    [du, 0],
  ]) {
    const to = fromNook(nook, u + a, v + b);
    if ((a || b) && !nooks.blocks(racer, to.x, to.y)) {
      racer.x = to.x;
      racer.y = to.y;
      return true;
    }
  }
  return false;
}

describe("les passages du kart rapetissé", () => {
  it("le grand kart n'y entre d'aucun côté, le petit seulement par la bouche", () => {
    for (const nook of NOOKS) {
      for (const size of [1, SHRINK_SCALE]) {
        for (let k = 0; k < 72; k++) {
          const a = (k / 72) * Math.PI * 2;
          const [u0, v0] = [Math.cos(a) * 80, nook.long / 2 + Math.sin(a) * 80];
          const racer = kart(nook, u0, v0, size);
          for (let i = 0; i < 160; i++) {
            const at = inNook(nook, racer.x, racer.y);
            const [du, dv] = [-at.u, nook.long / 2 - at.v];
            const d = Math.hypot(du, dv) || 1;
            go(racer, nook, (du / d) * 0.8, (dv / d) * 0.8);
            const now = inNook(nook, racer.x, racer.y);
            const deep = bodyDepth(nook, now.u, now.v, 0);
            expect(
              deep <= 0 || (size < 1 && inGallery(nook, now.u, now.v, 1)),
              `${nook.id} ${size} ${k}`
            ).toBe(true);
          }
        }
      }
    }
  });

  it("le petit va jusqu'au bout, atteint le coffre et ressort", () => {
    for (const nook of NOOKS) {
      const racer = kart(nook, 3, -20, SHRINK_SCALE);
      let found = false;
      const steer = (dv: number) => {
        const { u, v } = inNook(nook, racer.x, racer.y);
        const goal =
          nook.path.find((one) => (dv > 0 ? one.v > v : false))?.u ??
          before(nook, v)?.u ??
          0;
        go(racer, nook, Math.max(-0.5, Math.min(0.5, goal - u)), dv);
        found ||= nooks.treasureAt(racer) === nook;
      };
      for (let i = 0; i < 300; i++) {
        steer(0.6);
      }
      const end = inNook(nook, racer.x, racer.y);
      expect(end.v, nook.id).toBeGreaterThan(nook.to ? PIPE_SWAP : 44);
      expect(found, nook.id).toBe(!!nook.treasure);
      expect(nooks.inside(racer.x, racer.y, racer.h)).toBe(nook);
      expect(nooks.room(racer.x, racer.y, racer.h)).toBe(false);
      for (let i = 0; i < 300; i++) {
        steer(-0.6);
      }
      expect(nooks.room(racer.x, racer.y, racer.h), nook.id).toBe(true);
    }
  });

  it("jamais coincé : posé n'importe où dans un bloc, à toute taille, il en sort", () => {
    for (const nook of NOOKS) {
      for (const size of [1, SHRINK_SCALE]) {
        for (let u = -nook.half; u <= nook.half; u += 3) {
          for (let v = 0; v <= nook.long; v += 3) {
            const racer = kart(nook, u, v, size);
            const inPath = inGallery(nook, u, v, 1.19) && v > 0;
            if (inPath) {
              // (dans la galerie : sa sortie est la bouche, à toute taille)
              const back = fromNook(nook, u, v - 0.3);
              const side = Math.sign((before(nook, v)?.u ?? 0) - u);
              const slid = fromNook(nook, u + side * 0.3, v);
              expect(
                nooks.blocks(racer, back.x, back.y) &&
                  nooks.blocks(racer, slid.x, slid.y)
              ).toBe(false);
              continue;
            }
            const ways = [
              [nook.half + 4, 0, nook.half - u],
              [-nook.half - 4, 0, nook.half + u],
              [0, -v - 4, v],
              [0, nook.long - v + 4, nook.long - v],
            ].sort((a, b) => a[2] - b[2]);
            const [du, dv] = ways[0];
            const d = Math.hypot(du, dv);
            for (let i = 0; i < 80; i++) {
              go(racer, nook, (du / d) * 0.8, (dv / d) * 0.8);
            }
            const at = inNook(nook, racer.x, racer.y);
            // (dehors, ou retombé dans la galerie, qui mène à la bouche)
            expect(
              bodyDepth(nook, at.u, at.v, 0) <= 0 ||
                inGallery(nook, at.u, at.v, 1.19),
              `${nook.id} ${size} ${u} ${v}`
            ).toBe(true);
          }
        }
      }
    }
  });

  it("les tuyaux : par paires, on ressort de l'autre en lui tournant le dos", () => {
    for (const nook of NOOKS.filter((one) => one.to)) {
      const out = nookOf(nook.to!)!;
      expect(out.to).toBe(nook.id);
      expect(Math.hypot(out.x - nook.x, out.y - nook.y)).toBeGreaterThan(600);
      expect(
        nooks.crossing(kart(nook, 0, PIPE_SWAP - 2, SHRINK_SCALE))
      ).toBeNull();
      const cross = nooks.crossing(kart(nook, 1, PIPE_SWAP + 1, SHRINK_SCALE))!;
      expect(cross.out).toBe(out);
      expect(cross.rotation).toBeCloseTo((out.way + 180) % 360);
      const racer = {
        ...kart(nook, 0, 0, SHRINK_SCALE),
        ...cross,
      } as unknown as Racer;
      // (dehors vers la sortie : il ne repart pas dans l'autre sens)
      expect(nooks.inside(racer.x, racer.y, racer.h)).toBe(out);
      expect(nooks.crossing(racer)).toBeNull();
    }
  });

  it("l'aide à l'entrée ramène dans l'axe, seulement un petit kart qui y va", () => {
    const [nook] = NOOKS;
    const racer = kart(nook, 5, -8, SHRINK_SCALE);
    const aim = nooks.aim(racer)!;
    const at = inNook(nook, racer.x + aim.dx, racer.y + aim.dy);
    expect(at.u).toBeLessThan(5);
    expect(at.v).toBeCloseTo(-8);
    expect(nooks.aim(kart(nook, 5, -8, 1))).toBeNull();
    expect(nooks.refused(kart(nook, 0, -4, 1))).toBe(nook);
    expect(nooks.refused(kart(nook, 0, -4, SHRINK_SCALE))).toBeNull();
  });

  it("la caméra ne passe ni dans la terre ni au-dessus de la voûte", () => {
    for (const nook of NOOKS) {
      for (let v = 2; v < nook.path.at(-1)!.v - 2; v += 3) {
        const { u } = before(nook, v)!;
        if (!inGallery(nook, u, v, 1)) {
          continue;
        }
        for (let turn = 0; turn < 360; turn += 30) {
          const at = fromNook(nook, u, v);
          const h = nookFloor(nook, u, v);
          const a = (turn * Math.PI) / 180;
          const eye = {
            x: at.x + Math.sin(a) * 4,
            y: -(at.y + Math.cos(a) * 4),
            z: h + 6,
          };
          nooks.keepCamera({ ...at, h }, eye);
          const e = inNook(nook, eye.x, -eye.y);
          expect(
            bodyDepth(nook, e.u, e.v, 0) <= 0 || inGallery(nook, e.u, e.v, 0.5),
            `${nook.id} ${v} ${turn}`
          ).toBe(true);
        }
      }
    }
  });

  it("légers : moins de 1 500 triangles chacun", () => {
    for (const nook of NOOKS) {
      const geometry = nookModel(nook);
      const count = geometry.getAttribute("position").count / 3;
      expect(count, nook.id).toBeLessThan(1500);
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.max.y).toBeLessThan(nook.long + 2);
      geometry.dispose();
    }
  });
});

describe("les passages sur la vraie île", () => {
  let island: Island;
  let terrain: TunnelTerrain;
  let read: (name: string) => unknown;

  beforeAll(async () => {
    const fs = await nodeFs();
    read = (name) => JSON.parse(fs.readFileSync(DIR + name, "utf8"));
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      try {
        return new Response(
          fs.readFileSync(String(url)) as unknown as BodyInit
        );
      } catch {
        return new Response(null, { status: 404 });
      }
    }) as typeof fetch;
    island = await Island.load(DIR);
    for (const nook of NOOKS) {
      await island.ensureAround(nook.x, nook.y, 200);
    }
    globalThis.fetch = original;
    terrain = new TunnelTerrain(island);
  }, 60_000);

  const over = (nook: Nook, step = 4) => {
    const out: { u: number; v: number; x: number; y: number }[] = [];
    for (let u = -nook.half - 3; u <= nook.half + 3; u += step) {
      // (devant : le couloir d'approche seul)
      for (let v = Math.abs(u) < 9 ? -20 : 0; v <= nook.long + 2; v += step) {
        out.push({ u, v, ...fromNook(nook, u, v) });
      }
    }
    return out;
  };

  it("leur sol est celui de l'île, dans leur biome, hors des routes et de l'eau", () => {
    for (const nook of NOOKS) {
      for (const { u, v, x, y } of over(nook)) {
        const where = `${nook.id} ${u} ${v}`;
        expect(
          Math.abs(terrain.heightAt(x, y) - nookFloor(nook, u, v)),
          where
        ).toBeLessThan(0.6);
        expect(island.isRoad(x, y), where).toBe(false);
        expect(island.isWater(x, y), where).toBe(false);
        expect(island.waterDepth(x, y), where).toBeLessThanOrEqual(0);
        expect(island.solidAt(x, y), where).toBe(false);
      }
      expect(island.biomeAt(nook.x, nook.y).id, nook.id).toBe(nook.biome);
    }
  });

  it("aucun décor dans une galerie ni devant une bouche", () => {
    for (const nook of NOOKS) {
      const props = [-1, 0, 1].flatMap((i) =>
        [-1, 0, 1].flatMap((j) => {
          const size = island.info.region * island.info.cell;
          return (
            island.region(
              Math.floor(nook.x / size) + i,
              Math.floor(nook.y / size) + j
            )?.props ?? []
          );
        })
      );
      expect(props.length).toBeGreaterThan(0);
      for (const prop of props) {
        const { u, v } = inNook(nook, prop.x, prop.y);
        if (v > -25 && v < nook.long) {
          const type = island.info.propTypes[prop.type];
          expect(
            v < 0 ? Math.abs(u) > 5 : !inGallery(nook, u, v, -4),
            `${nook.id} ${type} ${u} ${v}`
          ).toBe(true);
        }
      }
    }
  });

  it("hors des domaines des circuits, des arènes, des toits, des défis et des parois", () => {
    const domes: number[][] = [];
    const walk = (value: unknown) => {
      if (value && typeof value === "object") {
        const { dome } = value as { dome?: number[] | number[][] };
        if (Array.isArray(dome)) {
          domes.push(dome.flat());
        }
        for (const one of Object.values(value)) {
          walk(one);
        }
      }
    };
    walk(read("races.json"));
    expect(domes.length).toBeGreaterThan(0);
    const holds = (p: number[], x: number, y: number) => {
      let inside = false;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        if (
          p[i + 1] > y !== p[j + 1] > y &&
          x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]
        ) {
          inside = !inside;
        }
      }
      return inside;
    };
    const { halls = [], npcs = [] } = island.info;
    const bosses = decodeBossArenas(island.info.bosses);
    expect(bosses.length).toBeGreaterThan(5);
    const arenas = (
      read("arenas.json") as {
        arenas: { arena: { x: number; y: number; radius: number } }[];
      }
    ).arenas;
    for (const nook of NOOKS) {
      for (const { x, y } of over(nook, 8)) {
        expect(
          domes.some((dome) => holds(dome, x, y)),
          nook.id
        ).toBe(false);
        expect(
          halls.some(
            ([x0, y0, x1, y1]: readonly number[]) =>
              x >= x0 && x <= x1 && y >= y0 && y <= y1
          ),
          nook.id
        ).toBe(false);
        for (const boss of bosses) {
          expect(
            Math.hypot(boss.x - x, boss.y - y),
            nook.id + boss.id
          ).toBeGreaterThan(boss.radius);
        }
        for (const { arena } of arenas) {
          expect(Math.hypot(arena.x - x, arena.y - y), nook.id).toBeGreaterThan(
            arena.radius
          );
        }
      }
      const far = (x: number, y: number) => Math.hypot(x - nook.x, y - nook.y);
      for (const npc of npcs) {
        expect(far(npc.x, npc.y), nook.id + npc.id).toBeGreaterThan(80);
      }
      for (const wall of CLIMB_WALLS) {
        expect(far(wall.x, wall.y), nook.id).toBeGreaterThan(300);
      }
      for (const { id, start, finish, trial } of CHALLENGES) {
        for (const one of [start, finish, ...(trial?.gates ?? [])]) {
          if (one) {
            expect(far(one.x, one.y), nook.id + id).toBeGreaterThan(90);
          }
        }
      }
    }
  });

  it("se conduisent : à fond et de travers, on entre, on va au bout, on ressort", async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { playSound: () => undefined, stopSound: () => undefined },
        },
      ],
    });
    const service = TestBed.inject(RacerService);
    const data = read("../../json/gamedata.json") as {
      drivers: DriverJson[];
    };
    const driver = Driver.fromJson(data.drivers[0]);
    terrain.nooks = nooks;
    service.terrain = terrain;
    service.obstacle = (one, x, y) => nooks.blocks(one, x, y);
    const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
    for (const nook of NOOKS) {
      for (const [side, slant] of [
        [0, 0],
        [4, -12],
        [-4, 12],
      ]) {
        const at = fromNook(nook, side, -36);
        const racer = gridRacer(
          [],
          Difficulty.cc100,
          driver,
          at,
          nook.way + slant,
          {}
        );
        racer.x = racer.prevX = at.x;
        racer.y = racer.prevY = at.y;
        racer.size = SHRINK_SCALE;
        terrain.attend(nook.base);
        service.resetHeight(racer);
        const step = (action: MoveAction, u: number, v: number) => {
          const goal = fromNook(nook, u, v);
          const back = action === MoveAction.go_backward;
          const aim =
            (Math.atan2(goal.x - racer.x, goal.y - racer.y) * 180) / Math.PI;
          const left = wrap(aim + (back ? 180 : 0) - racer.rotation);
          terrain.attend(racer.h);
          service.move(racer, action);
          service.rotate(
            racer,
            Math.abs(left) < 4
              ? RotateDirection.front
              : left > 0
                ? RotateDirection.left
                : RotateDirection.right
          );
          service.updateHeight(racer);
          const aid = nooks.aim(racer);
          if (
            aid &&
            !service.blocked(racer, racer.x + aid.dx, racer.y + aid.dy)
          ) {
            racer.x += aid.dx;
            racer.y += aid.dy;
          }
        };
        const deep = () => inNook(nook, racer.x, racer.y);
        const name = `${nook.id} ${side}`;
        let k = 0;
        const done = () =>
          nook.to
            ? nooks.crossing(racer)
            : nook.treasure
              ? nooks.treasureAt(racer)
              : // (un trésor légendaire, ou rien : le fond, à portée de main)
                deep().v > nook.path.at(-2)!.v - 7 || null;
        for (; k < 480 && !done(); k++) {
          const { v } = deep();
          const next =
            nook.path.find((one) => one.v > v + 4) ?? nook.path.at(-1)!;
          step(MoveAction.go_forward, v < -8 ? 0 : next.u, Math.max(0, next.v));
        }
        expect(done(), `${name} : au bout`).not.toBeNull();
        // (en marche arrière, la façon la plus maladroite de sortir)
        for (k = 0; k < 1800 && deep().v > -8; k++) {
          const { v } = deep();
          const next = before(nook, v - 4);
          step(MoveAction.go_backward, next?.u ?? 0, next?.v ?? -20);
        }
        expect(deep().v, `${name} : ressorti`).toBeLessThanOrEqual(-8);
      }
    }
    service.terrain = null;
    service.obstacle = null;
  });

  it("le dessus porte qui s'y pose ; en bas, le sol reste celui de l'île", () => {
    terrain.nooks = nooks;
    for (const nook of NOOKS) {
      const at = fromNook(nook, 0, 20);
      terrain.attend(nookTop(nook) + 5);
      expect(terrain.heightAt(at.x, at.y), nook.id).toBe(nookTop(nook));
      terrain.attend(nook.base);
      expect(
        Math.abs(terrain.heightAt(at.x, at.y) - nookFloor(nook, 0, 20))
      ).toBeLessThan(0.6);
    }
  });

  it("le carnet : trouvés de l'intérieur seulement", () => {
    for (const id of ["terriers", "tuyaux"]) {
      const place = CARNET_PLACES.find((one) => one.id === id)!;
      expect(place.apart).toBe(true);
      for (const point of place.points) {
        const nook = nooks.near(point.x, point.y)!;
        const { u, v } = inNook(nook, point.x, point.y);
        expect(inGallery(nook, u, v, 1)).toBe(true);
        // (un grand kart s'arrête à 2,5 px du bloc)
        expect(bodyDepth(nook, u, v, 10)).toBeGreaterThan(
          place.radius / TINY_WORLD
        );
      }
    }
  });

  it("dessinés sans trou : du dedans, on ne voit le ciel que par la bouche", () => {
    for (const nook of NOOKS) {
      const [{ half, height }] = nook.path;
      const eyes = nook.path.map(({ u, v }): [number, number, number] => [
        -u,
        Math.max(2, v - 2),
        3.5,
      ]);
      const sky = skyThrough(nookModel(nook), eyes, (eye, way) => {
        const t = way.y < 0 ? -eye.y / way.y : Infinity;
        return (
          Math.abs(eye.x + way.x * t) < half + 1 &&
          eye.z + way.z * t < height + 2.5
        );
      });
      expect(sky, nook.id).toEqual([]);
    }
  });
});
