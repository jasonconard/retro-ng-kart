import {
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Object3D,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  Shape,
  ShapeGeometry,
  SkinnedMesh,
  SphereGeometry,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  BUBBLE_FALL,
  BUBBLE_R,
  Carpe,
  CARPE_DEATH,
  CARPE_HIGH,
  CarpeEvents,
  DIVE_R,
  SCALES,
  SLAP_R,
  THIRST,
} from "./carpe";
import { bent, boneWeights, CarpeSpine, CarpeTrail } from "./carpe-body";
import { CarpeCascade } from "./carpe-cascade";
import { CARPE_LONG, POOL, shoreSpot } from "./carpe-falls";
import { ramps } from "./wukong-view";
import { frameStep } from "./frame-step";

/**
 * La Carpe céleste dessinée (carpe.ts dit où est sa tête et ce qu'elle fait) : son modèle
 * (assets/models/boss-carpe-celeste.glb, et -far de loin ;
 * design/boss/blender/carpe_celeste_kit.py) plié le long du chemin de sa tête
 * (carpe-body.ts), son ombre de poisson, ses écailles d'or, ses cercles, ses bulles, ses
 * gerbes d'eau, la cascade du ciel (carpe-cascade.ts). Tout est fait au début du combat
 * (compilé avec lui) : ensuite on ne fait que montrer et cacher.
 *
 * Repère : depuis le milieu de l'arène, x à l'est, y au nord (la carte : au sud), z au-dessus
 * de la prairie.
 */

const FAR_DISTANCE = 520;
const DROPS = 110;
const SPARKS = 14;
const SHELLS = 5;
const RIPPLES = 6;
const RIPPLE_TIME = 900;
/** Ce qui est à plat au sol : dessiné avant le kart, jamais par-dessus */
const FLAT_ORDER = 10;
const DANGER = "#ff4f5e";
const FOAM = "#d9f6ff";
const GOLD = "#ffd24a";
/** Ses nageoires : leur attache (px du modèle) */
const FIN = { x: 13.5, y: 31, z: -5 };

const loader = new GLTFLoader();
let LOADING: Promise<CarpeModels | null> | null = null;
let FAR: Promise<Object3D | null> | null = null;

export interface CarpeModels {
  near: GLTF;
  far: GLTF;
}

interface Zone {
  group: Group;
  fill: MeshBasicMaterial;
  ring: Mesh;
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
  gold: boolean;
}

const share = (t: number) => Math.min(1, Math.max(0, t));

