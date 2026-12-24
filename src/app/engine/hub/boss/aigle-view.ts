import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  Shape,
  ShapeGeometry,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { roundRock } from "../progression/climb-models";
import { wallAxes, wallSpot } from "../progression/climber";
import { LEE_LONG } from "./aerie";
import { ramps } from "./wukong-view";
import {
  Aigle,
  AigleEvents,
  DIVE_RADIUS,
  laneAt,
  SKIM_HALF,
  STONE_HALF,
  STONE_SPEED,
  STONE_WARN,
} from "./aigle";
import { EAGLE_PARTS, EAGLE_POSES, eagleStance, poseEagle } from "./aigle-pose";

/**
 * L'Aigle des cimes dessiné (aigle.ts dit où il est et ce qu'il fait) : son modèle
 * (assets/models/boss-aigle.glb, et -far de loin), articulé par aigle-pose.ts ; ses
 * annonces au sol — son ombre qui grandit puis se fige en rouge, le couloir qu'il va
 * raser, les abris du vent —, les traits de la bourrasque, les pierres du nid et leur
 * couloir, ses plumes. Tout est fait au début du combat (compilé avec la course) : ensuite
 * on ne fait que montrer et cacher.
 */

const FAR_DISTANCE = 330;
/** De ses pieds au milieu de son corps, debout (px) */
const STAND = 16;
/** Dessiné plus grand que son modèle : un aigle géant */
const GIANT = 1.25;
const DANGER = "#ff4f5e";
const LANE_COLOR = "#ff8a3c";
const CALM = "#6ff0c0";
const WIND = "#e8f6ff";
const SHADOW = "#141a2a";
const STREAKS = 54;
const PUFFS = 36;
const FEATHERS = 22;
const CHEVRONS = 7;

const loader = new GLTFLoader();
let LOADING: Promise<{ near: GLTF; far: GLTF } | null> | null = null;

export interface AigleModels {
  near: GLTF;
  far: GLTF;
}

interface Bit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  turn: number;
}

const flat = (color: string, opacity: number) =>
  new MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: DoubleSide,
  });

/** Sa silhouette vue de dessous, large de 2 : devant en +y */
function silhouette(): BufferGeometry {
  const half = new Shape();
  const points: [number, number][] = [
    [0, 0.5],
    [0.09, 0.42],
    [0.12, 0.26],
    [0.5, 0.34],
    [0.98, 0.16],
    [0.9, 0.02],
    [0.55, -0.02],
    [0.16, -0.12],
    [0.1, -0.24],
    [0.2, -0.5],
    [0, -0.54],
  ];
  half.moveTo(0, 0.5);
  for (const [x, y] of points) {
    half.lineTo(x, y);
  }
  for (const [x, y] of [...points].reverse()) {
    half.lineTo(-x, y);
  }
  return new ShapeGeometry(half, 1);
}

/** Des chevrons en file, le long de y (0..1), larges de 2 */
function chevrons(count: number): BufferGeometry {
  const spots: number[] = [];
  for (let k = 0; k < count; k++) {
    const y = (k + 0.2) / count;
    const long = 0.55 / count;
    const thick = 0.26 / count;
    for (const s of [-1, 1]) {
      spots.push(0, y + long, 0, s * 0.62, y, 0, s * 0.62, y - thick, 0);
      spots.push(0, y + long, 0, s * 0.62, y - thick, 0);
      spots.push(0, y + long - thick, 0);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(spots), 3)
  );
  return geometry;
}

