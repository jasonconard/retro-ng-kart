import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshToonMaterial,
  Object3D,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { BossPuddle } from "./boss-catalog";
import {
  Bourbeux,
  BourbeuxEvents,
  DROOL_MAX,
  DROOL_RADIUS,
  DROP_RADIUS,
  GULP_CONE,
  GULP_OPEN,
  DEATH_TIME,
  LAND_RADIUS,
  WAVE_REACH,
  WAVE_SPEED,
} from "./bourbeux";
import {
  isSmall,
  MEDIUM_LAND,
  pieceLift,
  pieceProgress,
  pieceSize,
  SWARM_UNITS,
} from "./slime-swarm";
import { FLOOD_DEPTH, WHIRL_EYE, WHIRL_REACH } from "./swamp-flood";
import { toonify } from "./wukong-view";
import { frameStep } from "./frame-step";

/**
 * Le Grand Bourbeux dessiné (bourbeux.ts dit où il est et ce qu'il fait), d'après les
 * maquettes « 14 · Boss Bourbeux » :
 *
 * - son modèle (assets/models/boss-bourbeux.glb, design/boss/blender/bourbeux_kit.py) :
 *   pas de squelette, tout son corps s'écrase et s'étire d'un bloc (un ressort : la
 *   gelée tremblote), gonfle, fond en flaque ; sa bouche fermée ou grande ouverte ; sa
 *   gelée translucide laisse voir ce qu'il a avalé ;
 * - ses flaques, leurs grosses bulles (il en sort) ou petites (non) ;
 * - ses annonces au sol : l'ombre et le cercle de son bond, son onde, le cône où il
 *   aspire, les cercles de ses gouttes, sa bave qui sèche ;
 * - ses morceaux (phase 3) : le même modèle, en plus petit ; l'eau de l'arène (phase
 *   4), son tourbillon, et lui sombre, les sourcils froncés.
 *
 * Tout est fait au début du combat (compilé avec la course) : ensuite on ne fait que
 * montrer et cacher.
 */

const MODEL = "assets/models/boss-bourbeux.glb";
/** La hauteur de son corps dans le modèle (son rayon : 1) */
const MODEL_HEIGHT = 1.31;
const WAVES_MAX = 3;
const FLAT_ORDER = 10;
const DROPS_MAX = 9;
const GOBS_MAX = 48;
/** Les bulles : par flaque, la taille des grosses et des petites (px) */
const BUBBLES = 9;
const PUDDLE_BUBBLES_MAX = 4;
const BIG_BUBBLE = 3.4;
const SMALL_BUBBLE = 1.1;
/** Les couleurs des annonces */
const LAND_COLOR = "#ff4f5e";
const DROP_COLOR = "#d6ff3d";
const WAVE_COLOR = "#e4ff8a";
const JELLY = "#6cc43a";
const PUDDLE_COLOR = "#2f5a2a";
/** Furieux : sa gelée, ses yeux ; l'eau du marais : son creux, sa crête */
const DARK_JELLY = "#1f3a26";
const ANGRY_EYE = "#ff7a1a";
const WATER_LOW = new Color("#1c5650");
const WATER_HIGH = new Color("#58b79a");
const WATER_FOAM = new Color("#d6f5e2");
const WHIRL_COLOR = "#35d6ff";
/** La nappe : ses anneaux, ses rayons ; elle va jusqu'au dôme (px de plus) */
const WATER_RINGS = 26;
const WATER_SPOKES = 60;
const WATER_MORE = 25;
/** Le ressort de sa gelée : sa raideur, son frottement (par s) */
const SPRING = 190;
const DAMPING = 9;

const loader = new GLTFLoader();
let LOADING: Promise<GLTF | null> | null = null;

interface Zone {
  group: Group;
  fill: MeshBasicMaterial;
  ring: Mesh;
}

interface Gob {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
}

/** Un morceau dessiné : son groupe, sa bouche, l'ombre et le cercle de ses bonds */
interface Blob {
  body: Group;
  shadow: Mesh;
  /** Son écrasement montré */
  squash: number;
}

