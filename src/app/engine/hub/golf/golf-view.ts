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
import { haloDisc } from "../brumevase/brumevase-models";
import { HUB_LIGHT, litByHub } from "../hub-light";
import { airMaterial, airMesh } from "../progression/draft-view";
import { PUTTERS } from "./golf-folk";
import {
  BEACONS,
  BOARD,
  CURBS,
  FLAG,
  GOLF,
  GOLF_LEVEL,
  HOLES,
  MILL,
  golfLights,
  meshZ,
} from "./golf-layout";
import {
  BULB_HALO,
  FLY,
  boardX,
  clothModel,
  curbsModel,
  extrasModel,
  farLawnsModel,
  landmarksModel,
  lawnsModel,
  pinModel,
  sailsModel,
  smallBall,
} from "./golf-models";
import { FLAG_REACH, type GolfRound } from "./golf-round";

/**
 * Le Golf des Géants, dessiné : de près tout le terrain, de loin ses repères et ses
 * pelouses à plat. Ce qui bouge : les ailes du moulin, la toile du grand drapeau, les
 * petits drapeaux qui se lèvent devant le kart, les balles des joueurs, les lampes du
 * tableau ; la nuit, les halos des lampes et des lucioles. La matière des îlots et celle
 * de l'air, tout dans les scènes dès le chargement : rien à compiler en jeu, rien
 * d'alloué par image.
 */

/** Du milieu du golf à ses bords ; ses petites choses ne se voient que d'ici là (px) */
const SPAN = 760;
const DETAIL = 1500;
/** Les ailes du moulin (rad par seconde) */
const SAILS_TURN = 0.55;
/** Un drapeau se lève d'autant devant le kart (px) */
const PIN_RISE = 46;
/** Un coup de putter : la balle roule, tombe, revient (s) */
const PUTT = { roll: 2.6, gone: 4.2, every: 7.5 } as const;
const DUSK = 0.05;
const FLIES = 34;
/** Un repère ne paraît jamais plus petit que cette part de sa distance */
const BEACON_LEAST = 0.014;
const BLADES = 4;

