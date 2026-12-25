import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { litByHub } from "../hub-light";
import { chestBox, chestLid } from "../islets/islet-models";
import { TINY_LIFT } from "../progression/kart-shrink";
import { TINY_WORLD } from "../progression/shrink";
import { TINY_FOLK } from "./tiny-folk";
import { LAMPS } from "./tiny-round";
import {
  FLOOR_UP,
  lampGlow,
  tinyFolkModel,
  villageInside,
  villageShell,
} from "./tiny-village-models";
import { TINY_TREASURE, TINY_VILLAGE } from "./tiny-village";

/** Le dedans n'est dessiné que d'aussi près (px) */
const INSIDE_SEEN = 160;
const CHEST_SCALE = 0.34;

/** Le cap d'un habitant (0 : vers l'entrée, −v) ; son modèle regarde +y */
const facing = (turn: number) => Math.PI - (turn * Math.PI) / 180;

/** La matière du village et du circuit miniatures : celle des îlots, rien de plus à préparer */
export function tinyMaterial(): MeshBasicMaterial {
  const material = litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
  );
  material.name = "islets";
  return material;
}

/** Chapeau-Bas (tiny-village-models.ts), présent dès le chargement, à sa place */
export class TinyVillageView {
  private readonly near = new Group();
  private readonly inside = new Group();
  private readonly far: Mesh;
  private readonly lid: Mesh;
  private readonly lamps: Mesh[];
  private readonly folk: Mesh[];
  private readonly geometries: BufferGeometry[] = [];
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly material: MeshBasicMaterial,
    /** Ses lampions allumés, son trésor trouvé */
    private readonly state: {
      lit: readonly boolean[];
      found: () => boolean;
    }
  ) {
    const { x, y, way, base } = TINY_VILLAGE;
    this.far = this.mesh(villageShell(false));
    for (const one of [this.near, this.far]) {
      one.name = "tiny-village";
      one.position.set(x, -y, base + TINY_LIFT);
      one.scale.setScalar(TINY_WORLD);
      one.rotation.z = ((way + 180) * Math.PI) / 180;
    }
    const lampShape = lampGlow();
    this.lamps = LAMPS.map(({ u, v }, k) => {
      const lamp = k ? new Mesh(lampShape, material) : this.mesh(lampShape);
      lamp.position.set(-u, v, 0);
      return lamp;
    });
    this.folk = TINY_FOLK.map((one) => {
      const mesh = this.mesh(tinyFolkModel(one));
      mesh.position.set(-one.u, one.v, FLOOR_UP);
      mesh.rotation.z = facing(one.turn);
      return mesh;
    });
    const chest = new Group();
    chest.position.set(-TINY_TREASURE.u, TINY_TREASURE.v, FLOOR_UP);
    chest.rotation.z = Math.PI / 2;
    chest.scale.setScalar(CHEST_SCALE);
    this.lid = this.mesh(chestLid());
    this.lid.position.set(6.5, 0, 8);
    chest.add(this.mesh(chestBox()), this.lid);
    this.inside.add(
      this.mesh(villageInside()),
      ...this.lamps,
      ...this.folk,
      chest
    );
    this.near.add(this.mesh(villageShell(true)), this.inside);
    scene.add(this.near);
    farScene.add(this.far);
  }

  private mesh(geometry: BufferGeometry): Mesh {
    this.geometries.push(geometry);
    return new Mesh(geometry, this.material);
  }

  render(dt: number, cameraX: number, cameraY: number) {
    const away = Math.hypot(cameraX - TINY_VILLAGE.x, cameraY - TINY_VILLAGE.y);
    this.near.visible = away < this.reach - TINY_VILLAGE.cap;
    this.far.visible = !this.near.visible;
    this.inside.visible = away < INSIDE_SEEN;
    if (!this.near.visible || !this.inside.visible) {
      return;
    }
    this.time += dt;
    for (const [k, lamp] of this.lamps.entries()) {
      lamp.visible = this.state.lit[k];
    }
    for (const [k, mesh] of this.folk.entries()) {
      const { gesture, turn } = TINY_FOLK[k];
      const t = this.time + k * 1.7;
      const way = facing(turn);
      mesh.position.z =
        FLOOR_UP + (gesture === "hop" ? Math.abs(Math.sin(t * 4)) * 0.8 : 0);
      mesh.rotation.y =
        gesture === "sleep" ? 0.16 + Math.sin(t * 0.8) * 0.06 : 0;
      mesh.rotation.z =
        way + (gesture === "sleep" ? 0 : Math.sin(t * 0.6) * 0.2);
    }
    const open = this.state.found() ? 1.9 : 0;
    this.lid.rotation.y +=
      (open - this.lid.rotation.y) * (1 - Math.exp(-dt * 5));
  }

  dispose() {
    this.near.removeFromParent();
    this.far.removeFromParent();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
  }
}