export class BourbeuxView {
  readonly root = new Group();
  private readonly body = new Group();
  private readonly model: Object3D;
  private readonly parts: Record<string, Object3D | undefined> = {};
  private readonly landing: Zone;
  private readonly shadow: Mesh;
  private readonly waves: Mesh[] = [];
  private readonly suction = new Group();
  private readonly streaks: Mesh[] = [];
  private readonly fan: Mesh;
  /** Le fond de l'arène (px) */
  private floor: number | null = null;
  private readonly dropZones: Zone[] = [];
  private readonly dropBalls: InstancedMesh;
  private readonly drools: Mesh[] = [];
  private readonly bubbles: InstancedMesh;
  private readonly gobs: InstancedMesh;
  private readonly flying: Gob[] = [];
  private readonly blobs: Blob[] = [];
  private readonly blobZone: Zone;
  private readonly puddles: Mesh[] = [];
  private readonly water: Mesh;
  private readonly whirlMarks: { fill: Mesh; rim: Mesh; closing: Mesh };
  private readonly arms: Mesh[] = [];
  private readonly jelly: MeshToonMaterial | null;
  private readonly eye: MeshToonMaterial | null;
  private readonly calm = { jelly: new Color(), eye: new Color() };
  private readonly angry = {
    jelly: new Color(DARK_JELLY),
    eye: new Color(ANGRY_EYE),
  };
  private readonly tint = new Color();
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private readonly disc: BufferGeometry;
  private readonly edge: BufferGeometry;
  private readonly matrix = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly still = new Quaternion();
  /** Son écrasement (1 : au repos, moins : tassé, plus : étiré), sa vitesse */
  private squash = 1;
  private squashSpeed = 0;
  private last = -1;

  static load(): Promise<GLTF | null> {
    LOADING ??= loader.loadAsync(MODEL).catch((error: unknown) => {
      console.error(error);
      LOADING = null;
      return null;
    });
    return LOADING;
  }

