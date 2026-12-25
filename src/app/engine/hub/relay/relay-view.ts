import {
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  Mesh,
  type MeshBasicMaterial,
  Object3D,
  type Quaternion,
  type Scene,
} from "three";
import { haloDisc, mistDisc } from "../brumevase/brumevase-models";
import { HUB_LIGHT } from "../hub-light";
import { airMaterial, airMesh } from "../progression/draft-view";
import { tinyMaterial } from "../tiny/tiny-village-view";
import {
  BLOWER,
  GARDEN,
  type Glow,
  KITES,
  LEVEL,
  MILLS,
  MILL_TALL,
  POST,
  RELAY,
  SOCK,
  TURN,
  WINDS,
  onMap,
  relayGlows,
  sockAt,
} from "./relay-layout";
import {
  AIR_TINTS,
  HALO_TINTS,
  bladesModel,
  crossModel,
  housesModel,
  kiteModel,
  lanternModel,
  lifeModel,
  millHeadModel,
  millWheelModel,
  sockModel,
  vaneModel,
} from "./relay-models";
import { WIND_RISE, WIND_TIME, type Winds } from "./relay-winds";

/**
 * Le Relais des Quatre Vents, dessiné : de près la cour et les bâtiments, de loin le poteau et
 * leur silhouette. Ce qui bouge : la girouette (le vent tourne, et s'emballe quand les quatre
 * jardins sont gagnés), les éoliennes, les cerfs-volants, les manches à air, les pales des
 * souffleries et l'arc de leur souffle ; la nuit, les halos. La matière des îlots et celle de
 * l'air, tout dans les scènes dès le chargement : rien à compiler en jeu, rien d'alloué.
 */

/** Du milieu du lieu à ses bords ; ses petites choses, ce qui y tourne, vus d'ici là (px) */
const SPAN = 340;
const DETAIL = 1300;
const DUSK = 0.05;
/** Un repère de nuit ne paraît jamais plus petit que cette part de sa distance */
const BEACON_LEAST = 0.011;
/** Les bouffées d'air d'une soufflerie, de sa grille à son jardin */
const PUFFS = 7;
/** La girouette s'emballe tant de secondes */
const SPREE = 9;

