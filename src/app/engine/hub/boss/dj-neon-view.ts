import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  FrontSide,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Object3D,
  Quaternion,
  RingGeometry,
  Scene,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  DjNeon,
  LASER_END,
  LASER_GAPS,
  NEON_DEATH,
  NeonEvents,
  VINYL_FROM,
  VINYL_LANE,
  VINYL_RADIUS,
  WARN,
  ZAP,
} from "./dj-neon";
import { CREST, neonAsleep, NeonRig, still } from "./dj-neon-rig";
import { FLOOR_RADIUS, FLOOR_TONES, NeonFloorPaint } from "./neon-floor";
import { BOOTH, SPEAKERS, STAGE_RADIUS, TILE, TILES } from "./neon-stage";
import { ramps } from "./wukong-view";

/**
 * DJ Néon et sa scène dessinés (dj-neon.ts dit où il est et ce qu'il fait) : son corps
 * (dj-neon-rig.ts), sa piste (neon-floor.ts), sa platine, ses enceintes, ses prises, ses
 * vinyles, ses lasers. Tout bat sur l'horloge du combat, jamais sur l'audio. Brouillé,
 * son image se dédouble en deux fantômes, cyan et rose, et saute par tranches.
 *
 * Ce qui menace est rouge ou rose, ce qui sauve est doré ou vert ; les dalles rouges
 * portent aussi une croix, les dorées un losange qui se referme sur le temps fort (sans
 * les couleurs, on s'y retrouve).
 *
 * Tout est fait au début du combat (compilé avec la course) : ensuite on ne fait que
 * montrer et cacher.
 */

/** Ce qui est à plat au sol : dessiné avant le kart, jamais par-dessus */
const FLAT_ORDER = 10;
const RED = new Color("#ff2f55");
const HOT = new Color("#ffd9df");
const GOLD = new Color("#ffcf3a");
const CYAN = new Color("#4be9ff");
const PINK = new Color("#ff5fb4");
const VIOLET = new Color("#8f74ff");
const GREEN = "#4dffa0";
const DARK = new Color("#0d0a24");

const SPARK_TONES = [GOLD, CYAN, PINK] as const;
const TONES = FLOOR_TONES.map(([mid, rim]) => ({
  mid: new Color(mid),
  rim: new Color(rim),
}));

/** Ses fantômes : à quel point on les voit */
const GHOST = 0.34;
const EQUALISER = 60;
const SPARKS = 110;
const VINYLS = 4;
const CHEVRONS = 7;
/** Les barres de son égaliseur, au bord : jamais plus hautes (px) */
const BAR_TALL = 26;
/** La scène se tend au début (ms) */
const RISE_TIME = 1100;

/** Les cônes d'une enceinte : leur hauteur, leur rayon, leur profondeur (px) */
const CONES = [
  [24, 12.6, -12.8],
  [56, 8, -11.2],
] as const;

const loader = new GLTFLoader();
let LOADING: Promise<NeonModels | null> | null = null;
let FAR: Promise<Object3D | null> | null = null;

export interface NeonModels {
  near: GLTF;
  far: GLTF;
}

interface Disc {
  group: Group;
  spin: Group;
}

interface Tower {
  group: Group;
  glow: MeshBasicMaterial;
  cones: Mesh[];
  /** Penchée (0..1) : muette */
  slump: number;
  cable: Mesh;
  plug: Group;
  plugCable: Mesh;
  halo: Mesh;
  beacon: Mesh;
}

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  fall: number;
}

const share = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => t * t * (3 - 2 * t);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
/** Un hasard qui ne change que par paliers : l'image hachée */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43_758.5453;
  return s - Math.floor(s);
};

export class DjNeonView {
  readonly root = new Group();
  private readonly body = new Group();
  private readonly rig: NeonRig;
  private readonly ghosts: { holder: Group; rig: NeonRig; skin: Material }[] =
    [];
  private readonly desk = new Group();
  private readonly platters: Object3D[] = [];
  private readonly towers: Tower[] = [];
  private readonly paint = new NeonFloorPaint();
  private readonly crosses: InstancedMesh;
  private readonly curtains: InstancedMesh;
  private readonly gems: InstancedMesh;
  private readonly frames: InstancedMesh;
  private readonly equaliser: InstancedMesh;
  private readonly lanes: Mesh[] = [];
  private readonly chevrons: InstancedMesh;
  private readonly discs: Disc[] = [];
  private readonly beams = new Group();
  private readonly beamSkins: MeshBasicMaterial[] = [];
  private readonly beamHints: Mesh[] = [];
  private readonly gapRings: Mesh[] = [];
  private readonly mark: Mesh;
  private readonly wave: Mesh;
  private readonly sparks: InstancedMesh;
  private readonly flying: Spark[] = [];
  private readonly solid: MeshToonMaterial;
  private readonly deskGlow: MeshBasicMaterial;
  private readonly rim: MeshBasicMaterial;
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private readonly matrix = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly up = new Vector3(0, 0, 1);
  private readonly tint = new Color();
  private readonly edge = new Color();
  private readonly want = still();
  /** Sa première image (NaN : pas encore) : la scène se tend, il apparaît */
  private born: number;
  private last: number;
  private facing = Math.PI / 2;
  private flinch = 0;
  private slam = 0;
  private waved = -Infinity;
  private readonly waveAt = { x: 0, y: 0 };
  private readonly prey = { x: -200, y: 0 };
  private seed = 7;

  static load(): Promise<NeonModels | null> {
    LOADING ??= Promise.all([
      loader.loadAsync("assets/models/boss-dj-neon.glb"),
      loader.loadAsync("assets/models/boss-dj-neon-far.glb"),
    ])
      .then(([near, far]) => ({ near, far }))
      .catch((error: unknown) => {
        console.error(error);
        LOADING = null;
        return null;
      });
    return LOADING;
  }

