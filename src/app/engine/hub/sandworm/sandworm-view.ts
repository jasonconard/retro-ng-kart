import {
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Scene,
} from "three";
import { haloDisc, mistDisc } from "../brumevase/brumevase-models";
import { HUB_LIGHT, litByHub } from "../hub-light";
import { airMaterial, airMesh } from "../progression/draft-view";
import { type DuneRun, onBrow } from "./sandworm-run";
import {
  BEACONS,
  CARAVAN,
  FIRE,
  FLAG_TALL,
  GREAT_LAMP,
  HEAD,
  SAND,
  WORM,
  backZ,
  besideSpine,
  crestFlags,
  meshZ,
  sandwormLights,
} from "./sandworm-layout";
import {
  FIRE_HALO,
  SAND_TINT,
  TEAL_HALO,
  WARM_HALO,
  campModel,
  eyeAt,
  eyeModel,
  flagLampModel,
  flameModel,
  lidModel,
  wormModel,
} from "./sandworm-models";

/**
 * Le Grand Dormeur, dessiné : de près le ver et le campement, de loin sa silhouette. Ce qui
 * bouge : le feu, le sable qu'il souffle par le nez, sa paupière quand on lui roule sur le
 * front (ou que la ligne des caravanes est faite), les lanternes des fanions sautés ; la nuit,
 * les halos. La matière des îlots et celle de l'air, tout dans les scènes dès le chargement :
 * rien à compiler en jeu, rien d'alloué par image.
 */

/** Du milieu du lieu à ses bords ; ses petites choses ne se voient que d'ici là (px) */
const SPAN = 760;
const DETAIL = 1500;
const DUSK = 0.05;
/** Un repère ne paraît jamais plus petit que cette part de sa distance */
const BEACON_LEAST = 0.014;
/** Il dort : un souffle toutes les tant de secondes, qui dure tant */
const BREATH = { every: 6.5, out: 2.6 } as const;
const PUFFS = 14;
/** La paupière ouverte (rad), et ce qu'elle met à s'ouvrir, à se refermer */
const LID_OPEN = 1.25;
const LID_PACE = { open: 5, close: 1.1 } as const;
/** Réveillé par la ligne, il regarde un moment (s) */
export const LOOK_TIME = 7;

