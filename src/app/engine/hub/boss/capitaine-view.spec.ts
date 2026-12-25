import {
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  Quaternion,
  Scene,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { node } from "../../ai/testing/circuit-files";
import {
  Capitaine,
  CAPITAINE_HP,
  CAPITAINE_NOTCHES,
  CAPITAINE_TALL,
} from "./capitaine";
import { sequence } from "./capitaine-sim";
import { CapitaineView } from "./capitaine-view";
import {
  aboard,
  CAPITAINE_ARENA,
  DECK_HALF,
  deckZ,
  fromFrame,
  onShip,
  PORTS,
  PORT_Z,
  shipPoint,
} from "./ghost-ship";
import { GhostShipView } from "./ghost-ship-view";

const FLOOR = CAPITAINE_ARENA.floor!;

async function model(name: string): Promise<GLTF> {
  const { fs } = await node();
  const raw = fs.readFileSync(
    `src/assets/models/${name}.glb`
  ) as unknown as Uint8Array;
  const bytes = new Uint8Array(raw.length);
  bytes.set(raw);
  return new Promise((done, failed) => {
    new GLTFLoader().parse(bytes.buffer, "", done, failed);
  });
}

function triangles(root: Object3D): number {
  let sum = 0;
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (mesh.isMesh) {
      const { index, attributes } = mesh.geometry;
      const one = (index ?? attributes["position"]).count / 3;
      sum += one * (mesh instanceof InstancedMesh ? mesh.count : 1);
    }
  });
  return sum;
}

const NOBODY = fromFrame(CAPITAINE_ARENA, 60, -200);