  /** Lui, de loin, au-dessus de l'héliport (hub.service.ts, boss-markers.ts) */
  static loadFar(): Promise<Object3D | null> {
    FAR ??= loader
      .loadAsync("assets/models/boss-dj-neon-far.glb")
      .then((file) => neonAsleep(file.scene))
      .catch((error: unknown) => {
        console.error(error);
        FAR = null;
        return null;
      });
    return FAR;
  }

  constructor(
    scene: Scene,
    private readonly foe: DjNeon,
    models: NeonModels
  ) {
    const { x, y } = foe.arena;
    // (tout est compté depuis le milieu de la scène, z au-dessus d'elle)
    this.root.position.set(x, -y, foe.arena.floor ?? 0);
    this.last = foe.clockNow;
    this.born = foe.clockNow - RISE_TIME;
    this.solid = this.toon();
    this.deskGlow = this.basic("#ffffff", { vertexColors: true });

    // ---- La scène : un disque sombre, sa piste, son liseré, son égaliseur ----
    const base = this.flat(
      this.keep(new CircleGeometry(STAGE_RADIUS, 72)),
      "#120d2e",
      1
    );
    base.position.z = -0.4;
    const floor = new Mesh(
      this.paint.geometry,
      this.basic("#ffffff", { vertexColors: true })
    );
    floor.frustumCulled = false;
    floor.renderOrder = 2 - FLAT_ORDER;
    this.root.add(floor);
    const edge = this.flat(
      this.keep(new RingGeometry(FLOOR_RADIUS + 2, FLOOR_RADIUS + 7, 72)),
      "#ffffff",
      3
    );
    edge.position.z = 0.4;
    this.rim = edge.material as MeshBasicMaterial;
    const skirt = new Mesh(
      this.keep(
        new CylinderGeometry(STAGE_RADIUS, STAGE_RADIUS - 26, 12, 72, 1, true)
      ),
      this.basic("#241a52", {})
    );
    skirt.rotation.x = Math.PI / 2;
    skirt.position.z = -6.2;
    this.root.add(skirt);
    const box = this.keep(new BoxGeometry(1, 1, 1));
    box.translate(0, 0, 0.5);
    this.equaliser = this.instances(
      box,
      EQUALISER,
      this.basic("#ffffff", { opacity: 0.85 })
    );
    const mark = this.flat(this.ring(0.9, 1, 48), "#b6a4ff", 4, 0.8);
    mark.scale.setScalar(BOOTH + 5);
    mark.position.z = 0.5;
    this.mark = mark;

    // ---- Sur les dalles : les croix, les rideaux, les losanges ----
    this.crosses = this.instances(
      this.cross(),
      TILES.length,
      this.basic("#ffffff", { opacity: 0.8 }),
      4
    );
    const wall = this.keep(
      new CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true)
    );
    wall.rotateX(Math.PI / 2);
    wall.rotateZ(Math.PI / 4);
    wall.translate(0, 0, 0.5);
    this.fade(wall);
    this.curtains = this.instances(
      wall,
      TILES.length,
      this.basic("#ffffff", { opacity: 0.75, add: true, vertexColors: true })
    );
    this.gems = this.instances(
      this.keep(new CircleGeometry(1, 4)),
      4,
      this.basic("#fff3bd", { opacity: 0.95 }),
      5
    );
    const frame = this.ring(0.86, 1, 4);
    this.frames = this.instances(
      frame,
      4,
      this.basic("#ffffff", { opacity: 0.95 }),
      5
    );

    // ---- Les lignes des vinyles, les vinyles ----
    const lane = this.keep(new BufferGeometry());
    lane.setAttribute(
      "position",
      new BufferAttribute(
        new Float32Array([-0.5, -1, 0, 0.5, -1, 0, 0.5, 1, 0, -0.5, 1, 0]),
        3
      )
    );
    lane.setIndex([0, 1, 2, 0, 2, 3]);
    for (let k = 0; k < VINYLS; k++) {
      this.lanes.push(this.flat(lane, "#ff4fae", 3, 0.4));
    }
    this.chevrons = this.instances(
      this.chevron(),
      VINYLS * CHEVRONS,
      this.basic("#ffc4e4", { opacity: 0.9 }),
      4
    );
    const record = this.model(models.near, "Vinyle");
    const label = this.model(models.near, "Vinyle_glow");
    const lit = this.basic("#ffffff", { vertexColors: true });
    for (let k = 0; k < VINYLS; k++) {
      const group = new Group();
      const spin = new Group();
      spin.add(this.solo(record, this.solid), this.solo(label, lit));
      group.add(spin);
      this.root.add(group);
      this.discs.push({ group, spin });
    }

    // ---- Les lasers : par segments, de part et d'autre de leur trou ----
    this.buildBeams(box);

