import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  Object3D,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Point } from "../../models/point";
import {
  ARMS,
  HEAD_HEIGHT,
  HEAD_RADIUS,
  JET_FROM,
  JET_HALF,
  JET_TIME,
  Kraken,
  KrakenEvents,
  POOL_RADIUS,
  SLAM_FROM,
  SLAM_HALF,
  SLAM_TO,
  SPIKE_RADIUS,
  SPIKE_TIME,
  SURGE_WARN,
  SWEEPS,
  SWEEP_FROM,
  SWEEP_TO,
  THROWS_MAX,
} from "./kraken";
import { around } from "./kraken-cove";
import {
  MAELSTROM_REACH,
  RAMP_ROOT,
  RAMP_TIP,
  SEABED,
  SURGE_GAP,
  VENT_RADIUS,
  rampRise,
  surgeRadius,
  surgeShare,
} from "./kraken-sea";
import {
  Curve,
  STATIONS,
  Tentacles,
  curve,
  tentacleModel,
  unroll,
} from "./kraken-tentacles";
import { KrakenWater, Marks } from "./kraken-water";
import { clothRamp } from "./wukong-view";
import { frameStep } from "./frame-step";

/**
 * Le Kraken dessiné (kraken.ts dit où il est et ce qu'il fait) :
 *
 * - sa tête (assets/models/boss-kraken.glb, design/boss/blender/kraken_kit.py) qui sort
 *   de l'eau, son œil et ses paupières ; ses tentacules, tous dans un seul maillage
 *   (kraken-tentacles.ts) ;
 * - ses annonces posées sur l'eau : les bandes de bulles, les jets, les cercles des
 *   tonneaux, l'ouverture de la prochaine vague (en vert), l'écume ;
 * - le fond de la mer de sa dernière phase (boss-kraken-deep.glb), sa paroi, ses rais de
 *   lumière, ses colonnes de bulles.
 *
 * Tout est fait au début du combat (compilé avec la course) ; ensuite rien n'est créé :
 * on remplit des tableaux, on montre et on cache.
 */

const MODELS = "assets/models/boss-kraken";
const FLAT = -10;
const INK_BALLS = 150;
const BUBBLES = 150;
const DROPS = 72;
/** Tentacules au repos autour de sa tête ; en tout, ceux qui frappent compris */
const IDLE = 6;
const TENTACLES = ARMS + IDLE;
const IDLE_ANGLES = [0.8, -0.8, 1.6, -1.6, 2.5, -2.5];
/** Sous l'eau de la racine d'un tentacule au large (px) */
const DIP = 14;
/** La paroi d'eau du fond : loin derrière l'arène, la caméra reste dedans (px) */
const WALL = 440;
/** Le sable du modèle va jusque-là ; au-delà, un anneau uni */
const SAND = 316;
const BODY_COLOR = new Color("#ffffff");
const HURT_COLOR = new Color("#ff8fa3");
const FURY_COLOR = new Color("#ffb9d2");

const loader = new GLTFLoader();

export interface KrakenModels {
  near: Object3D;
  deep: Object3D;
}

let LOADING: Promise<KrakenModels | null> | null = null;
let FAR: Promise<Object3D | null> | null = null;

/** Un modèle du fichier en un seul maillage, ses matières en couleurs de sommets */
export function colored(root: Object3D): BufferGeometry {
  root.updateWorldMatrix(true, true);
  const spots: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const v = new Vector3();
  const base = new Matrix4().copy(root.matrixWorld).invert();
  const local = new Matrix4();
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) {
      return;
    }
    local.multiplyMatrices(base, mesh.matrixWorld);
    const from = spots.length / 3;
    const at = mesh.geometry.getAttribute("position");
    const way = mesh.geometry.getAttribute("normal");
    const { color } = mesh.material as MeshStandardMaterial;
    for (let k = 0; k < at.count; k++) {
      v.fromBufferAttribute(at, k).applyMatrix4(local);
      spots.push(v.x, v.y, v.z);
      v.fromBufferAttribute(way, k).transformDirection(local);
      normals.push(v.x, v.y, v.z);
      colors.push(color.r, color.g, color.b);
    }
    const order = mesh.geometry.getIndex();
    for (let k = 0; k < (order?.count ?? at.count); k++) {
      index.push(from + (order ? order.getX(k) : k));
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(spots), 3)
  );
  geometry.setAttribute(
    "normal",
    new BufferAttribute(new Float32Array(normals), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colors), 3)
  );
  geometry.setIndex(index);
  return geometry;
}

interface Drop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
}

