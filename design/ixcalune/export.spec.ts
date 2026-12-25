import {
  type BufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Scene,
  Vector3,
} from "three";
import { HUB_LIGHT } from "../hub-light";
import { propModel } from "../hub-props";
import { HOWLER, IXCALUNE, STAR_TOWER, leapStrip } from "./ixcalune-layout";
import { ClimbView } from "../progression/climb-view";
import { NOOKS } from "../progression/nooks";
import { NookView } from "../progression/nook-view";
import { readIsland } from "../tiny/island-bench";
import { IxcaluneView } from "./ixcalune-view";

/**
 * Copié un instant dans src/app/engine/hub/ixcalune/ : les vraies géométries, le vrai sol
 * et les vrais décors autour, pour render.py. DIR : le dossier des rendus (posé par sed)
 */
const DIR = "@@DIR@@/";
/** x0, y0, x1, y1 : la cité ; un coin de sous-bois loin d'elle */
const ZONES = {
  cite: [19_000, 9400, 21_000, 11_600],
  bois: [24_300, 12_300, 25_600, 13_500],
} as const;

it("dump", async () => {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
    writeFileSync(path: string, text: string): void;
  };
  const { island } = await readIsland([
    { x: 20_000, y: 10_500, r: 1600 },
    { x: 24_950, y: 12_900, r: 1100 },
  ]);
  const v = new Vector3();
  for (const [zone, [x0, y0, x1, y1]] of Object.entries(ZONES)) {
    const p: number[] = [];
    const c: number[] = [];
    const add = (g: BufferGeometry, m: Matrix4) => {
      const [at, tint, index] = [
        g.getAttribute("position"),
        g.getAttribute("color"),
        g.index,
      ];
      const n = index ? index.count : at.count;
      for (let k = 0; k < n; k++) {
        const i = index ? index.getX(k) : k;
        v.fromBufferAttribute(at, i).applyMatrix4(m);
        p.push(+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2));
        c.push(
          ...[
            tint?.getX(i) ?? 0.4,
            tint?.getY(i) ?? 0.5,
            tint?.getZ(i) ?? 0.3,
          ].map((q) => +q.toFixed(3))
        );
      }
    };
    // Le sol
    const s = 16;
    const names = island.info.biomes.map((b) => b.id);
    const TINT: Record<string, number[]> = {
      jungle: [0.25, 0.42, 0.13],
      desert: [0.8, 0.6, 0.35],
      canyon: [0.6, 0.3, 0.18],
    };
    const roads = island.info.roads;
    const halves = island.info.roadHalves ?? [];
    const near = (x: number, y: number) =>
      roads.some((line, r) => {
        for (let k = 1; k < line.length; k++) {
          const [ax, ay] = line[k - 1];
          const [dx, dy] = [line[k][0] - ax, line[k][1] - ay];
          const t = Math.min(
            1,
            Math.max(
              0,
              ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)
            )
          );
          if (
            Math.hypot(x - ax - dx * t, y - ay - dy * t) < (halves[r] ?? 14)
          ) {
            return true;
          }
        }
        return false;
      });
    const kind = (x: number, y: number) =>
      island.isWater(x, y) || island.waterDepth(x, y) > 0
        ? [0.1, 0.45, 0.5]
        : near(x, y)
          ? [0.5, 0.42, 0.28]
          : (TINT[names[island.biomeIndexAt(x, y)]] ?? [0.3, 0.45, 0.2]);
    for (let x = x0; x < x1; x += s) {
      for (let y = y0; y < y1; y += s) {
        const h = (a: number, b: number) => [a, -b, island.heightAt(a, b)];
        const [a, b, d, e] = [
          h(x, y),
          h(x + s, y),
          h(x + s, y + s),
          h(x, y + s),
        ];
        p.push(...a, ...e, ...d, ...a, ...d, ...b);
        const tint = kind(x + s / 2, y + s / 2);
        for (let k = 0; k < 6; k++) {
          c.push(...tint);
        }
      }
    }
    // Les décors
    const models = new Map<string, BufferGeometry | null>();
    const size = island.info.region * island.info.cell;
    const up = new Vector3(0, 0, 1);
    for (let i = Math.floor(x0 / size); i <= x1 / size; i++) {
      for (let j = Math.floor(y0 / size); j <= y1 / size; j++) {
        for (const q of island.region(i, j)?.props ?? []) {
          if (q.x < x0 || q.x > x1 || q.y < y0 || q.y > y1) {
            continue;
          }
          const type = island.info.propTypes[q.type];
          const key = `${type}:${q.hue ?? 0}`;
          if (!models.has(key)) {
            models.set(
              key,
              propModel(type, false, q.hue || undefined) ?? propModel(type)
            );
          }
          const g = models.get(key);
          if (g) {
            add(
              g,
              new Matrix4().compose(
                new Vector3(q.x, -q.y, island.heightAt(q.x, q.y)),
                new Quaternion().setFromAxisAngle(up, q.rotation),
                new Vector3(q.scale, q.scale, q.scale)
              )
            );
          }
        }
      }
    }
    if (zone === "cite") {
      HUB_LIGHT.uNight.value = 0;
      const [scene, far] = [new Scene(), new Scene()];
      const { x, y } = IXCALUNE;
      new IxcaluneView(scene, far, 99_999, () => false).render(2, x, y);
      new ClimbView(scene, far, 99_999, [STAR_TOWER], () => false).render(
        1,
        x,
        y
      );
      new NookView(
        scene,
        far,
        99_999,
        NOOKS.filter((one) => one.x === HOWLER.x),
        () => false
      );
      scene.updateMatrixWorld(true);
      scene.traverseVisible((one) => {
        const mesh = one as Mesh;
        if (
          mesh.geometry &&
          !(mesh as unknown as InstancedMesh).isInstancedMesh
        ) {
          add(mesh.geometry, mesh.matrixWorld);
        }
      });
      const away = new Scene();
      new IxcaluneView(new Scene(), away, 0, () => false).render(2, 0, 0);
      away.updateMatrixWorld(true);
      const [p0, c0] = [p.length, c.length];
      away.traverseVisible((one) => {
        const mesh = one as Mesh;
        if (
          mesh.geometry &&
          !(mesh as unknown as InstancedMesh).isInstancedMesh
        ) {
          add(mesh.geometry, mesh.matrixWorld);
        }
      });
      fs.writeFileSync(
        `${DIR}loin.json`,
        JSON.stringify({ p: p.slice(p0), c: c.slice(c0) })
      );
      p.length = p0;
      c.length = c0;
      expect(leapStrip().a.length).toBe(3);
    }
    fs.writeFileSync(`${DIR}${zone}.json`, JSON.stringify({ p, c }));
  }
}, 120_000);
