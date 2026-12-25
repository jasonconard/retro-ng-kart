import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Object3D,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { crustTexture } from "../hub-lava-rise";
import {
  GEYSERS,
  LAKE,
  LEDGE_LONG,
  MOUNDS,
  MOUND_HEIGHT,
  MOUND_TOP,
  PADS,
  TITAN_DOME,
  craterZ,
  ledgeSpot,
  ledgeWay,
  spotAt,
} from "./titan-crater";
import {
  BROW,
  CALM,
  CRACKS,
  CRACK_HALF,
  CRACK_LONG,
  DEATH_TIME,
  EMBER_RADIUS,
  EMBER_WARN,
  FIST,
  LIFT_TIME,
  POOL_RADIUS,
  REGROW_TIME,
  SLAM_RADIUS,
  SMASH_RADIUS,
  Smash,
  TITAN_AT,
  TitanEvents,
  TitanFist,
  TitanLave,
} from "./titan-lave";
import { ramps } from "./wukong-view";
import { frameStep } from "./frame-step";

/**
 * Le Titan de lave dessiné (titan-lave.ts dit où il est et ce qu'il fait) : son modèle
 * (assets/models/boss-titan-lave.glb, et -far de loin ;
 * design/boss/blender/titan_lave_kit.py), sans squelette, articulé ici : son torse posé
 * sur la lave, sa tête, sa mâchoire, ses poings au bout de bras faits de rochers en
 * chapelet ; ses veines (les pièces « _glow ») battent, bleuissent quand un geyser les
 * refroidit. La lave de l'arène, ses fissures, ses cercles, ses braises, ses éboulis.
 *
 * Tout est fait au début du combat (compilé avec la course) : ensuite on ne fait que
 * montrer et cacher.
 */

const FAR_DISTANCE = 430;
/** Un bras : ses rochers */
const LINKS = 8;
const EMBERS = 26;
const SMASHES = 8;
const GOBS = 90;
const STEAMS = 64;
const BLOCKS = 28;
const CRACK_STEPS = 9;
/** Ce qui est à plat au sol : dessiné avant le kart, jamais par-dessus */
const FLAT_ORDER = 10;
const DANGER = "#ff4f5e";
const FROZEN = "#63d8ff";
const FIRE = "#ff7a1c";
/** Les tertres où grimper, comme les flèches de la fuite */
const REFUGE = "#ffe07a";
/** Le signal de la marée s'étend du bord du lac à celui du fond (px, depuis le lac) */
const WAVE_FAR = 560;
/** Il sort de son lac au début (ms), de si profond (px) */
const RISE_TIME = 1500;
const DEEP = 120;
/** Son front, au-dessus de sa base (px du modèle) */
const BROW_UP = 113;
const SHOULDER = { x: 62, y: 6, z: 86 };
/** La surface de lave : ses plaques (px), sa dérive (px par s) */
const LAVA_TILE = 72;
const DRIFT = 5;

const loader = new GLTFLoader();
let LOADING: Promise<TitanModels | null> | null = null;
let FAR: Promise<Object3D | null> | null = null;

export interface TitanModels {
  near: GLTF;
  far: GLTF;
}

interface Zone {
  group: Group;
  fill: MeshBasicMaterial;
  edge: MeshBasicMaterial;
  ring: Mesh;
}

interface Hand {
  group: Group;
  near: Object3D;
  far: Object3D;
  crust: MeshToonMaterial;
  glow: MeshBasicMaterial;
  zone: Zone;
  shade: Mesh;
  /** Ses fissures : leurs points, leurs deux couches */
  cracks: BufferAttribute;
  line: Mesh;
  fire: Mesh;
  starred: number;
  /** Où il est dessiné (depuis le milieu ; z au-dessus du fond) */
  at: Vector3;
  from: Vector3;
}