describe("le Capitaine fantôme dessiné", () => {
  it("ses quatre phases : le budget tenu, rien de créé en route", async () => {
    const look = await model("boss-capitaine");
    let top = 0;
    look.scene.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh && child.name.startsWith("Capitaine")) {
        mesh.geometry.computeBoundingBox();
        top = Math.max(top, mesh.geometry.boundingBox!.max.y + mesh.position.y);
      }
    });
    expect(top).toBeGreaterThan(CAPITAINE_TALL);

    const scene = new Scene();
    const foe = new Capitaine(CAPITAINE_ARENA, 0, sequence(6));
    const view = new CapitaineView(scene, foe, look, () => FLOOR);
    expect(triangles(view.root)).toBeLessThan(26_000);
    const list = () => {
      const all: Object3D[] = [];
      view.root.traverse((child) => void all.push(child));
      return all;
    };
    const objects = list();
    const matrix = new Matrix4();
    const camera = new Vector3(CAPITAINE_ARENA.x, -CAPITAINE_ARENA.y, 130);
    const seen = new Set<string>();
    let now = 0;
    for (const phase of [0, 1, 2, 3, 4]) {
      foe.hp =
        phase === 0
          ? CAPITAINE_HP
          : phase === 4
            ? 0
            : Math.round(CAPITAINE_NOTCHES[phase - 1] * CAPITAINE_HP);
      for (let k = 0; k < 60 * 40; k++) {
        now += 1000 / 60;
        const spot =
          phase === 3
            ? shipPoint(CAPITAINE_ARENA, foe.deck.s > 260 ? 200 : 320, 0)
            : fromFrame(CAPITAINE_ARENA, 60, -200);
        const moved = foe.tick(now, {
          ...spot,
          vx: 0,
          vy: 0,
          airborne: false,
          h: FLOOR + (phase === 3 ? deckZ(250) : 0),
        });
        view.moved(moved, now);
        seen.add(foe.state);
        if (k % 3 === 0) {
          view.render(now, camera);
        }
        if (k % 300 !== 0) {
          continue;
        }
        view.root.traverse((child) => {
          child.updateMatrix();
          expect(child.matrix.elements.every(Number.isFinite)).toBe(true);
          if (child instanceof InstancedMesh) {
            for (let i = 0; i < child.count; i++) {
              child.getMatrixAt(i, matrix);
              expect(matrix.elements.every(Number.isFinite)).toBe(true);
            }
          }
        });
      }
    }
    expect(view.shipLights(now)).toBe(0);
    for (const state of ["order", "whirl", "planted", "sabre", "lodged"]) {
      expect(seen).toContain(state);
    }
    expect(list()).toEqual(objects);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it("touché : il se cabre, blanchit, un éclair ; puis tout revient", async () => {
    const look = await model("boss-capitaine");
    const foe = new Capitaine(CAPITAINE_ARENA, 0, sequence(6));
    const view = new CapitaineView(new Scene(), foe, look, () => FLOOR);
    const parts = view as unknown as {
      skin: { color: Color };
      flashes: { glow: { mesh: Mesh } }[];
      rig: { body: Object3D; flinch: number };
    };
    const head = () => {
      const torso = parts.rig.body.children[0].children[1];
      return new Quaternion().setFromEuler(torso.rotation);
    };
    let now = 0;
    const calm = () => {
      for (const end = now + 1500; now < end; now += 1000 / 60) {
        view.render(now, null);
      }
      return head();
    };
    const before = calm();
    const quiet = foe.tick(now, { ...NOBODY, vx: 0, vy: 0, airborne: false });
    foe.hurtAt = now;
    view.moved({ ...quiet, hurt: { x: foe.x, y: foe.y, z: foe.z } }, now);
    view.render(now + 40, null);
    expect(head().angleTo(before)).toBeGreaterThan(0.3);
    expect(parts.skin.color.r).toBeGreaterThan(1.5);
    expect(parts.flashes.some(({ glow }) => glow.mesh.visible)).toBe(true);
    now += 700;
    calm();
    expect(parts.rig.flinch).toBe(0);
    expect(parts.skin.color.r).toBe(1);
    view.dispose();
  });

  it("son galion : dessiné là où il arrête et porte le kart", async () => {
    const [scene, farScene] = [new Scene(), new Scene()];
    const ship = new GhostShipView(
      scene,
      farScene,
      900,
      {
        near: await model("boss-capitaine-galion"),
        far: await model("boss-capitaine-galion-far"),
      },
      CAPITAINE_ARENA
    );
    expect(triangles(ship.near)).toBeLessThan(9000);
    expect(triangles(ship.far)).toBeLessThan(3500);
    ship.near.updateMatrixWorld(true);
    // Le pont dessiné, à la hauteur où l'on roule ; rien ne dépasse dessus (px)
    const hull = ship.near.children[0] as Mesh;
    const spots = hull.geometry.getAttribute("position");
    const at = new Vector3();
    let boards = 0;
    let proud = 0;
    let guns = 0;
    for (let v = 0; v < spots.count; v++) {
      at.fromBufferAttribute(spots, v).applyMatrix4(hull.matrixWorld);
      const z = at.z - FLOOR;
      const { s, t } = onShip(CAPITAINE_ARENA, at.x, -at.y);
      if (s > 40 && s < 360 && Math.abs(t) < DECK_HALF - 9) {
        boards += Math.abs(z - deckZ(s)) < 2 ? 1 : 0;
        // (entre le pont et la hauteur d'un kart)
        proud += z > deckZ(s) + 1.5 && z < deckZ(s) + 22 ? 1 : 0;
      }
      if (
        t > 76 &&
        Math.abs(z - PORT_Z) < 7 &&
        PORTS.some((port) => Math.abs(port - s) < 7)
      ) {
        guns++;
      }
    }
    expect(boards).toBeGreaterThan(200);
    expect(proud).toBe(0);
    expect(guns).toBeGreaterThan(60);
    const { x, y } = shipPoint(CAPITAINE_ARENA, 250, 0);
    expect(aboard(CAPITAINE_ARENA, x, y, deckZ(250))).not.toBeNull();

    ship.render(1000, x, y);
    expect([ship.near.visible, ship.far.visible]).toEqual([true, false]);
    ship.render(1000, x + 3000, y);
    expect([ship.near.visible, ship.far.visible]).toEqual([false, true]);
    ship.dispose();
    expect(scene.children.length + farScene.children.length).toBe(0);
  });
});
