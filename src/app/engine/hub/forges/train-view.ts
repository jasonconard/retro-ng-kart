import {
  type BufferGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  type Scene,
} from "three";
import type { Racer } from "../../models/racer";
import { tinyMaterial } from "../tiny/tiny-village-view";
import {
  chainModel,
  craneAt,
  type CraneMove,
  craneModel,
  hammerLift,
  hammerModel,
  headModel,
  JIB,
  jibModel,
  potModel,
  REACH,
  BEAT,
  SHAKE,
  shockModel,
  SPIN,
  streamModel,
  WHEEL_AT,
  wheelFrame,
  wheelModel,
} from "./machines";
import { MoleCrew } from "./moles";
import { type Train } from "./train";
import {
  CARS,
  carPose,
  CROSSINGS,
  HAMMER_WAY,
  type Pose,
  pose,
  RAIL_WORKERS,
  STATION,
  STATION_BELL,
  stationToMap,
  WHEEL,
} from "./train-layout";
import {
  AXLES,
  axleModel,
  blinkModel,
  callBellModel,
  carModel,
  CHIMNEY_TOP,
  driverModel,
  puffModel,
  RAIL_ORIGIN,
  rodModel,
  stationModel,
  trackModel,
} from "./train-models";
import { SITES } from "./train.data";

/** Le petit train, sa gare et les grandes machines, dessinés */

const SIZE = 480;
/** D'où tout s'anime (px) */
const ALIVE = 1500;
const PUFFS = 16;
const LIFE = 2.8;
/** Les feux d'un passage s'allument quand le train est à moins de ça (px) */
const WARNED = 230;

const local = (x: number, y: number) =>
  [x - RAIL_ORIGIN[0], y - RAIL_ORIGIN[1]] as const;

