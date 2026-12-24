import {
  type BufferGeometry,
  Group,
  Mesh,
  type MeshBasicMaterial,
  type Scene,
} from "three";
import { DraftView, airMaterial } from "../progression/draft-view";
import { TINY_WORLD } from "../progression/shrink";
import {
  ALTAR,
  BRAZIERS,
  DOOR,
  MOUTH,
  NAVE,
  SANCTUARY,
  SANCTUARY_DRAFT,
  SEALS,
  SHRINE,
  STELES,
  Z,
} from "./sanctuary";
import {
  at,
  beamModel,
  crownModel,
  doorModel,
  flameModel,
  gateModel,
  heartInside,
  lampModel,
  sanctuaryFar,
  sanctuaryShell,
  steleModel,
  waterModel,
} from "./sanctuary-models";

/** Le petit temple n'a de dedans que vu d'aussi près (px) */
const INSIDE_SEEN = 90;
/** La petite réplique posée sur l'autel */
const REPLICA = 0.036;
const BEAM = 420;
/** Les stèles s'allument, les flammes prennent en ce temps (s) */
const KINDLE = 0.7;
const DOOR_DEEP = DOOR.top - Z.deck + 1.5;
const GATE_DEEP = MOUTH.tall + 1.4;

export interface SanctuaryLook {
  /** Les capacités qu'il a (l'ordre de SEALS) */
  owned: readonly boolean[];
  /** Les sceaux de la visite */
  seals: number;
  done: boolean;
  door: number;
  gate: boolean;
  timed: boolean;
  night: number;
}

