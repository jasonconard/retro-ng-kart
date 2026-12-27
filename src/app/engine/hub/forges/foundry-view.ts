import {
  type BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  type Scene,
} from "three";
import { HUB_LIGHT } from "../hub-light";
import { chance, model } from "../riviera/riviera-shapes";
import { tinyMaterial } from "../tiny/tiny-village-view";
import {
  bellowsModel,
  craneModel,
  hotModel,
  insideModel,
  panesModel,
  ramModel,
} from "./foundry-inside";
import {
  BELLOWS,
  CHIMNEYS,
  CRANE,
  FURNACE,
  HALL,
  HAMMERS,
  RUN,
  SITE,
  type Spot,
  toMap,
  WORKERS,
} from "./foundry-layout";
import { outsideModel, STACK } from "./foundry-outside";
import { ORE } from "./foundry-shapes";
import { BRIDGE_ORIGIN, bridgeModel } from "./lava-bridge";
import { gesture, MoleCrew } from "./moles";

/**
 * La grande fonderie, dessinée : son dehors et le pont dans la lumière de l'île, sa salle
 * dans celle de ses feux. Tout est dans les scènes dès le chargement : rien à compiler ni
 * à allouer en jeu.
 */

/** La moitié du bâtiment (px) ; d'où l'on voit sa salle, d'où elle s'anime */
const SIZE = 200;
const ROOM_SEEN = 800;
const ALIVE = 620;
/** Les cheminées fument de plus loin */
const SMOKE_SEEN = 1500;

const DAY = new Color(1, 1, 1);
const NIGHT = new Color(0.09, 0.11, 0.24);

/** Un coup de marteau : toutes les BEAT s ; il monte, reste, tombe */
const BEAT = 2.6;
const UP = 15;
const FALL = 0.12;
/** Le fer sous la masse */
const IRON = 11;
const SPARKS = 12;
const SPARK_LIFE = 0.55;
/** Les plaques de croûte sur la coulée, leur vitesse (px/s) */
const CRUSTS = 16;
const FLOW = 9;
/** Les bouffées d'une cheminée, leur vie (s), leur montée (px) */
const PUFFS = 6;
const PUFF_LIFE = 7;
const PUFF_RISE = 74;
/** Leurs bouches : (u, v, hauteur, taille) */
const STACKS: readonly (readonly [number, number, number, number])[] = [
  [FURNACE.u, FURNACE.v, STACK.top + 6, 13],
  ...CHIMNEYS.map(
    ([u, v, r, top]): readonly [number, number, number, number] => [
      u,
      v,
      top + 5,
      r * 0.8,
    ]
  ),
];

/** La hauteur de la masse, `t` s après le début de son coup */
export function ramAt(t: number): number {
  const at = t % BEAT;
  if (at < FALL) {
    return UP * (1 - (at / FALL) ** 2);
  }
  return UP * Math.min(1, Math.max(0, at - 0.5) / 1.3);
}

