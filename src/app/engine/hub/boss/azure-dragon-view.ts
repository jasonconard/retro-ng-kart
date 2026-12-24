import {
  AdditiveBlending,
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { litByHub } from "../hub-light";
import {
  AzureDragon,
  DRAGON_AHEAD,
  DRAGON_DEATH,
  DragonEvents,
  GONG_FLIGHT,
  PHASE_REST,
  RAIL_GAP,
  RAIL_SPEED,
  RETURN_FLIGHT,
  ROCKET_FLIGHT,
  SKY_RISE,
  WINDOW_LEAD,
} from "./azure-dragon";
import { Hazard } from "./dragon-patterns";
import {
  backRail,
  backSpike,
  cloudRail,
  festivalRocket,
  goldScale,
  gongStand,
  lanternFrame,
  lanternPaper,
  lightning,
  rocketCrate,
  seaPuff,
  skyPillar,
} from "./dragon-models";
import { toonify } from "./wukong-view";

/**
 * Le combat sur rails du Dragon azur dessiné (azure-dragon.ts dit tout ce qui s'y passe) :
 *
 * - le kart ne bouge pas : c'est le ciel qui défile (rails, piliers, lanternes, mer de
 *   nuages), à RAIL_SPEED ; un coup prévu à `from` est à (from - maintenant) × vitesse ;
 * - le dragon (assets/models/boss-dragon-azur.glb, design/boss/blender/dragon_kit.py) :
 *   sa tête regarde le kart, tout son corps est UN anneau instancié le long d'une courbe
 *   qui ondule ; ses coups de queue empruntent les mêmes anneaux ;
 * - pendant le combat l'île n'est pas dessinée (`veil`, `unveil` autour de chaque image) :
 *   la mer de nuages la cache toute, l'image coûte moins cher que l'île.
 *
 * Tout est fait au début du combat (compilé avec la course) : ensuite on ne fait que
 * placer, montrer et cacher. Repère : +x à droite, +y devant le kart, +z en haut.
 */
const MODEL = "assets/models/boss-dragon-azur.glb";

/** Les rails : leurs tronçons (px), de tant derrière à tant devant */
const RAIL_LONG = 12;
const RAIL_BACK = -36;
const RAIL_COUNT = 26;
/** Un tronçon se brise (ou se refait) en tant de ms */
const BREAK_TIME = 260;
/** Les piliers, les lanternes, les nuages : combien, sur quelle longueur ils reviennent */
const PILLARS = 14;
const PILLAR_SPAN = 1100;
const SEA = -96;
const LANTERNS = 14;
const LANTERN_STEP = 44;
const PUFFS = 46;
const PUFF_SPAN = 1300;
/** Son corps : ses anneaux, l'écart de l'un à l'autre, leur rayon ; ceux des queues */
const RINGS = 34;
const RING_STEP = 1.02;
const BODY = 9;
const TAIL_RINGS = 40;
const TAILS = 8;
const SPIKES = 45;
/** Son dos : ses dalles, leur taille */
const SLABS = 20;
const SLAB = 8.4;
/** Sa tête : sa taille, en vol et sur son dos */
const HEAD = 10.5;
const HEAD_BIG = 16;
/** Le champ de la caméra (degrés, de haut en bas) : plus serré que sur l'île */
const RIDE_FOV = 62;
const PEARLS = 6;
const SPARKS = 72;
const CRATES = 3;
const HOLES = 6;

const WHITE = new Color("#ffffff");
const GLOW_CALM = new Color("#6b5a2a");
const GLOW_OPEN = new Color("#ffc43a");

const loader = new GLTFLoader();
let LOADING: Promise<GLTF | null> | null = null;

/** Une pièce du modèle : ses formes (une par matière), tournées dans notre repère */
type Pieces = { geometry: BufferGeometry; material: Material }[];

/** Un même objet dessiné plusieurs fois d'un coup */
class Flock {
  readonly meshes: InstancedMesh[];
  private used = 0;

  constructor(
    parent: Object3D,
    pieces: Pieces,
    readonly count: number
  ) {
    this.meshes = pieces.map(({ geometry, material }) => {
      const mesh = new InstancedMesh(geometry, material, count);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    });
    this.begin();
    this.end();
  }

  begin() {
    this.used = 0;
  }

  add(matrix: Matrix4) {
    if (this.used < this.count) {
      for (const mesh of this.meshes) {
        mesh.setMatrixAt(this.used, matrix);
      }
      this.used++;
    }
  }

  /** Le reste caché (le compte ne change pas : rien à préparer de nouveau) */
  end() {
    for (; this.used < this.count; this.used++) {
      for (const mesh of this.meshes) {
        mesh.setMatrixAt(this.used, NOWHERE);
      }
    }
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

const NOWHERE = new Matrix4().makeScale(0, 0, 0);

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  size: number;
}

const wrap = (value: number, span: number) => ((value % span) + span) % span;
const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

export class AzureDragonView {
  /** Le ciel du combat, posé au-dessus de l'arène, tourné dans le sens des rails */
  readonly root = new Group();
  /** La mer de nuages jusqu'à l'horizon (la scène lointaine) */
  readonly farSea: Mesh;
  private readonly geometries = new Set<BufferGeometry>();
  private readonly materials = new Set<Material>();
  private readonly rails: Flock;
  private readonly backRails: Flock;
  private readonly pillars: Flock[];
  private readonly puffs: Flock;
  private readonly paper: Flock;
  private readonly frames: Flock;
  private readonly rings: Flock;
  private readonly tails: Flock;
  private readonly slabs: Flock;
  private readonly spikes: Flock;
  private readonly head = new Group();
  private readonly jaw = new Group();
  private readonly mane = new Group();
  private readonly whiskers: Group[] = [];
  private readonly legs: Group[] = [];
  private readonly pearl: Mesh;
  private readonly pearlGlow: MeshToonMaterial;
  private readonly scale: Mesh;
  private readonly strips: { mesh: Mesh; material: MeshBasicMaterial }[] = [];
  private readonly holes: { mesh: Mesh; material: MeshBasicMaterial }[] = [];
  private readonly aim: { mesh: Mesh; material: MeshBasicMaterial };
  private readonly bolts: Mesh[] = [];
  private readonly boltMaterial: MeshBasicMaterial;
  private readonly rolling: Flock;
  private readonly sent: Flock;
  private readonly rockets: Flock;
  private readonly sparks: Flock;
  private readonly wave: Mesh;
  private readonly crates: { rockets: Mesh[]; gong: Mesh[] };
  private readonly flying: Spark[] = [];
  private readonly hidden: Object3D[] = [];
  /** Le chemin de son corps, de la tête à la queue (x, y, z) */
  private readonly path = new Float32Array((RINGS + 2) * 3);
  private readonly m = new Matrix4();
  private readonly o = new Object3D();
  private readonly ahead = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly spot = new Vector3();
  private headX = 0;
  private headY = DRAGON_AHEAD + 60;
  private headZ = 40;
  private open = 0;
  private aboard = 0;
  private flash = 0;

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
    farScene: Scene | null,
    private readonly foe: AzureDragon,
    gltf: GLTF,
    ground: number
  ) {
    const { arena } = foe;
    const { root } = this;
    root.name = "azure-dragon";
    root.position.set(arena.x, -arena.y, ground + SKY_RISE);
    root.rotation.z = (arena.direction * Math.PI) / 180 + Math.PI;

    const lit = this.kept(
      litByHub(new MeshBasicMaterial({ vertexColors: true }), {
        shadow: "none",
      })
    );
    // La mer de nuages : un sol opaque, le même au loin ; ses grosses volutes
    const sea = this.shape(new CircleGeometry(1, 48));
    const pale = new Float32Array(sea.getAttribute("position").count * 3);
    for (let k = 0; k < pale.length; k += 3) {
      pale.set([0.8, 0.88, 1], k);
    }
    sea.setAttribute("color", new Float32BufferAttribute(pale, 3));
    const floor = new Mesh(sea, lit);
    floor.scale.setScalar(1700);
    floor.position.z = SEA;
    root.add(floor);
    this.farSea = new Mesh(sea, lit);
    this.farSea.scale.setScalar(34_000);
    this.farSea.position.set(arena.x, -arena.y, ground + SKY_RISE + SEA - 6);
    farScene?.add(this.farSea);
    const plain = (geometry: BufferGeometry): Pieces => [
      { geometry: this.shape(geometry), material: lit },
    ];
    this.puffs = new Flock(root, plain(seaPuff()), PUFFS);
    this.pillars = [1, 2].map(
      (seed) => new Flock(root, plain(skyPillar(seed)), PILLARS / 2)
    );
    // Les rails, les lanternes
    this.rails = new Flock(root, plain(cloudRail(RAIL_LONG)), RAIL_COUNT * 3);
    this.backRails = new Flock(
      root,
      plain(backRail(RAIL_LONG)),
      RAIL_COUNT * 3
    );
    this.paper = new Flock(
      root,
      [
        {
          geometry: this.shape(lanternPaper()),
          material: this.kept(new MeshBasicMaterial({ vertexColors: true })),
        },
      ],
      LANTERNS
    );
    this.frames = new Flock(root, plain(lanternFrame()), LANTERNS);

    // Le dragon
    const model = gltf.scene.clone(true);
    const shared = new Map<string, Material>();
    toonify(model, shared);
    for (const [name, material] of shared) {
      this.materials.add(material);
      const toon = material as MeshToonMaterial;
      // (jamais tout noir la nuit ; ses yeux, son or luisent)
      toon.emissive
        .copy(toon.color)
        .multiplyScalar(/eye|gold|white/.test(name) ? 0.35 : 0.16);
    }
    this.pearlGlow = shared.get("dragon_pearl") as MeshToonMaterial;
    const piece = (name: string) => this.pieces(model, "Dragon_" + name);
    this.rings = new Flock(root, piece("segment"), RINGS + TAIL_RINGS);
    this.tails = new Flock(root, piece("tail"), TAILS + 1);
    this.slabs = new Flock(root, piece("back"), SLABS);
    const { head, jaw, mane } = this;
    this.put(head, piece("head"));
    this.put(jaw, piece("jaw"));
    this.put(mane, piece("mane"));
    jaw.position.set(0, -0.75, -0.4);
    head.add(jaw, mane);
    for (const side of [1, -1]) {
      const whisker = new Group();
      this.put(whisker, piece("whisker"));
      whisker.position.set(0.42 * side, -2.7, 0.1);
      whisker.scale.x = side;
      this.whiskers.push(whisker);
      head.add(whisker);
    }
    root.add(head);
    for (let k = 0; k < 4; k++) {
      const leg = new Group();
      this.put(leg, piece("leg"));
      this.legs.push(leg);
      root.add(leg);
    }
    const [round] = piece("pearl");
    this.pearl = new Mesh(round.geometry, round.material);
    this.pearl.frustumCulled = false;
    root.add(this.pearl);
    const glint = this.kept(
      new MeshToonMaterial({
        vertexColors: true,
        gradientMap: this.pearlGlow.gradientMap,
        emissive: "#6b4300",
      })
    );
    this.scale = new Mesh(this.shape(goldScale()), glint);
    this.scale.frustumCulled = false;
    root.add(this.scale);
    this.spikes = new Flock(
      root,
      [{ geometry: this.shape(backSpike()), material: glint }],
      SPIKES
    );

    // Les annonces : une bande par rail, celle du rail en face de sa gorge
    const long = 190;
    const band = this.shape(new PlaneGeometry(9.6, long));
    band.translate(0, long / 2 - 24, 0.25);
    for (let rail = 0; rail < 3; rail++) {
      this.strips.push(this.strip(band, "#ffe04a", rail));
    }
    this.aim = this.strip(band, "#ffb52e", 0);
    // Les trous : une lueur au fond (à sauter : orange ; à quitter : rouge)
    const hollow = this.shape(new PlaneGeometry(9.6, 1));
    for (let k = 0; k < HOLES; k++) {
      this.holes.push(this.strip(hollow, "#ff4a5a", 1));
    }
    // La foudre
    this.boltMaterial = this.kept(
      new MeshBasicMaterial({ color: "#eaf6ff", fog: false })
    );
    const jag = this.shape(lightning());
    for (let k = 0; k < 6; k++) {
      const bolt = new Mesh(jag, this.boltMaterial);
      bolt.frustumCulled = false;
      this.bolts.push(bolt);
      root.add(bolt);
    }
    // Les perles, les fusées, l'onde du gong, les éclats
    const ball = this.shape(new SphereGeometry(1, 14, 9));
    const toon = (color: string, emissive: string) =>
      this.kept(
        new MeshToonMaterial({
          color,
          emissive,
          gradientMap: this.pearlGlow.gradientMap,
        })
      );
    this.rolling = new Flock(
      root,
      [{ geometry: ball, material: toon("#ff5a2a", "#7a1500") }],
      PEARLS
    );
    this.sent = new Flock(
      root,
      [{ geometry: ball, material: toon("#4fe6ff", "#0b5a7a") }],
      PEARLS
    );
    this.rockets = new Flock(root, plain(festivalRocket()), 5);
    this.sparks = new Flock(
      root,
      [
        {
          geometry: this.shape(new SphereGeometry(1, 5, 4)),
          material: this.kept(
            new MeshBasicMaterial({ color: "#ffd766", fog: false })
          ),
        },
      ],
      SPARKS
    );
    const ring = this.shape(new TorusGeometry(1, 0.05, 6, 40));
    ring.rotateX(Math.PI / 2);
    this.wave = new Mesh(
      ring,
      this.kept(
        new MeshBasicMaterial({
          color: "#ffe08a",
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
          blending: AdditiveBlending,
        })
      )
    );
    this.wave.frustumCulled = false;
    root.add(this.wave);
    const stand = (geometry: BufferGeometry) =>
      Array.from({ length: CRATES }, () => {
        const mesh = new Mesh(geometry, lit);
        root.add(mesh);
        return mesh;
      });
    this.crates = {
      rockets: stand(this.shape(rocketCrate())),
      gong: stand(this.shape(gongStand())),
    };
    scene.add(root);
    this.render(0, 0);
  }

  private kept<T extends Material>(material: T): T {
    this.materials.add(material);
    return material;
  }

  private shape<T extends BufferGeometry>(geometry: T): T {
    this.geometries.add(geometry);
    return geometry;
  }

  /** Une pièce du modèle, ses formes couchées dans notre repère (le haut : +z) */
  private pieces(model: Object3D, name: string): Pieces {
    const found = model.getObjectByName(name);
    const out: Pieces = [];
    found?.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) {
        const geometry = this.shape(mesh.geometry.clone());
        geometry.rotateX(Math.PI / 2);
        out.push({ geometry, material: mesh.material as Material });
      }
    });
    return out;
  }

  private put(group: Group, pieces: Pieces) {
    for (const { geometry, material } of pieces) {
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      group.add(mesh);
    }
  }

  private strip(geometry: BufferGeometry, color: string, rail: number) {
    const material = this.kept(
      new MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: DoubleSide,
      })
    );
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = -8;
    mesh.position.x = (rail - 1) * RAIL_GAP;
    this.root.add(mesh);
    return { mesh, material };
  }

  // ---- L'île cachée pendant une image ----

  /** Juste avant de dessiner : tout est caché, sauf le ciel, les lumières et `kept` */
  veil(scene: Scene, farScene: Scene, kept: readonly (Object3D | null)[]) {
    // (pas encore prêt, sur le calque de la compilation : l'île reste)
    const ready = this.root.layers.mask === 1;
    this.farSea.visible = ready;
    if (!ready) {
      return;
    }
    for (const from of [scene, farScene]) {
      for (const child of from.children) {
        if (
          child.visible &&
          child !== this.root &&
          child !== this.farSea &&
          !(child as unknown as { isLight?: boolean }).isLight &&
          !kept.includes(child)
        ) {
          child.visible = false;
          this.hidden.push(child);
        }
      }
    }
  }

  /** Juste après : comme avant */
  unveil() {
    for (const child of this.hidden) {
      child.visible = true;
    }
    this.hidden.length = 0;
  }

  // ---- La caméra ----

  /** Derrière le kart, un peu haute : les trois rails et le dragon bien lisibles */
  camera(camera: PerspectiveCamera, target: Vector3, now: number) {
    const t = this.foe.time(now);
    const lane = (this.foe.rider.lane(t) - 1) * RAIL_GAP;
    const rise = this.aboard;
    const shake = Math.max(0, this.flash - 0.55) * 1.6;
    const sway = Math.sin(t / 900) * 0.5;
    this.local(
      camera.position,
      lane * 0.62 + sway + Math.sin(t / 23) * shake,
      -30 - 4 * rise,
      18 + 4 * rise + Math.sin(t / 19) * shake
    );
    // (sa fin : la caméra le suit qui s'éloigne)
    const gone =
      this.foe.hp > 0 ? 0 : smooth((t - this.foe.diedAt) / DRAGON_DEATH);
    this.local(
      target,
      lane * 0.4 + this.headX * 0.3 * gone,
      70,
      9 + 6 * rise + this.headZ * 0.5 * gone
    );
    camera.up.set(0, 0, 1);
    camera.lookAt(target);
    if (camera.fov !== RIDE_FOV) {
      camera.fov = RIDE_FOV;
      camera.updateProjectionMatrix();
    }
  }

  private local(out: Vector3, x: number, y: number, z: number) {
    const { rotation, position } = this.root;
    const cos = Math.cos(rotation.z);
    const sin = Math.sin(rotation.z);
    out.set(
      position.x + x * cos - y * sin,
      position.y + x * sin + y * cos,
      position.z + z
    );
  }

  // ---- Ce qui vient d'arriver ----

  moved(events: DragonEvents) {
    const { headX: x, headY: y, headZ: z } = this;
    if (events.hurt) {
      this.burst(x, y - 14, z, events.phaseUp || events.died ? 40 : 18, 1.5);
      this.flash = events.phaseUp ? 1 : 0.8;
    }
    if (events.blocked) {
      this.burst(x, y - 12, z, 6, 0.8);
    }
    if (events.returned) {
      const pearl = this.foe.returns.at(-1);
      if (pearl) {
        this.burst(
          (pearl.rail - 1) * RAIL_GAP,
          pearl.share * DRAGON_AHEAD,
          4,
          10,
          0.9
        );
      }
    }
    if (events.landed?.kind === "bolt" || events.rock) {
      this.flash = Math.max(this.flash, 0.7);
    }
    if (events.crate) {
      this.burst((events.crate.rail - 1) * RAIL_GAP, 4, 5, 8, 0.6);
    }
  }

  private burst(x: number, y: number, z: number, count: number, force: number) {
    for (let k = 0; k < count && this.flying.length < SPARKS; k++) {
      const a = Math.random() * Math.PI * 2;
      const b = Math.random() * 1.6 - 0.5;
      const v = (18 + Math.random() * 30) * force;
      this.flying.push({
        x,
        y,
        z,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.5,
        vz: b * v,
        life: 0.5 + Math.random() * 0.5,
        size: 0.5 + Math.random() * 0.8,
      });
    }
  }

  // ---- Chaque image ----

  render(now: number, dt: number) {
    const { foe } = this;
    const t = now === 0 ? 0 : foe.time(now);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.aboard +=
      ((foe.aboard ? 1 : 0) - this.aboard) * (1 - Math.exp(-dt * 2));
    this.scenery(t);
    this.track(t);
    this.dragon(t, dt);
    this.blows(t);
    this.objects(t, dt);
  }

  /** Les piliers, les nuages, les lanternes, qui défilent */
  private scenery(t: number) {
    const run = t * RAIL_SPEED;
    const { o } = this;
    o.rotation.set(0, 0, 0);
    for (const [kind, flock] of this.pillars.entries()) {
      flock.begin();
      for (let k = 0; k < flock.count; k++) {
        const n = k * 2 + kind;
        const side = n % 2 ? 1 : -1;
        const y = wrap((n * PILLAR_SPAN) / PILLARS - run, PILLAR_SPAN) - 90;
        const away = 62 + ((n * 47) % 150);
        const tall = 0.62 + ((n * 31) % 40) / 90;
        o.position.set(side * away, y, SEA - 34);
        o.rotation.z = n * 1.7;
        // (ils sortent de la brume au loin, jamais d'un coup)
        const grow = smooth((PILLAR_SPAN - 90 - y) / 130);
        o.scale.set(0.9, 0.9, tall * grow + 0.001);
        o.updateMatrix();
        flock.add(o.matrix);
      }
      flock.end();
    }
    this.puffs.begin();
    for (let k = 0; k < PUFFS; k++) {
      const own = (k * 0.618_034) % 1;
      const y = wrap(own * PUFF_SPAN * 7 - run, PUFF_SPAN) - 160;
      const x = (((k * 0.381_966) % 1) - 0.5) * 900;
      const near = smooth(Math.min(1, (PUFF_SPAN - 160 - y) / 200));
      o.position.set(x, y, SEA - 3 + 3 * Math.sin(t / 1900 + k));
      o.rotation.z = k * 2.1;
      const size = (0.8 + own) * near + 0.001;
      o.scale.set(size, size, size * 0.8);
      o.updateMatrix();
      this.puffs.add(o.matrix);
    }
    this.puffs.end();
    this.paper.begin();
    this.frames.begin();
    const half = LANTERNS / 2;
    for (let k = 0; k < LANTERNS; k++) {
      const side = k % 2 ? 1 : -1;
      const y =
        wrap(
          Math.floor(k / 2) * LANTERN_STEP + (side * LANTERN_STEP) / 4 - run,
          half * LANTERN_STEP
        ) - 24;
      const sway = Math.sin(t / 700 + k) * 0.12;
      o.position.set(
        side * (RAIL_GAP * 1.5 + 9 + 8 * this.aboard),
        y,
        9 + Math.sin(t / 1100 + k * 1.3) * 1.2
      );
      o.rotation.set(0, sway, 0);
      o.scale.setScalar(
        0.95 * smooth((half * LANTERN_STEP - 24 - y) / 40) + 0.001
      );
      o.updateMatrix();
      this.paper.add(o.matrix);
      this.frames.add(o.matrix);
    }
    this.paper.end();
    this.frames.end();
  }

  /** Les tronçons des trois rails ; brisés là où un trou passera */
  private track(t: number) {
    const run = wrap(t * RAIL_SPEED, RAIL_LONG);
    const { o, aboard } = this;
    o.rotation.set(0, 0, 0);
    this.rails.begin();
    this.backRails.begin();
    for (let rail = 0; rail < 3; rail++) {
      for (let k = 0; k < RAIL_COUNT; k++) {
        const y = RAIL_BACK + k * RAIL_LONG - run;
        const whole = this.wholeAt(rail, t + y / RAIL_SPEED, t);
        const x = (rail - 1) * RAIL_GAP;
        const far = smooth((RAIL_COUNT * RAIL_LONG + RAIL_BACK - y) / 60);
        const size = whole * far * (1 - aboard) + 0.001;
        o.position.set(x, y, -(1 - whole) * 16);
        o.scale.set(size, Math.max(size, 0.001), size);
        o.updateMatrix();
        this.rails.add(o.matrix);
        o.position.set(x, y, 0);
        const back = aboard * smooth((DRAGON_AHEAD + 30 - y) / 20) + 0.001;
        o.scale.set(back, back, back);
        o.updateMatrix();
        this.backRails.add(o.matrix);
      }
    }
    this.rails.end();
    this.backRails.end();
  }

  /** Un tronçon qui passera sous le kart à `at` : entier (1), brisé (0) */
  private wholeAt(rail: number, at: number, t: number): number {
    const half = RAIL_LONG / 2 / RAIL_SPEED;
    for (const hole of this.foe.hazards) {
      if (
        (hole.kind === "hole" || hole.kind === "gap") &&
        hole.rails.includes(rail) &&
        at > hole.from - half * 0.8 &&
        at < hole.to + half * 0.8
      ) {
        return 1 - smooth((t - hole.warnAt) / BREAK_TIME);
      }
    }
    return 1;
  }

  private dragon(t: number, dt: number) {
    const { foe, head } = this;
    const { hp } = foe;
    const ease = 1 - Math.exp(-dt * 4.2);
    const next = foe.nextOpening(t);
    const open = foe.opening(t);
    const near = next !== null && t > next.from - WINDOW_LEAD;
    const dead = t - foe.diedAt;
    const gone = hp <= 0 ? smooth(dead / DRAGON_DEATH) : 0;
    const rest = t - foe.phaseAt < PHASE_REST;
    const { aboard } = this;
    // Où est sa tête : devant le rail où il s'ouvre, sinon elle va et vient
    const lane = near ? next.rail - 1 : Math.sin(t / 1300) * 1.35;
    // (sur son dos : plus on le blesse, plus on approche de sa tête)
    const last = foe.maxHp * (foe.notches.at(-1) ?? 0.25);
    const climb = 1 - Math.min(1, Math.max(0, (hp - 1) / (last - 1)));
    const wantX = lane * RAIL_GAP * (1 - aboard * 0.75) + gone * 90;
    const wantY =
      DRAGON_AHEAD + (rest ? 26 : 0) + aboard * (86 - 58 * climb) + gone * 420;
    const wantZ =
      30 + (near ? 0 : 4) + Math.sin(t / 620) * 2.6 + aboard * 34 + gone * 230;
    this.headX += (wantX - this.headX) * ease;
    this.headY += (wantY - this.headY) * ease;
    this.headZ += (wantZ - this.headZ) * ease;
    const size = HEAD + (HEAD_BIG - HEAD) * aboard;
    const hurt = Math.max(0, 1 - (t - foe.hurtAt) / 420);
    head.position.set(this.headX, this.headY, this.headZ + hurt * 4);
    head.scale.setScalar(size);
    // (il regarde le kart ; en partant il se détourne)
    const lanePlayer = (foe.rider.lane(t) - 1) * RAIL_GAP;
    head.rotation.set(
      -0.05 + aboard * 0.22 - hurt * 0.5 + Math.sin(t / 540) * 0.04,
      Math.sin(t / 830) * 0.08 + hurt * 0.25 * Math.sin(t / 40),
      Math.atan2(lanePlayer - this.headX, this.headY) + gone * 2.8
    );
    // Sa gueule : ouverte quand il souffle, crache, rugit
    const spits = foe.hazards.some(
      (one) => one.kind === "pearl" && Math.abs(t - one.warnAt) < 260
    );
    const calls = foe.hazards.some(
      (one) => one.kind === "bolt" && t > one.warnAt && t < one.from
    );
    let gape = 0.14;
    if (rest || spits || hurt > 0) {
      gape = 0.75;
    } else if (open && !foe.aboard) {
      gape = 0.6;
    } else if (calls) {
      gape = 0.4;
    }
    this.open += (gape - this.open) * (1 - Math.exp(-dt * 11));
    this.jaw.rotation.x = this.open;
    this.mane.scale.set(
      1 + Math.sin(t / 210) * 0.03,
      1 + Math.sin(t / 160) * 0.06,
      1 + Math.cos(t / 190) * 0.03
    );
    for (const [k, whisker] of this.whiskers.entries()) {
      const side = k ? -1 : 1;
      whisker.rotation.set(
        Math.sin(t / 410 + k) * 0.16,
        Math.sin(t / 530) * 0.12 * side,
        Math.sin(t / 470 + k * 2) * 0.2 * side
      );
    }
    this.body(t, size, gone);
    this.weakPoint(t, open !== null, near, next?.rail ?? 1, dt);
  }

  /** Son corps : la courbe qu'il suit derrière sa tête, ses anneaux, ses pattes */
  private body(t: number, size: number, gone: number) {
    const { path, aboard, legs } = this;
    const step = BODY * RING_STEP * (1 + 0.35 * aboard);
    let y = this.headY + size * 0.55;
    // (sur son dos : son cou monte de son échine à sa tête)
    const neck = aboard > 0.5;
    for (let k = 0; k < RINGS + 2; k++) {
      const s = k / RINGS;
      const swing = Math.min(1, k / 5);
      const wave = t / 480 - k * 0.42;
      if (neck) {
        const down = smooth(k / 11);
        path[k * 3] = this.headX * (1 - down) + Math.sin(wave) * 2.5 * swing;
        path[k * 3 + 1] = y;
        path[k * 3 + 2] = this.headZ * (1 - down) - 9 * down;
        y += step * (k < 11 ? 0.2 : 0.9);
        continue;
      }
      path[k * 3] =
        this.headX * Math.exp(-k / 9) +
        Math.sin(wave * 0.8) * (8 + 62 * s) * swing;
      path[k * 3 + 1] = y;
      path[k * 3 + 2] =
        this.headZ * (1 - s * 0.7) +
        Math.sin(wave) * (5 + 16 * s) * swing +
        s * 62 +
        gone * 30 * s;
      y += step * 0.86;
    }
    this.rings.begin();
    for (let k = 0; k < RINGS; k++) {
      const s = k / RINGS;
      const thick =
        BODY *
        (k < 4 ? 0.72 + 0.07 * k : 1) *
        (1 - 0.72 * Math.max(0, s - 0.35) * 1.4) *
        (1 + 0.55 * aboard);
      this.frame(k * 3, thick, BODY * (1 + 0.35 * aboard));
      this.rings.add(this.m);
      const pair = k === 6 ? 0 : 2;
      if (k === 6 || k === 19) {
        for (const side of [0, 1]) {
          const leg = legs[pair + side];
          leg.visible = !neck;
          const out = side ? -1 : 1;
          this.spot.set(out * 0.72, 0, -0.35).applyMatrix4(this.m);
          leg.position.copy(this.spot);
          leg.scale.set(thick * out, thick, thick);
          leg.rotation.set(
            Math.sin(t / 380 + pair + side * 1.4) * 0.35 - 0.3,
            0,
            0
          );
        }
      }
    }
    // (le bout de sa queue ; caché quand on est dessus)
    this.tails.begin();
    this.frame((RINGS - 1) * 3, neck ? 0.001 : 3.4, 4.4);
    this.tails.add(this.m);
    // Son dos sous les rails
    this.slabs.begin();
    const long = SLAB * 2;
    const run = wrap(t * RAIL_SPEED, long);
    for (let k = 0; k < SLABS; k++) {
      const at = -44 + k * long - run;
      const grow =
        smooth(aboard * 1.4 - 0.2) * smooth((this.headY + 6 - at) / 26);
      this.o.rotation.set(0, 0, 0);
      this.o.position.set(0, at, -1.4 - (1 - grow) * 60);
      this.o.scale.set(SLAB, SLAB, SLAB * 0.9);
      if (grow < 0.02) {
        this.o.scale.setScalar(0.001);
      }
      this.o.updateMatrix();
      this.slabs.add(this.o.matrix);
    }
    this.slabs.end();
  }

  /** Le repère d'un anneau au point `i` du chemin, dans `m` */
  private frame(i: number, thick: number, long: number) {
    const { path, ahead, right, up, m } = this;
    ahead
      .set(
        path[i + 3] - path[i],
        path[i + 4] - path[i + 1],
        path[i + 5] - path[i + 2]
      )
      .normalize();
    right.set(ahead.y, -ahead.x, 0).normalize();
    up.crossVectors(right, ahead);
    m.makeBasis(
      right.multiplyScalar(thick),
      ahead.multiplyScalar(long),
      up.multiplyScalar(thick)
    );
    m.setPosition(path[i], path[i + 1], path[i + 2]);
  }

  /** Ce qu'il faut viser : sa perle sous sa gorge ; sur son dos une écaille, puis elle */
  private weakPoint(
    t: number,
    open: boolean,
    near: boolean,
    rail: number,
    dt: number
  ) {
    const { foe, pearl, scale, aim } = this;
    const x = (rail - 1) * RAIL_GAP;
    const pulse = 0.5 + 0.5 * Math.sin(t / 90);
    const glow = this.pearlGlow.emissive;
    glow.lerp(open ? GLOW_OPEN : GLOW_CALM, 1 - Math.exp(-dt * 8));
    const plate = foe.aboard && foe.hp > 1;
    const onBack = foe.aboard && foe.hp > 0;
    if (onBack && !plate) {
      // (la dernière : sa perle, posée devant le rail)
      pearl.visible = true;
      pearl.position.set(x, DRAGON_AHEAD * 0.8, 8 + Math.sin(t / 300));
      pearl.scale.setScalar(near ? 5.4 + pulse * 0.6 : 0.001);
    } else {
      pearl.visible = foe.hp > 0;
      this.spot
        .set(0, -0.62, -1.75 - this.open * 0.5)
        .applyEuler(this.head.rotation)
        .multiplyScalar(this.head.scale.x)
        .add(this.head.position);
      pearl.position.copy(this.spot);
      pearl.scale.setScalar(
        this.head.scale.x * (open && !foe.aboard ? 0.72 + pulse * 0.08 : 0.5)
      );
    }
    scale.visible = true;
    const lift = plate && near ? 1 : 0;
    const from = scale.scale.x;
    scale.scale.setScalar(
      Math.max(0.001, from + (lift * 1.15 - from) * (1 - Math.exp(-dt * 9)))
    );
    if (lift) {
      scale.position.set(x, DRAGON_AHEAD * 0.8, 0.5);
      scale.rotation.z = Math.sin(t / 260) * 0.12;
    }
    aim.mesh.position.x = x;
    aim.material.opacity = open ? 0.34 + pulse * 0.2 : near ? 0.14 : 0;
  }

  /** Ses coups : la foudre, la queue, les épines, les perles */
  private blows(t: number) {
    const { foe, strips, bolts, o } = this;
    for (const { material } of strips) {
      material.opacity = 0;
    }
    for (const bolt of bolts) {
      bolt.visible = false;
    }
    this.spikes.begin();
    this.rolling.begin();
    for (const { material } of this.holes) {
      material.opacity = 0;
    }
    let striking = 0;
    let holes = 0;
    for (const blow of foe.hazards) {
      if (t < blow.warnAt || t > blow.to + 500) {
        continue;
      }
      const y = ((blow.from + blow.to) / 2 - t) * RAIL_SPEED;
      for (const rail of blow.rails) {
        const x = (rail - 1) * RAIL_GAP;
        switch (blow.kind) {
          case "bolt": {
            const till = (t - blow.warnAt) / (blow.from - blow.warnAt);
            const { material } = strips[rail];
            if (t < blow.from) {
              // (de plus en plus vite, plein juste avant)
              const beat = Math.sin(till * till * 34);
              material.opacity = 0.22 + 0.3 * till + (beat > 0 ? 0.16 : 0);
              material.color.set("#ffe04a");
            } else if (t < blow.to + 90) {
              material.opacity = 0.85;
              material.color.copy(WHITE);
              for (let k = 0; k < 2 && striking < bolts.length; k++) {
                const bolt = bolts[striking++];
                bolt.visible = true;
                bolt.position.set(x, k * 48 + 2, 0);
                bolt.rotation.z = Math.floor(t / 45) * 1.9 + k;
                bolt.scale.set(1.1, 1.1, 1);
              }
            }
            break;
          }
          case "spikes": {
            for (const side of [-1, 0, 1]) {
              this.spike(x + side * 3.3, y, 5.2, t, blow);
            }
            break;
          }
          case "crest": {
            const long = (blow.to - blow.from) * RAIL_SPEED;
            for (let k = 0; k < 6; k++) {
              this.spike(x, y + (k / 5 - 0.5) * long * 0.9, 17, t, blow);
            }
            break;
          }
          case "pearl": {
            const share = AzureDragon.pearlShare(blow, t);
            if (share !== null) {
              const size = 4.4 * smooth((1 - share) * 9);
              o.position.set(
                x,
                share * DRAGON_AHEAD,
                size + Math.abs(Math.sin(share * 16)) * 2.4
              );
              o.rotation.set(-share * 30, 0, 0);
              o.scale.setScalar(size + 0.001);
              o.updateMatrix();
              this.rolling.add(o.matrix);
            }
            break;
          }
          case "gap":
          case "hole": {
            if (holes < HOLES) {
              const { mesh, material } = this.holes[holes++];
              mesh.position.set(x, y, -1.2);
              mesh.scale.y = (blow.to - blow.from) * RAIL_SPEED;
              material.color.set(blow.kind === "gap" ? "#ffa23a" : "#ff3d55");
              material.opacity = 0.55 + 0.25 * Math.sin(t / 110);
            }
            break;
          }
          case "side": {
            this.column(x, y, t, blow);
            break;
          }
          default: {
            break;
          }
        }
      }
      if (blow.kind === "low") {
        this.sweep(y, t, blow);
      }
    }
    this.rings.end();
    this.tails.end();
    this.spikes.end();
    this.rolling.end();
  }

  private spike(x: number, y: number, tall: number, t: number, blow: Hazard) {
    const { o } = this;
    const grow = smooth((t - blow.warnAt) / 260);
    o.position.set(x, y, -0.6);
    o.rotation.set(0, 0, 0);
    o.scale.set(tall * 0.75, tall * 0.8, tall * grow + 0.001);
    o.updateMatrix();
    this.spikes.add(o.matrix);
  }

  /** La queue couchée en travers des trois rails, qui file vers le kart */
  private sweep(y: number, t: number, blow: Hazard) {
    const { o } = this;
    const grow = smooth((t - blow.warnAt) / 240);
    const thick = 2.3;
    for (let k = 0; k < 11; k++) {
      const x = 30 - k * 5.6 + Math.sin(t / 120 + k * 0.6) * 0.5;
      o.position.set(
        x,
        y + Math.sin(t / 150 + k * 0.7) * 1.4,
        thick - 0.4 - (1 - grow) * 26
      );
      o.rotation.set(0, 0, Math.PI / 2);
      o.scale.set(thick, 5.6, thick);
      o.updateMatrix();
      this.rings.add(o.matrix);
    }
    o.position.x = 30 - 11 * 5.6;
    o.scale.setScalar(2.5);
    o.updateMatrix();
    this.tails.add(o.matrix);
  }

  /** La queue dressée sur un rail (un coup de côté : elle fouette d'un bord à l'autre) */
  private column(x: number, y: number, t: number, blow: Hazard) {
    const { o } = this;
    const grow = smooth((t - blow.warnAt) / 260);
    const lean = Math.sin(t / 130 + x) * 0.16;
    const thick = 3.1;
    for (let k = 0; k < 4; k++) {
      const z = k * 5 - 4 - (1 - grow) * 34;
      o.position.set(x + lean * z, y, z);
      o.rotation.set(Math.PI / 2, 0, 0);
      o.scale.set(thick, 5.2, thick);
      o.updateMatrix();
      this.rings.add(o.matrix);
    }
    const z = 17 - (1 - grow) * 34;
    o.position.set(x + lean * z, y, z);
    o.scale.setScalar(2.9);
    o.updateMatrix();
    this.tails.add(o.matrix);
  }

  /** Les caisses, les fusées, les perles renvoyées, l'onde du gong, les éclats */
  private objects(t: number, dt: number) {
    const { foe, o } = this;
    for (const kind of ["rockets", "gong"] as const) {
      const meshes = this.crates[kind];
      let used = 0;
      for (const crate of foe.crates) {
        const y = (crate.at - t) * RAIL_SPEED;
        if (
          crate.kind !== kind ||
          crate.taken ||
          y > 250 ||
          y < -20 ||
          used >= CRATES
        ) {
          continue;
        }
        const mesh = meshes[used++];
        mesh.visible = true;
        mesh.position.set(
          (crate.rail - 1) * RAIL_GAP,
          y,
          5 + Math.sin(t / 260 + crate.at) * 0.8
        );
        mesh.rotation.z = kind === "gong" ? Math.sin(t / 400) * 0.3 : t / 700;
        mesh.scale.setScalar(1.15 * smooth((250 - y) / 40) + 0.001);
      }
      for (; used < CRATES; used++) {
        meshes[used].visible = false;
      }
    }
    this.rockets.begin();
    this.wave.visible = false;
    for (const shot of foe.shots) {
      if (shot.gone) {
        continue;
      }
      if (shot.rail < 0) {
        const share = Math.min(1, (t - shot.at) / GONG_FLIGHT);
        this.wave.visible = true;
        this.wave.position.set(0, share * DRAGON_AHEAD, 6);
        this.wave.scale.setScalar(6 + 24 * share);
        continue;
      }
      const share = (t - shot.at) / ROCKET_FLIGHT;
      o.position.set(
        (shot.rail - 1) * RAIL_GAP,
        6 + share * (DRAGON_AHEAD - 12),
        4 + 5 * share
      );
      o.rotation.set(0.05, t / 60, 0);
      o.scale.setScalar(1.05);
      o.updateMatrix();
      this.rockets.add(o.matrix);
      if (this.flying.length < SPARKS - 24 && dt > 0) {
        this.trail(o.position.x, o.position.y - 4, o.position.z);
      }
    }
    this.rockets.end();
    this.sent.begin();
    for (const pearl of foe.returns) {
      const share = (t - pearl.at) / RETURN_FLIGHT;
      if (share < 0 || share > 1) {
        continue;
      }
      const from = pearl.share * DRAGON_AHEAD;
      const x = (pearl.rail - 1) * RAIL_GAP;
      o.position.set(
        x + (this.headX - x) * share,
        from + (this.headY - 14 - from) * share,
        5 + Math.sin(share * Math.PI) * 16 + this.headZ * share * 0.8
      );
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(4.2);
      o.updateMatrix();
      this.sent.add(o.matrix);
    }
    this.sent.end();
    this.fly(dt);
  }

  private trail(x: number, y: number, z: number) {
    this.flying.push({
      x,
      y,
      z,
      vx: (Math.random() - 0.5) * 8,
      vy: -30,
      vz: (Math.random() - 0.5) * 8,
      life: 0.3,
      size: 0.6,
    });
  }

  private fly(dt: number) {
    const { flying, o } = this;
    this.sparks.begin();
    let kept = 0;
    o.rotation.set(0, 0, 0);
    for (const one of flying) {
      one.life -= dt;
      if (one.life <= 0) {
        continue;
      }
      one.x += one.vx * dt;
      one.y += one.vy * dt;
      one.z += one.vz * dt;
      one.vz -= 40 * dt;
      o.position.set(one.x, one.y, one.z);
      o.scale.setScalar(one.size * Math.min(1, one.life * 3) + 0.001);
      o.updateMatrix();
      this.sparks.add(o.matrix);
      flying[kept++] = one;
    }
    flying.length = kept;
    this.sparks.end();
  }

  dispose() {
    this.unveil();
    this.root.removeFromParent();
    this.farSea.removeFromParent();
    this.root.traverse((child) => {
      if (child instanceof InstancedMesh) {
        child.dispose();
      }
    });
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of this.materials) {
      material.dispose();
    }
  }
}