    // ---- Lui, sa platine, ses enceintes ----
    const holo = this.basic("#ffffff", { vertexColors: true });
    const crest = [PINK, VIOLET, CYAN].map((color) => {
      const skin = this.basic("#ffffff", {});
      skin.color.copy(color);
      return skin;
    });
    this.rig = new NeonRig(models.near.scene, {
      solid: this.solid,
      glow: holo,
      crest,
    });
    // (le modèle a son y en l'air)
    this.body.rotation.x = Math.PI / 2;
    this.body.rotation.order = "ZXY";
    this.body.add(this.rig.root);
    this.root.add(this.body);
    for (const color of ["#2fd8ff", "#ff3f9f"]) {
      const skin = this.basic(color, { opacity: GHOST, add: true });
      // (une seule épaisseur : sinon ses morceaux s'additionnent jusqu'au blanc)
      skin.side = FrontSide;
      skin.depthWrite = true;
      const rig = new NeonRig(models.far.scene, {
        solid: skin,
        glow: skin,
        crest: [skin],
      });
      const holder = new Group();
      holder.rotation.x = Math.PI / 2;
      holder.rotation.order = "ZXY";
      holder.add(rig.root);
      this.root.add(holder);
      this.ghosts.push({ holder, rig, skin });
    }
    this.desk.add(
      this.solo(this.model(models.near, "Platine"), this.solid),
      this.solo(this.model(models.near, "Platine_glow"), this.deskGlow)
    );
    const platter = this.model(models.near, "Platter");
    const arm = this.model(models.near, "Platter_glow");
    for (const side of [1, -1]) {
      const one = new Group();
      one.add(this.solo(platter, this.solid), this.solo(arm, this.deskGlow));
      one.position.set(side * 16.4, -23.4, 23.8);
      this.desk.add(one);
      this.platters.push(one);
    }
    this.root.add(this.desk);
    this.buildTowers(models, box);