interface Bit {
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

export class TitanLaveView {
  readonly root = new Group();
  private readonly body = new Group();
  private readonly near: Object3D;
  private readonly far: Object3D;
  private readonly heads: Object3D[] = [];
  private readonly jaws: Object3D[] = [];
  private readonly brows: Object3D[] = [];
  private readonly hands: Hand[] = [];
  private readonly links: InstancedMesh;
  private readonly linkGlow: InstancedMesh;
  private readonly crust: MeshToonMaterial;
  private readonly stone: MeshToonMaterial;
  private readonly glow: MeshBasicMaterial;
  private readonly lava: MeshBasicMaterial;
  /** Sa couleur au repos (celle de la lave de l'île), que son éclat multiplie */
  private readonly baseLava: Color;
  private readonly lavaTexture: DataTexture;
  private readonly sheet: Mesh;
  private readonly rings: Mesh[] = [];
  private readonly pads: InstancedMesh;
  private readonly padGlow: InstancedMesh;
  private readonly embers: Zone[] = [];
  private readonly pools: Mesh[] = [];
  private readonly bombs: InstancedMesh;
  private readonly bombGlow: InstancedMesh;
  private readonly smashes: Zone[] = [];
  private readonly holes: Mesh[] = [];
  private readonly rubble: InstancedMesh[] = [];
  private readonly heaps: {
    kind: number;
    x: number;
    y: number;
    z: number;
    size: number;
    turn: number;
    door: boolean;
  }[] = [];
  private readonly blocks: InstancedMesh;
  private readonly gobs: InstancedMesh;
  private readonly steam: InstancedMesh;
  private readonly flying: Bit[] = [];
  private readonly puffs: Bit[] = [];
  private readonly falling: Bit[] = [];
  private readonly arrows: Mesh[] = [];
  /** La marée s'annonce : sa vague de lumière, un anneau au-dessus de chaque tertre */
  private readonly wave: Mesh;
  private readonly refuges: Mesh[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: (MeshBasicMaterial | MeshToonMaterial)[] = [];
  private readonly disc: BufferGeometry;
  private readonly edge: BufferGeometry;
  private readonly matrix = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly up = new Vector3(0, 0, 1);
  private readonly shoulder = new Vector3();
  private readonly tint = new Color();
  private last = -1;
  private readonly born: number;
  private facing = 0;
  private roar = 0;
  private flinch = 0;
  private cleared = 0;
  private rubbleShown = "";
  private prey = { x: 0, y: 200 };
  private handDown = 0;

  static load(): Promise<TitanModels | null> {
    LOADING ??= Promise.all([
      loader.loadAsync("assets/models/boss-titan-lave.glb"),
      loader.loadAsync("assets/models/boss-titan-lave-far.glb"),
    ])
      .then(([near, far]) => ({ near, far }))
      .catch((error: unknown) => {
        console.error(error);
        LOADING = null;
        return null;
      });
    return LOADING;
  }

  /** Lui, de loin, qui attend dans son lac (hub.service.ts, boss-markers.ts) */
  static loadFar(): Promise<Object3D | null> {
    FAR ??= loader
      .loadAsync("assets/models/boss-titan-lave-far.glb")
      .then((file) => titanAsleep(file.scene))
      .catch((error: unknown) => {
        console.error(error);
        FAR = null;
        return null;
      });
    return FAR;
  }

  constructor(
    scene: Scene,
    private readonly foe: TitanLave,
    models: TitanModels,
    private readonly heightAt: (x: number, y: number) => number,
    /** La couleur de la lave de l'île (linéaire) */
    lava: Color
  ) {
    const { x, y } = foe.arena;
    // (tout est compté depuis le milieu de l'arène, z au-dessus de son fond)
    this.root.position.set(x, -y, foe.floor ?? heightAt(x, y));
    this.born = foe.since;
    this.stone = this.toon();
    this.crust = this.toon();
    this.glow = this.basic("#ffffff", 1, true);
    this.disc = this.keep(new CircleGeometry(1, 32));
    this.edge = this.keep(new RingGeometry(0.88, 1, 40));

    // ---- La lave ----
    this.lavaTexture = crustTexture();
    const wide = TITAN_DOME - 4;
    this.lavaTexture.repeat.set((2 * wide) / LAVA_TILE, (2 * wide) / LAVA_TILE);
    this.baseLava = lava.clone();
    this.lava = new MeshBasicMaterial({
      color: lava.clone(),
      map: this.lavaTexture,
    });
    this.materials.push(this.lava);
    this.sheet = new Mesh(this.keep(new CircleGeometry(wide, 72)), this.lava);
    this.root.add(this.sheet);

    // ---- Lui ----
    this.near = this.dressed(models.near, "Titan_torso", this.crust, this.glow);
    this.far = this.dressed(models.far, "Titan_torso", this.crust, this.glow);
    this.body.add(this.near, this.far);
    this.root.add(this.body);
    for (const model of [this.near, this.far]) {
      const part = (name: string) => model.getObjectByName(name)!;
      this.heads.push(part("Titan_head"));
      this.jaws.push(part("Titan_jaw"));
      this.brows.push(part("Titan_brow"));
    }
    for (const fist of foe.fists) {
      this.hands.push(this.hand(models, fist));
    }
    this.links = this.instances(
      this.model(models.far, "Titan_rock"),
      LINKS * 2,
      this.crust
    );
    this.linkGlow = this.instances(
      this.model(models.far, "Titan_rock_glow"),
      LINKS * 2,
      this.glow
    );

    // ---- Le fond : ses geysers, ses dalles, ses éboulis ----
    const vents = this.instances(
      this.model(models.near, "Geyser"),
      GEYSERS.length,
      this.stone
    );
    for (const [k, spot] of GEYSERS.entries()) {
      this.spot.set(spot.x, -spot.y, 0);
      this.place(vents, k, 1, 1, k * 2.1);
      const ring = this.flat(this.edge, FROZEN, 0.6, 3);
      ring.position.set(spot.x, -spot.y, 0.9);
      this.rings.push(ring);
    }
    this.pads = this.instances(
      this.model(models.near, "Dalle"),
      PADS.length,
      this.stone
    );
    this.padGlow = this.instances(
      this.model(models.near, "Dalle_glow"),
      PADS.length,
      this.glow
    );
    this.pile(models);

    // ---- Ce qui tombe ----
    for (let k = 0; k < EMBERS; k++) {
      this.embers.push(this.zone());
      const pool = this.flat(this.disc, FIRE, 0.9, 3);
      pool.visible = false;
      this.pools.push(pool);
    }
    this.bombs = this.instances(
      this.model(models.near, "Bombe"),
      EMBERS,
      this.stone
    );
    this.bombGlow = this.instances(
      this.model(models.near, "Bombe_glow"),
      EMBERS,
      this.glow
    );
    for (let k = 0; k < SMASHES; k++) {
      this.smashes.push(this.zone());
      const hole = this.flat(this.disc, "#c93a0c", 0.92, 3);
      hole.visible = false;
      this.holes.push(hole);
    }
    this.blocks = this.instances(
      this.model(models.near, "Bloc"),
      BLOCKS,
      this.stone
    );
    const ball = this.keep(new SphereGeometry(1, 7, 5));
    this.gobs = this.instances(ball, GOBS, this.basic("#ff8a24", 1));
    const cloud = new MeshToonMaterial({
      color: "#eef6f8",
      emissive: "#5d7480",
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.materials.push(cloud);
    this.steam = this.instances(ball, STEAMS, cloud);

    // ---- Par où fuir : trois chevrons au pied de la corniche ----
    const chevron = this.keep(new BufferGeometry());
    chevron.setAttribute(
      "position",
      new BufferAttribute(
        new Float32Array([
          -16, -8, 0, 0, 6, 0, 0, 14, 0, -16, 0, 0, 16, -8, 0, 16, 0, 0,
        ]),
        3
      )
    );
    chevron.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2]);
    for (let k = 0; k < 4; k++) {
      const arrow = this.flat(chevron, REFUGE, 0.95, 6);
      const s = 70 + k * 46;
      const at = ledgeSpot(s, 0);
      arrow.position.set(at.x, -at.y, at.z + 1.4);
      arrow.rotation.z = Math.PI + (ledgeWay(s) * Math.PI) / 180;
      this.arrows.push(arrow);
    }
    // ---- La marée s'annonce ----
    const front = this.keep(new RingGeometry(0.965, 1, 72));
    this.wave = this.flat(front, FIRE, 0, 3);
    for (const mound of MOUNDS) {
      const ring = this.flat(this.edge, REFUGE, 0.9, 6);
      ring.position.set(mound.x, -mound.y, MOUND_HEIGHT);
      this.refuges.push(ring);
    }
    scene.add(this.root);
    this.render(foe.since, null);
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
    });
    this.materials.push(material);
    return material;
  }