export class FoundryView {
  private readonly stone = tinyMaterial();
  /** La salle : ses couleurs telles quelles, sa lumière déjà dedans */
  private readonly room = plain("forges-salle");
  private readonly panes = plain("forges-vitres");
  private readonly hot = plain("forges-feu");
  private readonly geometries: BufferGeometry[] = [];
  private readonly near = new Group();
  private readonly far = new Group();
  private readonly inside = new Group();
  private readonly bridge: Mesh;
  private readonly farBridge: Mesh;
  private readonly rams: readonly Mesh[];
  private readonly crane: Mesh;
  private readonly bellows: Mesh;
  private readonly sparks: InstancedMesh;
  private readonly crusts: InstancedMesh;
  private readonly smoke: InstancedMesh;
  private readonly crew: MoleCrew;
  private readonly yardCrew: MoleCrew;
  private readonly spot = new Object3D();
  private readonly middle: Spot = toMap(HALL.long / 2, 0);
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number
  ) {
    const { stone, room, hot } = this;
    this.crew = new MoleCrew(
      WORKERS.filter(({ u }) => u > 0),
      room,
      true
    );
    this.yardCrew = new MoleCrew(
      WORKERS.filter(({ u }) => u <= 0),
      stone,
      false
    );
    const ram = ramModel();
    this.geometries.push(ram);
    this.rams = HAMMERS.map(([u, v]) => {
      const mesh = new Mesh(ram, room);
      mesh.name = "forges-marteau";
      mesh.position.set(u, -v, IRON + UP);
      return mesh;
    });
    this.crane = this.mesh(craneModel(), room, "pont-roulant");
    this.crane.position.set(CRANE.from, 0, CRANE.z);
    this.bellows = this.mesh(bellowsModel(), room, "soufflet");
    this.bellows.position.set(BELLOWS.u + BELLOWS.long, -BELLOWS.v, 3);
    this.sparks = this.swarm(
      model([0, 0], false, (kit) => kit.bulb([0, 0, 0], 0.55, ORE.hotter)),
      hot,
      HAMMERS.length * SPARKS,
      "etincelles"
    );
    this.crusts = this.swarm(
      model([0, 0], false, (kit) => {
        const f = kit.frame(0, 0);
        kit.tri(f(-2, -1.4, 0), f(1.6, -1.8, 0), f(2.2, 0.8, 0), "#a63a14");
        kit.tri(f(-2, -1.4, 0), f(2.2, 0.8, 0), f(-1.2, 1.7, 0), "#8f3012");
      }),
      hot,
      CRUSTS,
      "croute"
    );
    this.smoke = this.swarm(
      model([0, 0], false, (kit) => {
        kit.b.blob([0, 0, 0], 1, 0.92, "#cfc8d2", 0.04);
        kit.b.blob([0.6, 0.3, 0.3], 0.75, 0.7, "#e2dce4", 0.04);
      }),
      stone,
      STACKS.length * PUFFS,
      "fumee"
    );
    this.near.add(
      this.mesh(outsideModel(false), stone, "fonderie"),
      this.smoke,
      ...this.yardCrew.meshes
    );
    this.far.add(this.mesh(outsideModel(true), stone, "loin"));
    this.inside.add(
      this.mesh(insideModel(), room, "salle"),
      this.mesh(panesModel(), this.panes, "vitres"),
      this.mesh(hotModel(), hot, "feu"),
      ...this.rams,
      this.crane,
      this.bellows,
      this.sparks,
      this.crusts,
      ...this.crew.meshes
    );
    this.bridge = this.mesh(bridgeModel(false), stone, "pont");
    this.farBridge = this.mesh(bridgeModel(true), stone, "pont-loin");
    for (const group of [this.near, this.far, this.inside]) {
      group.position.set(SITE.x, -SITE.y, SITE.floor);
      group.rotation.z = -SITE.way;
    }
    for (const mesh of [this.bridge, this.farBridge]) {
      mesh.position.set(BRIDGE_ORIGIN[0], -BRIDGE_ORIGIN[1], 0);
    }
    scene.add(this.near, this.inside, this.bridge);
    farScene.add(this.far, this.farBridge);
    this.puff();
    this.work();
  }

  private mesh(
    geometry: BufferGeometry,
    material: MeshBasicMaterial,
    name: string
  ): Mesh {
    this.geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.name = `forges-${name}`;
    return mesh;
  }

  private swarm(
    geometry: BufferGeometry,
    material: MeshBasicMaterial,
    count: number,
    name: string
  ): InstancedMesh {
    this.geometries.push(geometry);
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.name = `forges-${name}`;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Une place, une taille, dans une nuée */
  private set(
    mesh: InstancedMesh,
    k: number,
    u: number,
    v: number,
    z: number,
    size: number,
    turn = 0
  ) {
    const { spot } = this;
    spot.position.set(u, -v, z);
    spot.rotation.z = turn;
    spot.scale.setScalar(size);
    spot.updateMatrix();
    mesh.setMatrixAt(k, spot.matrix);
  }

  /** Les fumées : elles gonflent en montant, penchent dans le vent, s'effilochent */
  private puff() {
    for (let k = 0; k < STACKS.length * PUFFS; k++) {
      const [u, v, z, size] = STACKS[Math.floor(k / PUFFS)];
      const t = (this.time / PUFF_LIFE + k / PUFFS + k * 0.013) % 1;
      const grow = size * (0.55 + 0.9 * t) * Math.min(1, (1 - t) * 3);
      const drift = 30 * t * t;
      this.set(
        this.smoke,
        k,
        u + drift + Math.sin(k * 5 + t * 4) * 3,
        v - drift * 0.6,
        z + PUFF_RISE * t,
        Math.max(0.001, grow),
        k * 2 + t
      );
    }
    this.smoke.instanceMatrix.needsUpdate = true;
  }

  /** Les marteaux et leurs étincelles, la coulée, le pont roulant, le soufflet */
  private work() {
    const { time, rams, sparks, crusts } = this;
    for (const [n, ram] of rams.entries()) {
      const beat = time + n * BEAT * 0.5;
      ram.position.z = IRON + ramAt(beat);
      const age = ((beat % BEAT) - FALL) / SPARK_LIFE;
      const alive = age > 0 && age < 1;
      const [u, v] = HAMMERS[n];
      for (let k = 0; k < SPARKS; k++) {
        const a = (k / SPARKS) * Math.PI * 2 + chance(k, n);
        const out = alive ? 5 + age * (8 + 9 * chance(k, 2)) : 0;
        this.set(
          sparks,
          n * SPARKS + k,
          u + Math.cos(a) * out,
          v + Math.sin(a) * out,
          alive ? 12 + age * 22 * (0.5 + chance(k, 3)) - age * age * 26 : 12,
          alive ? 1.2 - age : 0.001
        );
      }
    }
    sparks.instanceMatrix.needsUpdate = true;
    const [from, side] = [FURNACE.u - FURNACE.r - 2, 68];
    const straight = from - RUN.u;
    for (let k = 0; k < CRUSTS; k++) {
      const way = k % 2 ? 1 : -1;
      const s =
        (time * FLOW + (k * (straight + side)) / CRUSTS) % (straight + side);
      const off = (chance(k, 6) - 0.5) * 7;
      const turned = s > straight;
      const fade = Math.min(1, s / 8, (straight + side - s) / 8);
      this.set(
        crusts,
        k,
        turned ? RUN.u + off : from - s,
        turned ? way * (s - straight) : off,
        2.6,
        Math.max(0.001, fade * (0.6 + 0.5 * chance(k, 7))),
        k * 1.7 + s * 0.02
      );
    }
    crusts.instanceMatrix.needsUpdate = true;
    this.crane.position.x =
      CRANE.from +
      (CRANE.to - CRANE.from) * (0.5 - 0.5 * Math.cos(time * 0.22));
    // (le soufflet suit les bras de sa taupe)
    this.bellows.scale.z = 1 + gesture("bellows", time + 1.4) * 1.1;
    this.hot.color.setScalar(
      1 + 0.07 * Math.sin(time * 2.1) + 0.03 * Math.sin(time * 7.3)
    );
  }

  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    kartX: number,
    kartY: number
  ) {
    const away = Math.hypot(cameraX - this.middle[0], cameraY - this.middle[1]);
    const close = away < this.reach - SIZE;
    this.near.visible = this.bridge.visible = close;
    this.far.visible = this.farBridge.visible = !close;
    this.inside.visible = close && away < ROOM_SEEN;
    if (!close) {
      return;
    }
    this.time += dt;
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    this.panes.color.copy(DAY).lerp(NIGHT, night);
    this.smoke.visible = away < SMOKE_SEEN;
    if (this.smoke.visible) {
      this.puff();
    }
    if (away < ALIVE) {
      this.work();
      this.crew.render(dt, this.time, kartX, kartY);
      this.yardCrew.render(dt, this.time, kartX, kartY);
    }
  }

  dispose() {
    for (const one of [
      this.near,
      this.far,
      this.inside,
      this.bridge,
      this.farBridge,
    ]) {
      one.removeFromParent();
    }
    this.crew.dispose();
    this.yardCrew.dispose();
    for (const mesh of [this.sparks, this.crusts, this.smoke]) {
      mesh.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of [this.stone, this.room, this.panes, this.hot]) {
      material.dispose();
    }
  }
}

function plain(name: string): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  material.name = name;
  return material;
}