export class TrainView {
  private readonly stone = tinyMaterial();
  /** La voie passe devant le sol et le pavé, même quand ils se simplifient au loin */
  private readonly bed = tinyMaterial();
  private readonly near = new Group();
  private readonly far = new Group();
  private readonly geometries: BufferGeometry[] = [];
  private readonly instanced: InstancedMesh[] = [];
  private readonly cars: Object3D[] = [];
  private readonly axles: InstancedMesh;
  private readonly rod: Mesh;
  private readonly driver: Mesh;
  private readonly puffs: InstancedMesh;
  /** x, y, z, âge de chaque bouffée */
  private readonly steam = new Float32Array(PUFFS * 4).fill(LIFE);
  private nextPuff = 0;
  private puffIn = 0;
  private readonly bell: Mesh;
  private ringing = 0;
  private readonly blinks: Mesh[];
  private readonly head: Mesh;
  private readonly shock: Mesh;
  private readonly jib = new Group();
  private readonly pots: readonly [Mesh, Mesh];
  private readonly chain: Mesh;
  private readonly stream: Mesh;
  private readonly wheel: Mesh;
  private readonly crew: MoleCrew;
  private readonly spot = new Object3D();
  private readonly at: Pose = pose();
  private readonly matrix = new Matrix4();
  private readonly crane: CraneMove = { way: 0, high: 0, tilt: 0, full: false };
  private time = 0;
  private beats = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number
  ) {
    const { near, far, stone, bed } = this;
    bed.polygonOffset = true;
    bed.polygonOffsetFactor = -3;
    bed.polygonOffsetUnits = -6;
    const put = (x: number, y: number, z: number, mesh: Mesh) => {
      const [u, v] = local(x, y);
      mesh.position.set(u, -v, z);
      return mesh;
    };
    for (const [group, away] of [
      [near, false],
      [far, true],
    ] as const) {
      group.add(
        this.mesh(trackModel(away), "voie", bed),
        this.mesh(stationModel(away), "gare"),
        put(
          SITES.hammer[0],
          SITES.hammer[1],
          0,
          this.mesh(hammerModel(away), "pilon")
        ),
        put(
          SITES.crane[0],
          SITES.crane[1],
          0,
          this.mesh(craneModel(away), "grue")
        ),
        put(
          SITES.wheel[0],
          SITES.wheel[1],
          0,
          this.mesh(wheelFrame(away), "godets")
        )
      );
      group.position.set(RAIL_ORIGIN[0], -RAIL_ORIGIN[1], 0);
    }
    const wheel = (away: boolean) => {
      const mesh = this.mesh(wheelModel(away), "roue-godets");
      mesh.rotation.order = "ZYX";
      mesh.rotation.z = -WHEEL.way;
      return put(...WHEEL_AT.spot, WHEEL_AT.axis, mesh);
    };
    this.wheel = wheel(false);
    far.add(wheel(true));

    // (les voitures : un modèle par sorte)
    const shapes = new Map(
      [...new Set(CARS.map(({ kind }) => kind))].map((kind) => [
        kind,
        this.keep(carModel(kind)),
      ])
    );
    for (const { kind } of CARS) {
      const car = new Mesh(shapes.get(kind), stone);
      car.name = `forges-train-${kind}`;
      car.rotation.order = "ZYX";
      this.cars.push(car);
    }
    this.axles = this.many(
      axleModel(),
      CARS.reduce((sum, { kind }) => sum + AXLES[kind].at.length, 0),
      "roues"
    );
    this.rod = this.mesh(rodModel(), "bielles");
    this.driver = this.mesh(driverModel(), "conductrice");
    this.cars[0].add(this.rod, this.driver);
    this.puffs = this.many(puffModel(), PUFFS, "vapeur");

    this.bell = put(
      ...stationToMap(STATION_BELL.u, STATION_BELL.v),
      STATION.top + 13.8,
      this.mesh(callBellModel(), "cloche")
    );
    this.bell.rotation.order = "ZYX";
    this.bell.rotation.z = -STATION.way;
    this.blinks = CROSSINGS.flatMap((_, k) =>
      [-1, 1].map((side) => this.mesh(blinkModel(k, side), "feux"))
    );

    this.head = put(
      SITES.hammer[0],
      SITES.hammer[1],
      0,
      this.mesh(headModel(), "marteau")
    );
    this.head.rotation.z = -HAMMER_WAY;
    this.shock = put(
      SITES.hammer[0],
      SITES.hammer[1],
      SITES.hammer[2] + 1.2,
      this.mesh(shockModel(), "onde")
    );

    const [cx, cy] = local(SITES.crane[0], SITES.crane[1]);
    this.jib.position.set(cx, -cy, SITES.crane[2] + JIB);
    this.pots = [
      this.mesh(potModel(false), "creuset"),
      this.mesh(potModel(true), "creuset"),
    ];
    this.chain = this.mesh(chainModel(), "chaine");
    this.stream = this.mesh(streamModel(), "coulee");
    for (const one of [...this.pots, this.chain]) {
      one.position.x = REACH;
    }
    // (elle verse par le côté, dans le moule)
    this.stream.position.x = REACH;
    this.jib.add(
      this.mesh(jibModel(), "fleche"),
      ...this.pots,
      this.chain,
      this.stream
    );

    this.crew = new MoleCrew(
      RAIL_WORKERS.map((one) => {
        const [u, v] = local(one.u, one.v);
        return { ...one, u, v };
      }),
      stone,
      false,
      local
    );
    near.add(
      this.wheel,
      ...this.cars,
      this.axles,
      this.puffs,
      this.bell,
      ...this.blinks,
      this.head,
      this.shock,
      this.jib,
      ...this.crew.meshes
    );
    scene.add(near);
    farScene.add(far);
  }

  private keep(geometry: BufferGeometry) {
    this.geometries.push(geometry);
    return geometry;
  }
  private mesh(
    geometry: BufferGeometry,
    name: string,
    material = this.stone
  ): Mesh {
    const mesh = new Mesh(this.keep(geometry), material);
    mesh.name = `forges-${name}`;
    return mesh;
  }
  private many(geometry: BufferGeometry, count: number, name: string) {
    const mesh = new InstancedMesh(this.keep(geometry), this.stone, count);
    mesh.name = `forges-${name}`;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    this.instanced.push(mesh);
    return mesh;
  }

  /** On sonne la cloche du quai */
  ring() {
    this.ringing = 3;
  }

  render(
    dt: number,
    /** Où en est l'image entre le pas d'avant et celui-ci */
    alpha: number,
    train: Train,
    /** Le temps des machines (s) */
    clock: number,
    cameraX: number,
    cameraY: number,
    kart: Pick<Racer, "x" | "y"> | null
  ) {
    const away = Math.hypot(cameraX - RAIL_ORIGIN[0], cameraY - RAIL_ORIGIN[1]);
    const close = away < this.reach - SIZE;
    this.near.visible = close;
    this.far.visible = !close;
    if (!close) {
      return;
    }
    this.time += dt;
    const s = train.before + (train.s - train.before) * alpha;
    this.drawTrain(s, train);
    if (away > ALIVE) {
      return;
    }
    this.drawSteam(dt, train);
    this.drawStation(dt, train);
    this.drawMachines(clock);
    this.crew.render(dt, this.time, kart?.x ?? 1e6, kart?.y ?? 1e6);
  }

  private drawTrain(s: number, train: Train) {
    const { spot, at, axles, cars } = this;
    let slot = 0;
    for (const [k, { kind, back, axle }] of CARS.entries()) {
      carPose(s - back, axle, at);
      const car = cars[k];
      car.position.set(at.x - RAIL_ORIGIN[0], RAIL_ORIGIN[1] - at.y, at.z);
      car.rotation.set(0, -at.pitch, -at.way);
      car.updateMatrix();
      const { at: spots, r } = AXLES[kind];
      for (const u of spots) {
        spot.position.set(u, 0, r);
        spot.rotation.set(0, s / r, 0);
        spot.scale.set(r, 1, r);
        spot.updateMatrix();
        axles.setMatrixAt(
          slot++,
          this.matrix.multiplyMatrices(car.matrix, spot.matrix)
        );
      }
    }
    spot.scale.setScalar(1);
    axles.instanceMatrix.needsUpdate = true;
    const { r, at: wheels } = AXLES.engine;
    const turn = s / r;
    this.rod.position.set(
      wheels[1] + Math.cos(turn) * r * 0.5,
      0,
      r - Math.sin(turn) * r * 0.5
    );
    // (quand un kart barre la voie, elle trépigne)
    const angry = train.waiting > 0;
    const t = this.time;
    this.driver.position.set(
      -11,
      2.6,
      6.2 + (angry ? Math.abs(Math.sin(t * 11)) * 1.8 : 0)
    );
    this.driver.rotation.set(
      angry ? Math.sin(t * 22) * 0.16 : 0,
      0,
      angry ? Math.sin(t * 5) * 0.4 : 0
    );
  }

  private drawSteam(dt: number, train: Train) {
    const { steam, puffs, spot, cars } = this;
    this.puffIn -= dt * (0.35 + train.speed);
    if (this.puffIn <= 0) {
      this.puffIn = 0.24;
      const { u, z } = CHIMNEY_TOP;
      const { x, y, z: h } = cars[0].position;
      const way = cars[0].rotation.z;
      const k = (this.nextPuff++ % PUFFS) * 4;
      steam[k] = x + Math.cos(way) * u;
      steam[k + 1] = y + Math.sin(way) * u;
      steam[k + 2] = h + z;
      steam[k + 3] = 0;
    }
    spot.rotation.set(0, 0, 0);
    for (let k = 0; k < PUFFS; k++) {
      const n = k * 4;
      steam[n + 3] = Math.min(LIFE, steam[n + 3] + dt);
      const t = steam[n + 3] / LIFE;
      spot.position.set(
        steam[n] + 9 * t * t,
        steam[n + 1] - 5 * t * t,
        steam[n + 2] + 26 * t
      );
      spot.scale.setScalar(
        Math.max(0.001, (1.8 + 4 * t) * Math.min(1, (1 - t) * 2.4))
      );
      spot.updateMatrix();
      puffs.setMatrixAt(k, spot.matrix);
    }
    spot.scale.setScalar(1);
    puffs.instanceMatrix.needsUpdate = true;
  }

  private drawStation(dt: number, train: Train) {
    this.ringing = Math.max(0, this.ringing - dt);
    this.bell.rotation.x = Math.sin(this.time * 9) * 0.22 * this.ringing;
    const beat = Math.floor(this.time * 2.4) % 2;
    this.blinks.forEach((mesh, k) => {
      const crossing = CROSSINGS[k >> 1];
      mesh.visible =
        k % 2 === beat && train.halt === 0 && train.nears(crossing, WARNED);
    });
  }

  private drawMachines(clock: number) {
    const { crane, jib, pots, chain, stream, shock } = this;
    this.head.position.z = SITES.hammer[2] + 14.4 + hammerLift(clock);
    const beats = Math.floor(clock / BEAT);
    if (beats > this.beats) {
      this.crew.jolt();
    }
    this.beats = beats;
    const wave = (clock % BEAT) / 0.45;
    shock.visible = wave < 1 && clock > BEAT;
    shock.scale.set(20 + wave * (SHAKE - 20), 20 + wave * (SHAKE - 20), 1);

    craneAt(clock, crane);
    jib.rotation.z = -crane.way;
    const drop = JIB - crane.high;
    for (const [k, pot] of pots.entries()) {
      pot.visible = crane.full === (k === 1);
      pot.position.z = -drop;
      pot.rotation.x = crane.tilt;
    }
    chain.position.z = -drop;
    chain.scale.z = drop - 1.4;
    stream.visible = crane.full && crane.tilt > 1.1;
    const floor = SITES.mould[2] + 6 - (SITES.crane[2] + JIB);
    stream.position.z = floor;
    stream.scale.z = -drop - 4 - floor;

    this.wheel.rotation.y = (clock / SPIN) * Math.PI * 2;
  }

  dispose() {
    this.near.removeFromParent();
    this.far.removeFromParent();
    this.crew.dispose();
    for (const mesh of this.instanced) {
      mesh.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.stone.dispose();
    this.bed.dispose();
  }
}