/** Le sanctuaire (sanctuary-models.ts), présent dès le chargement, à sa place */
export class SanctuaryView {
  private readonly near = new Group();
  private readonly heart = new Group();
  private readonly far = new Group();
  private readonly geometries: BufferGeometry[] = [];
  private readonly steles: { dark: Mesh; lit: Mesh }[];
  private readonly lamps: { dark: Mesh; lit: Mesh }[];
  private readonly flames: Mesh[];
  private readonly kindled = [0, 0, 0];
  private readonly door: Mesh;
  private readonly gate: Mesh;
  private readonly water: Mesh;
  private readonly beams: Mesh[];
  private readonly crown: Mesh;
  private readonly replica: Mesh;
  private readonly air = airMaterial();
  private readonly draft: DraftView;
  private time = 0;
  private open = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly material: MeshBasicMaterial
  ) {
    const { x, y, base } = SANCTUARY;
    this.air.name = "sanctuaire-eau";
    for (const one of [this.near, this.far]) {
      one.name = "sanctuaire";
      // (son repère est celui de l'île : on y entre plein nord)
      one.position.set(x, -y, base);
    }
    const pair = (dark: BufferGeometry, lit: BufferGeometry) => ({
      dark: this.mesh(dark),
      lit: this.mesh(lit),
    });
    this.steles = STELES.map(({ u, v }, k) => {
      const two = pair(steleModel(k, false), steleModel(k, true));
      for (const one of [two.dark, two.lit]) {
        one.position.set(...at(u, v, Z.deck));
        // (tournées vers qui monte la rampe)
        one.rotation.z = ((u - NAVE.u) / 42) * 0.5;
        this.near.add(one);
      }
      return two;
    });
    this.lamps = [0, 1, 2].map((k) => {
      const two = pair(lampModel(k, false), lampModel(k, true));
      for (const one of [two.dark, two.lit]) {
        one.position.set(
          ...at(
            SHRINE.u + (k - 1) * 5.4,
            SHRINE.v + SHRINE.r + 0.6 - Math.abs(k - 1) * 0.5,
            Z.tower + (k === 1 ? 9.2 : 7.6)
          )
        );
        this.near.add(one);
      }
      return two;
    });
    this.flames = BRAZIERS.map(({ u, v, z }, k) => {
      const mesh = this.mesh(flameModel(k));
      mesh.position.set(...at(u, v, z + 8));
      this.near.add(mesh);
      return mesh;
    });
    this.door = this.mesh(doorModel());
    this.door.position.set(...at(NAVE.u, DOOR.v, Z.deck));
    this.gate = this.mesh(gateModel());
    this.gate.scale.setScalar(TINY_WORLD);
    this.gate.position.set(...at(SHRINE.u, SHRINE.v + SHRINE.r - 1, Z.tower));

    this.crown = this.mesh(crownModel());
    const far = sanctuaryFar();
    this.geometries.push(far);
    this.replica = new Mesh(far, material);
    this.replica.scale.setScalar(REPLICA);
    this.replica.position.set(ALTAR.u, -ALTAR.v, 6.2);
    // (elle regarde l'entrée du cœur)
    this.replica.rotation.z = Math.PI / 2;
    this.heart.add(this.mesh(heartInside()), this.crown, this.replica);
    this.heart.position.set(...at(SHRINE.u, SHRINE.v, Z.tower));
    this.heart.scale.setScalar(TINY_WORLD);

    this.water = this.mesh(waterModel(), this.air);
    this.water.renderOrder = 1;
    const beam = beamModel(BEAM, 15);
    this.geometries.push(beam);
    this.beams = [this.near, this.far].map((group) => {
      const mesh = new Mesh(beam, this.air);
      mesh.renderOrder = 2;
      group.add(mesh);
      return mesh;
    });
    this.near.add(
      this.mesh(sanctuaryShell()),
      this.door,
      this.gate,
      this.heart,
      this.water
    );
    this.far.add(new Mesh(far, material));
    scene.add(this.near);
    farScene.add(this.far);
    this.draft = new DraftView(scene, reach, [SANCTUARY_DRAFT]);
  }

  private mesh(
    geometry: BufferGeometry,
    material: MeshBasicMaterial = this.material
  ): Mesh {
    this.geometries.push(geometry);
    return new Mesh(geometry, material);
  }

  render(dt: number, cameraX: number, cameraY: number, look: SanctuaryLook) {
    const { x, y, reach } = SANCTUARY;
    const away = Math.hypot(cameraX - x, cameraY - y);
    this.near.visible = away < this.reach - reach;
    this.far.visible = !this.near.visible;
    this.draft.render(dt, cameraX, cameraY);
    this.air.color.setScalar(1 - 0.45 * look.night);
    this.time += dt;
    const pulse = 1 + Math.sin(this.time * 1.1) * 0.06;
    for (const beam of this.beams) {
      beam.visible = !look.done || look.night > 0.3;
      beam.scale.set(1, 1, pulse);
    }
    if (!this.near.visible) {
      return;
    }
    for (const [k, { dark, lit }] of this.steles.entries()) {
      lit.visible = look.owned[k];
      dark.visible = !lit.visible;
    }
    for (const [k, { dark, lit }] of this.lamps.entries()) {
      lit.visible = look.seals > k;
      dark.visible = !lit.visible;
    }
    for (const [k, flame] of this.flames.entries()) {
      const to = look.seals > k ? 1 : 0;
      const step = dt / KINDLE;
      this.kindled[k] += Math.max(-step, Math.min(step, to - this.kindled[k]));
      const size = this.kindled[k];
      flame.visible = size > 0.02;
      const lick = Math.sin(this.time * 9 + k * 2) * 0.09;
      flame.scale.set(
        size * (1 - lick * 0.4),
        size * (1 - lick * 0.4),
        size * (1 + lick)
      );
      flame.rotation.z = Math.sin(this.time * 2.3 + k) * 0.3;
    }
    // (la grande porte s'enfonce dans le socle ; elle tremble en partant)
    const { door } = look;
    this.door.position.z = Z.deck - door * door * (3 - 2 * door) * DOOR_DEEP;
    this.door.position.x =
      -NAVE.u + (door > 0 && door < 1 ? Math.sin(this.time * 55) * 0.18 : 0);
    this.door.visible = door < 1;
    this.open += Math.max(
      -dt / KINDLE,
      Math.min(dt / KINDLE, (look.gate ? 1 : 0) - this.open)
    );
    this.gate.position.z = Z.tower - this.open * GATE_DEEP * TINY_WORLD;
    this.gate.visible = this.open < 1;
    this.water.position.z = Math.sin(this.time * 0.9) * 0.3;
    this.heart.visible =
      Math.hypot(cameraX - (x - SHRINE.u), cameraY - (y - SHRINE.v)) <
      INSIDE_SEEN;
    this.crown.position.set(
      ALTAR.u,
      -ALTAR.v,
      21 + Math.sin(this.time * 1.4) * 0.8
    );
    this.crown.rotation.z = this.time * (look.timed ? 1.6 : 0.5);
    this.crown.rotation.x = Math.sin(this.time * 0.8) * 0.18;
    // (le cœur bat plus haut quand les trois sceaux brûlent)
    this.crown.scale.setScalar(
      look.seals >= SEALS.length - 1 ? pulse * 1.1 : 0.9
    );
  }

  dispose() {
    this.near.removeFromParent();
    this.far.removeFromParent();
    this.draft.dispose();
    this.air.dispose();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
  }
}