export class SandwormView {
  private readonly solid: MeshBasicMaterial;
  private readonly glow = airMaterial();
  private readonly dust = airMaterial();
  private readonly geometries: BufferGeometry[] = [];
  private readonly near = new Group();
  private readonly detail = new Group();
  private readonly far = new Group();
  private readonly lids: Group[] = [];
  private readonly lamps: Mesh[] = [];
  private readonly flame: Mesh;
  private readonly lights = sandwormLights();
  private readonly halos: InstancedMesh;
  private readonly puffs: InstancedMesh;
  private readonly beacons: InstancedMesh[] = [];
  private readonly spot = new Object3D();
  private readonly nose: readonly (readonly [number, number])[];
  private readonly wind: readonly [number, number];
  private time = 0;
  private awake = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly run: DuneRun
  ) {
    this.solid = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.solid.name = "islets";
    for (const [name, one] of [
      ["dormeur", this.near],
      ["dormeur-detail", this.detail],
      ["dormeur-loin", this.far],
    ] as const) {
      one.name = name;
      one.position.set(WORM.x, -WORM.y, 0);
    }
    this.near.add(this.mesh(wormModel()));
    this.far.add(this.mesh(wormModel(true)));
    this.detail.add(this.mesh(campModel()));
    const [eye, lid] = [this.keep(eyeModel()), this.keep(lidModel())];
    for (const side of [1, -1]) {
      const { at, out } = eyeAt(side);
      const socket = new Group();
      socket.position.set(...at);
      socket.rotation.z = out;
      const ball = new Mesh(eye, this.solid);
      const shade = new Group();
      shade.add(new Mesh(lid, this.solid));
      socket.add(ball, shade);
      this.near.add(socket);
      this.lids.push(shade);
    }
    this.flame = this.mesh(flameModel());
    this.flame.position.set(FIRE.x - WORM.x, WORM.y - FIRE.y, SAND);
    this.detail.add(this.flame);
    const lamp = this.keep(flagLampModel());
    for (const k of CARAVAN.crests.keys()) {
      for (const [x, y] of crestFlags(k)) {
        const one = new Mesh(lamp, this.solid);
        one.position.set(x - WORM.x, WORM.y - y, meshZ(x, y) + FLAG_TALL + 3);
        this.detail.add(one);
        this.lamps.push(one);
      }
    }
    // (les halos des lanternes, puis un par lanterne de fanion)
    const count = this.lights.length + this.lamps.length;
    this.halos = airMesh(haloDisc(), this.glow, count, "dormeur-halos");
    for (let k = 0; k < count; k++) {
      this.halos.setColorAt(k, WARM_HALO);
    }
    this.halos.renderOrder = 5;
    this.puffs = airMesh(mistDisc(), this.dust, PUFFS, "dormeur-souffle");
    for (let k = 0; k < PUFFS; k++) {
      this.puffs.setColorAt(k, SAND_TINT);
    }
    this.puffs.renderOrder = 4;
    scene.add(this.near, this.detail, this.halos, this.puffs);
    farScene.add(this.far);
    for (const [name, into] of [
      ["dormeur-reperes", scene],
      ["dormeur-reperes-loin", farScene],
    ] as const) {
      const one = airMesh(haloDisc(), this.glow, BEACONS.length, name);
      for (const [k, [x, y, z]] of BEACONS.entries()) {
        const fire = x === FIRE.x && y === FIRE.y;
        const teal = z === GREAT_LAMP.z || k > 4;
        one.setColorAt(k, fire ? FIRE_HALO : teal ? TEAL_HALO : WARM_HALO);
      }
      one.renderOrder = 5;
      into.add(one);
      this.beacons.push(one);
    }
    const tip = HEAD.tip - 40;
    this.nose = [besideSpine(tip, 12), besideSpine(tip, -12)];
    const [[ax, ay], [bx, by]] = [
      besideSpine(HEAD.tip - 30, 0),
      besideSpine(HEAD.tip, 0),
    ];
    const long = Math.hypot(bx - ax, by - ay);
    this.wind = [(bx - ax) / long, (by - ay) / long];
  }

  private mesh(geometry: BufferGeometry): Mesh {
    return new Mesh(this.keep(geometry), this.solid);
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  /** La ligne est faite : il ouvre les yeux un moment */
  wake() {
    this.awake = LOOK_TIME;
  }

  /** Une image : la caméra (sur la carte, son orientation), le kart */
  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    facing: Quaternion | null,
    kart: { x: number; y: number; h: number; airborne: boolean } | null
  ) {
    this.time += dt;
    const away = Math.hypot(cameraX - WORM.x, cameraY - WORM.y);
    const close = away < Math.max(this.reach - SPAN, SPAN + 200);
    this.near.visible = close;
    this.far.visible = !close;
    this.detail.visible = close && away < DETAIL;
    this.puffs.visible = this.detail.visible;
    this.awake = Math.max(0, this.awake - dt);
    if (close) {
      const open = this.awake > 0 || (kart !== null && onBrow(kart));
      const k = 1 - Math.exp(-dt * (open ? LID_PACE.open : LID_PACE.close));
      for (const lid of this.lids) {
        lid.rotation.y += ((open ? -LID_OPEN : 0.12) - lid.rotation.y) * k;
      }
    }
    this.face(facing);
    if (this.detail.visible) {
      const t = this.time;
      this.flame.scale.set(
        1 + 0.12 * Math.sin(t * 9.1),
        1 + 0.12 * Math.sin(t * 7.3 + 1),
        1 + 0.22 * Math.sin(t * 11.7) * Math.sin(t * 3.1)
      );
      for (const [k, lamp] of this.lamps.entries()) {
        lamp.visible = k >> 1 < this.run.count;
      }
      this.breathe();
    }
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    this.halos.visible = this.detail.visible;
    this.glow.opacity = Math.min(1, Math.max(0.35, night * 1.1));
    // (le sable soufflé n'éclaire pas la nuit)
    this.dust.opacity = 1 - 0.8 * night;
    if (this.halos.visible) {
      this.shine(night);
    }
    const [here, there] = this.beacons;
    here.visible = close && night > DUSK;
    there.visible = !close && night > DUSK;
    if (night > DUSK) {
      this.glow.opacity = Math.min(1, night * 1.1);
      this.guide(close ? here : there, away);
    }
  }

  /** Il souffle : le sable s'envole de ses naseaux, s'étale et retombe */
  private breathe() {
    const { spot, time, nose, wind } = this;
    const t = time % BREATH.every;
    for (let k = 0; k < PUFFS; k++) {
      const born = ((k >> 1) / (PUFFS / 2)) * BREATH.out;
      const age = (t - born) / 1.9;
      const alive = age > 0 && age < 1;
      const [x, y] = nose[k & 1];
      const out = 8 + 64 * Math.sqrt(Math.max(0, age));
      const aside = ((k & 1) * 2 - 1) * -9 * age + 5 * Math.sin(k * 2.4);
      spot.position.set(
        x + wind[0] * out - wind[1] * aside,
        -(y + wind[1] * out + wind[0] * aside),
        SAND + backZ(HEAD.tip - 40) + 1 + 9 * age * (1.6 - age)
      );
      spot.scale.setScalar(
        alive ? 5 + 19 * age * (age > 0.7 ? (1 - age) / 0.3 : 1) : 0
      );
      spot.updateMatrix();
      this.puffs.setMatrixAt(k, spot.matrix);
    }
    this.puffs.instanceMatrix.needsUpdate = true;
  }

  /** Les repères, d'aussi loin qu'on les voie ; le feu danse */
  private guide(mesh: InstancedMesh, away: number) {
    const least = away * BEACON_LEAST;
    for (const [k, [x, y, z, size]] of BEACONS.entries()) {
      const fire = x === FIRE.x && y === FIRE.y;
      const dance = fire ? 1 + 0.07 * Math.sin(this.time * 8.3) : 1;
      this.halo(mesh, k, x, y, z, Math.max(size, least) * dance);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  private halo(
    mesh: InstancedMesh,
    k: number,
    x: number,
    y: number,
    z: number,
    size: number
  ) {
    this.spot.position.set(x, -y, z);
    this.spot.scale.setScalar(size);
    this.spot.updateMatrix();
    mesh.setMatrixAt(k, this.spot.matrix);
  }

  private face(facing: Quaternion | null) {
    if (facing) {
      this.spot.quaternion.copy(facing);
    } else {
      this.spot.quaternion.identity();
    }
  }

  /** Les lanternes la nuit ; celles des fanions sautés, le jour aussi */
  private shine(night: number) {
    const { lights, halos, lamps, time } = this;
    for (const [k, [x, y, z, size]] of lights.entries()) {
      const wave = 1 + 0.05 * Math.sin(time * 1.9 + k * 1.3);
      this.halo(halos, k, x, y, z, night > DUSK ? size * wave : 0);
    }
    for (const [k, lamp] of lamps.entries()) {
      this.halo(
        halos,
        lights.length + k,
        WORM.x + lamp.position.x,
        WORM.y - lamp.position.y,
        lamp.position.z,
        lamp.visible ? 30 : 0
      );
    }
    halos.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const one of [this.near, this.detail, this.far]) {
      one.removeFromParent();
    }
    for (const one of [this.halos, this.puffs, ...this.beacons]) {
      one.removeFromParent();
      one.geometry.dispose();
      one.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.glow.dispose();
    this.dust.dispose();
    this.solid.dispose();
  }
}