    // ---- Les éclats, l'onde ----
    this.wave = this.flat(this.ring(0.92, 1, 56), "#ffffff", 6, 0.8);
    this.wave.position.z = 1.4;
    this.sparks = this.instances(
      this.keep(new BoxGeometry(1, 1, 1)),
      SPARKS,
      this.basic("#ffffff", {})
    );
    // (leurs couleurs, là dès le début : le programme en dépend)
    for (const mesh of [
      this.crosses,
      this.curtains,
      this.gems,
      this.frames,
      this.equaliser,
      this.chevrons,
      this.sparks,
    ]) {
      for (let k = 0; k < mesh.count; k++) {
        mesh.setColorAt(k, this.tint.set("#ffffff"));
        this.hide(mesh, k);
      }
    }
    scene.add(this.root);
    this.render(foe.clockNow);
    this.born = Number.NaN;
  }

  // ---- De quoi bâtir ----

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  private toon(): MeshToonMaterial {
    const material = new MeshToonMaterial({
      vertexColors: true,
      gradientMap: ramps().cloth,
      side: DoubleSide,
      // (la nuit, ses propres lumières l'éclairent)
      emissive: "#3a2f78",
      emissiveIntensity: 0.55,
    });
    this.materials.push(material);
    return material;
  }

  private basic(
    color: string,
    look: { opacity?: number; vertexColors?: boolean; add?: boolean }
  ): MeshBasicMaterial {
    const clear = look.opacity !== undefined;
    const material = new MeshBasicMaterial({
      color,
      vertexColors: !!look.vertexColors,
      transparent: clear,
      opacity: look.opacity ?? 1,
      depthWrite: !clear,
      side: DoubleSide,
    });
    if (look.add) {
      material.blending = AdditiveBlending;
    }
    this.materials.push(material);
    return material;
  }

  private model(gltf: GLTF, name: string): BufferGeometry {
    const mesh = gltf.scene.getObjectByName(name) as Mesh | undefined;
    const geometry = mesh?.geometry.clone() ?? new BufferGeometry();
    geometry.rotateX(Math.PI / 2);
    return this.keep(geometry);
  }

  private solo(geometry: BufferGeometry, material: Material): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  }

  private instances(
    geometry: BufferGeometry,
    count: number,
    material: Material,
    order = 0
  ): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    if (order > 0) {
      mesh.renderOrder = order - FLAT_ORDER;
    }
    this.root.add(mesh);
    return mesh;
  }

  private flat(
    geometry: BufferGeometry,
    color: string,
    order: number,
    opacity?: number
  ): Mesh {
    const mesh = this.solo(geometry, this.basic(color, { opacity }));
    mesh.renderOrder = order - FLAT_ORDER;
    this.root.add(mesh);
    return mesh;
  }

  private ring(inner: number, outer: number, sides: number) {
    return this.keep(new RingGeometry(inner, outer, sides));
  }

  /** Une croix d'un px de large, à plat */
  private cross(): BufferGeometry {
    const spots: number[] = [];
    const faces: number[] = [];
    for (const [k, a] of [Math.PI / 4, -Math.PI / 4].entries()) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      for (const [u, v] of [
        [-0.5, -0.07],
        [0.5, -0.07],
        [0.5, 0.07],
        [-0.5, 0.07],
      ]) {
        spots.push(u * c - v * s, u * s + v * c, 0);
      }
      const n = k * 4;
      faces.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    return this.shape(spots, faces);
  }

  /** Un chevron, la pointe à +y */
  private chevron(): BufferGeometry {
    return this.shape(
      [-10, -6, 0, 0, 3, 0, 0, 9, 0, -10, 0, 0, 10, -6, 0, 10, 0, 0],
      [0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2]
    );
  }

  private shape(spots: number[], faces: number[]): BufferGeometry {
    const geometry = this.keep(new BufferGeometry());
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(spots), 3)
    );
    geometry.setIndex(faces);
    return geometry;
  }

  /** Un rideau de lumière : clair au sol, plus rien en haut */
  private fade(geometry: BufferGeometry) {
    const spots = geometry.getAttribute("position");
    const colors = new Float32Array(spots.count * 3);
    for (let k = 0; k < spots.count; k++) {
      colors.fill(1 - share(spots.getZ(k)), k * 3, k * 3 + 3);
    }
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
  }

  private buildBeams(box: BufferGeometry) {
    const core = this.basic("#fff0f4", {});
    const halo = this.basic("#ff2f68", { opacity: 0.55, add: true });
    const hint = this.basic("#ff4f7a", { opacity: 0.7 });
    this.beamSkins.push(core, halo, hint);
    for (const side of [0, 1]) {
      const arm = new Group();
      arm.rotation.z = side * Math.PI;
      for (const [k, skin] of [core, core, halo, halo, hint, hint].entries()) {
        const mesh = this.solo(box, skin);
        mesh.position.z = k < 2 ? 4.6 : k < 4 ? 2.4 : 0.6;
        mesh.scale.set(
          1,
          [2.4, 2.4, 8.5, 8.5, 3, 3][k],
          [2.2, 2.2, 7, 7, 0.3, 0.3][k]
        );
        arm.add(mesh);
        if (k > 3) {
          this.beamHints.push(mesh);
          mesh.renderOrder = 5 - FLAT_ORDER;
        }
      }
      this.beams.add(arm);
    }
    this.root.add(this.beams);
    for (const [from, to] of LASER_GAPS) {
      const ring = this.flat(this.ring(from + 4, to - 4, 64), GREEN, 3, 0.4);
      ring.position.z = 0.7;
      this.gapRings.push(ring);
    }
  }

  /** Les segments d'un laser, son trou entre les deux */
  private cutBeams(gap: number) {
    const [from, to] = LASER_GAPS[gap];
    const spans = [
      [BOOTH, from],
      [to, LASER_END],
    ];
    for (const arm of this.beams.children) {
      for (const [k, mesh] of arm.children.entries()) {
        const [a, b] = spans[k % 2];
        mesh.position.x = (a + b) / 2;
        mesh.scale.x = b - a;
      }
    }
  }

  private buildTowers(models: NeonModels, box: BufferGeometry) {
    const tower = this.model(models.near, "Enceinte");
    const lights = this.model(models.near, "Enceinte_glow");
    const cone = this.model(models.near, "Enceinte_cone");
    const plug = this.model(models.near, "Prise");
    const spark = this.model(models.near, "Prise_glow");
    const gold = this.basic("#ffffff", { vertexColors: true });
    const column = this.keep(new CylinderGeometry(1, 1, 1, 14, 1, true));
    column.rotateX(Math.PI / 2);
    column.translate(0, 0, 0.5);
    this.fade(column);
    const beam = this.basic("#ffcf3a", {
      opacity: 0.6,
      add: true,
      vertexColors: true,
    });
    const halo = this.ring(0.82, 1, 28);
    for (const at of SPEAKERS) {
      const glow = this.basic("#ffffff", { vertexColors: true });
      const group = new Group();
      const cones: Mesh[] = [];
      for (const [z, r, y] of CONES) {
        const one = this.solo(cone, this.solid);
        one.position.set(0, y, z);
        one.scale.set(r, r, r);
        cones.push(one);
      }
      group.add(this.solo(tower, this.solid), this.solo(lights, glow));
      group.add(...cones);
      group.position.set(at.x, -at.y, 0);
      // (ses cônes vers le milieu)
      group.rotation.order = "ZXY";
      group.rotation.z = Math.atan2(-at.x, -at.y);
      this.root.add(group);
      const cable = this.solo(box, this.basic("#4be9ff", {}));
      const plugCable = this.solo(box, this.basic("#ffcf3a", {}));
      for (const one of [cable, plugCable]) {
        one.renderOrder = 4 - FLAT_ORDER;
        this.root.add(one);
      }
      this.lay(cable, at.x * 0.93, at.y * 0.93, at.x * 0.13, at.y * 0.13, 3);
      const holder = new Group();
      holder.add(this.solo(plug, this.solid), this.solo(spark, gold));
      this.root.add(holder);
      const ring = this.flat(halo, "#ffcf3a", 5, 0.95);
      const light = this.solo(column, beam);
      this.root.add(light);
      this.towers.push({
        group,
        glow,
        cones,
        slump: 0,
        cable,
        plug: holder,
        plugCable,
        halo: ring,
        beacon: light,
      });
    }
  }

  /** Un câble à plat, d'un point à l'autre (depuis le milieu, y au sud) */
  private lay(
    mesh: Mesh,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    wide: number
  ) {
    const long = Math.hypot(bx - ax, by - ay);
    mesh.position.set((ax + bx) / 2, -(ay + by) / 2, 0.5);
    mesh.rotation.z = Math.atan2(-(by - ay), bx - ax);
    mesh.scale.set(Math.max(0.1, long), wide, 1.4);
  }

  // ---- Ce qui vient de se passer ----

  private random(): number {
    this.seed = (this.seed * 16_807) % 2_147_483_647;
    return this.seed / 2_147_483_647;
  }

  private burst(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    lift: number
  ) {
    for (let n = 0; n < count && this.flying.length < SPARKS; n++) {
      const a = this.random() * Math.PI * 2;
      const v = speed * (0.4 + 0.6 * this.random());
      this.flying.push({
        x: x + Math.cos(a) * 4,
        y: y + Math.sin(a) * 4,
        z,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: lift * (0.4 + 0.8 * this.random()),
        size: 1.6 + 2.6 * this.random(),
        life: 0.5 + 0.5 * this.random(),
        fall: 170,
      });
    }
  }

  private ripple(x: number, y: number, now: number) {
    this.waveAt.x = x;
    this.waveAt.y = y;
    this.waved = now;
  }

  moved(events: NeonEvents, now: number) {
    if (events.zapped) {
      this.slam = 1;
    }
    if (events.gold) {
      const { x, y } = events.gold;
      this.burst(x, y, 4, 16, 70, 110);
      this.ripple(x, y, now);
    }
    if (events.unplugged) {
      const { x, y } = events.unplugged;
      this.burst(x, y, 10, 26, 110, 130);
      this.ripple(x, y, now);
      this.flinch = 0.6;
    }
    if (events.plugged || events.rewired) {
      for (const { plug } of this.foe.speakers) {
        if (plug) {
          this.burst(plug.x, plug.y, 6, 6, 50, 60);
        }
      }
    }
    if (events.blurred || events.healed) {
      this.burst(0, 0, 40, 22, 90, 90);
      this.ripple(0, 0, now);
    }
    if (events.hurt) {
      this.flinch = 1;
      this.burst(events.hurt.x, events.hurt.y, 34, 34, 130, 120);
      this.ripple(events.hurt.x, events.hurt.y, now);
    }
    if (events.died) {
      this.burst(this.foe.x, this.foe.y, 40, 60, 170, 170);
    }
  }

  // ---- Une image ----

  /** `prey` : le kart sur la carte ; il le regarde */
  render(now: number, prey?: { x: number; y: number } | null) {
    const { foe } = this;
    const dt = Math.min(0.1, Math.max(0, now - this.last) / 1000);
    this.last = now;
    if (Number.isNaN(this.born)) {
      this.born = now;
    }
    if (prey) {
      this.prey.x = prey.x - foe.arena.x;
      this.prey.y = prey.y - foe.arena.y;
    }
    this.flinch = Math.max(0, this.flinch - dt * 2.2);
    this.slam = Math.max(0, this.slam - dt * 3.4);
    const at = foe.beat.at(now);
    const pulse = foe.beat.pulse(now);
    this.renderFloor(at, pulse);
    this.renderEdge(now, at, pulse);
    this.renderVinyls(now, at);
    this.renderBeams(now, at);
    this.renderTowers(now, at, pulse, dt);
    this.renderHim(now, at, pulse, dt);
    this.renderSparks(now, dt);
  }

  /** La musique jouée plus ou moins fort : ses lumières aussi (0..1) */
  private loud(): number {
    const { state } = this.foe;
    return state === "blur" ? 0.25 : state === "dead" ? 0 : 1;
  }

  private renderFloor(at: number, pulse: number) {
    const { foe } = this;
    const { floor, burnt } = foe;
    const { mid, rim } = TONES[foe.phaseShown] ?? TONES[0];
    const warn = floor && !floor.done ? share((at - floor.from) / WARN) : -1;
    const loud = this.loud();
    const dry =
      foe.state === "blur" ? 0.55 + 0.45 * hash(Math.floor(at * 6)) : 1;
    let gems = 0;
    for (const [k, tile] of TILES.entries()) {
      const { x, y } = tile;
      const red = warn >= 0 && floor!.red[k];
      const zap = !!burnt && burnt.red[k];
      if (zap) {
        const t = share((at - burnt.at) / ZAP);
        this.tint.copy(HOT).lerp(RED, t);
        this.edge.copy(RED);
      } else if (red) {
        // (plus fort à chaque temps : elle bat, puis reste)
        const step = 0.3 + 0.7 * warn;
        const beat = 0.55 + 0.45 * pulse;
        this.tint.copy(mid).lerp(RED, step * beat);
        this.edge.copy(rim).lerp(RED, 0.35 + 0.65 * step);
      } else {
        // (une vague qui part de la platine à chaque temps, tout doucement)
        const away = Math.hypot(x, y) / TILE;
        const wave = share(1 - Math.abs((((at % 1) + 1) % 1) * 5 - away));
        const checker = (tile.i + tile.j) % 2 === 0 ? 1 : 0.78;
        this.tint
          .copy(mid)
          .lerp(VIOLET, 0.24 * wave * loud)
          .multiplyScalar(checker * dry);
        this.edge.copy(rim).multiplyScalar(checker * dry);
      }
      if (warn >= 0 && floor!.gold.includes(k)) {
        this.tint.copy(GOLD).multiplyScalar(0.85 + 0.15 * pulse);
        this.edge.copy(GOLD).multiplyScalar(0.55);
        this.gem(gems++, x, y, warn, at);
      }
      this.paint.paint(k, this.tint, this.edge);

      // La croix d'une rouge ; son rideau quand elle claque
      if (red) {
        this.spot.set(x, -y, 0.8);
        this.place(this.crosses, k, 30 + 20 * warn + 6 * pulse, 1);
        this.crosses.setColorAt(k, this.tint.copy(HOT).lerp(RED, 0.25));
      } else {
        this.hide(this.crosses, k);
      }
      if (zap) {
        const t = share((at - burnt!.at) / ZAP);
        this.spot.set(x, -y, 0.5);
        this.place(this.curtains, k, TILE - 8, 20 * (1 - t) + 3);
        this.curtains.setColorAt(
          k,
          this.tint.copy(RED).multiplyScalar(1 - t * 0.6)
        );
      } else {
        this.hide(this.curtains, k);
      }
    }
    for (let k = gems; k < 4; k++) {
      this.hide(this.gems, k);
      this.hide(this.frames, k);
    }
    this.paint.done();
    for (const mesh of [this.crosses, this.curtains, this.gems, this.frames]) {
      this.fresh(mesh);
    }
  }

  /** Une dorée : un losange, un cadre qui se referme sur lui au temps fort */
  private gem(k: number, x: number, y: number, warn: number, at: number) {
    if (k >= 4) {
      return;
    }
    this.spot.set(x, -y, 1);
    this.place(this.gems, k, 9 + 2 * Math.sin(at * Math.PI), 1);
    this.place(this.frames, k, 13 + 42 * (1 - warn), 1);
    this.frames.setColorAt(k, this.tint.copy(GOLD).lerp(HOT, warn));
  }

  private renderEdge(now: number, at: number, pulse: number) {
    const loud = this.loud();
    const grown = smooth(share((now - this.born) / RISE_TIME));
    const { phaseShown } = this.foe;
    this.rim.color
      .copy(CYAN)
      .lerp(PINK, 0.5 + 0.5 * Math.sin(at * 0.4))
      .multiplyScalar(0.55 + 0.45 * pulse * loud);
    for (let k = 0; k < EQUALISER; k++) {
      const a = (k / EQUALISER) * Math.PI * 2;
      const wave =
        0.35 +
        0.35 * Math.sin(k * 1.7 + Math.floor(at * 2) * 2.3) +
        0.3 * Math.sin(k * 0.6 - at * 1.4);
      const tall =
        (2 + BAR_TALL * Math.max(0, wave) * (0.45 + 0.55 * pulse) * loud) *
        grown *
        (0.7 + 0.1 * phaseShown);
      this.spot.set(
        Math.cos(a) * (STAGE_RADIUS - 3),
        Math.sin(a) * (STAGE_RADIUS - 3),
        0
      );
      this.size.set(4, 15, Math.max(0.2, Math.min(BAR_TALL, tall)));
      this.turn.setFromAxisAngle(this.up, a);
      this.equaliser.setMatrixAt(
        k,
        this.matrix.compose(this.spot, this.turn, this.size)
      );
      this.equaliser.setColorAt(
        k,
        this.tint.copy(k % 3 === 0 ? CYAN : k % 3 === 1 ? VIOLET : PINK)
      );
    }
    this.fresh(this.equaliser);
    this.mark.scale.setScalar(BOOTH + 5 + 3 * pulse * loud);
    const t = (now - this.waved) / 520;
    this.wave.visible = t < 1;
    if (t < 1) {
      this.wave.position.set(this.waveAt.x, -this.waveAt.y, 1.4);
      this.wave.scale.setScalar(12 + 90 * smooth(share(t)));
      (this.wave.material as MeshBasicMaterial).opacity = 0.85 * (1 - share(t));
    }
  }

  private renderVinyls(now: number, at: number) {
    const { foe } = this;
    for (let k = 0; k < VINYLS; k++) {
      const vinyl = foe.vinyls[k];
      const lane = this.lanes[k];
      const { group, spin } = this.discs[k];
      const spot = vinyl ? foe.vinylAt(vinyl, now) : null;
      lane.visible = !!vinyl;
      group.visible = !!spot;
      if (!vinyl) {
        for (let n = 0; n < CHEVRONS; n++) {
          this.hide(this.chevrons, k * CHEVRONS + n);
        }
        continue;
      }
      // Sa ligne : elle bat pendant l'annonce ; il la mange en roulant
      const half = Math.sqrt(FLOOR_RADIUS ** 2 - vinyl.lane ** 2);
      const gone = spot
        ? (vinyl.axis === "x" ? spot.x : spot.y) * vinyl.way
        : -half;
      const from = Math.max(-half, Math.min(half, gone));
      const mid = ((from + half) / 2) * vinyl.way;
      const flat = vinyl.axis === "x";
      const warn = share((at - vinyl.from) / WARN);
      lane.position.set(
        flat ? mid : vinyl.lane,
        flat ? -vinyl.lane : -mid,
        0.6
      );
      lane.rotation.z = flat ? Math.PI / 2 : 0;
      lane.scale.set(VINYL_LANE * 2, Math.max(0.01, (half - from) / 2), 1);
      (lane.material as MeshBasicMaterial).opacity =
        0.26 + 0.3 * warn * (0.5 + 0.5 * foe.beat.pulse(now));
      // (la flèche du monde va vers +y : vers l'est, un quart de tour à droite)
      const way = flat
        ? vinyl.way > 0
          ? -Math.PI / 2
          : Math.PI / 2
        : vinyl.way > 0
          ? Math.PI
          : 0;
      for (let n = 0; n < CHEVRONS; n++) {
        const along = -half + ((n + ((at * 0.5) % 1)) / CHEVRONS) * 2 * half;
        const index = k * CHEVRONS + n;
        if (along < from + 20) {
          this.hide(this.chevrons, index);
          continue;
        }
        const s = along * vinyl.way;
        this.spot.set(flat ? s : vinyl.lane, flat ? -vinyl.lane : -s, 0.9);
        this.size.setScalar(1.3);
        this.turn.setFromAxisAngle(this.up, way);
        this.chevrons.setMatrixAt(
          index,
          this.matrix.compose(this.spot, this.turn, this.size)
        );
      }
      if (!spot) {
        continue;
      }
      // Lui : sorti de terre au bord, il roule sans glisser, puis s'y renfonce
      const along = (flat ? spot.x : spot.y) * vinyl.way;
      const grown = smooth(share((VINYL_FROM - Math.abs(along)) / 46));
      group.position.set(spot.x, -spot.y, VINYL_RADIUS * grown);
      group.rotation.z = way;
      group.rotation.y = 0.05 * Math.sin(at * 2.2);
      group.scale.setScalar(Math.max(0.01, VINYL_RADIUS * grown));
      spin.rotation.x = -along / VINYL_RADIUS;
    }
    this.fresh(this.chevrons);
  }

  private renderBeams(now: number, at: number) {
    const { foe } = this;
    const { lasers } = foe;
    this.beams.visible = !!lasers;
    for (const [k, ring] of this.gapRings.entries()) {
      ring.visible = lasers?.gap === k;
      (ring.material as MeshBasicMaterial).opacity =
        0.3 + 0.2 * foe.beat.pulse(now);
    }
    if (!lasers) {
      return;
    }
    this.cutBeams(lasers.gap);
    const angle = foe.laserAngle(lasers, now);
    this.beams.rotation.z = -angle;
    const lit = at >= lasers.at;
    const warn = share((at - lasers.from) / WARN);
    const [, halo, hint] = this.beamSkins;
    halo.opacity = 0.45 + 0.2 * foe.beat.pulse(now);
    hint.opacity = 0.25 + 0.55 * warn;
    for (const arm of this.beams.children) {
      for (const [k, mesh] of arm.children.entries()) {
        mesh.visible = k > 3 ? !lit : lit;
      }
    }
    // (l'annonce s'élargit jusqu'à l'allumage)
    for (const mesh of this.beamHints) {
      mesh.scale.y = 3 + 9 * warn;
    }
  }

  private renderTowers(now: number, at: number, pulse: number, dt: number) {
    const { foe } = this;
    const loud = this.loud();
    for (const [k, tower] of this.towers.entries()) {
      const speaker = foe.speakers[k];
      const mute = speaker.mute || foe.state === "dead";
      tower.slump += ((mute ? 1 : 0) - tower.slump) * Math.min(1, dt * 6);
      tower.group.rotation.x = 0.2 * tower.slump;
      tower.group.position.z = mute ? 0 : 1.2 * pulse * loud;
      tower.glow.color.setScalar(
        mute ? 0.16 : speaker.plug ? 0.55 + 0.45 * pulse : 0.7 + 0.3 * pulse
      );
      for (const [n, cone] of tower.cones.entries()) {
        const beat = n > 0 ? foe.beat.pulse(now + foe.beat.beat / 2) : pulse;
        cone.position.y = CONES[n][2] - (mute ? 0 : 1.8 * beat * loud);
      }
      // Son câble : branché, il bat vers la platine ; muette, il est éteint
      const skin = tower.cable.material as MeshBasicMaterial;
      tower.cable.visible = !speaker.plug;
      skin.color
        .copy(mute ? DARK : CYAN)
        .multiplyScalar(mute ? 1 : 0.45 + 0.55 * pulse * loud);
      const { plug } = speaker;
      const shown = !!plug;
      tower.plug.visible = shown;
      tower.plugCable.visible = shown;
      tower.halo.visible = shown;
      tower.beacon.visible = shown;
      if (!plug) {
        continue;
      }
      // Sa prise tombe, rebondit, puis attend qu'on fonce dedans
      const t = share((at - speaker.since) / 1.4);
      const drop = 90 * (1 - t) ** 2 + 9 * Math.abs(Math.sin(t * 7)) * (1 - t);
      const out = Math.atan2(speaker.x - plug.x, speaker.y - plug.y);
      tower.plug.position.set(plug.x, -plug.y, drop);
      tower.plug.rotation.z = out + Math.PI;
      tower.plug.scale.setScalar(1.05 + 0.1 * pulse);
      this.lay(
        tower.plugCable,
        speaker.x * 0.93,
        speaker.y * 0.93,
        plug.x + Math.sin(out) * 12,
        plug.y + Math.cos(out) * 12,
        3.4
      );
      tower.halo.position.set(plug.x, -plug.y, 1.1);
      tower.halo.scale.setScalar(19 + 5 * pulse);
      tower.beacon.position.set(plug.x, -plug.y, 0.6);
      tower.beacon.scale.set(13, 13, 74 * t);
    }
  }

  private renderHim(now: number, at: number, pulse: number, dt: number) {
    const { foe, rig, want } = this;
    const { state } = foe;
    const blur = state === "blur";
    const dead = state === "dead";
    const kart = Math.atan2(this.prey.x - foe.x, this.prey.y - foe.y);
    this.facing = wrap(
      this.facing + wrap(kart - this.facing) * Math.min(1, dt * 3.2)
    );
    this.pose(at, pulse, blur || dead);
    rig.toward(want, Math.min(1, dt * 13));
    rig.apply();
    for (let k = 0; k < CREST; k++) {
      const wave = 0.5 + 0.5 * Math.sin(k * 2.1 + Math.floor(at * 2) * 1.9);
      rig.bar(
        k,
        blur || dead
          ? 2 + 9 * hash(Math.floor(at * 7) + k)
          : 3 + 8 * wave * (0.4 + 0.6 * pulse) + 3
      );
    }
    const blink = at % 13 < 0.25 ? 0.12 : 1;
    rig.look(blur ? 0.5 + hash(Math.floor(at * 5)) : blink);

    // Son image : nette à sa platine ; hachée, dédoublée, quand il erre
    const glitch = blur ? 1 : dead ? 1.6 : this.flinch * 0.8;
    const n = Math.floor(now / 70);
    const jolt = (seed: number) => (hash(n + seed) - 0.5) * glitch;
    const away = dead ? share(foe.deadFor(now) / NEON_DEATH) : 0;
    const back = share((at - foe.blinkAt) / 0.8);
    const shown = blur ? smooth(back) : 1 - smooth(away);
    const grown = smooth(share((now - this.born) / RISE_TIME));
    const lift = blur ? 3 + 3 * Math.sin(at * 1.6) : 0;
    this.body.visible = shown > 0.02 && !(glitch > 0.5 && hash(n * 3.1) < 0.12);
    this.body.position.set(foe.x + jolt(1) * 5, -foe.y + jolt(2) * 5, lift);
    this.body.rotation.z = this.facing;
    this.body.scale.set(
      Math.max(0.01, shown * grown * (1 + jolt(3) * 0.25)),
      Math.max(0.01, grown * (dead ? 1 + away * 1.6 : shown)),
      Math.max(0.01, shown * grown)
    );
    for (const [k, { holder, rig: ghost, skin }] of this.ghosts.entries()) {
      holder.visible = glitch > 0.12 && shown > 0.02;
      if (!holder.visible) {
        continue;
      }
      const side = k > 0 ? 1 : -1;
      const split = side * (3.4 + 5 * Math.abs(jolt(5 + k))) * glitch;
      ghost.copy(rig);
      ghost.apply();
      holder.position.copy(this.body.position);
      holder.position.x += Math.cos(this.facing) * split;
      holder.position.y += Math.sin(this.facing) * split;
      holder.position.z += jolt(9 + k) * 4;
      holder.rotation.z = this.facing;
      holder.scale.copy(this.body.scale);
      skin.opacity = GHOST * (1 - away);
    }

    // Sa platine reste au milieu, tournée vers le kart avec lui
    if (!blur && !dead) {
      this.desk.rotation.z = this.facing;
    }
    this.desk.scale.setScalar(Math.max(0.01, grown));
    this.deskGlow.color.setScalar(blur || dead ? 0.2 : 0.72 + 0.28 * pulse);
    const spin = blur || dead ? 0 : dt * (foe.beat.bpm / 33);
    for (const [k, platter] of this.platters.entries()) {
      // (il « scratche » : le plateau revient un peu sur chaque temps)
      platter.rotation.z -= spin * (k > 0 ? 1 : 1.3 - 2 * pulse);
    }
  }

  /** Ce qu'il fait de son corps : la danse, et le geste qui annonce chaque attaque */
  private pose(at: number, pulse: number, lost: boolean) {
    const { foe, want } = this;
    const bar = Math.floor(at) % 2 === 0 ? 1 : -1;
    const scratch = Math.sin(at * Math.PI * 2);
    Object.assign(want, {
      lean: 0.1 + 0.06 * pulse,
      sway: 0.07 * bar,
      twist: 0.1 * bar,
      nod: 0.2 * pulse,
      look: -0.1 * bar,
      tilt: 0.06 * bar,
      liftL: 0.05,
      liftR: 0.05,
      wideL: 0.05,
      wideR: 0.05,
      bendL: 0.08 * scratch,
      bendR: -0.08 * scratch,
      turnL: 0.25 * scratch,
      turnR: -0.25 * scratch,
      rise: 1.6 * pulse,
    });
    if (lost) {
      // (sans sa musique : les mains à son casque, courbé)
      Object.assign(want, {
        lean: 0.28,
        nod: 0.3,
        tilt: 0.25 * bar,
        liftL: 1.5,
        liftR: 1.5,
        bendL: 1.2,
        bendR: 1.2,
        wideL: -0.1,
        wideR: -0.1,
        rise: 0,
      });
      return;
    }
    const { floor, lasers } = foe;
    if (lasers && at < lasers.end) {
      // (les bras en croix : il tourne avec ses lasers)
      Object.assign(want, {
        liftL: 0.9,
        liftR: 0.9,
        wideL: 1.25,
        wideR: 1.25,
        bendL: 0.35,
        bendR: 0.35,
        lean: -0.08,
        nod: -0.15,
      });
    } else if (foe.vinyls.some((one) => at < one.at + 0.5)) {
      // (il lance un disque : un bras loin sur le côté)
      const t = share(
        1 - (foe.vinyls.find((one) => at < one.at + 0.5)!.at - at) / WARN
      );
      Object.assign(want, {
        twist: -0.7 + 1.5 * smooth(share(t * 1.4 - 0.4)),
        liftR: 1.1,
        wideR: 0.9,
        bendR: 0.4,
      });
    } else if (floor && !floor.done && floor.red.some(Boolean)) {
      // (un bras levé, un cran à chaque temps ; il l'abat au temps fort)
      const warn = share((at - floor.from) / WARN);
      Object.assign(want, {
        liftR: 1.4 + 1.1 * warn,
        bendR: 0.3,
        wideR: 0.2,
        lean: 0.02,
        nod: -0.12,
      });
    }
    if (this.slam > 0) {
      want.liftR = 0.3;
      want.lean = 0.34 * this.slam;
      want.nod = 0.3 * this.slam;
    }
    if (foe.state === "cut") {
      // (il cherche ses prises, la tête d'un côté et de l'autre)
      want.look = 0.7 * Math.sin(at * 0.9);
    }
    if (this.flinch > 0) {
      want.lean = -0.4 * this.flinch;
      want.nod = -0.4 * this.flinch;
    }
  }

  private renderSparks(now: number, dt: number) {
    for (let k = this.flying.length - 1; k >= 0; k--) {
      const one = this.flying[k];
      one.life -= dt;
      if (one.life <= 0) {
        this.flying.splice(k, 1);
        continue;
      }
      one.x += one.vx * dt;
      one.y += one.vy * dt;
      one.vz -= one.fall * dt;
      one.z = Math.max(1, one.z + one.vz * dt);
    }
    for (let k = 0; k < SPARKS; k++) {
      const one = this.flying[k];
      if (!one) {
        this.hide(this.sparks, k);
        continue;
      }
      this.spot.set(one.x, -one.y, one.z);
      this.size.setScalar(one.size * share(one.life * 3));
      this.turn.setFromAxisAngle(this.up, now / 200 + k);
      this.sparks.setMatrixAt(
        k,
        this.matrix.compose(this.spot, this.turn, this.size)
      );
      this.sparks.setColorAt(k, this.tint.copy(SPARK_TONES[k % 3]));
    }
    this.fresh(this.sparks);
  }

  // ---- Les morceaux ----

  private place(mesh: InstancedMesh, k: number, wide: number, tall: number) {
    this.size.set(wide, wide, tall);
    this.turn.identity();
    mesh.setMatrixAt(k, this.matrix.compose(this.spot, this.turn, this.size));
  }

  private hide(mesh: InstancedMesh, k: number) {
    mesh.setMatrixAt(k, this.matrix.makeScale(0, 0, 0));
  }

  private fresh(mesh: InstancedMesh) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((child) => {
      if (child instanceof InstancedMesh) {
        child.dispose();
      }
    });
    this.paint.dispose();
    for (const one of [...this.geometries, ...this.materials]) {
      one.dispose();
    }
  }
}
