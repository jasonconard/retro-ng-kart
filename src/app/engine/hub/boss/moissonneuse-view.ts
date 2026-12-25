import {
  BufferGeometry,
  CircleGeometry,
  Color,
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
  SphereGeometry,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Glow, glowDisc } from "./colosse-storm";
import {
  CHARGE_HALF,
  ENGINE_HEIGHT,
  FIRES_MOST,
  LOB_FLIGHT,
  LOB_RADIUS,
  LOB_TOP,
  Moissonneuse,
  MoissonneuseEvents,
  ROCKS,
  ROLL_HALF,
  stopsHer,
} from "./moissonneuse";
import { MoissonneuseRig } from "./moissonneuse-rig";
import { ramps } from "./wukong-view";
import { frameStep } from "./frame-step";

/**
 * La Moissonneuse dessinée (moissonneuse.ts dit où elle est et ce qu'elle fait) : son corps
 * (moissonneuse-rig.ts), ses rocs entiers ou fendus, ses bottes, leurs flammes, le couloir
 * de sa charge (doré au bout quand un roc l'arrêtera), les éclats de paille, de pierre et de
 * lames, la fumée de son moteur.
 *
 * Tout est fait au début du combat (compilé avec la course) : ensuite on ne fait que
 * montrer et cacher.
 */

const FAR_DISTANCE = 420;
const BALES = 8;
const STRAWS = 90;
const STONES = 46;
const TEETH = 5;
const SMOKES = 22;
/** Les langues d'une flamme au sol, celles d'une botte en feu */
const TONGUES = 6;
const LOBS = 5;
const LANES = 4;
/** Ce qui est à plat au sol : dessiné avant le kart, jamais par-dessus */
const FLAT_ORDER = 10;
const DANGER = "#ff4f5e";
const GOLD = "#ffc83d";
const FIRE_COLOR = "#ff8a2b";

const loader = new GLTFLoader();
let LOADING: Promise<MoissonneuseModels | null> | null = null;

export interface MoissonneuseModels {
  near: GLTF;
  far: GLTF;
}

interface Zone {
  group: Group;
  fill: MeshBasicMaterial;
  ring: Mesh;
}

interface Lane {
  group: Group;
  fill: MeshBasicMaterial;
  bar: Mesh;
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
  spin: number;
}

type Spot = { x: number; y: number };

const share = (t: number) => Math.min(1, Math.max(0, t));

