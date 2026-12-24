import { TestBed } from "@angular/core/testing";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { AudioService } from "../../services/audio.service";
import { Driver } from "../../models/driver";
import { MoveAction, Racer } from "../../models/racer";
import { RacerService } from "../../services/racer.service";
import { TunnelTerrain } from "../hub-tunnels";
import type { Island } from "../island";
import { galleonWreck } from "./islet-models";
import { GALLEON, IsletGround, fromIslet, islet, toIslet } from "./islets";

interface NodeFs {
  readFileSync(path: string): Uint8Array;
}

const SEA = -1;
const one = islet("galion");
const ground = new IsletGround(() => SEA);
const at = (u: number, v: number, level: number) => {
  const [x, y] = fromIslet(one, u, v);
  return ground.at(x, y, level);
};

async function wreck(): Promise<Mesh> {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
  const bytes = new Uint8Array(
    fs.readFileSync("src/assets/models/islet-galleon.glb")
  );
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer, "");
  return new Mesh(
    galleonWreck(gltf.scene),
    new MeshBasicMaterial({ side: DoubleSide })
  );
}

describe("l'épave du galion", () => {
  it("son modèle : léger, et ce qu'on voit est ce qui arrête", async () => {
    const mesh = await wreck();
    const count = mesh.geometry.getAttribute("position").count / 3;
    expect(count).toBeGreaterThan(2000);
    expect(count).toBeLessThan(6000);
    const ray = new Raycaster();
    const down = new Vector3(0, 0, -1);
    const through: string[] = [];
    const nothing: string[] = [];
    const floors: string[] = [];
    for (let u = -200; u <= 200; u += 4) {
      for (let v = -160; v <= 130; v += 4) {
        const spot = at(u, v, -1);
        // (par en haut : la cale et la cache ; sinon la mer)
        const h = spot?.wall ? Number.NaN : (spot?.h ?? SEA);
        if (Number.isNaN(h)) {
          // Un mur : quelque chose de dessiné tout près (la carrosserie : 4 px)
          // (ou au-dessus : le cœur d'un rocher ; le coffre est dessiné à part)
          const { chest } = GALLEON;
          let near = Math.hypot(u - chest.u, v - chest.v) < chest.r + 5;
          ray.set(new Vector3(u, v, 60), down);
          ray.far = 58;
          near ||= ray.intersectObject(mesh).length > 0;
          for (let a = 0; a < 16 && !near; a++) {
            const way = new Vector3(
              Math.cos((a * Math.PI) / 8),
              Math.sin((a * Math.PI) / 8),
              0
            );
            for (const z of [0, 2, 6, 12]) {
              ray.set(new Vector3(u, v, z), way);
              ray.far = 9;
              near ||= ray.intersectObject(mesh).length > 0;
            }
          }
          if (!near) {
            nothing.push(`${u},${v}`);
          }
          continue;
        }
        // Pas de mur : rien de dessiné entre le plancher et le haut du kart
        ray.set(new Vector3(u, v, h + 11), down);
        ray.far = 9;
        const hit = ray.intersectObject(mesh)[0];
        if (hit) {
          through.push(`${u},${v}:${hit.point.z.toFixed(1)}/${h.toFixed(1)}`);
        }
        // et un plancher dessiné sous ses roues
        if (spot && Math.abs(v) < 40) {
          ray.set(new Vector3(u, v, h + 2), down);
          ray.far = 5;
          if (ray.intersectObject(mesh).length === 0) {
            floors.push(`${u},${v}`);
          }
        }
      }
    }
    expect(through).toEqual([]);
    expect(nothing).toEqual([]);
    expect(floors).toEqual([]);
    // (des milliers de rayons : bien plus de 5 s sur une machine lente)
  }, 60_000);

  describe("un kart qui y retombe", () => {
    let service: RacerService;
    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [{ provide: AudioService, useValue: {} }],
      });
      service = TestBed.inject(RacerService);
    });

    /** Lâché de haut en (u, v), il se pose, puis roule droit ; où, et le plus loin */
    function drop(u: number, v: number, from: number, turn: number) {
      const terrain = new TunnelTerrain({
        ledges: true,
        grip: 1,
        info: { id: "island1", platforms: [], propTypes: [], roadGround: 1 },
        heightAt: () => SEA,
        groundHeight: () => SEA,
        ground: () => 1,
        groundUnderProps: () => 1,
        passOver: () => false,
        solidTop: () => -Infinity,
        isWater: () => false,
        gripAt: () => 1,
        wadeAt: () => 0,
        waterDepth: () => 0,
      } as unknown as Island);
      terrain.islets = ground;
      service.terrain = terrain;
      const [x, y] = fromIslet(one, u, v);
      const rotation = (turn * 180) / Math.PI;
      const kart = new Racer({
        driver: {
          stats: { speed: 3, acceleration: 3, handling: 3, traction: 3 },
        } as unknown as Driver,
        rotation,
        difficulty: 1,
      });
      Object.assign(kart, { x, y, heading: rotation, bonus: 1, ground: 1 });
      Object.assign(kart, { h: from, prevH: from, vz: 0, airborne: true });
      const step = () => {
        terrain.attend(kart.h);
        service.move(kart, MoveAction.go_forward);
        terrain.attend(kart.h);
        service.updateHeight(kart);
      };
      let landed = Number.NaN;
      let far = 0;
      // (posé et reparti : la suite n'y changerait rien)
      for (let k = 0; k < 900 && !(landed > -Infinity && far > 15); k++) {
        step();
        if (!kart.airborne && Number.isNaN(landed)) {
          landed = kart.h;
        }
        const [u1, v1] = toIslet(one, kart.x, kart.y);
        far = Math.max(far, Math.hypot(u1 - u, v1 - v));
      }
      return { landed, far };
    }

    const { chest, barrels, rocks, hold, prow, fallen } = GALLEON;
    const spots: [string, number, number, number | null][] = [
      ["le coffre", chest.u, chest.v, hold + chest.top],
      ...barrels.map((b): [string, number, number, number | null] => [
        "un tonneau",
        b.u,
        b.v,
        b.top,
      ]),
      ...rocks.map((r): [string, number, number, number | null] => [
        "un rocher",
        r.u,
        r.v,
        r.top,
      ]),
      ["sa coque", -60, -56, null],
      ["le bord de sa coque, dehors", 100, -61, null],
      ["le tableau", 169, 40, null],
      ["la proue", prow.u - 20, prow.v - 6, prow.deck],
      ["le mât couché", (fallen.a[0] + fallen.b[0]) / 2, -101, null],
    ];
    for (const [name, u, v, top] of spots) {
      it(`${name} (${u}, ${v}) : posé dessus, il en repart`, () => {
        for (const turn of [0, 1.6, 3.1, 4.7]) {
          const { landed, far } = drop(u, v, 70, turn);
          if (top !== null) {
            expect(landed).toBeCloseTo(top, 0);
          }
          expect(landed).toBeGreaterThan(8);
          expect(far).toBeGreaterThan(15);
        }
      });
    }
  });
});
