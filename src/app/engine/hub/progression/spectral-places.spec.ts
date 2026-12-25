import { InstancedMesh, Mesh, Scene } from "three";
import { MoveAction, RotateDirection } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import {
  clashes,
  driving,
  propsAround,
  readIsland,
} from "../tiny/island-bench";
import { PILLARS } from "../treasures/hideouts";
import { SpectralLantern } from "./spectral";
import {
  GHOST_CHESTS,
  GHOST_POSTS,
  GHOST_WAYS,
  ghostStart,
} from "./spectral-places";
import { SpectralView } from "./spectral-view";

describe("ce que révèle la lanterne spectrale, sur la vraie île", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let bench: ReturnType<typeof driving>;
  beforeEach(() => {
    bench = driving(read);
  });

  beforeAll(async () => {
    ({ island, read } = await readIsland(
      [
        ...GHOST_CHESTS,
        ...GHOST_WAYS.map(({ line: [[x, y]] }) => ({ x, y })),
      ].map(({ x, y }) => ({ x, y, r: 900 }))
    ));
  });

  const ground = (x: number, y: number) => island.groundHeight(x, y);

  it("les bouts au sol, le vide ou la mer dessous ; bornes et coffres seuls bien posés", () => {
    for (const { id, line } of GHOST_WAYS) {
      for (const [x, y, z] of [line[0], line.at(-1)!]) {
        const rock =
          id === "petales" && PILLARS.find((one) => one.id === "sakura");
        if (rock && z > 100) {
          // (l'escalier finit sur son rocher, posé par le jeu)
          expect(Math.hypot(x - rock.x, y - rock.y)).toBeLessThan(rock.r);
          expect(z).toBe(rock.top);
          continue;
        }
        if (id === "noyes" && z > 5) {
          expect(island.isWater(x, y)).toBe(true);
          continue;
        }
        expect(island.isWater(x, y), id).toBe(false);
        expect(Math.abs(z - ground(x, y)), `${id} ${x}`).toBeLessThan(1.6);
      }
      const [x, y, z] = line[3];
      expect(z - ground(x, y), id).toBeGreaterThan(10);
    }
    for (const { x, y, z, place } of GHOST_POSTS) {
      expect(island.isWater(x, y), place).toBe(false);
      expect(Math.abs(z - ground(x, y)), `borne ${place} ${x}`).toBeLessThan(2);
    }
    for (const { id, x, y, z } of GHOST_CHESTS) {
      if (["marais", "foret", "pilier"].includes(id)) {
        expect(Math.abs(z - ground(x, y)), id).toBeLessThan(1.5);
        expect(propsAround(island, x, y, 34).map((one) => one.type)).toEqual(
          []
        );
      }
      if (["marais", "foret"].includes(id)) {
        expect(clashes(island, read, { x, y, r: 40, own: [] }), id).toEqual([]);
      }
    }
  });

  /** Le vrai kart, 200cc, suit la passerelle ; `night(k)` : la nuit à ce pas */
  function drive(id: string, may: boolean, night: (gone: number) => number) {
    const { service, drivers } = bench;
    const terrain = new TunnelTerrain(island);
    service.terrain = terrain;
    const line = GHOST_WAYS.find((one) => one.id === id)!.line;
    const from = ghostStart(id)!;
    const player = gridRacer(
      [],
      Difficulty.cc200,
      drivers[0],
      from,
      from.way,
      {}
    );
    terrain.attend(terrain.heightAt(from.x, from.y));
    service.resetHeight(player);
    const lantern = new SpectralLantern();
    let next = 1;
    let on = 0;
    let least = Infinity;
    for (let k = 0; k < 60 * 25 && next < line.length; k++) {
      lantern.tick(player, night(next), may);
      terrain.ghosts = lantern.lit ? lantern : null;
      const [tx, ty] = line[next];
      if (Math.hypot(tx - player.x, ty - player.y) < 34) {
        next++;
      }
      const want = (Math.atan2(tx - player.x, ty - player.y) * 180) / Math.PI;
      const off = ((want - player.rotation + 900) % 360) - 180;
      service.move(
        player,
        (Math.abs(off) < 25 && player.speed < 1.7) || player.speed < 1.1
          ? MoveAction.go_forward
          : MoveAction.no_move
      );
      service.rotate(
        player,
        off > 4
          ? RotateDirection.left
          : off < -4
            ? RotateDirection.right
            : RotateDirection.front
      );
      service.updateHeight(player);
      terrain.follow(player.x, player.y, player.h, player.airborne);
      on += lantern.on >= 0 ? 1 : 0;
      least = Math.min(least, player.h);
    }
    return { arrived: next >= line.length, on, least, lantern, player };
  }

  for (const { id, line } of GHOST_WAYS) {
    it(`${id} : la lanterne allumée, le kart passe d'un bout à l'autre`, () => {
      const { arrived, on } = drive(id, true, () => 1);
      expect(arrived).toBe(true);
      expect(on).toBeGreaterThan(60);
    });

    it(`${id} : le jour se lève au milieu, il finit quand même`, () => {
      const { arrived, lantern } = drive(id, true, (at) => (at < 3 ? 1 : 0));
      expect(arrived).toBe(true);
      // (encore dessus, ou déjà descendue : jamais rallumée)
      expect(lantern.lit).toBe(lantern.on >= 0);
    });

    it(`${id} : sans la lanterne, rien ne le porte`, () => {
      const { on, least } = drive(id, false, () => 1);
      expect(on).toBe(0);
      // (l'escalier de pétales part du sol : treasures.spec.ts le monte)
      if (id !== "noyes" && id !== "petales") {
        expect(least).toBeLessThan(Math.min(...line.map(([, , z]) => z)) - 60);
      }
    });
  }

  it("la vue : les bornes toujours, les planches dans la lumière, rien d'autre", () => {
    const [scene, far] = [new Scene(), new Scene()];
    const lantern = new SpectralLantern();
    const view = new SpectralView(scene, far, 900, lantern, () => false);
    const [x, y] = GHOST_WAYS[1].line[3];
    const decks = () =>
      scene.children.filter(
        (one): one is InstancedMesh => one instanceof InstancedMesh
      );
    expect(decks()).toHaveLength(GHOST_WAYS.length);
    view.render(0.016, x, y, { x, y }, 0);
    expect(decks().some((one) => one.visible)).toBe(false);
    view.render(0.016, x, y, { x, y }, 1);
    expect(decks().filter((one) => one.visible)).toHaveLength(1);
    let triangles = 0;
    scene.traverse((one) => {
      if (one instanceof Mesh) {
        const { index, attributes } = (one as Mesh).geometry;
        triangles +=
          ((index?.count ?? attributes["position"].count) / 3) *
          (one instanceof InstancedMesh ? one.count : 1);
      }
    });
    expect(triangles).toBeLessThan(6000);
    view.dispose();
    expect(scene.children).toHaveLength(0);
    expect(far.children).toHaveLength(0);
  });
});