export class GolfView {
  private readonly solid: MeshBasicMaterial;
  private readonly glow = airMaterial();
  private readonly geometries: BufferGeometry[] = [];
  private readonly near = new Group();
  private readonly detail = new Group();
  private readonly far: Group = new Group();
  private readonly sails: Mesh[] = [];
  private readonly cloths: Mesh[] = [];
  private readonly pins: Mesh[] = [];
  private readonly balls: Mesh[] = [];
  private readonly lamps: Mesh[] = [];
  private readonly lights = golfLights();
  private readonly halos: InstancedMesh;
  /** Les repères de nuit : dans la scène proche, puis dans la lointaine */
  private readonly beacons: InstancedMesh[] = [];
  private readonly spot = new Object3D();
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly round: GolfRound
  ) {
    this.solid = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.solid.name = "islets";
    for (const [name, one] of [
      ["golf", this.near],
      ["golf-detail", this.detail],
      ["golf-loin", this.far],
    ] as const) {
      one.name = name;
      one.position.set(GOLF.x, -GOLF.y, 0);
    }
    this.near.add(
      this.mesh(lawnsModel()),
      this.mesh(landmarksModel()),
      // (deux moitiés : du milieu, la caméra n'en dessine souvent qu'une)
      this.mesh(curbsModel(CURBS.filter(({ a }) => a[1] < GOLF.y))),
      this.mesh(curbsModel(CURBS.filter(({ a }) => a[1] >= GOLF.y)))
    );
    this.detail.add(this.mesh(extrasModel()));
    this.far.add(this.mesh(landmarksModel(true)), this.mesh(farLawnsModel()));
    const [sails, cloth] = [this.keep(sailsModel()), this.keep(clothModel())];
    for (const group of [this.near, this.far]) {
      const wheel = new Mesh(sails, this.solid);
      const out = MILL.deep / 2 + 9;
      wheel.position.set(
        MILL.x - GOLF.x - Math.cos(MILL.turn) * out,
        GOLF.y - MILL.y - Math.sin(MILL.turn) * out,
        GOLF_LEVEL + MILL.hub
      );
      wheel.rotation.order = "ZYX";
      wheel.rotation.z = MILL.turn;
      const flag = new Mesh(cloth, this.solid);
      flag.position.set(FLAG.x - GOLF.x, GOLF.y - FLAG.y, GOLF_LEVEL);
      group.add(wheel, flag);
      this.sails.push(wheel);
      this.cloths.push(flag);
    }
    const pin = this.keep(pinModel());
    for (const { cup } of HOLES) {
      const one = new Mesh(pin, this.solid);
      one.position.set(cup[0] - GOLF.x, GOLF.y - cup[1], meshZ(cup[0], cup[1]));
      this.near.add(one);
      this.pins.push(one);
    }
    const ball = this.keep(smallBall(1.7));
    while (this.balls.length < PUTTERS.length) {
      const one = new Mesh(ball, this.solid);
      this.detail.add(one);
      this.balls.push(one);
    }
    const lamp = this.keep(smallBall(2.3, true));
    for (const k of HOLES.keys()) {
      const one = new Mesh(lamp, this.solid);
      one.position.set(
        BOARD.x - GOLF.x + boardX(k),
        GOLF.y - BOARD.y - 2.8,
        GOLF_LEVEL + 16
      );
      this.detail.add(one);
      this.lamps.push(one);
    }
    this.halos = airMesh(
      haloDisc(),
      this.glow,
      this.lights.length + FLIES,
      "golf-halos"
    );
    for (let k = 0; k < this.lights.length + FLIES; k++) {
      this.halos.setColorAt(k, k < this.lights.length ? BULB_HALO : FLY);
    }
    this.halos.renderOrder = 5;
    scene.add(this.near, this.detail, this.halos);
    farScene.add(this.far);
    for (const [name, into] of [
      ["golf-reperes", scene],
      ["golf-reperes-loin", farScene],
    ] as const) {
      const one = airMesh(haloDisc(), this.glow, BEACONS.length + BLADES, name);
      for (let k = 0; k < one.count; k++) {
        one.setColorAt(k, BULB_HALO);
      }
      one.renderOrder = 5;
      into.add(one);
      this.beacons.push(one);
    }
  }

  private mesh(geometry: BufferGeometry): Mesh {
    return new Mesh(this.keep(geometry), this.solid);
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  /** Une image : la caméra (sur la carte, son orientation), le kart */
  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    facing: Quaternion | null,
    kart: { x: number; y: number } | null
  ) {
    this.time += dt;
    const away = Math.hypot(cameraX - GOLF.x, cameraY - GOLF.y);
    const close = away < Math.max(this.reach - SPAN, SPAN + 200);
    this.near.visible = close;
    this.far.visible = !close;
    this.detail.visible = close && away < DETAIL;
    for (const wheel of this.sails) {
      wheel.rotation.x = this.time * SAILS_TURN;
    }
    const wind = 0.62 + 0.16 * Math.sin(this.time * 0.37);
    for (const flag of this.cloths) {
      flag.rotation.z = wind + 0.05 * Math.sin(this.time * 1.9);
    }
    if (close) {
      this.raise(dt, kart);
    }
    if (this.detail.visible) {
      this.putt();
      for (const [k, lamp] of this.lamps.entries()) {
        lamp.visible = this.round.done[k];
      }
    }
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    this.halos.visible = this.detail.visible && night > DUSK;
    this.glow.opacity = Math.min(1, night * 1.1);
    if (this.halos.visible) {
      this.shine(facing);
    }
    const [here, there] = this.beacons;
    here.visible = close && night > DUSK;
    there.visible = !close && night > DUSK;
    if (night > DUSK) {
      this.guide(close ? here : there, away, facing);
    }
  }

  /** Le drapeau d'une coupe se lève pour laisser passer la balle : ici, le kart */
  private raise(dt: number, kart: { x: number; y: number } | null) {
    const k = 1 - Math.exp(-dt * 7);
    for (const [n, pin] of this.pins.entries()) {
      const [x, y] = HOLES[n].cup;
      const up = kart && Math.hypot(kart.x - x, kart.y - y) < FLAG_REACH;
      const z = meshZ(x, y) + (up ? PIN_RISE : 0);
      pin.position.z += (z - pin.position.z) * k;
      pin.rotation.z = 0.7 + 0.12 * Math.sin(this.time * 2.3 + n * 1.4);
    }
  }

  /** Les balles des joueurs : du pied de chacun à la coupe, encore et encore */
  private putt() {
    for (const [n, ball] of this.balls.entries()) {
      const { x, y, hole } = PUTTERS[n];
      const [cx, cy] = HOLES[hole].cup;
      const long = Math.hypot(cx - x, cy - y);
      const t = (this.time + n * 2.3) % PUTT.every;
      ball.visible = t < PUTT.roll || t > PUTT.gone;
      // (elle part vite, meurt au bord ; en attendant, à ses pieds)
      const run = t < PUTT.roll ? 1 - (1 - t / PUTT.roll) ** 2 : 0;
      const from = 8 / long;
      const share = from + (1 - from) * run;
      const [bx, by] = [x + (cx - x) * share, y + (cy - y) * share];
      ball.position.set(bx - GOLF.x, GOLF.y - by, meshZ(bx, by) + 2.3);
      ball.rotation.x = run * 20;
    }
  }

  /** Les repères, d'aussi loin qu'on les voie ; un halo au bout de chaque aile */
  private guide(mesh: InstancedMesh, away: number, facing: Quaternion | null) {
    const least = away * BEACON_LEAST;
    this.face(facing);
    for (const [k, one] of BEACONS.entries()) {
      this.halo(mesh, k, one[0], one[1], one[2], Math.max(one[3], least));
    }
    const [cos, sin] = [Math.cos(MILL.turn), Math.sin(MILL.turn)];
    const out = MILL.deep / 2 + 12;
    for (let k = 0; k < BLADES; k++) {
      const turn = this.time * SAILS_TURN + (k * Math.PI) / 2;
      const side = -Math.sin(turn) * MILL.blade;
      this.halo(
        mesh,
        BEACONS.length + k,
        MILL.x - cos * out - sin * side,
        MILL.y + sin * out - cos * side,
        GOLF_LEVEL + MILL.hub + Math.cos(turn) * MILL.blade,
        Math.max(20, least * 0.6)
      );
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

  private shine(facing: Quaternion | null) {
    const { spot, time, lights } = this;
    this.face(facing);
    for (const [k, [x, y, z, size]] of lights.entries()) {
      spot.position.set(x, -y, z);
      spot.scale.setScalar(size * (1 + 0.03 * Math.sin(time * 1.7 + k)));
      spot.updateMatrix();
      this.halos.setMatrixAt(k, spot.matrix);
    }
    for (let k = 0; k < FLIES; k++) {
      const own = (k * 0.618_034) % 1;
      const side = (k * 0.754_878) % 1;
      const t = time * (0.2 + 0.2 * own) + k * 5;
      spot.position.set(
        7300 + 1050 * own + 30 * Math.sin(t) + 9 * Math.sin(t * 2.7),
        -(9250 + 900 * side) + 24 * Math.cos(t * 0.8),
        GOLF_LEVEL + 10 + 20 * side * own + 5 * Math.sin(t * 1.6)
      );
      const blink = Math.sin(time * (0.9 + own) + k * 2.1);
      spot.scale.setScalar(3.4 * Math.max(0.001, Math.min(1, blink * 2.2)));
      spot.updateMatrix();
      this.halos.setMatrixAt(lights.length + k, spot.matrix);
    }
    this.halos.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const one of [this.near, this.detail, this.far]) {
      one.removeFromParent();
    }
    for (const one of [this.halos, ...this.beacons]) {
      one.removeFromParent();
      one.geometry.dispose();
      one.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.glow.dispose();
    this.solid.dispose();
  }
}