export class AigleView {
  readonly root = new Group();
  private readonly near: Object3D;
  private readonly far: Object3D;
  private readonly parts: Object3D[][] = [];
  private readonly body = new Group();
  private readonly shadow: Mesh;
  private readonly ring: Mesh;
  private readonly disc: Mesh;
  private readonly lane = new Group();
  private readonly laneFill: MeshBasicMaterial;
  private readonly calm: Mesh[] = [];
  private readonly calmFill: MeshBasicMaterial;
  private readonly arrows: Mesh;
  private readonly sideArrows: Mesh;
  private readonly stones: Mesh[] = [];
  private readonly stoneLanes: Mesh[] = [];
  private readonly streaks: InstancedMesh;
  private readonly puffs: InstancedMesh;
  private readonly plumes: InstancedMesh;
  private readonly puffBits: Bit[];
  private readonly plumeBits: Bit[];
  private readonly geometries = new Set<BufferGeometry>();
  private readonly materials: (MeshBasicMaterial | MeshToonMaterial)[] = [];
  /** Sa pose montrée, son battement, sa tête, son penché */
  private readonly pose: number[] = [...EAGLE_POSES.perch];
  private phase = 0;
  private flap = 0;
  private headTurn = 0;
  private bank = 0;
  private lastFacing = 0;
  private last = -1;
  private jolt = 0;
  private readonly matrix = new Matrix4();
  private readonly quaternion = new Quaternion();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly axis = new Vector3(0, 0, 1);

  static load(): Promise<AigleModels | null> {
    LOADING ??= Promise.all([
      loader.loadAsync("assets/models/boss-aigle.glb"),
      loader.loadAsync("assets/models/boss-aigle-far.glb"),
    ])
      .then(([near, far]) => ({ near, far }))
      .catch(() => {
        LOADING = null;
        return null;
      });
    return LOADING;
  }

  constructor(
    scene: Scene,
    private readonly foe: Aigle,
    models: AigleModels,
    /** Le sol, les rochers de l'aire compris */
    private readonly topAt: (x: number, y: number) => number
  ) {
    this.root.name = "boss-aigle";
    const cloth = new MeshToonMaterial({
      name: "aigle",
      color: "#ffffff",
      vertexColors: true,
      gradientMap: ramps().cloth,
    });
    this.materials.push(cloth);
    const dressed = (gltf: GLTF) => {
      const model = gltf.scene.clone(true);
      model.traverse((child) => {
        const mesh = child as Mesh;
        if (mesh.isMesh) {
          mesh.material = cloth;
          mesh.castShadow = true;
          mesh.frustumCulled = false;
        }
      });
      this.parts.push(
        EAGLE_PARTS.map((name) => model.getObjectByName(name) ?? new Object3D())
      );
      return model;
    };
    this.near = dressed(models.near);
    this.far = dressed(models.far);
    // (axes glTF : debout dans le monde, haut en z, devant vers -y)
    this.near.rotation.x = this.far.rotation.x = Math.PI / 2;
    this.body.add(this.near, this.far);
    this.root.add(this.body);

    const shape = this.keep(silhouette());
    const disc = this.keep(new CircleGeometry(1, 36));
    const ring = this.keep(new RingGeometry(0.9, 1, 40));
    this.shadow = this.flatMesh(shape, this.paint(SHADOW, 0.5), 4);
    this.disc = this.flatMesh(disc, this.paint(DANGER, 0.3), 3);
    this.ring = this.flatMesh(ring, this.paint(DANGER, 0.95), 5);

    const plane = this.keep(new PlaneGeometry(1, 1).translate(0, 0.5, 0));
    this.laneFill = this.paint(LANE_COLOR, 0.3);
    const files = this.keep(chevrons(CHEVRONS));
    const bed = new Mesh(plane, this.laneFill);
    bed.scale.set(2, 1, 1);
    const file = new Mesh(files, this.paint(LANE_COLOR, 0.95));
    file.position.z = 0.2;
    bed.renderOrder = 3;
    file.renderOrder = 4;
    this.lane.add(bed, file);
    this.root.add(this.lane);

    // Les abris du vent, derrière chaque pierre
    this.calmFill = this.paint(CALM, 0.42);
    for (const post of [...foe.aerie.rocks, ...foe.aerie.perches]) {
      const mesh = this.flatMesh(plane, this.calmFill, 3);
      mesh.position.set(post.x, -post.y, post.floor + 0.8);
      mesh.scale.set(post.r * 2, post.r + LEE_LONG, 1);
      this.calm.push(mesh);
    }
    this.arrows = this.flatMesh(files, this.paint(WIND, 0.5), 3);
    this.sideArrows = this.flatMesh(files, this.paint(WIND, 0.9), 12);

    // Les pierres du nid, leur couloir
    const { wall } = foe.aerie;
    const rock = this.keep(roundRock(STONE_HALF, STONE_HALF * 1.5, 61));
    const stone = new MeshToonMaterial({
      name: "aigle-pierre",
      color: "#ffffff",
      vertexColors: true,
      gradientMap: ramps().cloth,
      side: DoubleSide,
    });
    rock.computeVertexNormals();
    this.materials.push(stone);
    const { fx, fy, lx, ly } = wallAxes(wall);
    const upright = new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(
        new Vector3(-lx, ly, 0),
        new Vector3(0, 0, 1),
        new Vector3(-fx, fy, 0)
      )
    );
    for (let k = 0; k < 3; k++) {
      const mesh = new Mesh(rock, stone);
      mesh.frustumCulled = false;
      this.stones.push(mesh);
      this.root.add(mesh);
      const strip = this.flatMesh(plane, this.paint(DANGER, 0.45), 11);
      strip.quaternion.copy(upright);
      strip.scale.set(STONE_HALF * 2 + 4, wall.height, 1);
      this.stoneLanes.push(strip);
    }
    this.sideArrows.quaternion.copy(upright);