export class KrakenView {
  readonly root = new Group();
  readonly water: KrakenWater;
  private readonly body = new Group();
  private readonly lids: { top: Object3D; low: Object3D };
  private readonly skin: MeshToonMaterial;
  private readonly tentacles: Tentacles;
  private readonly pose: Curve = curve();
  private readonly other: Curve = curve();
  private readonly deepRoot = new Group();
  private readonly shafts: Mesh;
  private readonly fill: Marks;
  private readonly edge: Marks;
  private readonly foam: Marks;
  private readonly safe: Marks;
  private readonly dark: Marks;
  private readonly marks: readonly Marks[];
  private readonly ink: InstancedMesh;
  private readonly bubbles: InstancedMesh;
  private readonly drops: InstancedMesh;
  private readonly barrels: InstancedMesh;
  private readonly wreck: Mesh;
  private inkUsed = 0;
  private bubblesUsed = 0;
  private readonly flying: Drop[] = Array.from({ length: DROPS }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 0,
    life: 0,
  }));
  private nextDrop = 0;
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private readonly matrix = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly still = new Quaternion();
  private readonly axis = new Vector3(0.6, 0.7, 0.4).normalize();
  private last = -1;
  /** Sa hauteur montrée, son inclinaison quand il charge */
  private lean = 0;
  private readonly heightAt = (x: number, y: number) =>
    this.foe.sea.deep ? SEABED : this.water.at(x, y);

  static load(): Promise<KrakenModels | null> {
    LOADING ??= Promise.all([
      loader.loadAsync(MODELS + ".glb"),
      loader.loadAsync(MODELS + "-deep.glb"),
    ])
      .then(([near, deep]) => ({ near: near.scene, deep: deep.scene }))
      .catch((error: unknown) => {
        console.error(error);
        LOADING = null;
        return null;
      });
    return LOADING;
  }

  /** Celui qu'on voit du rivage, avant le combat (kraken-mark.ts) */
  static loadFar(): Promise<Object3D | null> {
    FAR ??= loader
      .loadAsync(MODELS + "-far.glb")
      .then((file) => file.scene as Object3D)
      .catch((error: unknown) => {
        console.error(error);
        FAR = null;
        return null;
      });
    return FAR;
  }

  constructor(
    private readonly scene: Scene,
    private readonly foe: Kraken,
    models: KrakenModels,
    /** La matière de l'eau de l'île (HubWater.material) */
    water: Material
  ) {
    const part = (name: string): Object3D =>
      models.near.getObjectByName("Kraken_" + name) ?? new Object3D();
    this.water = new KrakenWater(scene, foe.sea, water);
    // Sa tête : sa peau, son œil (toujours lisible, même la nuit), ses paupières
    this.skin = this.toon();
    const model = new Group();
    // (glTF : la hauteur en y)
    model.rotation.x = Math.PI / 2;
    model.scale.setScalar(HEAD_RADIUS);
    for (const name of ["body", "gear"]) {
      model.add(this.placed(part(name), this.skin));
    }
    model.add(
      this.placed(
        part("eye"),
        this.kept(new MeshBasicMaterial({ vertexColors: true }))
      )
    );
    const lid = this.toon();
    lid.side = DoubleSide;
    this.lids = {
      top: this.placed(part("lid_top"), lid),
      low: this.placed(part("lid_low"), lid),
    };
    model.add(this.lids.top, this.lids.low);
    this.body.add(model);
    this.root.add(this.body);
    // Ses tentacules
    const straight = this.colored(part("tentacle"));
    this.tentacles = new Tentacles(
      tentacleModel(straight),
      TENTACLES,
      this.skin
    );
    this.root.add(this.tentacles.mesh);
    // Ses tonneaux, son épave
    this.barrels = new InstancedMesh(
      this.colored(part("barrel")),
      this.toon(),
      THROWS_MAX
    );
    this.barrels.frustumCulled = false;
    this.root.add(this.barrels);
    this.wreck = new Mesh(this.colored(part("wreck")), this.toon());
    this.wreck.frustumCulled = false;
    this.root.add(this.wreck);
    // Ses annonces
    const marks = (color: string, opacity: number, order: number, lift = 0.7) =>
      new Marks(this.root, color, opacity, FLAT + order, this.heightAt, lift);
    this.fill = marks("#ff3b57", 0.26, 2, 0.5);
    this.edge = marks("#ff4f5e", 0.95, 3);
    this.dark = marks("#1d0b36", 0.6, 2, 0.5);
    this.foam = marks("#f2fffb", 0.85, 3, 0.8);
    this.safe = marks("#35ffc4", 0.8, 3);
    this.marks = [this.fill, this.edge, this.dark, this.foam, this.safe];
    // Son encre, les bulles, les gouttes
    const ball = this.keep(new SphereGeometry(1, 9, 6));
    this.ink = this.balls(ball, INK_BALLS, "#1a0b33", "#0c0418");
    this.bubbles = this.balls(ball, BUBBLES, "#dff8ff", "#7fb7c4");
    this.drops = this.balls(ball, DROPS, "#d9f4ff", "#4f93a8");
    // Le fond
    this.shafts = this.lightShafts();
    this.buildDeep(models.deep);
    scene.add(this.root);
    this.render(foe.since, null);
  }

  private kept<T extends Material>(material: T): T {
    this.materials.push(material);
    return material;
  }

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  private toon(): MeshToonMaterial {
    return this.kept(
      new MeshToonMaterial({
        vertexColors: true,
        gradientMap: clothRamp(),
        emissive: "#150a26",
      })
    );
  }

  private colored(part: Object3D): BufferGeometry {
    return this.keep(colored(part));
  }

  /** Une pièce du modèle, à sa place (son axe à elle : les paupières) */
  private placed(part: Object3D, material: Material): Mesh {
    const mesh = new Mesh(this.colored(part), material);
    mesh.position.copy(part.position);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    return mesh;
  }

  private balls(
    geometry: BufferGeometry,
    count: number,
    color: string,
    emissive: string
  ): InstancedMesh {
    const mesh = new InstancedMesh(
      geometry,
      this.kept(new MeshToonMaterial({ color, emissive })),
      count
    );
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  private buildDeep(model: Object3D) {
    const { x, y } = this.foe.arena;
    // Le sable, les orgues, les coraux : leur ombre et l'eau bleue déjà peintes dessus
    const geometry = this.colored(model);
    const colors = geometry.getAttribute("color");
    const normals = geometry.getAttribute("normal");
    const spots = geometry.getAttribute("position");
    const color = new Color();
    const far = new Color("#0b4a6e");
    for (let k = 0; k < colors.count; k++) {
      const lit = 0.62 + 0.38 * Math.max(0, normals.getY(k));
      const out = Math.min(
        1,
        Math.hypot(spots.getX(k), spots.getZ(k)) / (SAND + 6)
      );
      color
        .setRGB(
          colors.getX(k) * lit,
          colors.getY(k) * lit,
          colors.getZ(k) * lit
        )
        .lerp(far, 0.12 + 0.36 * out * out * out);
      colors.setXYZ(k, color.r, color.g, color.b);
    }
    const ground = new Mesh(
      geometry,
      this.kept(new MeshBasicMaterial({ vertexColors: true }))
    );
    ground.rotation.x = Math.PI / 2;
    ground.position.set(x, -y, SEABED);
    // Sa paroi d'eau : sombre en bas, claire vers la surface ; un fond sous le sable
    const wall = this.keep(
      new CylinderGeometry(WALL, WALL, 6 - SEABED, 40, 5, true)
    );
    const heights = wall.getAttribute("position");
    const shades = new Float32Array(heights.count * 3);
    const low = new Color("#062b4a");
    const high = new Color("#1f8fb0");
    for (let k = 0; k < heights.count; k++) {
      const t = heights.getY(k) / (6 - SEABED) + 0.5;
      color.lerpColors(low, high, t * t);
      shades.set([color.r, color.g, color.b], k * 3);
    }
    wall.setAttribute("color", new BufferAttribute(shades, 3));
    const veil = new Mesh(
      wall,
      this.kept(new MeshBasicMaterial({ vertexColors: true, side: BackSide }))
    );
    veil.rotation.x = Math.PI / 2;
    veil.position.set(x, -y, (6 + SEABED) / 2);
    veil.frustumCulled = ground.frustumCulled = false;
    const rim = new Mesh(
      this.keep(new RingGeometry(SAND, WALL + 4, 40, 1)),
      this.kept(new MeshBasicMaterial({ color: "#164a63" }))
    );
    rim.position.set(x, -y, SEABED - 1.5);
    this.deepRoot.add(ground, rim, veil, this.shafts);
    this.root.add(this.deepRoot);
  }

  /** Des rais de lumière penchés, qui tombent de la surface */
  private lightShafts(): Mesh {
    const { x, y } = this.foe.arena;
    const cone = new ConeGeometry(26, -SEABED + 14, 7, 1, true);
    const source = cone.toNonIndexed().getAttribute("position");
    const spots: number[] = [];
    for (let k = 0; k < 7; k++) {
      const at = around({ x, y }, k * 2.4, 60 + ((k * 83) % 200));
      const wide = 0.6 + ((k * 37) % 10) / 12;
      for (let i = 0; i < source.count; i++) {
        const z = source.getY(i);
        spots.push(
          at.x + source.getX(i) * wide + z * 0.22,
          -at.y + source.getZ(i) * wide,
          z + SEABED / 2
        );
      }
    }
    cone.dispose();
    const geometry = this.keep(new BufferGeometry());
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(spots), 3)
    );
    const mesh = new Mesh(
      geometry,
      this.kept(
        new MeshBasicMaterial({
          color: "#8fe9ff",
          transparent: true,
          opacity: 0.09,
          depthWrite: false,
          side: DoubleSide,
          blending: AdditiveBlending,
        })
      )
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    return mesh;
  }

  // ---- Ce qui vient de lui arriver ----

  moved(events: KrakenEvents) {
    const { x, y } = this.foe;
    if (events.slammed) {
      const { slammed } = events;
      const angle = Math.atan2(
        slammed.x - this.foe.arena.x,
        slammed.y - this.foe.arena.y
      );
      for (let k = 0; k < 5; k++) {
        const at = around(this.foe.arena, angle, 80 + k * 42);
        this.splash(at.x, at.y, 5, 1);
      }
    }
    if (events.splashed) {
      this.splash(events.splashed.x, events.splashed.y, 14, 1.2);
    }
    if (events.surged || events.crashed || events.phaseUp) {
      this.splash(x, y, 20, 1.5);
    }
    if (events.hurt || events.died) {
      this.splash(x, y, events.died ? DROPS : 16, 1.3);
    }
  }

  private splash(x: number, y: number, count: number, force: number) {
    const ground = this.heightAt(x, y);
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const out = (10 + Math.random() * 34) * force;
      const drop = this.flying[this.nextDrop];
      this.nextDrop = (this.nextDrop + 1) % DROPS;
      drop.x = x;
      drop.y = -y;
      drop.z = ground + 2;
      drop.vx = Math.cos(a) * out;
      drop.vy = Math.sin(a) * out;
      drop.vz = (34 + Math.random() * 50) * force;
      drop.size = 0.7 + Math.random() * 1.6;
      drop.life = 1;
    }
  }

  // ---- Chaque image ----

  render(now: number, kart: (Point & { h: number }) | null) {
    const dt = frameStep(now, this.last);
    this.last = now;
    const { foe } = this;
    this.water.update();
    this.deepRoot.visible = foe.sea.deep;
    this.inkUsed = this.bubblesUsed = 0;
    for (const marks of this.marks) {
      marks.begin();
    }
    this.renderHead(now, dt);
    this.renderTentacles(now);
    if (foe.sea.deep) {
      this.renderDeep(now, kart);
    } else {
      this.renderArms(now);
      this.renderJets(now);
      this.renderSurges(now);
      this.renderWhirl(now);
    }
    this.renderPools(now);
    this.renderThrows(now);
    this.renderDrops(dt);
    for (const marks of this.marks) {
      marks.end();
    }
    this.finish(this.ink, this.inkUsed);
    this.finish(this.bubbles, this.bubblesUsed);
  }

  /** Les boules de reste cachées */
  private finish(mesh: InstancedMesh, used: number) {
    mesh.count = Math.max(1, used);
    mesh.visible = used > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }

  private ball(
    mesh: InstancedMesh,
    k: number,
    x: number,
    y: number,
    z: number,
    wide: number,
    tall = wide
  ) {
    this.spot.set(x, -y, z);
    this.size.set(wide, wide, tall);
    mesh.setMatrixAt(k, this.matrix.compose(this.spot, this.still, this.size));
  }

  private bubble(x: number, y: number, z: number, size: number) {
    if (this.bubblesUsed < BUBBLES && size > 0.02) {
      this.ball(this.bubbles, this.bubblesUsed++, x, y, z, size);
    }
  }

  private blot(x: number, y: number, z: number, wide: number, tall = wide) {
    if (this.inkUsed < INK_BALLS && wide > 0.05) {
      this.ball(this.ink, this.inkUsed++, x, y, z, wide, tall);
    }
  }

  private renderHead(now: number, dt: number) {
    const { foe } = this;
    const { deep } = foe.sea;
    const dead = foe.state === "dead";
    const hurt = Math.max(0, 1 - (now - foe.hurtAt) / 500);
    const bob = Math.sin(now / 620) * 1.6;
    let z = deep
      ? SEABED + 1 + bob
      : this.water.at(foe.x, foe.y) - (1 - foe.head) * (HEAD_HEIGHT + 8) + bob;
    if (dead) {
      z -= ((now - foe.since) / 1000) * (deep ? 6 : 26);
    }
    const dashing = foe.state === "dash";
    this.lean +=
      ((dashing ? 0.55 : foe.state === "stunned" ? -0.18 : 0) - this.lean) *
      (1 - Math.exp(-dt * 9));
    // (il tremble quand on le touche, il rugit entre deux phases)
    const shake =
      hurt * 0.16 * Math.sin(now / 24) +
      (foe.state === "phase" ? 0.05 * Math.sin(now / 38) : 0);
    this.body.position.set(foe.x, -foe.y, z + (dashing ? 5 : 0));
    this.body.rotation.set(0, 0, foe.facing + shake);
    this.body.children[0].rotation.x = Math.PI / 2 + this.lean;
    const breath = 1 + 0.025 * Math.sin(now / 480);
    this.body.scale.set(breath, breath, 2 - breath);
    // Ses paupières ; il cligne quand il est assommé
    const dizzy =
      foe.state === "stunned" ? 0.12 * (1 + Math.sin(now / 130)) : 0;
    const open = Math.max(0, foe.lid - dizzy) * (1 - hurt * 0.7);
    this.lids.top.rotation.x = -1.12 * open;
    this.lids.low.rotation.x = 0.7 * open;
    this.skin.color
      .lerpColors(BODY_COLOR, FURY_COLOR, foe.phase / (foe.phases - 1))
      .lerp(HURT_COLOR, hurt);
  }

  // ---- Ses tentacules ----

  private renderTentacles(now: number) {
    const { foe, tentacles, pose } = this;
    const { deep } = foe.sea;
    tentacles.begin();
    const surface = deep ? SEABED : this.water.at(foe.x, foe.y);
    const { x, y } = foe.arena;
    pose.x = x;
    pose.y = y;
    for (const arm of foe.arms) {
      this.armCurve(arm.angle, ...foe.armPose(arm, now), now);
      tentacles.put(pose);
    }
    const sweeping = foe.state === "whirl" && !deep;
    if (sweeping) {
      for (let k = 0; k < SWEEPS; k++) {
        this.sweepCurve(foe.sweepAngle(k), foe.sea.whirl, now);
        tentacles.put(pose);
      }
    }
    for (const spike of foe.spikes) {
      const up = Math.min(
        1,
        Math.max(0, (now - spike.at) / 160),
        Math.max(0, (spike.until - now) / 420)
      );
      if (up > 0) {
        pose.x = spike.x;
        pose.y = spike.y;
        pose.angle = spike.x * 0.7;
        pose.thick = 7;
        const t0 = now / 190;
        unroll(pose, 0, SEABED - 46 * (1 - up) - 6, 58, (t) => {
          return Math.PI / 2 + 0.55 * t * Math.sin(t0 + t * 3);
        });
        tentacles.put(pose);
      }
    }
    // Ceux au repos, autour de sa tête : moins nombreux quand les autres frappent
    const idle = Math.max(2, IDLE - foe.arms.length - (sweeping ? 2 : 0));
    const head = foe.state === "dead" ? 1 - foe.progress(now) : 1;
    const dashing = foe.state === "dash";
    pose.x = foe.x;
    pose.y = foe.y;
    for (let k = 0; k < idle; k++) {
      const side = IDLE_ANGLES[k];
      const beat = now / 520 + k * 1.7;
      pose.thick = 6.4;
      if (dashing) {
        // (il file : ses bras traînent derrière lui)
        pose.angle = foe.facing + Math.PI + side * 0.28;
        unroll(
          pose,
          20,
          SEABED + 12 + (k % 3) * 5,
          74,
          (t) => 0.16 * Math.sin(now / 90 + t * 5 + k),
          9 * Math.sin(now / 110 + k)
        );
      } else {
        pose.angle = foe.facing + side + 0.1 * Math.sin(beat * 0.7);
        const reach = 66 + 12 * Math.sin(k * 2.1);
        unroll(
          pose,
          24,
          surface - DIP * (deep ? 0.2 : 1) - (1 - head) * 60,
          reach,
          (t) =>
            1.15 -
            0.75 * Math.sin(Math.min(1, t * 1.5) * Math.PI) +
            2.6 * t * t * (0.75 + 0.35 * Math.sin(beat)) +
            0.22 * Math.sin(beat + t * 4),
          7 * Math.sin(beat * 0.8 + 1)
        );
      }
      tentacles.put(pose);
    }
    tentacles.end();
  }

  /** Un tentacule qui se dresse, s'abat, gît (sa rampe : celle où l'on roule), replonge */
  private armCurve(
    angle: number,
    up: number,
    down: number,
    sunk: number,
    now: number
  ) {
    const { pose, other } = this;
    const { arena } = this.foe;
    pose.angle = angle;
    pose.thick = 11;
    const base = this.water.at(arena.x, arena.y);
    if (down < 1) {
      const fall = down * down;
      unroll(
        pose,
        SLAM_FROM,
        base - 30 + 16 * up,
        20 + (SLAM_TO - SLAM_FROM) * up,
        (t) =>
          (Math.PI / 2 +
            0.5 * (1 - up) * t * 3 +
            0.16 * Math.sin(now / 210 + t * 4)) *
            (1 - fall) +
          (0.25 - 0.4 * t) * fall,
        8 * Math.sin(now / 340) * (1 - fall)
      );
    }
    if (down <= 0) {
      return;
    }
    // Couché : son dos là où passent les roues ; sa racine replonge vers la tête
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    for (let k = 0; k < STATIONS; k++) {
      const t = k / (STATIONS - 1);
      const r =
        t < 0.14
          ? SLAM_FROM + ((RAMP_ROOT - SLAM_FROM) * t) / 0.14
          : RAMP_ROOT + ((RAMP_TIP + 8 - RAMP_ROOT) * (t - 0.14)) / 0.86;
      const along =
        (RAMP_TIP - Math.max(RAMP_ROOT, r)) / (RAMP_TIP - RAMP_ROOT);
      const water = this.water.at(arena.x + sin * r, arena.y + cos * r);
      const thick = pose.thick * 0.8 * (1 - t) ** 0.62;
      let z = Math.max(water, -1 + rampRise(along)) - thick;
      if (t < 0.14) {
        z =
          water - 24 + (z - water + 24) * Math.sin((t / 0.14) * (Math.PI / 2));
      }
      other.r[k] = r;
      other.z[k] = z - 40 * sunk;
      other.w[k] = 0;
    }
    for (let k = 0; k < STATIONS; k++) {
      pose.r[k] += (other.r[k] - pose.r[k]) * down;
      pose.z[k] += (other.z[k] - pose.z[k]) * down;
      pose.w[k] += (other.w[k] - pose.w[k]) * down;
    }
  }

  /** Un bras du tourbillon : couché sur l'eau, il balaie */
  private sweepCurve(angle: number, whirl: number, now: number) {
    const { pose } = this;
    const { arena } = this.foe;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    pose.angle = angle;
    pose.thick = 7;
    for (let k = 0; k < STATIONS; k++) {
      const t = k / (STATIONS - 1);
      const r = SWEEP_FROM - 14 + (SWEEP_TO - SWEEP_FROM + 14) * t;
      pose.r[k] = r;
      pose.z[k] =
        this.water.at(arena.x + sin * r, arena.y + cos * r) +
        1.5 +
        Math.sin(now / 160 + t * 7) -
        26 * (1 - whirl);
      pose.w[k] = 0;
    }
  }

  // ---- Ses annonces, sur l'eau ----

  private renderArms(now: number) {
    const { arena, arms } = this.foe;
    const { x, y } = arena;
    for (const [i, arm] of arms.entries()) {
      if (arm.landed) {
        continue;
      }
      // (la bande où il va s'abattre : des bulles, son bord qui bat)
      const t = Math.min(1, (now - arm.from) / (arm.slam - arm.from));
      this.fill.strip(
        x,
        y,
        arm.angle,
        SLAM_FROM,
        SLAM_TO,
        -SLAM_HALF,
        SLAM_HALF
      );
      this.edge.strip(
        x,
        y,
        arm.angle,
        SLAM_FROM,
        SLAM_TO,
        -SLAM_HALF - 1.4,
        -SLAM_HALF
      );
      this.edge.strip(
        x,
        y,
        arm.angle,
        SLAM_FROM,
        SLAM_TO,
        SLAM_HALF,
        SLAM_HALF + 1.4
      );
      for (let k = 0; k < 18; k++) {
        const phase = (now / 520 + k * 0.371) % 1;
        const at = around(arena, arm.angle, SLAM_FROM + ((k * 47) % 226));
        const aside = (((k * 31 + i * 7) % 20) / 10 - 1) * SLAM_HALF * 0.8;
        const px = at.x + Math.cos(arm.angle) * aside;
        const py = at.y - Math.sin(arm.angle) * aside;
        this.bubble(
          px,
          py,
          this.water.at(px, py) + phase * 4,
          (0.8 + 2 * t) * Math.sin(phase * Math.PI)
        );
      }
    }
  }

  private renderJets(now: number) {
    const { arena, jets } = this.foe;
    const { x, y, radius } = arena;
    for (const jet of jets) {
      if (now < jet.at) {
        const t = Math.max(0, (now - jet.from) / (jet.at - jet.from));
        const wide = JET_HALF;
        this.dark.strip(x, y, jet.angle, JET_FROM, radius, -wide, wide);
        this.edge.strip(x, y, jet.angle, JET_FROM, radius, -wide - 1.2, -wide);
        this.edge.strip(x, y, jet.angle, JET_FROM, radius, wide, wide + 1.2);
        // (la charge avance le long de la bande)
        const reach = JET_FROM + (radius - JET_FROM) * Math.min(1, t);
        this.edge.strip(x, y, jet.angle, reach - 5, reach, -wide, wide, 1);
        continue;
      }
      const t = (now - jet.at) / JET_TIME;
      for (let k = 0; k < 16; k++) {
        const s = (k + 0.5) / 16;
        const at = around(arena, jet.angle, JET_FROM + (radius - JET_FROM) * s);
        const front = Math.min(1, Math.max(0, t * 2.4 - s));
        this.blot(
          at.x,
          at.y,
          this.water.at(at.x, at.y) + 7 + 5 * Math.sin(k * 1.9),
          (5 + 4 * ((k * 0.618) % 1)) * Math.sin(front * Math.PI)
        );
      }
    }
  }

  private renderPools(now: number) {
    for (const [k, pool] of this.foe.pools.entries()) {
      const grown = Math.min(1, (now - pool.at) / 260);
      const left = Math.min(1, (pool.until - now) / 900);
      this.blot(
        pool.x,
        pool.y,
        this.heightAt(pool.x, pool.y) - 0.4,
        POOL_RADIUS * grown * left,
        1.6 + (k % 3) * 0.2
      );
    }
  }

  private renderThrows(now: number) {
    const { foe, barrels } = this;
    let used = 0;
    this.wreck.visible = false;
    for (const one of foe.throws) {
      const t = Math.min(1, (now - one.from) / (one.at - one.from));
      this.fill.ring(one.x, one.y, 0, one.r, 18);
      this.edge.ring(one.x, one.y, one.r - 1.5, one.r, 22);
      this.foam.ring(one.x, one.y, one.r * (1 - t), one.r * (1 - t) + 1.2, 22);
      const at = foe.throwAt(one, now);
      const z = this.water.at(at.x, at.y) + at.z;
      this.turn.setFromAxisAngle(this.axis, now / 260 + one.x);
      this.spot.set(at.x, -at.y, z);
      if (one.wreck) {
        this.wreck.visible = true;
        this.wreck.position.copy(this.spot);
        this.wreck.quaternion.copy(this.turn);
        this.wreck.scale.setScalar(16);
      } else if (used < THROWS_MAX) {
        this.size.setScalar(6.5);
        barrels.setMatrixAt(
          used++,
          this.matrix.compose(this.spot, this.turn, this.size)
        );
      }
    }
    barrels.count = Math.max(1, used);
    barrels.visible = used > 0;
    barrels.instanceMatrix.needsUpdate = true;
  }

  private renderSurges(now: number) {
    const { foe } = this;
    const { x, y, radius } = foe.arena;
    if (foe.state === "surge" && now - foe.since < SURGE_WARN) {
      // (par où passer la première : en vert, avant même qu'elle parte)
      this.safeWay(foe.nextGap, 60, radius, now);
    }
    for (const surge of foe.sea.surges) {
      const r = surgeRadius(surge, now);
      if (r > radius + 20) {
        continue;
      }
      const wide = (angle: number) => surgeShare(surge, angle);
      this.foam.ring(x, y, r - 1, r + 5, 64, wide);
      this.foam.ring(x, y, r - 11, r - 9, 48, wide);
      this.safeWay(surge.gap, r - 14, r + 14, now);
    }
  }

  /** L'ouverture d'une vague : deux traits verts et des chevrons */
  private safeWay(gap: number, from: number, to: number, now: number) {
    const { x, y, radius } = this.foe.arena;
    const end = Math.min(radius, to);
    for (const side of [-1, 1]) {
      this.safe.strip(x, y, gap + side * SURGE_GAP, from, end, -1.3, 1.3, 6);
    }
    for (let k = 0; k < 3; k++) {
      const t = (now / 900 + k / 3) % 1;
      const at = around(this.foe.arena, gap, from + (end - from) * t);
      this.safe.ring(at.x, at.y, 3, 4.6, 8);
    }
  }

  private renderWhirl(now: number) {
    const { foe } = this;
    const { whirl } = foe.sea;
    if (whirl <= 0.02) {
      return;
    }
    const { arena } = foe;
    // (l'écume en spirale vers le milieu, son bord)
    for (let arm = 0; arm < 4; arm++) {
      const turn = now / 900 + (arm / 4) * Math.PI * 2;
      for (let k = 0; k < 22; k++) {
        const at = (t: number, side: number) =>
          around(
            arena,
            turn + t * 3.4,
            (MAELSTROM_REACH - 14) * whirl * (1 - t) + 30 + side
          );
        const t0 = k / 22;
        const t1 = (k + 0.7) / 22;
        const wide = 1.2 + 2.4 * t0;
        const a = at(t0, -wide);
        const b = at(t1, -wide);
        const c = at(t1, wide);
        const d = at(t0, wide);
        this.foam.quad(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y);
      }
    }
    if (foe.state === "whirl") {
      // (devant chaque bras : là où il va passer)
      for (let k = 0; k < SWEEPS; k++) {
        const angle = foe.sweepAngle(k);
        this.fill.strip(
          arena.x,
          arena.y,
          angle + 0.1,
          SWEEP_FROM,
          SWEEP_TO,
          0,
          14
        );
      }
    }
  }

  // ---- Sous la mer ----

  private renderDeep(now: number, kart: (Point & { h: number }) | null) {
    const { foe } = this;
    (this.shafts.material as MeshBasicMaterial).opacity =
      0.08 + 0.025 * Math.sin(now / 900);
    // Les cheminées : leurs bulles montent ; à court d'air, un anneau vert
    for (const [i, vent] of foe.sea.vents.entries()) {
      for (let k = 0; k < 18; k++) {
        const t = (now / 3400 + k / 18 + i * 0.13) % 1;
        const a = k * 2.4 + now / 900;
        const out = VENT_RADIUS * (0.25 + 0.5 * ((k * 0.618) % 1));
        this.bubble(
          vent.x + Math.cos(a) * out,
          vent.y + Math.sin(a) * out,
          SEABED + t * 96,
          (1 + 1.8 * ((k * 0.37) % 1)) * Math.min(1, t * 6, (1 - t) * 8)
        );
      }
      if (foe.air < 0.45) {
        const beat = (now / 700) % 1;
        this.safe.ring(vent.x, vent.y, VENT_RADIUS - 1.5, VENT_RADIUS + 1);
        this.safe.ring(
          vent.x,
          vent.y,
          VENT_RADIUS * (1 + beat),
          VENT_RADIUS * (1 + beat) + 1.4
        );
      }
    }
    for (const spike of foe.spikes) {
      if (now >= spike.until - SPIKE_TIME * 0.6) {
        continue;
      }
      const t = Math.min(1, (now - spike.from) / (spike.at - spike.from));
      this.fill.ring(spike.x, spike.y, 0, SPIKE_RADIUS, 16);
      this.edge.ring(spike.x, spike.y, SPIKE_RADIUS - 1.4, SPIKE_RADIUS);
      this.foam.ring(
        spike.x,
        spike.y,
        SPIKE_RADIUS * (1 - t),
        SPIKE_RADIUS * (1 - t) + 1
      );
      for (let k = 0; k < 6; k++) {
        const rise = (now / 600 + k / 6) % 1;
        this.bubble(
          spike.x + Math.cos(k * 2.4) * SPIKE_RADIUS * 0.6,
          spike.y + Math.sin(k * 2.4) * SPIKE_RADIUS * 0.6,
          SEABED + rise * 22,
          (0.7 + 1.5 * t) * (1 - rise)
        );
      }
    }
    for (const cloud of foe.clouds) {
      const r = foe.cloudRadius(cloud, now);
      const left = Math.min(1, (cloud.until - now) / 900);
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4 + now / 1500;
        const out = r * (0.15 + 0.6 * ((k * 0.618) % 1));
        this.blot(
          cloud.x + Math.cos(a) * out,
          cloud.y + Math.sin(a) * out,
          SEABED + 14 + ((k * 13) % 38),
          r * (0.34 + 0.12 * Math.sin(now / 300 + k)) * left
        );
      }
    }
    if (foe.state === "aim" || foe.state === "dash") {
      // (sa route : de lui au bord où il s'assommera)
      const from = foe.state === "dash" ? foe.dashFrom : foe;
      const angle = Math.atan2(foe.dashTo.x - from.x, foe.dashTo.y - from.y);
      const far = Math.hypot(foe.dashTo.x - from.x, foe.dashTo.y - from.y);
      this.fill.strip(from.x, from.y, angle, 0, far, -HEAD_RADIUS, HEAD_RADIUS);
      for (const side of [-1, 1]) {
        const at = side * HEAD_RADIUS;
        this.edge.strip(from.x, from.y, angle, 0, far, at - 1, at + 1);
      }
    }
    if (foe.state === "stunned") {
      // (des bulles tournent autour de sa tête)
      for (let k = 0; k < 6; k++) {
        const a = now / 260 + (k / 6) * Math.PI * 2;
        this.bubble(
          foe.x + Math.cos(a) * 26,
          foe.y + Math.sin(a) * 26,
          SEABED + HEAD_HEIGHT + 14 + 2 * Math.sin(now / 200 + k),
          2.2
        );
      }
    }
    if (kart) {
      for (let k = 0; k < 5; k++) {
        const t = (now / 900 + k / 5) % 1;
        this.bubble(
          kart.x + 2.5 * Math.sin(k * 3 + now / 400),
          kart.y + 2.5 * Math.cos(k * 5),
          kart.h + 8 + t * 16,
          0.9 * (1 - t)
        );
      }
    }
  }

  private renderDrops(dt: number) {
    let used = 0;
    const slow = this.foe.sea.deep ? 0.35 : 1;
    for (const drop of this.flying) {
      if (drop.life <= 0) {
        continue;
      }
      drop.life -= dt * 1.05;
      drop.vz -= 130 * dt * slow;
      drop.x += drop.vx * dt * slow;
      drop.y += drop.vy * dt * slow;
      drop.z += drop.vz * dt * slow;
      this.ball(
        this.drops,
        used++,
        drop.x,
        -drop.y,
        drop.z,
        drop.size * Math.min(1, Math.max(0, drop.life * 2))
      );
    }
    this.finish(this.drops, used);
  }

  dispose() {
    this.root.removeFromParent();
    this.water.dispose();
    for (const marks of this.marks) {
      marks.dispose();
    }
    for (const mesh of [this.ink, this.bubbles, this.drops, this.barrels]) {
      mesh.dispose();
    }
    this.tentacles.dispose();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of this.materials) {
      material.dispose();
    }
  }
}