export class MoissonneuseView {
  readonly root = new Group();
  private readonly rig: MoissonneuseRig;
  private readonly whole: InstancedMesh;
  private readonly cracked: InstancedMesh;
  private readonly bales: InstancedMesh;
  private readonly flames: InstancedMesh;
  private readonly straws: InstancedMesh;
  private readonly stones: InstancedMesh;
  private readonly teeth: InstancedMesh;
  private readonly smokes: InstancedMesh;
  private readonly scorches: InstancedMesh;
  private readonly fireRims: InstancedMesh;
  private readonly goals: InstancedMesh;
  private readonly engineGlow: Glow;
  private readonly fireGlows: Glow[] = [];
  private readonly zones: Zone[] = [];
  private readonly lanes: Lane[] = [];
  private readonly flyingStraw: Bit[] = [];
  private readonly flyingStone: Bit[] = [];
  private readonly flyingTeeth: Bit[] = [];
  private readonly smoke: Bit[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: (MeshBasicMaterial | MeshToonMaterial)[] = [];
  private readonly cloth: MeshToonMaterial;
  private readonly disc: BufferGeometry;
  private readonly edge: BufferGeometry;
  private readonly strip: BufferGeometry;
  private readonly matrix = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly roll = new Quaternion();
  private readonly up = new Vector3(0, 0, 1);
  private readonly across = new Vector3(1, 0, 0);
  private last = -1;
  private nextSmoke = 0;

  static load(): Promise<MoissonneuseModels | null> {
    LOADING ??= Promise.all([
      loader.loadAsync("assets/models/boss-moissonneuse.glb"),
      loader.loadAsync("assets/models/boss-moissonneuse-far.glb"),
    ])
      .then(([near, far]) => ({ near, far }))
      .catch((error: unknown) => {
        console.error(error);
        LOADING = null;
        return null;
      });
    return LOADING;
  }

  constructor(
    scene: Scene,
    private readonly foe: Moissonneuse,
    models: MoissonneuseModels,
    private readonly heightAt: (x: number, y: number) => number
  ) {
    this.cloth = this.own(
      new MeshToonMaterial({
        vertexColors: true,
        gradientMap: ramps().cloth,
        side: DoubleSide,
      })
    );
    const lit = this.own(
      new MeshBasicMaterial({ vertexColors: true, fog: false })
    );
    this.disc = this.keep(new CircleGeometry(1, 36));
    this.edge = this.keep(new RingGeometry(0.92, 1, 44));
    this.strip = this.keep(new PlaneGeometry(1, 1));
    this.rig = new MoissonneuseRig(
      this.root,
      models.near,
      models.far,
      this.cloth,
      lit
    );
    const model = (name: string) => this.model(models.near, name);
    this.whole = this.instances(model("Roc"), ROCKS);
    this.cracked = this.instances(model("Roc_fendu"), ROCKS);
    // (les bottes roulent, brûlent : le modèle de loin suffit)
    this.bales = this.instances(this.model(models.far, "Botte"), BALES);
    this.flames = this.instances(
      model("Flamme"),
      FIRES_MOST * TONGUES + BALES,
      lit
    );
    this.straws = this.instances(model("Brin"), STRAWS);
    this.stones = this.instances(model("Gravat"), STONES);
    this.teeth = this.instances(model("Dent"), TEETH * 2);
    this.smokes = this.instances(
      this.keep(new SphereGeometry(1, 7, 5)),
      SMOKES,
      this.own(
        new MeshToonMaterial({
          color: "#6a6470",
          emissive: "#241f2a",
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
        })
      )
    );
    this.scorches = this.ground(this.disc, FIRES_MOST, "#3a2016", 0.55, 3);
    this.fireRims = this.ground(this.edge, FIRES_MOST, "#ff7a2b", 0.9, 4);
    this.goals = this.ground(this.edge, 1, GOLD, 0.95, 7);
    for (let k = 0; k < LOBS; k++) {
      this.zones.push(this.zone());
    }
    for (let k = 0; k < LANES; k++) {
      this.lanes.push(this.lane());
    }
    const glow = this.keep(glowDisc());
    for (let k = 0; k < FIRES_MOST; k++) {
      this.fireGlows.push(new Glow(this.root, glow, FIRE_COLOR));
    }
    this.engineGlow = new Glow(this.root, glow, "#ffb13d");
    scene.add(this.root);
    this.render(foe.since, null);
  }

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  private own<T extends MeshBasicMaterial | MeshToonMaterial>(material: T): T {
    this.materials.push(material);
    return material;
  }

  /** La géométrie d'un objet du modèle, debout (haut en z) */
  private model(gltf: GLTF, name: string): BufferGeometry {
    const mesh = gltf.scene.getObjectByName(name) as Mesh | undefined;
    const geometry = mesh?.geometry.clone() ?? new BufferGeometry();
    geometry.rotateX(Math.PI / 2);
    return this.keep(geometry);
  }

  private instances(
    geometry: BufferGeometry,
    count: number,
    material: MeshToonMaterial | MeshBasicMaterial = this.cloth
  ): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  private paint(color: string, opacity: number): MeshBasicMaterial {
    return this.own(
      new MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: DoubleSide,
      })
    );
  }

  /** Des taches au sol, d'une couleur */
  private ground(
    geometry: BufferGeometry,
    count: number,
    color: string,
    opacity: number,
    order: number
  ): InstancedMesh {
    const mesh = this.instances(geometry, count, this.paint(color, opacity));
    mesh.renderOrder = order - FLAT_ORDER;
    return mesh;
  }

  private flat(
    geometry: BufferGeometry,
    color: string,
    opacity: number,
    order: number,
    parent: Object3D
  ): Mesh {
    const mesh = new Mesh(geometry, this.paint(color, opacity));
    mesh.renderOrder = order - FLAT_ORDER;
    parent.add(mesh);
    return mesh;
  }

  /** Une annonce ronde au sol : son fond, son bord, un anneau qui se resserre */
  private zone(): Zone {
    const group = new Group();
    const fill = this.flat(this.disc, DANGER, 0.3, 5, group);
    this.flat(this.edge, DANGER, 0.95, 6, group);
    const ring = this.flat(this.edge, "#ffffff", 0.8, 6, group);
    group.visible = false;
    this.root.add(group);
    return { group, fill: fill.material as MeshBasicMaterial, ring };
  }

  /** Un couloir annoncé : son fond, ses bords, une barre qui avance */
  private lane(): Lane {
    const group = new Group();
    const fill = this.flat(this.strip, DANGER, 0.25, 5, group);
    fill.position.y = 0.5;
    for (const side of [-1, 1]) {
      const line = this.flat(this.strip, DANGER, 0.95, 6, group);
      line.position.set(side * 0.5, 0.5, 0);
      line.scale.x = 0.05;
    }
    const bar = this.flat(this.strip, "#ffffff", 0.7, 6, group);
    bar.scale.y = 0.02;
    group.visible = false;
    this.root.add(group);
    return { group, fill: fill.material as MeshBasicMaterial, bar };
  }

  // ---- Les éclats ----

  /** Ce qui vient d'arriver (un pas) : paille, pierres, lames qui volent */
  moved(events: MoissonneuseEvents) {
    const { foe } = this;
    if (events.landed) {
      this.straw(events.landed, 14, 6, 1.2);
    }
    if (events.burst) {
      this.straw(events.burst, 12, 8, 1.1);
    }
    if (events.lobbed || events.rolled) {
      this.straw(foe.spot(-52, 0), 8, events.lobbed ? 78 : 14, 0.9);
    }
    if (events.grazed) {
      this.stone(events.grazed, 9, 12, 1);
    }
    if (events.crashed) {
      this.stone(events.crashed, 24, 18, 1.5);
      this.straw(foe, 12, 70, 1.2);
    }
    if (events.blade >= 0) {
      const at = foe.spot(58, (events.blade - 1) * 21);
      this.scatter(this.flyingTeeth, TEETH * 2, at, TEETH, 8, 1.1, 1.3);
    }
    if (events.hurt) {
      this.stone(events.hurt, 7, 30, 0.6);
      this.straw(events.hurt, 10, 26, 1);
      this.puff(events.hurt, 7, 40);
    }
    if (events.regrown) {
      this.stone(events.regrown, 10, 3, 0.9);
    }
    if (events.phaseUp) {
      this.straw(foe, 24, 74, 1.4);
    }
    if (events.died) {
      this.straw(foe, 50, 50, 1.7);
      this.stone(foe.engine(), 14, 34, 1);
      this.puff(foe.engine(), 14, 40);
    }
  }

  private straw(at: Spot, count: number, z: number, big: number) {
    this.scatter(this.flyingStraw, STRAWS, at, count, z, big, 1);
  }

  private stone(at: Spot, count: number, z: number, big: number) {
    this.scatter(this.flyingStone, STONES, at, count, z, big, 1.1);
  }

  private puff(at: Spot, count: number, z: number) {
    this.scatter(this.smoke, SMOKES, at, count, z, 3.2, 0.5);
  }

  private scatter(
    list: Bit[],
    most: number,
    { x, y }: Spot,
    count: number,
    z: number,
    big: number,
    lift: number
  ) {
    const ground = this.heightAt(x, y);
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const out = 14 + Math.random() * 46;
      const bit = list.length >= most ? (list.shift() as Bit) : ({} as Bit);
      bit.x = x;
      bit.y = -y;
      bit.z = ground + z * (0.3 + Math.random() * 0.9);
      bit.vx = Math.cos(a) * out;
      bit.vy = Math.sin(a) * out;
      bit.vz = (16 + Math.random() * 42) * lift;
      bit.size = (0.7 + Math.random() * 0.8) * big;
      bit.life = 1;
      bit.spin = Math.random() * 6;
      list.push(bit);
    }
  }

  // ---- Une image ----

  render(now: number, camera: Vector3 | null) {
    const { foe } = this;
    const dt = frameStep(now, this.last);
    this.last = now;
    const far =
      camera !== null &&
      Math.hypot(camera.x - foe.x, camera.y + foe.y) > FAR_DISTANCE;
    const ground = this.heightAt(foe.x, foe.y);
    this.rig.render(foe, now, dt, ground, far);
    if (camera) {
      const dx = camera.x - foe.x;
      const dy = -camera.y - foe.y;
      const sin = Math.sin(foe.facing);
      const cos = Math.cos(foe.facing);
      this.rig.clearView(
        dx * sin + dy * cos,
        dx * cos - dy * sin,
        camera.z - ground
      );
    }
    this.renderEngine(now, camera);
    this.renderRocks(now);
    this.renderBales(now);
    this.renderFires(now, camera);
    this.renderZones(now);
    this.renderBits(dt);
  }

  private place(
    mesh: InstancedMesh,
    k: number,
    wide: number,
    tall = wide,
    turn = 0,
    roll = 0
  ) {
    this.size.set(wide, wide, tall);
    this.turn.setFromAxisAngle(this.up, turn);
    if (roll !== 0) {
      this.turn.multiply(this.roll.setFromAxisAngle(this.across, roll));
    }
    mesh.setMatrixAt(k, this.matrix.compose(this.spot, this.turn, this.size));
  }

  private hide(mesh: InstancedMesh, from: number) {
    this.spot.set(0, 0, 0);
    for (let k = from; k < mesh.count; k++) {
      this.place(mesh, k, 0);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** La lueur de son moteur (vive quand on peut le toucher), sa fumée */
  private renderEngine(now: number, camera: Vector3 | null) {
    const { foe } = this;
    const at = foe.spot(-40, 0);
    const ground = this.heightAt(foe.x, foe.y);
    const open = foe.open(now);
    const pulse = 0.75 + 0.25 * Math.sin(now / (open ? 75 : 170));
    const gone = foe.state === "dead" ? 1 - foe.progress(now) : 1;
    const strong = foe.hood(now) * gone * (open ? 0.85 : 0.35) * pulse;
    this.engineGlow.show(
      at.x,
      -at.y,
      ground + ENGINE_HEIGHT,
      open ? 34 : 24,
      strong,
      camera
    );
    const smoking =
      foe.state === "stalled" || foe.state === "dead"
        ? 130
        : foe.ablaze
          ? 260
          : foe.strong
            ? 420
            : 0;
    if (smoking > 0 && now >= this.nextSmoke) {
      this.nextSmoke = now + smoking;
      this.puff(foe.spot(foe.state === "stalled" ? -46 : 20, 0), 1, 62);
    }
  }

  private renderRocks(now: number) {
    const { foe } = this;
    const run = foe.state === "aim" || foe.run ? foe.course() : null;
    for (const [k, rock] of foe.rocks.entries()) {
      const { x, y } = rock;
      const ground = this.heightAt(x, y);
      const grown = rock.back > 0 ? 0 : share((now - rock.up) / 700) ** 0.6;
      this.spot.set(x, -y, ground - 34 * (1 - grown) - 1);
      const size = grown > 0 ? 1.06 : 0;
      this.place(this.whole, k, rock.cracked ? 0 : size, undefined, k * 1.9);
      this.place(this.cracked, k, rock.cracked ? size : 0, undefined, k * 2.3);
    }
    this.whole.instanceMatrix.needsUpdate = true;
    this.cracked.instanceMatrix.needsUpdate = true;
    // (le roc où finira sa charge : un cercle d'or)
    const goal = run?.rock;
    if (goal && stopsHer(goal, foe.strong)) {
      this.spot.set(goal.x, -goal.y, this.heightAt(goal.x, goal.y) + 1.8);
      this.place(this.goals, 0, 27 + 2 * Math.sin(now / 90), 1);
      this.goals.instanceMatrix.needsUpdate = true;
    } else {
      this.hide(this.goals, 0);
    }
  }

  private renderBales(now: number) {
    const { foe } = this;
    let k = 0;
    let burning = 0;
    const flame = (one: boolean, turn: number) => {
      if (one) {
        this.spot.z += 6;
        this.place(
          this.flames,
          FIRES_MOST * TONGUES + burning++,
          1.5,
          1.7 + 0.25 * Math.sin(now / 57 + turn),
          turn + now / 300
        );
      }
    };
    for (const lob of foe.lobs) {
      if (now < lob.at || k >= BALES) {
        continue;
      }
      const t = share((now - lob.at) / LOB_FLIGHT);
      const { from, to } = lob;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const start = 76 * (1 - t);
      this.spot.set(
        x,
        -y,
        this.heightAt(x, y) + start + LOB_TOP * 4 * t * (1 - t) + 12
      );
      const way = Math.atan2(to.x - from.x, to.y - from.y);
      this.place(this.bales, k++, share(t * 6), undefined, way, now / 170);
      flame(lob.burning, way);
    }
    for (const one of foe.rolls) {
      if (k >= BALES) {
        break;
      }
      const grown = share((now - one.from) / 420);
      const x = one.x + Math.sin(one.way) * one.gone;
      const y = one.y + Math.cos(one.way) * one.gone;
      this.spot.set(x, -y, this.heightAt(x, y) + 13.5 * grown);
      this.place(
        this.bales,
        k++,
        grown,
        undefined,
        one.way,
        0.01 + one.gone / 13.8
      );
      flame(one.burning && grown >= 1, one.way);
    }
    this.hide(this.bales, k);
    this.spot.set(0, 0, 0);
    for (; burning < BALES; burning++) {
      this.place(this.flames, FIRES_MOST * TONGUES + burning, 0);
    }
  }

  private renderFires(now: number, camera: Vector3 | null) {
    const { fires } = this.foe;
    for (let k = 0; k < FIRES_MOST; k++) {
      const fire = fires[k];
      if (!fire) {
        this.spot.set(0, 0, 0);
        for (let i = 0; i < TONGUES; i++) {
          this.place(this.flames, k * TONGUES + i, 0);
        }
        this.place(this.scorches, k, 0);
        this.place(this.fireRims, k, 0);
        this.fireGlows[k].show(0, 0, 0, 0, 0, camera);
        continue;
      }
      const ground = this.heightAt(fire.x, fire.y);
      const taking = share((now - fire.from) / (fire.at - fire.from));
      const dying = share((fire.until - now) / 700);
      const high = taking * dying;
      for (let i = 0; i < TONGUES; i++) {
        const a = i * 1.05 + fire.x;
        const r = i === 0 ? 0 : fire.r * 0.62;
        const flick = Math.sin(now / (61 + i * 7) + i * 2.1 + fire.y);
        this.spot.set(
          fire.x + Math.cos(a) * r,
          -fire.y + Math.sin(a) * r,
          ground
        );
        this.place(
          this.flames,
          k * TONGUES + i,
          (i === 0 ? 1.5 : 0.95) * high,
          (i === 0 ? 1.45 : 0.9) * high * (1 + 0.2 * flick),
          a + now / 500
        );
      }
      this.spot.set(fire.x, -fire.y, ground + 0.7);
      this.place(this.scorches, k, fire.r, 1);
      this.spot.z = ground + 1.1;
      this.place(this.fireRims, k, dying > 0 ? fire.r : 0, 1);
      this.fireGlows[k].show(
        fire.x,
        -fire.y,
        ground + 14,
        38,
        0.4 * high,
        camera
      );
    }
    this.flames.instanceMatrix.needsUpdate = true;
    this.scorches.instanceMatrix.needsUpdate = true;
    this.fireRims.instanceMatrix.needsUpdate = true;
  }

  // ---- Les annonces ----

  private showLane(
    lane: Lane,
    at: Spot & { way: number; long: number },
    half: number,
    t: number,
    now: number,
    color: Color
  ) {
    lane.group.visible = at.long > 4;
    lane.group.position.set(at.x, -at.y, this.heightAt(at.x, at.y) + 1.4);
    // (le long de sa course : y du dessin vers (sin, -cos))
    lane.group.rotation.z = at.way + Math.PI;
    lane.group.scale.set(half * 2, at.long, 1);
    lane.bar.position.y = share(t);
    lane.fill.color.copy(color);
    lane.fill.opacity = 0.16 + 0.2 * share(t) + 0.06 * Math.sin(now / 60);
  }

  private renderZones(now: number) {
    const { foe } = this;
    let k = 0;
    for (const { to, at } of foe.lobs) {
      if (k >= LOBS) {
        break;
      }
      const { group, ring, fill } = this.zones[k++];
      const t = share((now - at) / LOB_FLIGHT);
      group.visible = true;
      group.position.set(to.x, -to.y, this.heightAt(to.x, to.y) + 1.5);
      group.scale.setScalar(LOB_RADIUS);
      ring.scale.setScalar(Math.max(0.05, 1 - t));
      fill.opacity = 0.26 + 0.12 * Math.sin(now / (40 + 80 * (1 - t)));
    }
    for (; k < LOBS; k++) {
      this.zones[k].group.visible = false;
    }
    let lane = 0;
    if (foe.state === "aim" || (foe.state === "charge" && foe.run)) {
      const t = foe.state === "aim" ? foe.progress(now) : 1;
      const course = foe.course();
      // (jusqu'à son nez, au bout de sa course)
      LANE.x = course.x;
      LANE.y = course.y;
      LANE.way = course.way;
      LANE.long = course.long + 58;
      this.showLane(this.lanes[lane++], LANE, CHARGE_HALF, t, now, RED);
    }
    for (const one of foe.rolls) {
      if (lane < LANES) {
        const t = share((now - one.from) / (one.at - one.from));
        this.showLane(
          this.lanes[lane++],
          one,
          ROLL_HALF,
          t,
          now,
          one.burning ? ORANGE : RED
        );
      }
    }
    for (; lane < LANES; lane++) {
      this.lanes[lane].group.visible = false;
    }
  }

  private renderBits(dt: number) {
    this.fly(this.flyingStraw, this.straws, dt, 34, 0.7, 1.4, 1.15);
    this.fly(this.flyingStone, this.stones, dt, 66, 0.8, 0.9, 1);
    this.fly(this.flyingTeeth, this.teeth, dt, 58, 0.55, 0.5, 1);
    this.fly(this.smoke, this.smokes, dt, -16, 0.75, 1.8, 0);
  }

  /** `spin` : ce qu'il tourne en volant ; 0 : une bouffée, qui grossit en montant */
  private fly(
    list: Bit[],
    mesh: InstancedMesh,
    dt: number,
    fall: number,
    fade: number,
    drag: number,
    spin: number
  ) {
    for (let k = list.length - 1; k >= 0; k--) {
      const bit = list[k];
      bit.life -= dt * fade;
      bit.vz -= fall * dt;
      bit.vx *= 1 - drag * dt;
      bit.vy *= 1 - drag * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.z += bit.vz * dt;
      if (bit.life <= 0) {
        list.splice(k, 1);
      }
    }
    mesh.visible = list.length > 0;
    if (!mesh.visible) {
      return;
    }
    for (const [k, bit] of list.entries()) {
      this.spot.set(bit.x, bit.y, bit.z);
      const size =
        spin > 0
          ? bit.size * Math.min(1, bit.life * 3)
          : bit.size * (1 + 1.6 * (1 - bit.life)) * Math.min(1, bit.life * 2);
      const angle = spin * (bit.spin + (1 - bit.life) * 9);
      this.place(mesh, k, size, size, angle, angle * 1.3);
    }
    this.hide(mesh, list.length);
  }

  dispose() {
    this.root.removeFromParent();
    this.engineGlow.dispose();
    for (const glow of this.fireGlows) {
      glow.dispose();
    }
    this.root.traverse((child) => {
      if (child instanceof InstancedMesh) {
        child.dispose();
      }
    });
    for (const one of [...this.geometries, ...this.materials]) {
      one.dispose();
    }
  }
}

const RED = new Color(DANGER);
const ORANGE = new Color("#ff8a2b");
const LANE = { x: 0, y: 0, way: 0, long: 0 };