/** Une pièce du modèle dans notre repère (z vers le haut) */
function piece(gltf: GLTF, name: string): BufferGeometry {
  const mesh = gltf.scene.getObjectByName(name) as Mesh | undefined;
  const geometry = mesh?.geometry.clone() ?? new BufferGeometry();
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

const coat = () =>
  new MeshToonMaterial({
    vertexColors: true,
    gradientMap: ramps().cloth,
    side: DoubleSide,
  });

export class CarpeView {
  readonly root = new Group();
  private readonly cascade: CarpeCascade;
  private readonly trail = new CarpeTrail();
  private readonly spine = new CarpeSpine(this.trail);
  private readonly near: SkinnedMesh;
  private readonly far: SkinnedMesh;
  private readonly fins: Mesh[] = [];
  private readonly shells: Mesh[] = [];
  private readonly halos: Mesh[] = [];
  private readonly shade: Mesh;
  private readonly mark: Zone;
  private readonly spray: Zone;
  private readonly slap: Zone;
  private readonly wave: Mesh;
  private readonly crown: Mesh;
  private readonly balls: Mesh[] = [];
  private readonly glints: Mesh[] = [];
  private readonly under: Mesh[] = [];
  private readonly drops: InstancedMesh;
  private readonly coins: InstancedMesh;
  private readonly sparks: InstancedMesh;
  private readonly ripples: Mesh[] = [];
  private readonly rippled: number[] = Array.from(
    { length: RIPPLES },
    () => Number.NEGATIVE_INFINITY
  );
  private readonly bits: Drop[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: (MeshBasicMaterial | MeshToonMaterial)[] = [];
  private readonly disc: BufferGeometry;
  private readonly edge: BufferGeometry;
  private readonly paint: MeshToonMaterial;
  private readonly matrix = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly flap = new Quaternion();
  private readonly shown = new Vector3();
  private readonly aim = new Vector3();
  private readonly axis = new Vector3(0, 1, 0);
  private readonly side = new Vector3();
  private swims = -1;
  private last = -1;
  private beat = 0;
  private pace = 0;
  private flinch = 0;
  private kart = { x: 0, y: 200, z: 0 };

  static load(): Promise<CarpeModels | null> {
    LOADING ??= Promise.all([
      loader.loadAsync("assets/models/boss-carpe-celeste.glb"),
      loader.loadAsync("assets/models/boss-carpe-celeste-far.glb"),
    ])
      .then(([near, far]) => ({ near, far }))
      .catch((error: unknown) => {
        console.error(error);
        LOADING = null;
        return null;
      });
    return LOADING;
  }

  /** Elle, de loin, qui nage au-dessus du bassin (hub.service.ts, boss-markers.ts) */
  static loadFar(): Promise<Object3D | null> {
    FAR ??= loader
      .loadAsync("assets/models/boss-carpe-celeste-far.glb")
      .then((file) => carpeWaiting(file))
      .catch((error: unknown) => {
        console.error(error);
        FAR = null;
        return null;
      });
    return FAR;
  }

  constructor(
    scene: Scene,
    private readonly foe: Carpe,
    models: CarpeModels,
    floor: number
  ) {
    this.root.position.set(foe.arena.x, -foe.arena.y, floor);
    this.paint = coat();
    this.materials.push(this.paint);
    this.disc = this.keep(new CircleGeometry(1, 36));
    this.edge = this.keep(new RingGeometry(0.88, 1, 44));

    // ---- Elle ----
    this.root.add(...this.spine.bones);
    this.near = this.body(models.near);
    this.far = this.body(models.far);
    for (const side of [1, -1]) {
      const fin = this.keep(piece(models.near, "Carpe_nageoire"));
      if (side < 0) {
        fin.scale(-1, 1, 1);
      }
      const mesh = new Mesh(fin, this.paint);
      mesh.frustumCulled = false;
      this.fins.push(mesh);
      this.root.add(mesh);
    }
    const shell = this.keep(piece(models.near, "Carpe_ecaille"));
    const shine = this.basic("#ffffff", 1, true);
    for (let k = 0; k < SCALES.length; k++) {
      const one = new Mesh(shell, shine);
      const halo = this.flat(this.edge, GOLD, 0.8, 2, this.root);
      this.shells.push(one);
      this.halos.push(halo);
      this.root.add(one);
    }

    // ---- Au sol ----
    this.shade = this.flat(this.keep(fishShadow()), "#101a30", 0.42, 1);
    this.mark = this.zone(DANGER);
    this.spray = this.zone(FOAM);
    this.slap = this.zone(DANGER);
    const ring = this.keep(new CylinderGeometry(1, 1.03, 1, 56, 1, true));
    ring.rotateX(Math.PI / 2);
    ring.translate(0, 0, 0.5);
    this.wave = this.flat(ring, "#8fe0ff", 0.75, 12);
    this.crown = this.flat(this.edge, "#ffffff", 0.9, 6);
    for (let k = 0; k < RIPPLES; k++) {
      const one = this.flat(this.edge, FOAM, 0.8, 5);
      one.visible = false;
      this.ripples.push(one);
    }

    // ---- Ses bulles, ses gerbes ----
    const ball = this.keep(new SphereGeometry(1, 18, 12));
    for (let k = 0; k < SHELLS; k++) {
      const skin = this.flat(ball, "#8fdcff", 0.34, 14);
      const glint = this.flat(ball, "#ffffff", 0.85, 15);
      const below = this.flat(this.edge, "#7fc8ff", 0.8, 3);
      this.balls.push(skin);
      this.glints.push(glint);
      this.under.push(below);
    }
    const bead = this.keep(new SphereGeometry(1, 6, 4));
    this.drops = this.instances(bead, this.basic("#d3f3ff", 0.92), DROPS);
    const gem = this.keep(new OctahedronGeometry(1));
    this.coins = this.instances(gem, this.basic(GOLD, 1), DROPS);
    this.sparks = this.instances(gem, this.basic("#ffe68a", 1), SPARKS);

    this.cascade = new CarpeCascade(foe);
    this.root.add(this.cascade.root);
    scene.add(this.root);
    this.render(foe.since, null);
  }

  // ---- De quoi bâtir ----

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  private body(gltf: GLTF): SkinnedMesh {
    const geometry = this.keep(boneWeights(piece(gltf, "Carpe_corps")));
    const mesh = new SkinnedMesh(geometry, this.paint);
    mesh.bind(this.spine.skeleton, new Matrix4());
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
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
      side: DoubleSide,
    });
    this.materials.push(material);
    return material;
  }

  private flat(
    geometry: BufferGeometry,
    color: string,
    opacity: number,
    order: number,
    parent: Object3D = this.root
  ): Mesh {
    const mesh = new Mesh(geometry, this.basic(color, opacity * 0.999));
    mesh.renderOrder = order - FLAT_ORDER;
    parent.add(mesh);
    return mesh;
  }

  private instances(
    geometry: BufferGeometry,
    material: MeshBasicMaterial,
    count: number
  ): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  private zone(color: string): Zone {
    const group = new Group();
    const fill = this.flat(this.disc, color, 0.3, 4, group);
    this.flat(this.edge, color, 0.95, 5, group);
    const ring = this.flat(this.edge, "#ffffff", 0.8, 5, group);
    group.visible = false;
    this.root.add(group);
    return { group, fill: fill.material as MeshBasicMaterial, ring };
  }

  // ---- Ce qui vient d'arriver ----

  moved(events: CarpeEvents, now: number) {
    for (const at of [events.plunged, events.surfaced, events.landed]) {
      if (at) {
        this.splash(at.x, -at.y, 2, 24, 1.3);
        this.ripple(at.x, -at.y, now);
      }
    }
    if (events.slapped) {
      const z = this.foe.atSource ? this.foe.head.z : 2;
      this.splash(events.slapped.x, -events.slapped.y, z, 18, 1);
    }
    if (events.scale) {
      const { x, y, z } = events.scale;
      this.flinch = 1;
      this.splash(x, -y, z, 22, 0.8, true);
    }
    if (events.popped) {
      const { x, y, z } = events.popped;
      this.splash(x, -y, z, 10, 0.55);
    }
    if (events.poured) {
      this.splash(0, 100, 4, 40, 2);
    }
    if (events.died) {
      const { x, y, z } = this.foe.head;
      this.splash(x, -y, z, 50, 1.6, true);
    }
  }

  private ripple(x: number, y: number, now: number) {
    let oldest = 0;
    for (let k = 1; k < RIPPLES; k++) {
      if (this.rippled[k] < this.rippled[oldest]) {
        oldest = k;
      }
    }
    this.rippled[oldest] = now;
    this.ripples[oldest].position.set(x, y, 0.9 + oldest * 0.05);
  }

  private splash(
    x: number,
    y: number,
    z: number,
    count: number,
    wide: number,
    gold = false
  ) {
    for (let k = 0; k < count; k++) {
      if (this.bits.length >= DROPS) {
        this.bits.shift();
      }
      const a = Math.random() * Math.PI * 2;
      const out = (12 + Math.random() * 44) * wide;
      this.bits.push({
        x: x + Math.cos(a) * 8,
        y: y + Math.sin(a) * 8,
        z,
        vx: Math.cos(a) * out,
        vy: Math.sin(a) * out,
        vz: (34 + Math.random() * 62) * Math.sqrt(wide),
        size: (1.1 + Math.random() * 2) * Math.sqrt(wide),
        life: 1,
        gold,
      });
    }
  }

  // ---- Une image ----

  /** `kart` : le kart, sur la carte (`h` : sa hauteur) */
  render(
    now: number,
    camera: Vector3 | null,
    kart?: { x: number; y: number; h?: number } | null
  ) {
    const dt = frameStep(now, this.last);
    this.last = now;
    const { foe } = this;
    if (kart) {
      this.kart.x = kart.x - foe.arena.x;
      this.kart.y = kart.y - foe.arena.y;
      const h = (kart.h ?? Number.NaN) - this.root.position.z;
      this.kart.z = Number.isNaN(h) ? 0 : h;
    }
    this.flinch = Math.max(0, this.flinch - dt * 1.8);
    this.swim(now, dt, camera);
    this.renderGround(now);
    this.renderScales(now);
    this.renderBubbles(now);
    this.renderDrops(dt);
    this.cascade.render(now, this.kart.z);
  }

  private swim(now: number, dt: number, camera: Vector3 | null) {
    const { foe, trail, shown, aim } = this;
    const { head } = foe;
    aim.set(head.x, -head.y, head.z);
    const wall =
      foe.state === "sky" && (foe.step === "lane" || foe.step === "station");
    if (foe.swims !== this.swims) {
      this.swims = foe.swims;
      shown.copy(aim);
      // (elle sort d'en bas, ou tombe d'en haut)
      const falls =
        foe.state === "sky" && (foe.step === "lane" || foe.step === "plunge");
      this.spot.set(0, 0, falls ? -1 : 1);
      this.side.set(falls ? 1 : -1, 0, 0);
      trail.reset(shown, this.spot, this.side);
    }
    const far = this.spot.copy(aim).sub(shown).length();
    shown.lerp(aim, dt === 0 ? 1 : 1 - Math.exp(-dt * 38));
    trail.follow(shown, wall);
    // (elle bat plus vite quand elle file, à peine quand elle boit)
    const pace = dt > 0 ? Math.min(1, far / 9) : 0;
    this.pace += (pace - this.pace) * Math.min(1, dt * 5);
    const lying =
      foe.state === "drink" || (foe.state === "sky" && foe.step === "drink");
    this.beat += dt * (lying ? 2.1 : 3.4 + 7 * this.pace);
    this.spine.pose(
      this.beat,
      (lying ? 3.2 : 10 + 9 * this.pace) + 14 * this.flinch
    );

    // De près, de loin ; cachée sous la terre
    const shownAt = shown.z > -205 && foe.deadFor(now) < CARPE_DEATH;
    const away = camera
      ? Math.hypot(
          camera.x - this.root.position.x - shown.x,
          camera.y - this.root.position.y - shown.y,
          camera.z - this.root.position.z - shown.z
        )
      : 0;
    this.near.visible = shownAt && away <= FAR_DISTANCE;
    this.far.visible = shownAt && away > FAR_DISTANCE;
    const spread = 0.28 + 0.34 * Math.sin(this.beat * 0.55) - 0.3 * this.pace;
    for (const [k, fin] of this.fins.entries()) {
      const side = k === 0 ? 1 : -1;
      this.spot.set(side * FIN.x, FIN.y, FIN.z);
      this.spine.hold(FIN.y, this.spot, this.turn);
      this.flap.setFromAxisAngle(this.axis, side * spread);
      fin.position.copy(this.spot);
      fin.quaternion.copy(this.turn).multiply(this.flap);
      fin.visible = shownAt;
    }

    // Son ombre : là où elle plongera, quand elle nage au-dessus
    const { mark } = foe;
    const high =
      shown.z > 20 && !(foe.state === "sky" && foe.step !== "plunge");
    this.shade.visible = high && foe.state !== "dead";
    trail.sample(26, this.spot);
    const x = shown.x - this.spot.x;
    const y = shown.y - this.spot.y;
    const locked = mark !== null && foe.state !== "stalk";
    this.shade.position.set(
      locked ? mark.x : shown.x,
      locked ? -mark.y : shown.y,
      0.7
    );
    if (Math.hypot(x, y) > 3) {
      this.shade.rotation.z = Math.atan2(y, x) - Math.PI / 2;
    }
    const low = share(shown.z / (CARPE_HIGH * 2));
    this.shade.scale.setScalar(locked ? 0.62 : 0.95 - 0.3 * low);
  }

  private place(zone: Zone, x: number, y: number, r: number, t: number) {
    zone.group.visible = true;
    zone.group.position.set(x, -y, 1.1);
    zone.group.scale.set(r, r, 1);
    zone.ring.scale.setScalar(Math.max(0.05, 1 - share(t)));
    zone.fill.opacity = 0.2 + 0.32 * share(t);
  }

  private renderGround(now: number) {
    const { foe } = this;
    const t = foe.time(now);
    const { mark, foam, slap } = foe;
    this.mark.group.visible = this.spray.group.visible = false;
    this.slap.group.visible = false;
    if (mark && t < mark.at + 160) {
      this.place(
        this.mark,
        mark.x,
        mark.y,
        DIVE_R,
        (t - mark.from) / (mark.at - mark.from)
      );
    }
    if (foam) {
      this.place(
        this.spray,
        foam.x,
        foam.y,
        DIVE_R - 4,
        (t - foam.from) / (foam.at - foam.from)
      );
    }
    if (slap && !slap.done) {
      this.place(
        this.slap,
        slap.x,
        slap.y,
        foe.atSource ? 30 : SLAP_R,
        (t - slap.from) / (slap.at - slap.from)
      );
      this.slap.group.position.z = foe.atSource ? foe.head.z - 3 : 1.1;
    }
    const radius = foe.waveRadius;
    const rolls = radius > 4 && radius < foe.waveReach;
    this.wave.visible = this.crown.visible = rolls;
    if (rolls && foe.wave) {
      const z = foe.atSource ? foe.head.z - 4 : 0.4;
      const tall = 9 * (1 - 0.6 * (radius / foe.waveReach));
      this.wave.position.set(foe.wave.x, -foe.wave.y, z);
      this.wave.scale.set(radius, radius, tall);
      this.crown.position.set(foe.wave.x, -foe.wave.y, z + 0.8);
      this.crown.scale.setScalar(radius + 3);
    }
    for (const [k, one] of this.ripples.entries()) {
      const age = (now - this.rippled[k]) / RIPPLE_TIME;
      one.visible = age >= 0 && age < 1;
      if (one.visible) {
        one.scale.setScalar(16 + 62 * Math.sqrt(age));
        (one.material as MeshBasicMaterial).opacity = 0.8 * (1 - age);
      }
    }
  }

  /** Ses écailles d'or, et les étincelles qui disent où elle va boire */
  private renderScales(now: number) {
    const { foe } = this;
    const pulse = 0.5 + 0.5 * Math.sin(now / 130);
    for (const [k, shell] of this.shells.entries()) {
      const one = foe.scales[k];
      const halo = this.halos[k];
      shell.visible = halo.visible = one !== undefined;
      if (!one) {
        continue;
      }
      // (tournée vers le kart : la prairie, ou le vide)
      let way = -Math.PI / 2;
      if (foe.state === "drink") {
        const at = shoreSpot(foe.spot, SCALES[one.k]);
        way = Math.atan2(-at.ny, at.nx);
      }
      // (sur la cascade, un peu devant elle : rien ne la cache)
      const out = foe.state === "drink" ? 0 : 3;
      shell.position.set(one.x, -one.y - out, one.z);
      shell.rotation.z = way;
      shell.scale.setScalar(1.05 + 0.16 * pulse);
      halo.position.set(
        one.x + Math.cos(way) * 7,
        -one.y + Math.sin(way) * 7,
        one.z
      );
      halo.rotation.set(0, 0, 0);
      halo.rotateZ(way + Math.PI / 2);
      halo.rotateX(Math.PI / 2);
      halo.scale.setScalar(13 + 4 * pulse);
    }
    const come = foe.state === "thirst";
    this.sparks.visible = come;
    if (!come) {
      return;
    }
    const t = foe.time(now) - foe.since;
    for (let k = 0; k < SPARKS; k++) {
      const at = shoreSpot(foe.spot, ((k + 0.5) / SPARKS) * CARPE_LONG, 6);
      const beat = 0.5 + 0.5 * Math.sin(now / 110 + k * 1.9);
      const grow = share((t - k * 40) / 300) * share((THIRST - t) / 250);
      const size = Math.max(0.01, (1.6 + 2 * beat) * grow);
      this.turn.setFromAxisAngle(this.up, now / 500 + k);
      this.matrix.compose(
        this.spot.set(at.x, -at.y, 9 + 5 * beat),
        this.turn,
        this.size.set(size, size, size * 1.7)
      );
      this.sparks.setMatrixAt(k, this.matrix);
    }
    this.sparks.instanceMatrix.needsUpdate = true;
  }

  private readonly up = new Vector3(0, 0, 1);

  private renderBubbles(now: number) {
    const { foe } = this;
    const t = foe.time(now);
    for (let k = 0; k < SHELLS; k++) {
      const skin = this.balls[k];
      const glint = this.glints[k];
      const below = this.under[k];
      // (la dernière : celle qui tient le kart)
      const own = k === SHELLS - 1;
      const one = own ? undefined : foe.bubbles[k];
      const held = own && foe.trap !== null && foe.hp > 0;
      skin.visible = glint.visible = held || one !== undefined;
      below.visible = one !== undefined && !one.fall;
      let r = BUBBLE_R;
      if (held) {
        const { trap } = foe;
        const shake = Math.max(0, 1 - (t - trap!.at) / 250) + trap!.presses;
        r = 19 - trap!.presses * 1.6;
        skin.position.set(
          this.kart.x + shake * 0.7 * Math.sin(now / 21),
          -this.kart.y,
          this.kart.z + 8 + Math.sin(now / 260)
        );
      } else if (one) {
        const age = t - one.born;
        r = BUBBLE_R * share(0.35 + age / 700);
        skin.position.set(one.x, -one.y, one.z + 2 * Math.sin(now / 420 + k));
        below.position.set(one.x, -one.y, 1);
        below.scale.setScalar(BUBBLE_R + 3 + 14 * share(1 - age / BUBBLE_FALL));
      }
      const breath = 1 + 0.05 * Math.sin(now / 170 + k);
      skin.scale.set(r * breath, r * breath, r * (2 - breath));
      glint.position.copy(skin.position);
      glint.position.x -= r * 0.4;
      glint.position.y -= r * 0.5;
      glint.position.z += r * 0.55;
      glint.scale.setScalar(r * 0.15);
    }
  }

  private renderDrops(dt: number) {
    let blue = 0;
    let gold = 0;
    for (let k = this.bits.length - 1; k >= 0; k--) {
      const one = this.bits[k];
      one.life -= dt * 0.95;
      one.vz -= 118 * dt;
      one.x += one.vx * dt;
      one.y += one.vy * dt;
      one.z += one.vz * dt;
      if (one.life <= 0 || one.z < -4) {
        this.bits.splice(k, 1);
        continue;
      }
      const size = one.size * Math.min(1, one.life * 2);
      this.matrix.compose(
        this.spot.set(one.x, one.y, one.z),
        this.turn.identity(),
        this.size.set(size, size, size * 1.4)
      );
      if (one.gold) {
        this.coins.setMatrixAt(gold++, this.matrix);
      } else {
        this.drops.setMatrixAt(blue++, this.matrix);
      }
    }
    this.drops.count = blue;
    this.coins.count = gold;
    this.drops.visible = blue > 0;
    this.coins.visible = gold > 0;
    this.drops.instanceMatrix.needsUpdate = true;
    this.coins.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    this.cascade.dispose();
    this.spine.skeleton.dispose();
    this.drops.dispose();
    this.coins.dispose();
    this.sparks.dispose();
    this.geometries.forEach((geometry) => geometry.dispose());
    this.materials.forEach((material) => material.dispose());
  }
}