  private basic(
    color: string,
    opacity: number,
    vertexColors = false
  ): MeshBasicMaterial {
    const material = new MeshBasicMaterial({
      color,
      vertexColors,
      transparent: opacity < 1,
      opacity,
      depthWrite: opacity >= 1,
      side: vertexColors ? DoubleSide : undefined,
    });
    this.materials.push(material);
    return material;
  }

  private model(gltf: GLTF, name: string): BufferGeometry {
    const mesh = gltf.scene.getObjectByName(name) as Mesh | undefined;
    const geometry = mesh?.geometry.clone() ?? new BufferGeometry();
    geometry.rotateX(Math.PI / 2);
    return this.keep(geometry);
  }

  private dressed(
    gltf: GLTF,
    name: string,
    crust: MeshToonMaterial,
    glow: MeshBasicMaterial
  ): Object3D {
    const model = new Group();
    const own = gltf.scene.getObjectByName(name)?.clone(true);
    if (own) {
      own.position.set(0, 0, 0);
      model.add(own);
    }
    model.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) {
        mesh.material = mesh.name.endsWith("_glow") ? glow : crust;
        mesh.frustumCulled = false;
      }
    });
    model.rotation.x = Math.PI / 2;
    return model;
  }

  private instances(
    geometry: BufferGeometry,
    count: number,
    material: MeshToonMaterial | MeshBasicMaterial
  ): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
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
    mesh.renderOrder = order - FLAT_ORDER;
    parent.add(mesh);
    return mesh;
  }

  private zone(): Zone {
    const group = new Group();
    const fill = this.flat(this.disc, DANGER, 0.3, 4, group);
    const edge = this.flat(this.edge, DANGER, 0.95, 5, group);
    const ring = this.flat(this.edge, "#ffffff", 0.8, 5, group);
    group.visible = false;
    this.root.add(group);
    return {
      group,
      fill: fill.material as MeshBasicMaterial,
      edge: edge.material as MeshBasicMaterial,
      ring,
    };
  }

  private hand(models: TitanModels, fist: TitanFist): Hand {
    const crust = this.toon();
    const glow = this.basic("#ffffff", 1, true);
    const group = new Group();
    const near = this.dressed(models.near, "Titan_fist", crust, glow);
    const far = this.dressed(models.far, "Titan_fist", crust, glow);
    group.add(near, far);
    this.root.add(group);
    // Ses fissures : cinq branches, leurs anneaux de points dans l'ordre de la course
    const geometry = this.keep(new BufferGeometry());
    const cracks = new BufferAttribute(
      new Float32Array(CRACKS * CRACK_STEPS * 2 * 3),
      3
    );
    geometry.setAttribute("position", cracks);
    const index: number[] = [];
    for (let s = 0; s + 1 < CRACK_STEPS; s++) {
      for (let k = 0; k < CRACKS; k++) {
        const a = (k * CRACK_STEPS + s) * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    geometry.setIndex(index);
    const line = this.flat(geometry, DANGER, 0.42, 4);
    const burning = this.keep(geometry.clone());
    burning.setAttribute("position", cracks);
    const fire = this.flat(burning, "#ffb52e", 0.95, 5);
    line.visible = fire.visible = false;
    line.frustumCulled = fire.frustumCulled = false;
    const shade = this.flat(this.disc, "#0b0710", 0.42, 2);
    shade.visible = false;
    return {
      group,
      near,
      far,
      crust,
      glow,
      zone: this.zone(),
      shade,
      cracks,
      line,
      fire,
      starred: -1,
      at: new Vector3(fist.x, fist.y, -DEEP),
      from: new Vector3(fist.x, fist.y, 0),
    };
  }

  /** Les éboulis : devant la corniche (ils sautent), dans la brèche (ils s'entassent) */
  private pile(models: TitanModels) {
    const spread = (k: number, n: number) => ((k * 0.618 + n * 0.37) % 1) - 0.5;
    for (let k = 0; k < 17; k++) {
      const at = spotAt(-18 + k * 4.05, 347 + spread(k, 1) * 12);
      this.heaps.push({
        kind: k % 3,
        x: at.x,
        y: at.y,
        z: -2,
        size: 1.05 + spread(k, 2) * 0.35,
        turn: k * 2.4,
        door: k > 5,
      });
    }
    // (celui de la fuite : un mur de blocs, plus haut que la lave ne montera)
    for (let k = 0; k < 30; k++) {
      const row = Math.floor(k / 5);
      this.heaps.push({
        kind: (k * 2) % 3,
        x: ((k % 5) - 2) * 26 + spread(k, 3) * 16,
        y: 372 + spread(k, 4) * 34,
        z: row * 18 - 4,
        size: 1.55 + spread(k, 5) * 0.5,
        turn: k * 1.9,
        door: false,
      });
    }
    for (let kind = 0; kind < 3; kind++) {
      this.rubble.push(
        this.instances(
          this.model(models.near, `Eboulis_${kind}`),
          this.heaps.filter((one) => one.kind === kind).length,
          this.stone
        )
      );
    }
  }

  // ---- Ce qui vient d'arriver ----

  moved(events: TitanEvents) {
    const { foe } = this;
    const z = (at: { x: number; y: number }) =>
      Math.max(craterZ(at.x, at.y), foe.level(foe.clockNow));
    if (events.roared || events.phaseUp) {
      this.roar = 1;
    }
    if (events.tideWarned) {
      this.roar = 0.8;
    }
    if (events.slammed) {
      this.splash(events.slammed, z(events.slammed) + 4, 16, 1.1);
    }
    if (events.steamed) {
      this.puff(events.steamed, 4, 30, 1.5);
    }
    if (events.shattered) {
      this.flinch = 1;
      this.splash(events.shattered, foe.open ? BROW : 16, 34, 1.4);
      this.puff(events.shattered, foe.open ? BROW : 14, 10, 1);
    }
    if (events.ember) {
      this.splash(events.ember, 3, 8, 0.8);
    }
    if (events.smashed) {
      this.splash(events.smashed, events.smashed.z + 3, 18, 1.1);
    }
    if (events.burned) {
      this.splash(this.prey, z(this.prey) + 2, 12, 0.9);
    }
    if (events.opened) {
      for (let k = 0; k < 6; k++) {
        const at = spotAt(8 + k * 7, 347);
        this.splash(at, 12, 9, 1.3);
      }
    }
    if (events.died) {
      this.puff(foe.at, 60, 34, 2.4);
      this.splash(foe.at, 90, 40, 2);
    }
  }

  private splash(
    at: { x: number; y: number },
    z: number,
    count: number,
    wide: number
  ) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const out = (14 + Math.random() * 46) * wide;
      if (this.flying.length >= GOBS) {
        this.flying.shift();
      }
      this.flying.push({
        x: at.x + Math.cos(a) * 6,
        y: at.y + Math.sin(a) * 6,
        z,
        vx: Math.cos(a) * out,
        vy: Math.sin(a) * out,
        vz: (26 + Math.random() * 56) * wide,
        size: (1.1 + Math.random() * 2.1) * Math.sqrt(wide),
        life: 1,
        fall: 92,
      });
    }
  }

  private puff(
    at: { x: number; y: number },
    z: number,
    count: number,
    wide: number
  ) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const out = (4 + Math.random() * 15) * wide;
      if (this.puffs.length >= STEAMS) {
        this.puffs.shift();
      }
      this.puffs.push({
        x: at.x + Math.cos(a) * 7,
        y: at.y + Math.sin(a) * 7,
        z: z + Math.random() * 8,
        vx: Math.cos(a) * out,
        vy: Math.sin(a) * out,
        vz: (18 + Math.random() * 42) * Math.sqrt(wide),
        size: (3.4 + Math.random() * 5) * Math.sqrt(wide),
        life: 1,
        fall: 0,
      });
    }
  }

  // ---- Une image ----

  /** `kart` : le kart, sur la carte */
  render(
    now: number,
    camera: Vector3 | null,
    kart?: { x: number; y: number } | null
  ) {
    const dt = frameStep(now, this.last);
    this.last = now;
    const { foe } = this;
    if (kart) {
      this.prey.x = kart.x - foe.arena.x;
      this.prey.y = kart.y - foe.arena.y;
    }
    this.roar = Math.max(0, this.roar - dt * 0.55);
    this.flinch = Math.max(0, this.flinch - dt * 1.5);
    const level = foe.level(now);
    const pulse = 0.5 + 0.5 * Math.sin(now / 420);
    const heat = foe.flooding(now);
    this.sheet.position.z = level;
    // (elle brille en montant : la marée s'annonce sur tout le lac)
    const warned =
      foe.state === "tide" ? 0.35 + 0.3 * Math.sin(now / 95) : 0.12 * pulse;
    this.lava.color.setScalar(1 + warned);
    this.lava.color.multiply(this.baseLava);
    const drift = ((now / 1000) * DRIFT) / LAVA_TILE;
    this.lavaTexture.offset.set(drift, drift * 0.6);
    this.glow.color.setScalar(
      0.86 + 0.24 * pulse + 0.4 * Math.max(this.roar, heat * 0.4)
    );
    this.renderBody(now, dt, level, camera);
    for (const [k, hand] of this.hands.entries()) {
      this.renderHand(hand, foe.fists[k], k, now, dt, camera);
    }
    this.renderArms();
    this.renderGround(now, dt);
    this.renderEmbers(now);
    this.renderFlight(now, dt);
    this.renderBits(dt);
  }

  /** Combien il est sorti de la lave (0 : dessous) */
  private emerged(now: number): number {
    return smooth(share((now - this.born) / RISE_TIME));
  }

  private renderBody(
    now: number,
    dt: number,
    level: number,
    camera: Vector3 | null
  ) {
    const { foe, body } = this;
    const dead = foe.state === "dead";
    const down = dead ? smooth(share((now - foe.since) / DEATH_TIME)) : 0;
    const out = this.emerged(now);
    // (au bout, il se baisse : son front à la hauteur du saut)
    const want = foe.barring || foe.state === "leap" ? 1 : 0;
    this.crouch += (want - this.crouch) * Math.min(1, dt * 3);
    const standing = level + 2 + 2.4 * Math.sin(now / 640);
    const base =
      standing +
      (BROW - BROW_UP - standing) * this.crouch -
      DEEP * (1 - out) -
      150 * down;
    body.position.set(foe.at.x, -foe.at.y, base);
    body.visible = down < 0.98;
    // (tourné vers le kart : lourd, jamais d'un coup)
    const dx = this.prey.x - foe.at.x;
    const dy = this.prey.y - foe.at.y;
    if (!dead) {
      const off = wrap(Math.atan2(dx, dy) - this.facing);
      this.facing = wrap(
        this.facing + Math.max(-1.6 * dt, Math.min(1.6 * dt, off * dt * 2.6))
      );
    }
    body.rotation.z = this.facing;
    body.rotation.x = 0.1 * this.flinch - 0.05 * this.roar + 0.5 * down;
    body.rotation.y =
      0.02 * Math.sin(now / 900) + (dead ? 0.03 * Math.sin(now / 40) : 0);
    const breath = 1 + 0.012 * Math.sin(now / 640);
    body.scale.set(breath, breath, 2 - breath);
    const ox = this.root.position.x + foe.at.x;
    const oy = this.root.position.y - foe.at.y;
    const far = camera
      ? Math.hypot(camera.x - ox, camera.y - oy) > FAR_DISTANCE
      : false;
    this.near.visible = !far;
    this.far.visible = far;
    const open = Math.max(this.roar, this.flinch * 0.6);
    for (const k of [0, 1]) {
      const head = this.heads[k];
      head.rotation.x =
        -0.3 * this.roar + 0.26 * this.flinch + 0.03 * Math.sin(now / 700);
      head.rotation.z = 0.03 * Math.sin(now / 1100) + 0.2 * this.flinch;
      this.jaws[k].rotation.x = 0.62 * open + 0.04 * Math.sin(now / 640);
      this.brows[k].visible = this.crouch > 0.3 || dead;
    }
  }

  private crouch = 0;

  /** Un poing : posé près de lui, levé, abattu, figé, brisé, qui repousse */
  private renderHand(
    hand: Hand,
    fist: TitanFist,
    k: number,
    now: number,
    dt: number,
    camera: Vector3 | null
  ) {
    const { foe } = this;
    const age = now - fist.since;
    const t = share(age / Math.max(1, fist.until - fist.since));
    const level = foe.level(now);
    const side = fist.side;
    // Au repos : devant lui, sur le bord du lac (il se déplace avec lui)
    const a = this.facing + side * 1.02;
    const restX = foe.at.x + Math.sin(a) * 104;
    const restY = foe.at.y + Math.cos(a) * 104;
    const rest = this.spot.set(
      restX,
      restY,
      Math.max(level - 4, craterZ(restX, restY) - 2) +
        2 * Math.sin(now / 700 + k * 2)
    );
    let scale = 1;
    let shake = 0;
    const smash = this.smashFor(k, now);
    if (smash) {
      const left = smash.at - now;
      const up = left > 240 ? 1 : share(left / 240) ** 2;
      const near = share((now - smash.since) / 420);
      hand.at.lerpVectors(
        rest,
        this.shoulder.set(smash.x, smash.y, smash.z + 92 * up),
        smooth(near)
      );
      this.handDown = left > 0 ? now : this.handDown;
      hand.from.copy(hand.at);
    } else {
      switch (fist.state) {
        case "raised": {
          // (il se lève d'abord, puis suit au-dessus du kart)
          const lift = smooth(share(age / 520));
          hand.at.set(
            rest.x + (fist.x - rest.x) * lift,
            rest.y + (fist.y - rest.y) * lift,
            rest.z + (96 - rest.z) * lift + 4 * Math.sin(now / 130)
          );
          break;
        }
        case "locked": {
          hand.at.set(fist.x, fist.y, 96 + 26 * smooth(t));
          shake = 1.3 * t;
          break;
        }
        case "slam": {
          hand.at.set(fist.x, fist.y, 122 * (1 - t * t));
          break;
        }
        case "stuck": {
          hand.at.set(fist.x, fist.y, craterZ(fist.x, fist.y) - 2);
          shake = t > 0.7 ? 0.8 : 0;
          break;
        }
        case "brittle": {
          hand.at.set(fist.x, fist.y, craterZ(fist.x, fist.y));
          // (il va repartir : il tremble de plus en plus)
          shake = t > 0.72 ? 1.5 * (t - 0.72) * 3.5 : 0.15;
          break;
        }
        case "broken": {
          hand.at.copy(rest);
          scale = share(age / REGROW_TIME) ** 2;
          break;
        }
        case "lift": {
          const back = smooth(share(age / LIFT_TIME));
          hand.at.set(
            fist.x + (rest.x - fist.x) * back,
            fist.y + (rest.y - fist.y) * back,
            rest.z * back + 70 * Math.sin(back * Math.PI)
          );
          break;
        }
        case "rest": {
          // (revenu d'un coup sur la corniche : il glisse jusqu'à sa place)
          hand.at.lerp(rest, dt === 0 ? 1 : Math.min(1, dt * 5));
          break;
        }
      }
    }
    if (foe.state === "dead") {
      const down = share((now - foe.since) / DEATH_TIME);
      hand.at.z -= 90 * down;
    }
    const jitter = shake * Math.sin(now / 17);
    hand.group.position.set(
      hand.at.x + jitter,
      -hand.at.y + shake * Math.cos(now / 13),
      hand.at.z - DEEP * (1 - this.emerged(now)) * 0.4
    );
    hand.group.scale.setScalar(Math.max(0.001, scale));
    const dx = hand.at.x - foe.at.x;
    const dy = hand.at.y - foe.at.y;
    hand.group.rotation.z = Math.atan2(dx, dy);
    hand.group.rotation.x =
      fist.state === "raised" || fist.state === "locked" ? -0.35 : 0;
    const far =
      !!camera &&
      Math.hypot(
        camera.x - this.root.position.x - hand.at.x,
        camera.y - this.root.position.y + hand.at.y
      ) > FAR_DISTANCE;
    hand.near.visible = !far;
    hand.far.visible = far;
    // (refroidi : la croûte bleuit, ses veines s'éteignent ; cassant, il scintille)
    const cold = fist.state === "brittle" ? smooth(share(age / 320)) : 0;
    const blink = cold * (0.5 + 0.5 * Math.sin(now / 90));
    hand.crust.color.setRGB(
      1 + 0.5 * cold,
      1 + (1.9 + 0.5 * blink) * cold,
      1 + (2.6 + 0.8 * blink) * cold
    );
    this.tint.set(FROZEN).multiplyScalar(0.35 + 0.9 * blink);
    hand.glow.color.copy(this.glow.color).lerp(this.tint, cold);
    this.renderStrike(hand, fist, now, t);
  }

  /** Le coup en cours de ce poing sur la corniche */
  private smashFor(k: number, now: number): Smash | null {
    const { smashes } = this.foe;
    for (let i = smashes.length - 1; i >= 0; i--) {
      if (i % 2 === k && now < smashes[i].at + 420) {
        return smashes[i];
      }
    }
    return null;
  }

  /** Son cercle au sol, son ombre, ses fissures */
  private renderStrike(hand: Hand, fist: TitanFist, now: number, t: number) {
    const aimed =
      fist.state === "raised" ||
      fist.state === "locked" ||
      fist.state === "slam";
    hand.zone.group.visible = false;
    hand.shade.visible = aimed;
    if (aimed) {
      const frozen = fist.geyser >= 0;
      const fixed = fist.state !== "raised";
      this.showZone(
        hand.zone,
        fist.x,
        fist.y,
        craterZ(fist.x, fist.y),
        SLAM_RADIUS,
        fist.state === "raised" ? t * 0.55 : fixed ? 0.55 + t * 0.45 : 1,
        now,
        frozen ? FROZEN : fixed ? DANGER : "#ffb52e"
      );
      hand.shade.position.set(fist.x, -fist.y, craterZ(fist.x, fist.y) + 0.7);
      hand.shade.scale.setScalar(FIST * (fixed ? 1 : 0.7));
    }
    const shown =
      fist.geyser < 0 && (fist.state === "locked" || fist.state === "slam");
    const run = this.foe.crackRun(fist, now);
    const burning = this.foe.cracksBurn(fist, now);
    if ((shown || run > 0) && hand.starred !== fist.star) {
      hand.starred = fist.star;
      this.star(hand, fist);
    }
    hand.line.visible = shown || (run > 0 && run < 1);
    (hand.line.material as MeshBasicMaterial).opacity =
      0.34 + 0.16 * Math.sin(now / 60);
    hand.fire.visible = run > 0 && fist.state === "stuck";
    if (hand.fire.visible) {
      const steps = Math.ceil(run * (CRACK_STEPS - 1));
      hand.fire.geometry.setDrawRange(0, steps * CRACKS * 6);
      const material = hand.fire.material as MeshBasicMaterial;
      material.color.set(burning ? "#ffc14a" : "#5a2a1c");
      material.opacity = burning ? 0.98 : 0.75;
    }
  }

  /** Les cinq branches posées sur le relief, un peu tordues */
  private star(hand: Hand, fist: TitanFist) {
    for (let k = 0; k < CRACKS; k++) {
      const way = this.foe.crackWay(fist, k);
      const ux = Math.sin(way);
      const uy = Math.cos(way);
      for (let s = 0; s < CRACK_STEPS; s++) {
        const u = s / (CRACK_STEPS - 1);
        const d = 14 + (CRACK_LONG - 14) * u;
        const bent = s === 0 ? 0 : ((s * 7 + k * 3) % 5) - 2;
        const wide = CRACK_HALF * (1.15 - 0.75 * u);
        for (const [n, w] of [-wide, wide].entries()) {
          const x = fist.x + ux * d + uy * (w + bent);
          const y = fist.y + uy * d - ux * (w + bent);
          hand.cracks.setXYZ(
            (k * CRACK_STEPS + s) * 2 + n,
            x,
            -y,
            Math.max(craterZ(x, y), this.foe.level(this.last)) + 1
          );
        }
      }
    }
    hand.cracks.needsUpdate = true;
  }

  /** Ses bras : des rochers en chapelet, de l'épaule au poing, en arc */
  private renderArms() {
    const { foe, body } = this;
    const sin = Math.sin(this.facing);
    const cos = Math.cos(this.facing);
    for (const [k, hand] of this.hands.entries()) {
      const side = foe.fists[k].side;
      // (son épaule, tournée avec lui : devant, vers (sin, cos))
      const out = SHOULDER.x * side;
      const sx = foe.at.x + cos * out + sin * SHOULDER.y;
      const sy = foe.at.y - sin * out + cos * SHOULDER.y;
      const sz = body.position.z + SHOULDER.z;
      const ez = hand.group.position.z + 24 * hand.group.scale.x;
      const far = Math.hypot(hand.at.x - sx, hand.at.y - sy);
      const arch = 14 + far * 0.13;
      for (let i = 0; i < LINKS; i++) {
        const u = (i + 0.75) / (LINKS + 0.4);
        const n = k * LINKS + i;
        this.spot.set(
          sx + (hand.at.x - sx) * u,
          -(sy + (hand.at.y - sy) * u),
          sz + (ez - sz) * u + arch * 4 * u * (1 - u)
        );
        const wide = body.visible ? 1.3 - 0.45 * u : 0;
        this.place(this.links, n, wide, wide, i * 1.7 + k);
        this.place(this.linkGlow, n, wide, wide, i * 1.7 + k);
      }
    }
    this.links.instanceMatrix.needsUpdate = true;
    this.linkGlow.instanceMatrix.needsUpdate = true;
  }

  // ---- Le sol ----

  private showZone(
    zone: Zone,
    x: number,
    y: number,
    z: number,
    radius: number,
    t: number,
    now: number,
    color: string = DANGER
  ) {
    zone.group.visible = true;
    zone.group.position.set(x, -y, z + 1);
    zone.group.scale.setScalar(radius);
    zone.ring.visible = t < 1;
    zone.ring.scale.setScalar(Math.max(0.05, 1 - t));
    zone.fill.color.set(color);
    zone.edge.color.set(color);
    zone.fill.opacity =
      0.26 + 0.12 * Math.sin(now / (40 + 80 * Math.max(0, 1 - t)));
  }

  private place(
    mesh: InstancedMesh,
    k: number,
    wide: number,
    tall = wide,
    turn = 0
  ) {
    this.size.set(wide, wide, tall);
    this.turn.setFromAxisAngle(this.up, turn);
    mesh.setMatrixAt(k, this.matrix.compose(this.spot, this.turn, this.size));
  }

  private steamed = 0;

  private renderGround(now: number, dt: number) {
    const { foe } = this;
    // Les geysers prêts : un anneau qui bat, un filet de vapeur
    const awake = !foe.open && foe.state !== "break" && foe.state !== "dead";
    for (const [k, ring] of this.rings.entries()) {
      const ready = awake && foe.geyserReady(k, now);
      ring.visible = ready;
      ring.scale.setScalar(21 + 1.6 * Math.sin(now / 260 + k));
    }
    this.steamed += dt;
    if (awake && this.steamed > 0.16) {
      this.steamed = 0;
      const k = Math.floor(Math.random() * GEYSERS.length);
      if (foe.geyserReady(k, now)) {
        this.puff(GEYSERS[k], 1, 1, 0.8);
      }
    }
    // Les dalles à ressort sortent
    this.rise += ((foe.padsOut ? 1 : 0) - this.rise) * Math.min(1, dt * 3);
    this.pads.visible = this.padGlow.visible = this.rise > 0.02;
    if (this.pads.visible) {
      for (const [k, pad] of PADS.entries()) {
        const since = now - foe.pressed.at;
        const press =
          foe.pressed.pad === k && since >= 0 && since < 600
            ? Math.exp(-since / 170) * Math.cos(since / 45) * 0.6
            : 0;
        this.spot.set(pad.x, -pad.y, 8 * (this.rise - 1) - 2 * press);
        this.place(this.pads, k, 1, Math.max(0.2, 1 - press));
        this.place(this.padGlow, k, 1, Math.max(0.2, 1 - press));
      }
      this.pads.instanceMatrix.needsUpdate = true;
      this.padGlow.instanceMatrix.needsUpdate = true;
    }
    this.renderRubble(dt);
    this.renderTide(now);
    // Par où fuir
    const leave =
      foe.state === "break" || (foe.state === "chase" && foe.run < 320);
    for (const [k, arrow] of this.arrows.entries()) {
      arrow.visible = leave;
      (arrow.material as MeshBasicMaterial).opacity =
        0.25 + 0.75 * Math.max(0, Math.sin(now / 150 - k * 0.9));
    }
  }

  /** La lave va monter : une vague de lumière balaie le fond, les tertres sont montrés */
  private renderTide(now: number) {
    const { foe, wave } = this;
    const t = foe.tideWave(now);
    wave.visible = t >= 0;
    if (wave.visible) {
      const level = Math.max(0, foe.level(now)) + 1.2;
      wave.position.set(LAKE.x, -LAKE.y, level);
      wave.scale.setScalar(LAKE.r + (WAVE_FAR - LAKE.r) * t);
      (wave.material as MeshBasicMaterial).opacity = 0.75 * (1 - t * t);
    }
    const refuge = foe.tideRefuge(now);
    const beat = Math.sin(now / 170);
    for (const ring of this.refuges) {
      ring.visible = refuge;
      ring.scale.setScalar(MOUND_TOP * (0.86 + 0.05 * beat));
      ring.position.z = MOUND_HEIGHT + 5 + 1.5 * beat;
      (ring.material as MeshBasicMaterial).opacity = 0.7 + 0.25 * beat;
    }
  }

  private rise = 0;

  /** Les éboulis : ceux de la corniche volent, ceux de la brèche tombent */
  private renderRubble(dt: number) {
    const fled = this.foe.open || this.foe.state === "break";
    const target = this.foe.open ? 1 : fled ? 0.35 : 0;
    this.cleared +=
      Math.sign(target - this.cleared) *
      Math.min(Math.abs(target - this.cleared), dt * 1.4);
    const key = this.cleared.toFixed(3);
    if (key === this.rubbleShown) {
      return;
    }
    this.rubbleShown = key;
    const next = [0, 0, 0];
    for (const [k, heap] of this.heaps.entries()) {
      const wall = k >= 17;
      const drop = wall ? share(this.cleared * 2.2 - (k - 17) * 0.035) : 1;
      const gone = heap.door ? share((this.cleared - 0.35) * 2.4) : 0;
      this.spot.set(
        heap.x,
        -heap.y,
        heap.z + (wall ? 260 * (1 - drop) ** 2 : 0) + 30 * gone
      );
      const size = heap.size * (1 - gone) * (wall && drop <= 0 ? 0 : 1);
      this.place(
        this.rubble[heap.kind],
        next[heap.kind]++,
        Math.max(0.001, size),
        Math.max(0.001, size),
        heap.turn + gone * 4
      );
    }
    for (const mesh of this.rubble) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private renderEmbers(now: number) {
    const { embers } = this.foe;
    for (let k = 0; k < EMBERS; k++) {
      const one = embers[k];
      const zone = this.embers[k];
      const pool = this.pools[k];
      zone.group.visible = pool.visible = false;
      this.spot.set(0, 0, 0);
      let size = 0;
      if (one) {
        const z = craterZ(one.x, one.y);
        const left = one.at - now;
        if (left > EMBER_WARN) {
          // (pas encore annoncée)
        } else if (one.seen || left <= 0) {
          const fade = share((one.until - now) / 500);
          pool.visible = true;
          pool.position.set(one.x, -one.y, z + 0.9 + k * 0.01);
          pool.scale.setScalar(POOL_RADIUS * (0.6 + 0.4 * fade));
          (pool.material as MeshBasicMaterial).opacity =
            (0.8 + 0.15 * Math.sin(now / 90 + k)) * fade;
        } else {
          this.showZone(
            zone,
            one.x,
            one.y,
            z,
            EMBER_RADIUS,
            1 - left / EMBER_WARN,
            now
          );
          const fall = share(left / 720);
          if (fall < 1) {
            this.spot.set(one.x + 60 * fall, -one.y, z + 6 + 270 * fall);
            size = 1.25;
          }
        }
      }
      this.place(this.bombs, k, size, size, now / 90 + k);
      this.place(this.bombGlow, k, size, size, now / 90 + k);
    }
    this.bombs.visible = this.bombGlow.visible = embers.length > 0;
    this.bombs.instanceMatrix.needsUpdate = true;
    this.bombGlow.instanceMatrix.needsUpdate = true;
  }

  // ---- La fuite ----

  private dropped = 0;

  private renderFlight(now: number, dt: number) {
    const { foe } = this;
    const { smashes } = foe;
    for (let k = 0; k < SMASHES; k++) {
      const one = smashes[smashes.length - 1 - k];
      const zone = this.smashes[k];
      const hole = this.holes[k];
      zone.group.visible = hole.visible = false;
      if (!one || one.s < foe.front) {
        continue;
      }
      if (one.done) {
        hole.visible = true;
        hole.position.set(one.x, -one.y, one.z + 1.6);
        hole.scale.setScalar(SMASH_RADIUS);
      } else {
        this.showZone(
          zone,
          one.x,
          one.y,
          one.z + 1.2,
          SMASH_RADIUS,
          (now - one.since) / (one.at - one.since),
          now
        );
      }
    }
    // Le bord qui s'effondre : des blocs s'arrachent au front et tombent dans la lave
    const running = foe.state === "chase" && foe.front > 0;
    this.dropped += dt;
    if (running && this.dropped > 0.07 && foe.front < LEDGE_LONG - 70) {
      this.dropped = 0;
      const at = ledgeSpot(
        foe.front + 8 + Math.random() * 34,
        (Math.random() - 0.5) * 66
      );
      if (this.falling.length >= BLOCKS) {
        this.falling.shift();
      }
      const inward = Math.hypot(at.x, at.y) || 1;
      this.falling.push({
        x: at.x,
        y: at.y,
        z: at.z + 2,
        vx: (-at.x / inward) * 22,
        vy: (-at.y / inward) * 22,
        vz: 16 + Math.random() * 26,
        size: 0.7 + Math.random() * 0.9,
        life: 1,
        fall: 80,
      });
      if (Math.random() < 0.5) {
        this.splash(at, at.z + 2, 2, 0.8);
      }
    }
  }

  private step(list: Bit[], dt: number, fade: number) {
    for (let k = list.length - 1; k >= 0; k--) {
      const one = list[k];
      one.life -= dt * fade;
      one.vz -= one.fall * dt;
      one.x += one.vx * dt;
      one.y += one.vy * dt;
      one.z += one.vz * dt;
      if (one.life <= 0) {
        list.splice(k, 1);
      }
    }
  }

  private renderBits(dt: number) {
    this.step(this.flying, dt, 0.85);
    this.step(this.puffs, dt, 0.62);
    this.step(this.falling, dt, 0.6);
    this.gobs.visible = this.flying.length > 0;
    for (let k = 0; k < GOBS; k++) {
      const one = this.flying[k];
      if (one) {
        this.spot.set(one.x, -one.y, one.z);
      }
      this.place(this.gobs, k, one ? one.size * Math.min(1, one.life * 2) : 0);
    }
    this.gobs.instanceMatrix.needsUpdate = true;
    this.steam.visible = this.puffs.length > 0;
    for (let k = 0; k < STEAMS; k++) {
      const one = this.puffs[k];
      if (one) {
        one.vx *= 1 - 1.4 * dt;
        one.vy *= 1 - 1.4 * dt;
        this.spot.set(one.x, -one.y, one.z);
      }
      const grown = one ? 1.7 - one.life : 0;
      this.place(
        this.steam,
        k,
        one ? one.size * grown * Math.min(1, one.life * 2.4) : 0
      );
    }
    this.steam.instanceMatrix.needsUpdate = true;
    this.blocks.visible = this.falling.length > 0;
    for (let k = 0; k < BLOCKS; k++) {
      const one = this.falling[k];
      if (one) {
        this.spot.set(one.x, -one.y, one.z);
      }
      this.place(
        this.blocks,
        k,
        one?.size ?? 0,
        one?.size ?? 0,
        k + (one?.life ?? 0) * 4
      );
    }
    this.blocks.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((child) => {
      if (child instanceof InstancedMesh) {
        child.dispose();
      }
    });
    this.lavaTexture.dispose();
    for (const one of [...this.geometries, ...this.materials]) {
      one.dispose();
    }
  }
}

/** Lui endormi : le modèle de loin, ses veines qui rougeoient, enfoncé dans son lac */
export function titanAsleep(scene: Object3D): Object3D {
  const crust = new MeshToonMaterial({
    vertexColors: true,
    gradientMap: ramps().cloth,
    side: DoubleSide,
  });
  const glow = new MeshBasicMaterial({
    vertexColors: true,
    color: new Color().setScalar(0.7),
    side: DoubleSide,
  });
  const torso = scene.getObjectByName("Titan_torso");
  const all = new Group();
  if (torso) {
    torso.position.set(0, 0, 0);
    all.add(torso);
  }
  all.traverse((child) => {
    const mesh = child as Mesh;
    if (mesh.isMesh) {
      mesh.material = mesh.name.endsWith("_glow") ? glow : crust;
    }
  });
  const brow = all.getObjectByName("Titan_brow");
  if (brow) {
    brow.visible = false;
  }
  return all;
}

/** Où il dort, sur la carte : au milieu de son lac, enfoncé (px au-dessus du fond) */
export const ASLEEP = {
  x: TITAN_AT.x,
  y: TITAN_AT.y,
  z: CALM - 44,
  lake: LAKE,
} as const;