  constructor(
    scene: Scene,
    private readonly foe: Bourbeux,
    gltf: GLTF,
    /** Le sol, ou l'eau quand elle a monté ; le sol seul */
    private readonly heightAt: (x: number, y: number) => number,
    private readonly dryHeightAt: (x: number, y: number) => number
  ) {
    this.disc = this.keep(new CircleGeometry(1, 32));
    this.edge = this.keep(new RingGeometry(0.9, 1, 40));
    // Son corps
    this.model = gltf.scene.clone(true);
    const shared = new Map<string, Material>();
    toonify(this.model, shared);
    for (const [name, material] of shared) {
      const toon = material as MeshToonMaterial;
      if (name === "bourbeux_jelly") {
        toon.transparent = true;
        toon.opacity = 0.74;
        toon.emissive.set("#245c10");
      } else if (name === "bourbeux_eye") {
        // (its eyes shine at night)
        toon.emissive.set("#8a5f00");
      }
      this.materials.push(material);
    }
    this.jelly = (shared.get("bourbeux_jelly") as MeshToonMaterial) ?? null;
    this.eye = (shared.get("bourbeux_eye") as MeshToonMaterial) ?? null;
    this.calm.jelly.copy(this.jelly?.color ?? this.calm.jelly);
    this.calm.eye.copy(this.eye?.color ?? this.calm.eye);
    this.model.rotation.x = Math.PI / 2;
    this.body.add(this.model);
    this.root.add(this.body);
    for (const name of ["smile", "gape", "frown", "brows"]) {
      this.parts[name] = this.model.getObjectByName("Bourbeux_" + name);
    }
    // Ses flaques
    for (const puddle of foe.puddles) {
      this.puddle(puddle);
    }
    // Son bond : son cercle, son ombre
    this.landing = this.zone(LAND_COLOR, LAND_RADIUS);
    this.shadow = this.flat(this.disc, "#0a140a", 0.4, 3);
    this.shadow.visible = false;
    // Ses ondes : un bourrelet qui s'élargit
    const wall = this.keep(new CylinderGeometry(0.97, 1, 1, 48, 1, true));
    wall.rotateX(Math.PI / 2);
    wall.translate(0, 0, 0.5);
    for (let k = 0; k < WAVES_MAX; k++) {
      const wave = this.flat(wall, WAVE_COLOR, 0.75, 4 + FLAT_ORDER);
      wave.visible = false;
      this.waves.push(wave);
    }
    // Il aspire : son cône, des arcs qui filent vers sa bouche
    const start = Math.PI / 2 - GULP_CONE;
    const cone = this.keep(
      new RingGeometry(0.15, 1, 20, 1, start, GULP_CONE * 2)
    );
    const arc = this.keep(
      new RingGeometry(0.93, 1, 20, 1, start, GULP_CONE * 2)
    );
    this.fan = this.flat(cone, "#bfffe0", 0.16, 2, this.suction);
    for (let k = 0; k < 4; k++) {
      this.streaks.push(this.flat(arc, "#ffffff", 0.5, 3, this.suction));
    }
    this.suction.visible = false;
    this.root.add(this.suction);
    // Ses gouttes, sa bave
    for (let k = 0; k < DROPS_MAX; k++) {
      this.dropZones.push(this.zone(DROP_COLOR, DROP_RADIUS));
    }
    for (let k = 0; k < DROOL_MAX; k++) {
      const spot = this.flat(this.disc, "#c4ff52", 0.8, 2);
      spot.visible = false;
      this.drools.push(spot);
    }
    const ball = this.keep(new SphereGeometry(1, 10, 7));
    this.dropBalls = this.balls(ball, DROPS_MAX);
    this.gobs = this.balls(ball, GOBS_MAX);
    this.bubbles = this.balls(ball, BUBBLES * PUDDLE_BUBBLES_MAX, "#c9f59a");
    // Ses morceaux : le même modèle (ses matières partagées), sans la caisse avalée
    for (let k = 0; k < SWARM_UNITS; k++) {
      this.blobs.push(this.blob());
    }
    this.blobZone = this.zone(LAND_COLOR, MEDIUM_LAND);
    // L'eau de l'arène, son tourbillon
    this.water = this.waterMesh();
    const rim = () => new RingGeometry(0.972, 1, 56);
    this.whirlMarks = {
      fill: this.draped(new RingGeometry(0.01, 1, 40, 5), WHIRL_COLOR, 0.2),
      rim: this.draped(rim(), WHIRL_COLOR, 0.95),
      closing: this.draped(rim(), "#ffffff", 0.8),
    };
    for (let k = 0; k < 6; k++) {
      this.arms.push(
        this.draped(
          new RingGeometry(0.965, 1, 24, 1, 0, 2.2),
          k % 2 ? "#ffffff" : WHIRL_COLOR,
          0.7
        )
      );
    }
    scene.add(this.root);
    this.render(foe.since);
  }

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  private flat(
    geometry: BufferGeometry,
    color: string,
    opacity: number,
    order: number,
    parent: Object3D = this.root
  ): Mesh {
    const material = new MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: DoubleSide,
    });
    this.materials.push(material);
    const mesh = new Mesh(geometry, material);
    // (ce qui est à plat au sol : dessiné avant le kart, jamais par-dessus)
    mesh.renderOrder = order - FLAT_ORDER;
    parent.add(mesh);
    return mesh;
  }

  private balls(
    geometry: BufferGeometry,
    count: number,
    color = JELLY
  ): InstancedMesh {
    const material = new MeshToonMaterial({ color, emissive: "#1d4a0c" });
    this.materials.push(material);
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  /** Une annonce au sol : son fond, son bord, un anneau qui se resserre */
  private zone(color: string, radius: number): Zone {
    const group = new Group();
    const fill = this.flat(this.disc, color, 0.3, 2, group);
    this.flat(this.edge, color, 0.95, 3, group);
    const ring = this.flat(this.edge, "#ffffff", 0.8, 3, group);
    group.scale.setScalar(radius);
    group.visible = false;
    this.root.add(group);
    return { group, fill: fill.material as MeshBasicMaterial, ring };
  }

  private showZone(zone: Zone, x: number, y: number, t: number, now: number) {
    zone.group.visible = true;
    zone.group.position.set(x, -y, this.heightAt(x, y) + 0.8);
    zone.ring.scale.setScalar(Math.max(0.05, 1 - t));
    zone.fill.opacity = 0.28 + 0.14 * Math.sin(now / (40 + 80 * (1 - t)));
  }

  private blob(): Blob {
    const body = new Group();
    const model = this.model.clone(true);
    for (const name of ["inside", "gape", "frown", "brows"]) {
      model.getObjectByName("Bourbeux_" + name)?.removeFromParent();
    }
    body.add(model);
    body.visible = false;
    this.root.add(body);
    const shadow = this.flat(this.disc, "#0a140a", 0.4, 3);
    shadow.visible = false;
    return { body, shadow, squash: 1 };
  }

  /** La nappe d'eau : des anneaux de facettes, leurs hauteurs refaites à chaque image */
  private waterMesh(): Mesh {
    const { x, y, radius } = this.foe.arena;
    const spots: number[] = [];
    const index: number[] = [];
    for (let ring = 0; ring <= WATER_RINGS; ring++) {
      const r = ((radius + WATER_MORE) * ring) / WATER_RINGS;
      for (let k = 0; k < WATER_SPOKES; k++) {
        const a = ((k + (ring % 2) * 0.5) / WATER_SPOKES) * Math.PI * 2;
        spots.push(x + Math.cos(a) * r, -(y + Math.sin(a) * r), 0);
        if (ring < WATER_RINGS) {
          const at = ring * WATER_SPOKES + k;
          const next = ring * WATER_SPOKES + ((k + 1) % WATER_SPOKES);
          const out = at + WATER_SPOKES;
          const outNext = next + WATER_SPOKES;
          index.push(at, next, out, next, outNext, out);
        }
      }
    }
    const geometry = this.keep(new BufferGeometry());
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(spots), 3)
    );
    geometry.setAttribute(
      "color",
      new BufferAttribute(new Float32Array(spots.length), 3)
    );
    geometry.setIndex(index);
    const material = new MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
      transparent: true,
      opacity: 0.93,
      emissive: "#0f3633",
      side: DoubleSide,
    });
    this.materials.push(material);
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = 1.5 - FLAT_ORDER;
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.root.add(mesh);
    return mesh;
  }

  /** Une marque sur l'eau : ses points reposés sur les vagues (drape), jamais à plat */
  private draped(geometry: BufferGeometry, color: string, opacity: number) {
    const mesh = this.flat(this.keep(geometry), color, opacity, 3);
    const material = mesh.material as MeshBasicMaterial;
    material.polygonOffset = true;
    material.polygonOffsetFactor = -4;
    material.polygonOffsetUnits = -4;
    mesh.userData["base"] = Float32Array.from(
      geometry.getAttribute("position").array
    );
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }

  /**
   * Posée autour de `at`, à cette taille, tournée : chaque point à la hauteur de l'eau
   * (à plat, elle passerait par-dessus le kart, haut de quelques px)
   */
  private drape(
    mesh: Mesh,
    at: { x: number; y: number },
    size: number,
    turn: number,
    ahead: number
  ) {
    const base = mesh.userData["base"] as Float32Array;
    const spots = mesh.geometry.getAttribute("position") as BufferAttribute;
    const cos = Math.cos(turn) * size;
    const sin = Math.sin(turn) * size;
    const floor = this.floor ?? 0;
    for (let k = 0; k < spots.count; k++) {
      const x = at.x + base[k * 3] * cos - base[k * 3 + 1] * sin;
      const y = -at.y + base[k * 3] * sin + base[k * 3 + 1] * cos;
      const rise = this.foe.flood.rise(x, -y, ahead);
      spots.setXYZ(k, x, y, floor + rise + 0.12);
    }
    spots.needsUpdate = true;
    mesh.visible = true;
  }

  private puddle(at: BossPuddle) {
    const z = this.heightAt(at.x, at.y);
    const water = this.flat(this.disc, PUDDLE_COLOR, 0.85, 1);
    water.position.set(at.x, -at.y, z + 0.35);
    water.scale.setScalar(at.r);
    const rim = this.flat(this.edge, "#8fd05a", 0.5, 1);
    rim.position.set(at.x, -at.y, z + 0.45);
    rim.scale.setScalar(at.r * 1.02);
    water.userData["r"] = at.r;
    rim.userData["r"] = at.r * 1.02;
    this.puddles.push(water, rim);
  }

  private place(mesh: InstancedMesh, k: number, size: number) {
    this.size.setScalar(size);
    mesh.setMatrixAt(k, this.matrix.compose(this.spot, this.still, this.size));
  }

  /** Ce qui vient de lui arriver (un tick) : sa gelée secouée, des éclaboussures */
  moved(events: BourbeuxEvents) {
    const { x, y } = this.foe;
    if (events.landed) {
      this.squashSpeed -= 9;
      this.splash(x, y, 14, 5);
    }
    if (events.burst) {
      this.squashSpeed -= 6;
      this.splash(x, y, 26, 14);
    }
    if (events.rose) {
      this.squashSpeed += 11;
      this.splash(x, y, 24, 4);
    }
    if (events.melted) {
      this.splash(x, y, 10, 3);
    }
    if (events.died) {
      this.splash(x, y, GOBS_MAX, 12);
    }
    if (events.surged) {
      this.squashSpeed -= 10;
      this.splash(x, y, 16, 6);
    }
    for (const [at, count] of [
      [events.split, 30],
      [events.squashed, 12],
      [events.merged, 10],
      [events.thud, 8],
    ] as const) {
      if (at) {
        this.splash(at.x, at.y, count, 4);
      }
    }
  }

  private splash(x: number, y: number, count: number, z: number) {
    const ground = this.heightAt(x, y);
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const out = 14 + Math.random() * 38;
      if (this.flying.length >= GOBS_MAX) {
        this.flying.shift();
      }
      this.flying.push({
        x,
        y: -y,
        z: ground + z,
        vx: Math.cos(a) * out,
        vy: Math.sin(a) * out,
        vz: 24 + Math.random() * 42,
        size: 0.7 + Math.random() * 1.5,
        life: 1,
      });
    }
  }

  render(now: number) {
    const dt = frameStep(now, this.last);
    this.last = now;
    this.renderWater(now);
    this.renderBody(now, dt);
    this.renderBlobs(now, dt);
    this.renderHop(now);
    this.renderWaves(now);
    this.renderSuction(now);
    this.renderDrops(now);
    this.renderDrools(now);
    this.renderBubbles(now);
    this.renderGobs(dt);
  }

  /** L'écrasement vers lequel son ressort tend, selon ce qu'il fait */
  private posture(now: number): number {
    const foe = this.foe;
    const t = foe.progress(now);
    switch (foe.state) {
      case "crouch": {
        return 1 - 0.38 * t;
      }
      case "hop": {
        return 1.08 + 0.22 * Math.abs(1 - 2 * t);
      }
      case "gulp": {
        return 1.1 + 0.05 * Math.sin(now / 45);
      }
      case "swell": {
        // (près d'éclater, il tremble)
        return 1 + 0.07 * t * Math.sin(now / (70 - 40 * t));
      }
      case "choke": {
        return 1 + 0.22 * Math.sin(now / 55) * (1 - t);
      }
      case "surge": {
        return 1.18 + 0.05 * Math.sin(now / 60);
      }
      case "stir": {
        return 1 + 0.12 * Math.sin(now / 80);
      }
      case "crawl": {
        return 0.84 + 0.12 * Math.sin(now / 170);
      }
      case "phase": {
        return 1.12 + 0.12 * Math.sin(now / 60);
      }
      default: {
        return 1 + 0.04 * Math.sin(now / 330);
      }
    }
  }

  private renderBody(now: number, dt: number) {
    const foe = this.foe;
    const dead = foe.state === "dead";
    const absorbing = now - foe.absorbedAt < 60;
    // (le ressort, par petits pas : stable à toute cadence)
    for (let left = dt; left > 0; left -= 0.008) {
      const step = Math.min(left, 0.008);
      const pull = (this.posture(now) - this.squash) * SPRING;
      this.squashSpeed +=
        (pull - this.squashSpeed * DAMPING - (absorbing ? 30 : 0)) * step;
      this.squash += this.squashSpeed * step;
    }
    this.squash = Math.min(1.6, Math.max(0.45, this.squash));
    this.body.visible = !foe.hidden;
    if (foe.hidden) {
      return;
    }
    const melted = foe.melted(now);
    // (battu : éclaté, puis un tout petit qui détale)
    const age = now - foe.since;
    this.body.visible = !dead || (age > DEATH_TIME * 0.3 && age < 5000);
    const shrink = dead ? 0.3 : 1;
    this.look(foe.fury(now));
    const wide = (foe.radius(now) * shrink) / Math.sqrt(this.squash);
    const tall = Math.max(1.2, foe.height(now)) * shrink * this.squash;
    this.body.scale.set(
      wide * (1 + 0.55 * melted),
      wide * (1 + 0.55 * melted),
      tall / MODEL_HEIGHT
    );
    this.body.position.set(
      foe.x,
      -foe.y,
      this.heightAt(foe.x, foe.y) +
        foe.z(now) +
        0.4 +
        (dead ? 5 * Math.abs(Math.sin(age / 110)) : 0)
    );
    this.body.rotation.z = foe.facing;
    const gape = foe.state === "gulp";
    if (this.parts["gape"]) {
      this.parts["gape"].visible = gape;
    }
    const furious = foe.fury(now) > 0.5;
    if (this.parts["smile"]) {
      this.parts["smile"].visible = !gape && !furious;
    }
    if (this.parts["frown"]) {
      this.parts["frown"].visible = !gape && furious;
    }
    if (this.parts["brows"]) {
      this.parts["brows"].visible = furious;
    }
  }

  /** Sa gelée s'assombrit, ses yeux s'embrasent (0 : comme toujours, 1 : furieux) */
  private look(fury: number) {
    this.jelly?.color.lerpColors(this.calm.jelly, this.angry.jelly, fury);
    this.eye?.color.lerpColors(this.calm.eye, this.angry.eye, fury);
    if (this.jelly) {
      this.jelly.opacity = 0.74 + 0.18 * fury;
      this.jelly.emissive.set("#245c10").multiplyScalar(1 - 0.75 * fury);
    }
    this.eye?.emissive.set(fury > 0.5 ? "#c04a00" : "#8a5f00");
  }

  /** Ses morceaux : ils se tassent, bondissent, retombent */
  private renderBlobs(now: number, dt: number) {
    const pieces = this.foe.state === "pieces" ? this.foe.swarm.pieces : [];
    this.blobZone.group.visible = false;
    for (const [k, blob] of this.blobs.entries()) {
      const piece = pieces[k];
      blob.body.visible = !!piece;
      blob.shadow.visible = false;
      if (!piece) {
        continue;
      }
      const small = isSmall(piece);
      const t = pieceProgress(piece, now);
      let want = 1 + 0.06 * Math.sin(now / (small ? 90 : 260) + piece.id * 2);
      if (piece.state === "crouch") {
        want = 1 - 0.35 * t;
      } else if (piece.state === "hop" || piece.state === "fly") {
        want = 1.05 + 0.25 * Math.abs(1 - 2 * t);
      } else if (t < 0.12) {
        want = 0.7;
      }
      blob.squash += (want - blob.squash) * (1 - Math.exp(-dt * 16));
      const [wide, tall] = pieceSize(piece);
      const lift = pieceLift(piece, now);
      const ground = this.heightAt(piece.x, piece.y);
      const broad = wide / Math.sqrt(blob.squash);
      blob.body.scale.set(broad, broad, (tall * blob.squash) / MODEL_HEIGHT);
      blob.body.position.set(piece.x, -piece.y, ground + lift + 0.3);
      blob.body.rotation.z = piece.facing;
      if (lift > 3) {
        blob.shadow.visible = true;
        blob.shadow.position.set(piece.x, -piece.y, ground + 0.9);
        blob.shadow.scale.setScalar(wide * (1 - lift / 90));
      }
      if (!small && (piece.state === "crouch" || piece.state === "hop")) {
        const share = piece.state === "crouch" ? t * 0.5 : 0.5 + t * 0.5;
        this.showZone(this.blobZone, piece.to.x, piece.to.y, share, now);
      }
    }
  }

  /** L'eau monte, se balance ; il boit ses flaques ; le tourbillon tourne */
  private renderWater(now: number) {
    const { flood } = this.foe;
    const { level } = flood;
    for (const mesh of this.puddles) {
      const left = Math.max(0, 1 - level * 2.5);
      mesh.visible = left > 0;
      mesh.scale.setScalar(
        Math.max(0.01, (mesh.userData["r"] as number) * left)
      );
    }
    this.water.visible = level > 0;
    const { fill, rim, closing } = this.whirlMarks;
    for (const mark of [fill, rim, closing, ...this.arms]) {
      mark.visible = false;
    }
    if (level <= 0) {
      return;
    }
    const { x, y } = this.foe.arena;
    const ahead = Math.max(0, Math.min(50, now - this.foe.clock));
    const spots = this.water.geometry.getAttribute(
      "position"
    ) as BufferAttribute;
    const colors = this.water.geometry.getAttribute("color") as BufferAttribute;
    // (le fond : plat, celui de l'arène)
    this.floor ??= this.dryHeightAt(x, y);
    for (let k = 0; k < spots.count; k++) {
      const rise = flood.rise(spots.getX(k), -spots.getY(k), ahead);
      spots.setZ(k, this.floor + rise);
      // (des taches franches, comme peintes : creux, eau, crêtes ; un liseré d'écume)
      const speck = ((k * 0.618) % 1) * 0.3;
      const high =
        (rise / Math.max(0.05, level) - FLOOD_DEPTH) * 0.75 + 0.35 + speck;
      const step = Math.round(Math.min(1, Math.max(0, high)) * 4) / 4;
      this.tint.lerpColors(WATER_LOW, WATER_HIGH, step);
      if (high > 1.02 || k >= spots.count - WATER_SPOKES) {
        this.tint.lerp(WATER_FOAM, 0.55);
      }
      colors.setXYZ(k, this.tint.r, this.tint.g, this.tint.b);
    }
    spots.needsUpdate = true;
    colors.needsUpdate = true;
    const { whirl } = flood;
    if (!whirl) {
      return;
    }
    const t = Math.min(1, (now - whirl.from) / (whirl.opens - whirl.from));
    const open = flood.whirling;
    this.drape(rim, whirl, WHIRL_REACH, 0, ahead);
    if (t < 1) {
      // (annoncé : l'anneau blanc se resserre, comme les autres cercles)
      this.drape(fill, whirl, WHIRL_REACH, 0, ahead);
      this.drape(closing, whirl, WHIRL_REACH * Math.max(0.05, 1 - t), 0, ahead);
    }
    for (const [k, arm] of this.arms.entries()) {
      // (les bras filent vers l'œil, de plus en plus vite)
      const s = 1 - ((now / 1700 + k / 6) % 1);
      const r = WHIRL_EYE * 0.6 + (WHIRL_REACH - WHIRL_EYE) * s;
      this.drape(arm, whirl, r, -now / (150 + 420 * s) + k * 1.05, ahead);
      (arm.material as MeshBasicMaterial).opacity =
        (0.2 + 0.45 * open) * Math.sin(Math.min(1, s * 1.3) * Math.PI * 0.75);
    }
  }

  private renderHop(now: number) {
    const foe = this.foe;
    const aiming = foe.state === "crouch" || foe.state === "hop";
    if (aiming) {
      const t =
        foe.state === "crouch"
          ? foe.progress(now) * 0.5
          : 0.5 + foe.progress(now) * 0.5;
      this.showZone(this.landing, foe.to.x, foe.to.y, t, now);
    } else {
      this.landing.group.visible = false;
    }
    this.shadow.visible = foe.state === "hop";
    if (this.shadow.visible) {
      this.shadow.position.set(
        foe.x,
        -foe.y,
        this.heightAt(foe.x, foe.y) + 0.9
      );
      this.shadow.scale.setScalar(
        foe.radius(now) * (1 - (0.4 * foe.z(now)) / 44)
      );
    }
  }

  private renderWaves(now: number) {
    for (const [k, mesh] of this.waves.entries()) {
      const wave = this.foe.waves[k];
      mesh.visible = !!wave;
      if (!wave) {
        continue;
      }
      const r = Math.max(1, (now - wave.at) * WAVE_SPEED);
      const fade = Math.max(0, 1 - r / wave.reach);
      // (sur l'eau : une vraie vague)
      const big = wave.reach > WAVE_REACH ? 1.9 : 1;
      mesh.position.set(wave.x, -wave.y, this.heightAt(wave.x, wave.y) + 0.2);
      mesh.scale.set(r, r, (1.4 + 2.6 * fade) * big);
      (mesh.material as MeshBasicMaterial).opacity = 0.35 + 0.5 * fade;
    }
  }

  private renderSuction(now: number) {
    const foe = this.foe;
    this.suction.visible =
      foe.state === "gulp" && now - foe.since >= GULP_OPEN * 0.5;
    if (!this.suction.visible) {
      return;
    }
    this.suction.position.set(foe.x, -foe.y, this.heightAt(foe.x, foe.y) + 1);
    // (l'éventail est fait autour de +y du monde, lui regarde vers -y)
    this.suction.rotation.z = foe.facing + Math.PI;
    const reach = foe.gulpReach;
    this.fan.scale.setScalar(reach);
    for (const [k, arc] of this.streaks.entries()) {
      const t = (now / 900 + k / this.streaks.length) % 1;
      arc.scale.setScalar(reach * (1 - 0.85 * t));
      (arc.material as MeshBasicMaterial).opacity = 0.6 * Math.sin(t * Math.PI);
    }
  }

  private renderDrops(now: number) {
    for (const [k, zone] of this.dropZones.entries()) {
      const drop = this.foe.drops[k];
      if (!drop) {
        zone.group.visible = false;
        this.spot.set(0, 0, 0);
        this.place(this.dropBalls, k, 0);
        continue;
      }
      const t = (now - drop.from) / (drop.at - drop.from);
      this.showZone(zone, drop.x, drop.y, Math.min(1, t), now);
      const at = this.foe.dropAt(drop, now);
      this.spot.set(at.x, -at.y, this.heightAt(at.x, at.y) + at.z);
      this.place(this.dropBalls, k, 4.2);
    }
    this.dropBalls.instanceMatrix.needsUpdate = true;
  }

  private renderDrools(now: number) {
    for (const [k, mesh] of this.drools.entries()) {
      const spot = this.foe.drools[k];
      mesh.visible = !!spot;
      if (!spot) {
        continue;
      }
      const left = (spot.until - now) / (spot.until - spot.at);
      mesh.position.set(
        spot.x,
        -spot.y,
        this.heightAt(spot.x, spot.y) + 0.5 + k * 0.01
      );
      // (elle sèche : plus petite et plus pâle à la fin)
      mesh.scale.setScalar(DROOL_RADIUS * Math.min(1, 0.6 + left * 1.2));
      (mesh.material as MeshBasicMaterial).opacity = Math.min(0.8, left * 2);
    }
  }

  private renderBubbles(now: number) {
    let k = 0;
    for (const puddle of this.foe.bubbles.slice(0, PUDDLE_BUBBLES_MAX)) {
      const ground = this.heightAt(puddle.x, puddle.y);
      const grow = this.foe.progress(now);
      for (let i = 0; i < BUBBLES; i++, k++) {
        const t = (now / (puddle.real ? 620 : 430) + i * 0.37) % 1;
        const a = i * 2.4;
        const away = puddle.r * (0.15 + 0.65 * ((i * 0.618) % 1));
        const size = puddle.real
          ? BIG_BUBBLE * (0.6 + 0.8 * grow)
          : SMALL_BUBBLE;
        this.spot.set(
          puddle.x + Math.cos(a) * away,
          -puddle.y + Math.sin(a) * away,
          ground + t * (puddle.real ? 5 : 2)
        );
        this.place(this.bubbles, k, size * Math.sin(t * Math.PI));
      }
    }
    for (; k < this.bubbles.count; k++) {
      this.place(this.bubbles, k, 0);
    }
    this.bubbles.instanceMatrix.needsUpdate = true;
  }

  private renderGobs(dt: number) {
    for (let k = this.flying.length - 1; k >= 0; k--) {
      const gob = this.flying[k];
      gob.life -= dt * 1.1;
      gob.vz -= 130 * dt;
      gob.x += gob.vx * dt;
      gob.y += gob.vy * dt;
      gob.z += gob.vz * dt;
      if (gob.life <= 0) {
        this.flying.splice(k, 1);
      }
    }
    for (let k = 0; k < GOBS_MAX; k++) {
      const gob = this.flying[k];
      if (gob) {
        this.spot.set(gob.x, gob.y, gob.z);
      }
      this.place(this.gobs, k, gob ? gob.size * Math.min(1, gob.life * 2) : 0);
    }
    this.gobs.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    for (const mesh of [this.dropBalls, this.gobs, this.bubbles]) {
      mesh.dispose();
    }
    for (const one of [...this.geometries, ...this.materials]) {
      one.dispose();
    }
  }
}
