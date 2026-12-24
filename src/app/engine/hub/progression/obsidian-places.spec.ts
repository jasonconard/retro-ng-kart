import { MoveAction, RotateDirection } from "../../models/racer";
import { Difficulty } from "../../models/rules";
import { gridRacer } from "../../race/starting-grid";
import { decodeBossArenas } from "../boss/boss-catalog";
import { TITAN_ID } from "../boss/titan-crater";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { driving, readIsland } from "../tiny/island-bench";
import { KartObsidian } from "./kart-obsidian";
import {
  LAVA_PASSAGES,
  LAVA_TREASURE,
  LavaPassage,
  lavaBound,
  lavaTreasureAt,
} from "./obsidian-places";
import { ObsidianView, lavaMarks } from "./obsidian-view";
import { Group, Scene } from "three";

type Path = LavaPassage["path"];

/** Le point du chemin à `d` px de son départ */
function spotAt(path: Path, d: number): readonly [number, number] {
  let left = d;
  for (let k = 1; k < path.length; k++) {
    const [ax, ay] = path[k - 1];
    const [bx, by] = path[k];
    const long = Math.hypot(bx - ax, by - ay);
    if (left <= long) {
      const t = left / long;
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    }
    left -= long;
  }
  return path.at(-1)!;
}

/** Où il en est, sans revenir en arrière : le point le plus proche un peu devant */
function along(path: Path, x: number, y: number, from: number): number {
  let best = from;
  let least = Infinity;
  for (let d = from; d < from + 60; d += 4) {
    const [px, py] = spotAt(path, d);
    const off = Math.hypot(px - x, py - y);
    if (off < least) {
      least = off;
      best = d;
    }
  }
  return best;
}

describe("les passages de lave, sur la vraie île", () => {
  let island: Island;
  let read: (name: string) => unknown;
  let bench: ReturnType<typeof driving>;
  beforeEach(() => {
    bench = driving(read);
  });
  /** (le cratère du Titan : une fois l'île régénérée, tools/hub/titan_crater.py) */
  let crater = false;
  const here = () =>
    LAVA_PASSAGES.filter((passage) => passage.id !== "lac" || crater);

  beforeAll(async () => {
    ({ island, read } = await readIsland(
      LAVA_PASSAGES.map(({ path }) => ({
        x: path[0][0],
        y: path[0][1],
        r: 1200,
      }))
    ));
    crater = decodeBossArenas(island.info.bosses).some(
      (one) => one.id === TITAN_ID
    );
  });

  it("la lave au milieu, la terre aux bornes, leur sol écrit juste", () => {
    const real: string[] = [];
    const told: string[] = [];
    for (const passage of here()) {
      for (const [x, y, z] of [...passage.gates, ...passage.stakes]) {
        real.push(
          `${passage.id} ${x} ${y} : ${Math.round(island.groundHeight(x, y))} ${island.isWater(x, y)}`
        );
        told.push(`${passage.id} ${x} ${y} : ${z} false`);
      }
    }
    expect(real).toEqual(told);
    if (crater) {
      expect(
        Math.abs(
          island.groundHeight(LAVA_TREASURE.x, LAVA_TREASURE.y) -
            LAVA_TREASURE.z
        )
      ).toBeLessThan(1.5);
    }
  });

  /** Le vrai kart, 200cc, suit le chemin ; `may` : avec la capacité */
  function drive(passage: LavaPassage, may: boolean) {
    const { service, drivers } = bench;
    const terrain = new TunnelTerrain(island);
    service.terrain = terrain;
    const [x, y] = passage.from;
    const way =
      (Math.atan2(passage.path[0][0] - x, passage.path[0][1] - y) * 180) /
      Math.PI;
    const player = gridRacer(
      [],
      Difficulty.cc200,
      drivers[0],
      { x, y },
      way,
      {}
    );
    terrain.attend(terrain.heightAt(x, y));
    service.resetHeight(player);
    const wheels = new KartObsidian();
    let gone = 0;
    let lava = 0;
    for (let k = 0; k < 60 * 25; k++) {
      wheels.tick(player, terrain, may);
      // (il regarde 45 px devant lui sur le chemin, comme un joueur)
      gone = along(passage.path, player.x, player.y, gone);
      const [tx, ty] = spotAt(passage.path, gone + 45);
      const want = (Math.atan2(tx - player.x, ty - player.y) * 180) / Math.PI;
      const off = ((want - player.rotation + 900) % 360) - 180;
      service.move(
        player,
        Math.abs(off) < 25 || player.speed < 1.6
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
      if (wheels.wheels.on) {
        lava++;
      }
      if (!player.airborne && terrain.isWater(player.x, player.y)) {
        return { end: "tombé", lava, player };
      }
      const [ex, ey] = passage.path.at(-1)!;
      if (Math.hypot(ex - player.x, ey - player.y) < 22) {
        return { end: "passé", lava, player };
      }
    }
    return { end: "coincé", lava, player };
  }

  it.each(LAVA_PASSAGES.map((one) => one.id))(
    "%s : passé avec les roues, tombé sans",
    (id) => {
      const passage = here().find((one) => one.id === id);
      if (!passage) {
        return;
      }
      const done = drive(passage, true);
      expect(
        `${id} ${done.end} (${Math.round(done.player.x)}, ${Math.round(done.player.y)}), ${(done.lava / 60).toFixed(1)} s de lave`
      ).toContain("passé");
      expect(done.lava).toBeGreaterThan(8);
      expect(drive(passage, false).end).toBe("tombé");
    }
  );

  it("l'îlot du Titan : son trésor, jamais un point de retour", () => {
    expect(lavaTreasureAt(LAVA_TREASURE.x + 5, LAVA_TREASURE.y)).toBe(
      LAVA_TREASURE
    );
    expect(lavaTreasureAt(LAVA_TREASURE.x + 40, LAVA_TREASURE.y)).toBeNull();
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      expect(
        lavaBound(
          LAVA_TREASURE.x + Math.cos(a) * 19,
          LAVA_TREASURE.y + Math.sin(a) * 19
        )
      ).toBe(true);
    }
    // (la berge d'où l'on part, elle, en est un)
    const [x, y] = LAVA_PASSAGES[2].from;
    expect(lavaBound(x, y)).toBe(false);
  });

  it("dessinés légers, de près ou de loin, rendus à la fin", () => {
    for (const passage of LAVA_PASSAGES) {
      const marks = lavaMarks(passage);
      const triangles =
        (marks.index?.count ?? marks.getAttribute("position").count) / 3;
      expect(triangles).toBeLessThan(1500);
      marks.dispose();
    }
    const [near, far] = [new Scene(), new Scene()];
    let found = false;
    const view = new ObsidianView(near, far, 900, () => found);
    const lake = near.children.find((one) => one.name === "lave-lac") as Group;
    view.render(0.016, LAVA_TREASURE.x, LAVA_TREASURE.y);
    expect(lake.visible).toBe(true);
    found = true;
    for (let k = 0; k < 90; k++) {
      view.render(0.016, LAVA_TREASURE.x, LAVA_TREASURE.y);
    }
    expect(lake.children[1].children[1].rotation.y).toBeGreaterThan(1.5);
    view.render(0.016, 0, 0);
    expect(lake.visible).toBe(false);
    view.dispose();
    expect(near.children.length + far.children.length).toBe(0);
  });
});