/** Une ombre de poisson : son corps, sa queue (vers le nord : la tête) */
function fishShadow(): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(0, 14);
  shape.bezierCurveTo(24, 6, 22, -58, 6, -112);
  shape.lineTo(30, -158);
  shape.lineTo(0, -138);
  shape.lineTo(-30, -158);
  shape.lineTo(-6, -112);
  shape.bezierCurveTo(-22, -58, -24, 6, 0, 14);
  const geometry = new ShapeGeometry(shape, 8);
  geometry.translate(0, 48, 0);
  return geometry;
}

/** Elle nage en rond au-dessus de son bassin, sa place sur la carte (boss-markers.ts) */
export const WAITING = { x: POOL.x, y: POOL.y + 40, z: 118 } as const;
const CIRCLE = 66;

/** Son modèle de loin, plié en arc : on la reconnaît à des centaines de pixels */
export function carpeWaiting(file: GLTF): Object3D {
  const all = new Group();
  const paint = coat();
  const body = new Mesh(bent(piece(file, "Carpe_corps"), CIRCLE), paint);
  all.add(body);
  for (const side of [1, -1]) {
    const fin = piece(file, "Carpe_nageoire");
    fin.scale(side, 1, 1);
    fin.translate(side * FIN.x, FIN.y, FIN.z);
    all.add(new Mesh(bent(fin, CIRCLE), paint));
  }
  return all;
}