export class RelayView {
  private readonly solid: MeshBasicMaterial = tinyMaterial();
  private readonly glow = airMaterial();
  private readonly air = airMaterial();
  private readonly geometries: BufferGeometry[] = [];
  private readonly near = new Group();
  private readonly detail = new Group();
  private readonly far = new Group();
  private readonly vanes: Mesh[] = [];
  private readonly wheels: Mesh[] = [];
  private readonly heads: Group[] = [];
  private readonly kites: Group[] = [];
  private readonly blades: Mesh[] = [];
  private readonly socks: Mesh[] = [];
  private readonly lanterns: Mesh[] = [];
  private readonly lights = relayGlows();
  private readonly beacons = this.lights.filter((one) => one.far);
  private readonly halos: InstancedMesh;
  private readonly farHalos: InstancedMesh;
  private readonly puffs: InstancedMesh;
  private readonly spot = new Object3D();
  private time = 0;
  private spree = 0;
  private turned = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly winds: Winds
  ) {
    for (const [name, one] of [
      ["relais", this.near],
      ["relais-detail", this.detail],
      ["relais-loin", this.far],
    ] as const) {
      one.name = name;
      one.position.set(RELAY.x, -RELAY.y, LEVEL);
      one.rotation.z = TURN;
    }
    this.near.add(this.mesh(crossModel()), this.mesh(housesModel()));
    this.far.add(this.mesh(crossModel(true)), this.mesh(housesModel(true)));
    this.detail.add(this.mesh(lifeModel()));
    const vane = this.keep(vaneModel());
    for (const into of [this.near, this.far]) {
      const one = new Mesh(vane, this.solid);
      one.position.z = POST.tall;
      into.add(one);
      this.vanes.push(one);
    }
    this.mills();
    for (const { at, long, look } of KITES) {
      const kite = new Group();
      kite.position.set(at[0], at[1], 2);
      kite.rotation.order = "ZYX";
      kite.add(this.mesh(kiteModel(look, long)));
      this.near.add(kite);
      this.kites.push(kite);
    }
    const [blades, sock, lantern] = [
      bladesModel(),
      sockModel(),
      lanternModel(),
    ].map((one) => this.keep(one));
    for (const wind of WINDS) {
      const fan = new Mesh(blades, this.solid);
      fan.position.set(wind.way[0] * BLOWER.at, wind.way[1] * BLOWER.at, 0.48);
      const [u, v] = sockAt(wind);
      const flag = new Mesh(sock, this.solid);
      flag.position.set(u, v, SOCK.tall - 2.4);
      flag.rotation.order = "ZYX";
      const lamp = new Mesh(lantern, this.solid);
      lamp.position.set(u, v, SOCK.tall + 4);
      this.detail.add(fan, flag, lamp);
      this.blades.push(fan);
      this.socks.push(flag);
      this.lanterns.push(lamp);
    }
    // (les halos du lieu, puis un par lanterne gagnée)
    this.halos = this.haloes(this.lights, WINDS.length, "relais-halos");
    this.farHalos = this.haloes(this.beacons, 0, "relais-reperes");
    this.puffs = airMesh(
      mistDisc(),
      this.air,
      WINDS.length * PUFFS,
      "relais-souffles"
    );
    for (let k = 0; k < this.puffs.count; k++) {
      this.puffs.setColorAt(k, AIR_TINTS[Math.floor(k / PUFFS)]);
    }
    this.puffs.renderOrder = 4;
    scene.add(this.near, this.detail, this.halos, this.puffs);
    farScene.add(this.far, this.farHalos);
  }

  private mills() {
    const [head, wheel] = [
      this.keep(millHeadModel()),
      this.keep(millWheelModel()),
    ];
    for (const [u, v] of MILLS) {
      const top = new Group();
      top.position.set(u, v, MILL_TALL + 1);
      const sails = new Mesh(wheel, this.solid);
      sails.position.x = 3;
      top.add(new Mesh(head, this.solid), sails);
      this.near.add(top);
      this.heads.push(top);
      this.wheels.push(sails);
    }
  }

  private haloes(
    lights: readonly Glow[],
    more: number,
    name: string
  ): InstancedMesh {
    const mesh = airMesh(haloDisc(), this.glow, lights.length + more, name);
    for (let k = 0; k < mesh.count; k++) {
      const tint: Color = HALO_TINTS[lights[k]?.tint ?? "warm"];
      mesh.setColorAt(k, tint);
    }
    mesh.renderOrder = 5;
    return mesh;
  }

  private mesh(geometry: BufferGeometry): Mesh {
    return new Mesh(this.keep(geometry), this.solid);
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  /** Les quatre jardins sont gagnés : la girouette s'emballe */
  celebrate() {
    this.spree = SPREE;
  }

  /** Une image : la caméra (sa place sur la carte, son orientation) */
  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    facing: Quaternion | null
  ) {
    this.time += dt;
    this.spree = Math.max(0, this.spree - dt);
    const away = Math.hypot(cameraX - RELAY.x, cameraY - RELAY.y);
    const close = away < Math.max(this.reach - SPAN, SPAN + 200);
    this.near.visible = close;
    this.far.visible = !close;
    this.detail.visible = close && away < DETAIL;
    this.puffs.visible = this.detail.visible;
    this.turn(dt, close);
    if (facing) {
      this.spot.quaternion.copy(facing);
    } else {
      this.spot.quaternion.identity();
    }
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    this.glow.opacity = Math.min(1, night * 1.1);
    this.air.opacity = 1 - 0.55 * night;
    if (this.puffs.visible) {
      this.blow();
    }
    this.halos.visible = close && night > DUSK;
    this.farHalos.visible = !close && night > DUSK;
    if (this.halos.visible) {
      this.shine();
    } else if (this.farHalos.visible) {
      this.guide(away);
    }
  }

  /** Le vent : il vire lentement ; tout ce qui flotte ou tourne le suit */
  private turn(dt: number, close: boolean) {
    const t = this.time;
    const wind = 0.5 + 0.7 * Math.sin(t * 0.11) + 0.35 * Math.sin(t * 0.29 + 2);
    this.turned += dt * 7 * Math.min(1, this.spree / 3);
    for (const vane of this.vanes) {
      vane.rotation.z = wind + this.turned + 0.08 * Math.sin(t * 1.7);
    }
    if (!close) {
      return;
    }
    for (const [k, head] of this.heads.entries()) {
      head.rotation.z = wind + 0.12 * Math.sin(t * 0.7 + k);
      this.wheels[k].rotation.x = t * (1.5 + 0.18 * k) + k;
    }
    for (const [k, kite] of this.kites.entries()) {
      const { lean, toward } = KITES[k];
      kite.rotation.set(
        0,
        lean + 0.07 * Math.sin(t * 0.83 + k * 2),
        toward + 0.16 * Math.sin(t * 0.47 + k)
      );
    }
    for (const [k, sock] of this.socks.entries()) {
      const [a, b] = WINDS[k].way;
      sock.rotation.set(
        0,
        0.18 + 0.1 * Math.sin(t * 2.3 + k),
        Math.atan2(b, a) + 0.22 * Math.sin(t * 1.3 + k * 1.7)
      );
      this.blades[k].rotation.z = t * (this.winds.riding === k ? 26 : 9);
      this.lanterns[k].visible = this.winds.done[k];
    }
  }

  /** L'arc du souffle, de chaque grille à son jardin : on voit où il mène */
  private blow() {
    const { spot, time, puffs } = this;
    const [flight, high] = [WIND_TIME, (WIND_RISE * WIND_TIME) / 4];
    for (const [w, { way }] of WINDS.entries()) {
      for (let n = 0; n < PUFFS; n++) {
        const s = (time * (60 / flight) + n / PUFFS + w * 0.13) % 1;
        const out = BLOWER.at + (GARDEN.at - BLOWER.at) * s;
        const side = 4 * Math.sin(s * 9 + n * 2.1);
        const [x, y] = onMap(
          way[0] * out - way[1] * side,
          way[1] * out + way[0] * side
        );
        spot.position.set(x, -y, LEVEL + 3 + high * 4 * s * (1 - s));
        spot.scale.setScalar(
          (6 + 10 * s) * Math.min(1, s * 8, (1 - s) * 5) + 0.01
        );
        spot.updateMatrix();
        puffs.setMatrixAt(w * PUFFS + n, spot.matrix);
      }
    }
    puffs.instanceMatrix.needsUpdate = true;
  }

  private halo(
    mesh: InstancedMesh,
    k: number,
    [u, v]: readonly [number, number],
    z: number,
    size: number
  ) {
    const [x, y] = onMap(u, v);
    this.spot.position.set(x, -y, LEVEL + z);
    this.spot.scale.setScalar(size);
    this.spot.updateMatrix();
    mesh.setMatrixAt(k, this.spot.matrix);
  }

  private shine() {
    const { halos, lights, time, winds } = this;
    for (const [k, { u, v, z, size }] of lights.entries()) {
      const wave = 1 + 0.05 * Math.sin(time * 1.9 + k * 1.3);
      this.halo(halos, k, [u, v], z, size * wave);
    }
    for (const [k, wind] of WINDS.entries()) {
      this.halo(
        halos,
        lights.length + k,
        sockAt(wind),
        SOCK.tall + 4,
        winds.done[k] ? 34 : 0
      );
    }
    halos.instanceMatrix.needsUpdate = true;
  }

  /** Les repères, d'aussi loin qu'on les voie */
  private guide(away: number) {
    for (const [k, { u, v, z, size, far }] of this.beacons.entries()) {
      const least = away * BEACON_LEAST * (k ? 0.5 : 1);
      this.halo(this.farHalos, k, [u, v], z, Math.max(far ?? size, least));
    }
    this.farHalos.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const one of [this.near, this.detail, this.far]) {
      one.removeFromParent();
    }
    for (const one of [this.halos, this.farHalos, this.puffs]) {
      one.removeFromParent();
      one.geometry.dispose();
      one.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.glow.dispose();
    this.air.dispose();
    this.solid.dispose();
  }
}