    this.streaks = this.instanced(plane, this.paint(WIND, 0.55), STREAKS);
    this.puffs = this.instanced(disc, this.paint("#f3efe6", 0.75), PUFFS);
    this.plumes = this.instanced(
      this.keep(new CircleGeometry(1, 6).scale(0.32, 1, 1)),
      this.paint("#c98f45", 1),
      FEATHERS
    );
    const bits = (count: number): Bit[] =>
      Array.from({ length: count }, () => ({
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        turn: 0,
      }));
    this.puffBits = bits(PUFFS);
    this.plumeBits = bits(FEATHERS);
    scene.add(this.root);
  }

  private keep<G extends BufferGeometry>(geometry: G): G {
    this.geometries.add(geometry);
    return geometry;
  }

  private paint(color: string, opacity: number): MeshBasicMaterial {
    const material = flat(color, opacity);
    this.materials.push(material);
    return material;
  }

  private flatMesh(
    geometry: BufferGeometry,
    material: MeshBasicMaterial,
    order: number
  ): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  private instanced(
    geometry: BufferGeometry,
    material: MeshBasicMaterial,
    count: number
  ): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.renderOrder = 13;
    this.matrix.makeScale(0, 0, 0);
    for (let k = 0; k < count; k++) {
      mesh.setMatrixAt(k, this.matrix);
    }
    this.root.add(mesh);
    return mesh;
  }

  /** Ses coups : de la poussière sous ses serres, des plumes quand il est touché */
  moved(events: AigleEvents) {
    const { foe } = this;
    if (events.slammed) {
      this.burst(this.puffBits, foe.shadow.x, foe.shadow.y, 2, 0.075, 0.02);
      this.jolt = 1;
    }
    if (events.landed) {
      this.burst(
        this.puffBits,
        foe.x,
        foe.y,
        this.feet() - this.floor(),
        0.04,
        0.015
      );
    }
    if (events.hurt || events.died) {
      this.burst(
        this.plumeBits,
        foe.x,
        foe.y,
        this.feet() - this.floor() + 18,
        0.05,
        0.05
      );
      this.jolt = 1;
    }
  }

  private floor(): number {
    return this.foe.aerie.floor;
  }

  /** La hauteur (carte) de ses serres */
  private feet(): number {
    const { foe } = this;
    const { wall, floor } = foe.aerie;
    return foe.nested || foe.state === "tonest"
      ? wall.base + foe.z
      : (foe.perch && this.sitting() ? foe.perch.floor : floor) + foe.z;
  }

  private sitting(): boolean {
    const { state } = this.foe;
    return state === "land" || state === "perched" || state === "leave";
  }

  private burst(
    bits: Bit[],
    x: number,
    y: number,
    z: number,
    out: number,
    up: number
  ) {
    for (const [k, bit] of bits.entries()) {
      const a = (k / bits.length) * Math.PI * 2 + Math.random() * 0.4;
      const force = 0.5 + Math.random() * 0.7;
      bit.x = x;
      bit.y = y;
      bit.z = z;
      bit.vx = Math.cos(a) * out * force;
      bit.vy = Math.sin(a) * out * force;
      bit.vz = up * (0.4 + Math.random());
      bit.life = 1;
      bit.turn = a;
    }
  }

  render(now: number, camera: Vector3 | null) {
    const dt = this.last < 0 ? 16 : Math.min(60, Math.max(0, now - this.last));
    this.last = now;
    this.renderEagle(now, dt, camera);
    this.renderDive(now);
    this.renderLane(now);
    this.renderWind(now);
    this.renderWall(now);
    this.renderBits(this.puffs, this.puffBits, dt, 900, 6, 0);
    this.renderBits(this.plumes, this.plumeBits, dt, 1900, 3.4, 0.000_05);
  }

  private renderEagle(now: number, dt: number, camera: Vector3 | null) {
    const { foe } = this;
    const stance = eagleStance(foe, foe.progress(now));
    const goal = EAGLE_POSES[stance.pose];
    const k = 1 - Math.exp(-dt / 130);
    for (const [i, element] of goal.entries()) {
      this.pose[i] += (element - this.pose[i]) * k;
    }
    this.flap += (stance.flap - this.flap) * k;
    this.phase += (dt / 1000) * stance.pace * Math.PI * 2;
    // (l'aile descend plus vite qu'elle ne remonte)
    const beat = Math.sin(this.phase + 0.45 * Math.sin(this.phase)) * this.flap;
    const perched = foe.state === "perched" || foe.state === "nest";
    const nod = perched ? Math.sin(now / 520) * 0.16 : 0;
    this.headTurn += (nod - this.headTurn) * k;
    const turn = Math.atan2(
      Math.sin(foe.facing - this.lastFacing),
      Math.cos(foe.facing - this.lastFacing)
    );
    this.lastFacing = foe.facing;
    const lean = Math.max(-0.6, Math.min(0.6, (turn / Math.max(1, dt)) * 260));
    this.bank += (lean - this.bank) * (1 - Math.exp(-dt / 220));
    this.jolt *= Math.exp(-dt / 170);
    const away = camera
      ? Math.hypot(camera.x - foe.x, camera.y + foe.y, camera.z - this.feet())
      : 0;
    const far = away > FAR_DISTANCE;
    this.near.visible = !far;
    this.far.visible = far;
    poseEagle(
      this.parts[far ? 1 : 0],
      this.pose,
      beat,
      this.headTurn,
      this.bank
    );
    const breath = perched ? Math.sin(now / 700) * 0.25 : 0;
    const bob = perched ? 0 : -beat * 0.06;
    this.body.position.set(
      foe.x,
      -foe.y,
      this.feet() + STAND * GIANT + bob + breath
    );
    this.body.rotation.z = foe.facing;
    this.body.scale.set(
      GIANT * (1 + this.jolt * 0.12),
      GIANT * (1 + this.jolt * 0.12),
      GIANT * (1 - this.jolt * 0.16)
    );
  }

  private renderDive(now: number) {
    const { foe } = this;
    const stalk = foe.state === "stalk";
    const dive = foe.state === "dive";
    const t = foe.progress(now);
    const on = stalk || dive;
    const { x, y } = on ? foe.shadow : foe;
    const h = this.topAt(x, y);
    this.shadow.visible = foe.state !== "perched" && !foe.nested;
    this.shadow.position.set(x, -y, h + 0.9);
    this.shadow.rotation.z = foe.facing + Math.PI;
    let size = 15;
    if (stalk) {
      size = 13 + 12 * t;
    } else if (dive) {
      size = 25 + 9 * t;
    }
    this.shadow.scale.setScalar(size);
    this.ring.visible = this.disc.visible = on;
    if (on) {
      const locked = dive ? 1 : 0.55;
      this.disc.position.set(x, -y, h + 0.7);
      this.ring.position.set(x, -y, h + 1);
      // (le disque se remplit jusqu'au cercle : l'instant où il tombe)
      this.disc.scale.setScalar(
        DIVE_RADIUS * (dive ? Math.max(0.05, t) : 0.05)
      );
      const pulse = dive ? 1 : 1.25 - 0.25 * t + Math.sin(now / 90) * 0.04;
      this.ring.scale.setScalar(DIVE_RADIUS * pulse);
      (this.ring.material as MeshBasicMaterial).opacity = locked;
    }
  }

  private renderLane(now: number) {
    const { foe } = this;
    const on = foe.state === "line" || foe.state === "skim";
    this.lane.visible = on;
    if (!on) {
      return;
    }
    const { x, y, dx, dy, long } = foe.lane;
    this.lane.position.set(x, -y, this.floor() + 0.9);
    // (son axe y vers (dx, -dy))
    this.lane.rotation.z = Math.atan2(-dx, -dy);
    this.lane.scale.set(SKIM_HALF, long, 1);
    const t = foe.progress(now);
    this.laneFill.opacity =
      foe.state === "line"
        ? 0.2 + 0.25 * t + Math.sin(now / 90) * 0.06 * t
        : 0.45 * (1 - t);
    this.lane.children[1].position.y = ((now / 1000) % (1 / CHEVRONS)) * 0.9;
  }

  private renderWind(now: number) {
    const { foe } = this;
    const warn = foe.state === "flap";
    const blow = foe.state === "blow";
    const { wind, arena } = foe;
    const turn = Math.atan2(-wind.x, -wind.y);
    this.calmFill.opacity = 0.34 + Math.sin(now / 180) * 0.1;
    for (const mesh of this.calm) {
      mesh.visible = warn || blow;
      mesh.rotation.z = turn;
    }
    this.arrows.visible = warn;
    if (warn) {
      const slide = ((now / 900) % 1) * (300 / CHEVRONS);
      const back = 150 - slide;
      this.arrows.position.set(
        arena.x - wind.x * back,
        -(arena.y - wind.y * back),
        this.floor() + 1
      );
      this.arrows.rotation.z = turn;
      this.arrows.scale.set(46, 300, 1);
    }
    this.streaks.visible = blow;
    if (blow) {
      this.quaternion.setFromAxisAngle(this.axis, turn);
      const run = arena.radius * 2.2;
      for (let k = 0; k < STREAKS; k++) {
        const side = (((k * 0.618) % 1) * 2 - 1) * arena.radius;
        const pace = 0.42 + ((k * 0.37) % 1) * 0.3;
        const along = ((now * pace + k * 97) % run) - run / 2;
        this.spot.set(
          arena.x + wind.x * along + wind.y * side,
          -(arena.y + wind.y * along - wind.x * side),
          this.floor() + 3 + ((k * 7) % 26)
        );
        this.size.set(0.7, 30 + ((k * 13) % 26), 1);
        this.matrix.compose(this.spot, this.quaternion, this.size);
        this.streaks.setMatrixAt(k, this.matrix);
      }
      this.streaks.instanceMatrix.needsUpdate = true;
    }
  }

  /** Les pierres qui tombent sur la paroi, le vent de côté */
  private renderWall(now: number) {
    const { foe } = this;
    const { wall } = foe.aerie;
    for (const [k, mesh] of this.stones.entries()) {
      const stone = foe.stones[k];
      const strip = this.stoneLanes[k];
      mesh.visible = strip.visible = !!stone;
      if (!stone) {
        continue;
      }
      const at = wallSpot(wall, laneAt(stone.lane), -STONE_HALF);
      const up =
        now < stone.at
          ? wall.height + 4 + Math.sin(now / 28) * 0.9
          : wall.height - (now - stone.at) * STONE_SPEED;
      mesh.position.set(at.x, -at.y, wall.base + up);
      mesh.rotation.set(now / 210, now / 330, 0);
      const mark = wallSpot(wall, laneAt(stone.lane), -1.6);
      strip.position.set(mark.x, -mark.y, wall.base);
      const t = Math.min(1, 1 - (stone.at - now) / STONE_WARN);
      (strip.material as MeshBasicMaterial).opacity =
        0.22 + 0.22 * Math.abs(Math.sin(t * Math.PI * 4));
    }
    const { side } = foe;
    this.sideArrows.visible = !!side;
    if (side) {
      const at = wallSpot(wall, (-side.way * wall.width) / 2, -2);
      const kart = Math.max(30, Math.min(wall.height - 40, this.kartUp));
      this.sideArrows.position.set(at.x, -at.y, wall.base + kart + 16);
      this.sideArrows.scale.set(9, wall.width, 1);
      // (couchés : leur file va d'un bord à l'autre, dans le sens du vent)
      const { lx, ly, fx, fy } = wallAxes(wall);
      this.basis(
        this.spot.set(lx * side.way, -ly * side.way, 0),
        this.size.set(-fx, fy, 0)
      );
      (this.sideArrows.material as MeshBasicMaterial).opacity =
        now < side.at ? 0.45 + 0.4 * Math.abs(Math.sin(now / 110)) : 0.95;
    }
  }

  /** La hauteur du kart sur la paroi (px), pour y montrer le vent */
  kartUp = 60;

  private readonly axisX = new Vector3();

  private basis(way: Vector3, out: Vector3) {
    // (un repère direct : le premier axe suit le sens du vent)
    this.axisX.crossVectors(way, out);
    this.matrix.makeBasis(this.axisX, way, out);
    this.sideArrows.quaternion.setFromRotationMatrix(this.matrix);
  }

  private renderBits(
    mesh: InstancedMesh,
    bits: Bit[],
    dt: number,
    time: number,
    size: number,
    fall: number
  ) {
    let any = false;
    for (const [k, bit] of bits.entries()) {
      if (bit.life > 0) {
        any = true;
        bit.life = Math.max(0, bit.life - dt / time);
        bit.x += bit.vx * dt;
        bit.y += bit.vy * dt;
        bit.z = Math.max(1, bit.z + bit.vz * dt);
        bit.vz -= fall * dt;
        bit.vx *= Math.exp(-dt / 500);
        bit.vy *= Math.exp(-dt / 500);
        bit.turn += dt * 0.003;
      }
      const s = bit.life > 0 ? size * Math.sin(Math.min(1, bit.life) * 2.6) : 0;
      this.quaternion.setFromAxisAngle(this.axis, bit.turn);
      this.matrix.compose(
        this.spot.set(bit.x, -bit.y, this.floor() + bit.z),
        this.quaternion,
        this.size.set(s, s, s)
      );
      mesh.setMatrixAt(k, this.matrix);
    }
    mesh.visible = any;
    mesh.instanceMatrix.needsUpdate = any;
  }

  dispose() {
    this.root.removeFromParent();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of this.materials) {
      material.dispose();
    }
    for (const mesh of [this.streaks, this.puffs, this.plumes]) {
      mesh.dispose();
    }
  }
}
