import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Fog,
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
import {
  BLOCK_FLIGHT,
  BLOCK_RADIUS,
  BLOCK_TOP,
  CHARGE_HALF,
  Colosse,
  ColosseEvents,
  FALL_SHOW,
  FIRES,
  POUND_RADIUS,
  ROCKS,
  SLIDE_HALF,
} from "./colosse";
import { ColosseRig, Pose, still } from "./colosse-rig";
import { Glow, glowDisc, StormView } from "./colosse-storm";
import { FROST_MAX } from "./frost-floor";
import { ramps } from "./wukong-view";
import { frameStep } from "./frame-step";

/**
 * Le Colosse de givre dessiné (colosse.ts dit où il est et ce qu'il fait) : son corps
 * articulé (colosse-rig.ts), son cœur et sa lueur, ses rochers, ses feux, ses blocs, les
 * plaques de verglas, les annonces au sol, le blizzard (colosse-storm.ts).
 *
 * Tout est fait au début du combat (compilé avec la course) : ensuite on ne fait que
 * montrer et cacher.
 */

const FAR_DISTANCE = 420;
const BLOCKS = 9;
const CHIPS = 110;
const PUFFS = 46;
const FLAMES = 3;
const LANES = 4;
/** Ce qui est à plat au sol : dessiné avant le kart, jamais par-dessus */
const FLAT_ORDER = 10;
const DANGER = "#ff4f5e";
const FROSTING = "#5cc8ff";
const HEART_COLOR = "#ff58d2";
const FIRE_COLOR = "#ff9a3c";
/** Son cœur au sol : à cette hauteur, si grand */
const HEART_LOW = 11;
const HEART_BIG = 1.35;

const loader = new GLTFLoader();
let LOADING: Promise<ColosseModels | null> | null = null;

export interface ColosseModels {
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

const share = (t: number) => Math.min(1, Math.max(0, t));

export class ColosseView {
  readonly root = new Group();
  private readonly rig: ColosseRig;
  private readonly heart: Mesh;
  private readonly heartGlow: Glow;
  private readonly storm: StormView;
  private readonly rocks: InstancedMesh[];
  private readonly rubble: InstancedMesh;
  private readonly fires: InstancedMesh;
  private readonly flames: InstancedMesh;
  private readonly embers: Glow[] = [];
  private readonly blocks: InstancedMesh;
  private readonly chips: InstancedMesh;
  private readonly puffs: InstancedMesh;
  private readonly plates: InstancedMesh;
  private readonly rims: InstancedMesh;
  private readonly zones: Zone[] = [];
  private readonly lanes: Lane[] = [];
  private readonly flying: Bit[] = [];
  private readonly clouds: Bit[] = [];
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
  private readonly tilt = new Quaternion();
  private readonly up = new Vector3(0, 0, 1);
  private readonly upright = new Quaternion().setFromAxisAngle(
    new Vector3(1, 0, 0),
    Math.PI / 2
  );
  private readonly rest = still();
  private last = -1;
  private brokenSince = Number.NaN;
  private blizzard = 0;

  static load(): Promise<ColosseModels | null> {
    LOADING ??= Promise.all([
      loader.loadAsync("assets/models/boss-colosse.glb"),
      loader.loadAsync("assets/models/boss-colosse-far.glb"),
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
    private readonly foe: Colosse,
    models: ColosseModels,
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
    this.rig = new ColosseRig(
      this.root,
      models.near,
      models.far,
      this.cloth,
      lit
    );
    const core = models.near.scene.getObjectByName("Coeur") as Mesh | undefined;
    this.heart = new Mesh(core?.geometry ?? new BufferGeometry(), lit);
    this.heart.frustumCulled = false;
    this.root.add(this.heart);
    const model = (name: string) => this.model(models.near, name);
    this.rocks = [0, 1].map((k) =>
      this.instances(model(`Roche_${k}`), Math.ceil(ROCKS / 2))
    );
    this.rubble = this.instances(model("Gravats"), ROCKS);
    this.fires = this.instances(model("Brasero"), FIRES);
    const cone = this.keep(new ConeGeometry(1, 2, 6));
    cone.rotateX(Math.PI / 2);
    cone.translate(0, 0, 1);
    const flame = this.own(new MeshBasicMaterial({ fog: false }));
    this.flames = this.instances(cone, FIRES * FLAMES, flame);
    const tones = ["#ff7a2e", "#ffb13d", "#ffe48a"].map(
      (one) => new Color(one)
    );
    for (let k = 0; k < FIRES * FLAMES; k++) {
      this.flames.setColorAt(k, tones[k % FLAMES]);
    }
    this.blocks = this.instances(model("Bloc"), BLOCKS);
    this.chips = this.instances(model("Eclat"), CHIPS);
    const snow = this.own(
      new MeshToonMaterial({
        color: "#f2f8ff",
        emissive: "#41506a",
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      })
    );
    this.puffs = this.instances(
      this.keep(new SphereGeometry(1, 8, 6)),
      PUFFS,
      snow
    );
    this.plates = this.instances(this.keep(icePlate()), FROST_MAX);
    const frosting = this.own(
      new MeshBasicMaterial({
        color: FROSTING,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        side: DoubleSide,
      })
    );
    this.rims = this.instances(this.edge, FROST_MAX, frosting);
    this.rims.renderOrder = 4 - FLAT_ORDER;
    for (let k = 0; k < 6; k++) {
      this.zones.push(this.zone());
    }
    for (let k = 0; k < LANES; k++) {
      this.lanes.push(this.lane());
    }
    const glow = this.keep(glowDisc());
    for (let k = 0; k < FIRES; k++) {
      this.embers.push(new Glow(this.root, glow, FIRE_COLOR));
    }
    this.heartGlow = new Glow(this.root, glow, HEART_COLOR);
    this.storm = new StormView(this.root);
    scene.add(this.root);
    this.render(foe.since, null, null);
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

  private flat(
    geometry: BufferGeometry,
    color: string,
    opacity: number,
    order: number,
    parent: Object3D
  ): Mesh {
    const material = this.own(
      new MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: DoubleSide,
      })
    );
    const mesh = new Mesh(geometry, material);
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

  /** Ce qui vient d'arriver (un pas) : éclats, neige soulevée */
  moved(events: ColosseEvents) {
    const { foe } = this;
    if (events.stepped || events.skidded) {
      this.dust(foe.x, foe.y, events.skidded ? 10 : 4, 1);
    }
    if (events.smashed) {
      this.burst(events.smashed, 16, 5, 1);
      this.dust(events.smashed.x, events.smashed.y, 5, 0.8);
    }
    if (events.shattered) {
      this.burst(events.shattered, 14, 6, 0.9);
    }
    if (events.pounded) {
      const at = foe.fists();
      this.burst(at, 18, 3, 1);
      this.dust(at.x, at.y, 12, 1.4);
    }
    if (events.crashed) {
      this.burst(foe, 46, 60, 1.9);
      this.burst(events.crashed, 20, 16, 1.4);
      this.dust(events.crashed.x, events.crashed.y, 14, 1.8);
      this.dust(foe.x, foe.y, 14, 1.8);
    }
    if (events.hurt) {
      this.burst(events.hurt, 24, 10, 1.1);
    }
    if (events.rebuilt || events.howled || events.regrown) {
      const at = events.regrown ?? foe;
      this.dust(at.x, at.y, 10, 1.3);
    }
    if (events.died) {
      this.burst(foe.heart, 50, 12, 1.6);
      this.dust(foe.heart.x, foe.heart.y, 16, 1.6);
    }
  }

  private burst(
    at: { x: number; y: number },
    count: number,
    z: number,
    big: number
  ) {
    this.scatter(this.flying, CHIPS, at, count, z, big, 1);
  }

  private dust(x: number, y: number, count: number, big: number) {
    this.scatter(this.clouds, PUFFS, { x, y }, count, 3, big * 1.7, 0.35);
  }

  private scatter(
    list: Bit[],
    most: number,
    { x, y }: { x: number; y: number },
    count: number,
    z: number,
    big: number,
    lift: number
  ) {
    const ground = this.heightAt(x, y);
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const out = 14 + Math.random() * 46;
      if (list.length >= most) {
        list.shift();
      }
      list.push({
        x,
        y: -y,
        z: ground + z * (0.3 + Math.random() * 0.9),
        vx: Math.cos(a) * out,
        vy: Math.sin(a) * out,
        vz: (16 + Math.random() * 42) * lift,
        size: (0.9 + Math.random() * 1.7) * big,
        life: 1,
        spin: Math.random() * 6,
      });
    }
  }

  /** `kart` : là où est le joueur (px de la carte) */
  render(
    now: number,
    camera: Vector3 | null,
    kart: { x: number; y: number } | null
  ) {
    const dt = frameStep(now, this.last);
    this.last = now;
    this.renderBody(now, dt, camera);
    this.renderHeart(now, camera);
    this.renderRocks(now);
    this.renderFires(now, camera);
    this.renderBlocks(now);
    this.renderFrost(now);
    this.renderZones(now);
    this.renderBits(dt);
    this.blizzard = this.foe.storm;
    const back =
      camera && kart
        ? Math.hypot(
            camera.x - kart.x,
            camera.y + kart.y,
            camera.z - this.heightAt(kart.x, kart.y)
          )
        : 90;
    this.storm.render(now, this.blizzard, this.foe.sight(), back, camera);
  }

  /** Le blizzard qu'il fait (0..1) */
  get storming(): number {
    return this.blizzard;
  }

  /** Le blizzard dans la brume d'une scène de l'île (après le temps qu'il fait) */
  haze(fog: Fog) {
    this.storm.haze(fog, this.blizzard);
  }

  // ---- Son corps ----

  private renderBody(now: number, dt: number, camera: Vector3 | null) {
    const { foe, rig } = this;
    const { state } = foe;
    const ground = this.heightAt(foe.x, foe.y);
    const far =
      camera !== null &&
      Math.hypot(camera.x - foe.x, camera.y + foe.y) > FAR_DISTANCE;
    const down = state === "fallen" || state === "flee" || state === "dead";
    if (!down) {
      const rate = this.pose(now, rig.want);
      rig.settle(dt, rate);
      rig.stand(foe.x, foe.y, ground, foe.facing);
      this.brokenSince = Number.NaN;
      if (state === "rebuild") {
        rig.gather(foe.progress(now), far, now);
      } else {
        rig.whole(far);
      }
      return;
    }
    if (Number.isNaN(this.brokenSince)) {
      // (d'où il était, un instant plus tôt : ses morceaux partent de là ; mort, il
      // l'était déjà)
      this.brokenSince = foe.since;
      rig.stand(foe.fell.x, foe.fell.y, ground, foe.facing);
      rig.shatter(foe.fell.x, foe.fell.y, foe.fell.way, this.heightAt);
    }
    rig.tumble(share((now - this.brokenSince) / (FALL_SHOW * 1.3)), far);
  }

  /** Sa posture du moment ; rend à quelle vitesse il la prend (par seconde) */
  private pose(now: number, want: Pose): number {
    const { foe } = this;
    Object.assign(want, this.rest);
    const breath = Math.sin(now / 620);
    want.lean = 0.05 + 0.025 * breath;
    want.wideL = want.wideR = 0.08 + 0.02 * breath;
    want.foreL = want.foreR = -0.2;
    const t = foe.progress(now);
    switch (foe.state) {
      case "walk": {
        this.stride(want, foe.walked / 24, 0.42);
        want.lean = 0.14;
        return 14;
      }
      case "lift": {
        // (un bloc arraché au sol, porté au-dessus de sa tête)
        const up = share(t * 1.5);
        want.lean = 0.5 * (1 - up) - 0.12 * up;
        want.armL = want.armR = -0.6 - 2.1 * up;
        want.foreL = want.foreR = -0.35;
        want.nod = -0.25 * up;
        want.drop = -5 * (1 - up);
        return 9;
      }
      case "throw": {
        want.lean = 0.42;
        want.armL = want.armR = -0.9;
        return t < 0.4 ? 26 : 5;
      }
      case "slide": {
        // (son poing de glace pris loin derrière, puis poussé au ras du sol)
        const push = share((t - 0.86) / 0.14);
        want.armR = 1.05 - 2 * push;
        want.wideR = 0.25;
        want.armL = -0.5;
        want.lean = 0.3 + 0.25 * push;
        want.sway = -0.12;
        want.drop = -5;
        want.legL = -0.5;
        want.legR = 0.35;
        want.kneeL = 0.5;
        return push > 0 ? 34 : 7;
      }
      case "pound": {
        const slam = t > 0.86;
        want.armL = want.armR = slam ? -0.95 : -2.75;
        want.lean = slam ? 0.62 : -0.2;
        want.nod = slam ? 0.2 : -0.3;
        want.drop = slam ? -7 : 1.5;
        return slam ? 32 : 6;
      }
      case "aim": {
        // (tête basse, il gratte le sol, de plus en plus vite)
        const scrape = Math.sin((now - foe.since) / (150 - 60 * t));
        want.lean = 0.5 + 0.12 * t;
        want.nod = -0.35;
        want.armL = want.armR = 0.55;
        want.wideL = want.wideR = 0.35;
        want.legR = 0.2 + 0.4 * scrape;
        want.kneeR = 0.45;
        want.drop = -3;
        return 10;
      }
      case "charge": {
        this.stride(want, foe.walked / 34, 0.85);
        want.lean = 0.66;
        want.nod = -0.45;
        want.armL = 0.7;
        want.armR = 0.5;
        return 24;
      }
      case "skid": {
        want.lean = -0.16;
        want.armL = want.armR = -0.7;
        want.wideL = want.wideR = 0.75;
        want.legL = -0.45;
        want.legR = -0.3;
        want.drop = -4;
        return 11;
      }
      case "howl":
      case "phase": {
        const roar = Math.sin(share(t * 1.1) * Math.PI);
        const shiver = Math.sin(now / 32) * 0.03 * roar;
        want.lean = 0.05 - 0.36 * roar;
        want.nod = -0.6 * roar + shiver;
        want.armL = want.armR = -0.5 * roar;
        want.wideL = want.wideR = 0.1 + 1.15 * roar + shiver;
        want.foreL = want.foreR = -0.7 * roar;
        return 9;
      }
      default: {
        return 6;
      }
    }
  }

  private stride(want: Pose, steps: number, wide: number) {
    const swing = Math.sin(steps * Math.PI);
    want.legL = swing * wide;
    want.legR = -swing * wide;
    want.kneeL = Math.max(0, swing) * wide;
    want.kneeR = Math.max(0, -swing) * wide;
    want.armL = -swing * wide * 0.8;
    want.armR = swing * wide * 0.6;
    want.sway = swing * wide * 0.12;
    want.drop = -Math.abs(swing) * wide * 5;
  }

  // ---- Son cœur ----

  private renderHeart(now: number, camera: Vector3 | null) {
    const { foe, heart, rig } = this;
    rig.chest.matrixWorld.decompose(this.spot, this.turn, this.size);
    const age = now - foe.since;
    const beat = 1 + 0.1 * Math.max(0, Math.sin(now / (foe.bare ? 95 : 210)));
    let out = 0;
    switch (foe.state) {
      case "fallen":
      case "flee": {
        out = share(age / (FALL_SHOW * 0.7));

        break;
      }
      case "dead": {
        out = 1;

        break;
      }
      case "rebuild": {
        out = 1 - share((foe.progress(now) - 0.45) / 0.3);

        break;
      }
      // No default
    }
    const { x, y } = foe.heart;
    const hop = foe.state === "flee" ? Math.abs(Math.sin(now / 105)) * 7 : 0;
    const high = Math.sin(out * Math.PI) * 24;
    const px = this.spot.x + (x - this.spot.x) * out;
    const py = this.spot.y + (-y - this.spot.y) * out;
    const low = this.heightAt(x, y) + HEART_LOW + hop;
    const pz = this.spot.z + (low - this.spot.z) * out + high;
    // (touché : il se tasse ; mort : il éclate et s'éteint)
    const hurt = Math.exp(-Math.max(0, now - foe.hurtAt) / 160);
    const gone = foe.state === "dead" ? 1 - share(age / 900) : 1;
    const scale = (1 + (HEART_BIG - 1) * out) * beat * (1 - 0.35 * hurt) * gone;
    heart.visible = scale > 0.02;
    heart.position.set(px, py, pz);
    heart.scale.setScalar(Math.max(0.001, scale));
    this.tilt.setFromAxisAngle(this.up, foe.bare ? now / 300 : foe.facing);
    heart.quaternion.copy(this.tilt).multiply(this.upright);
    const glow = foe.glow(now);
    const pulse = 0.85 + 0.15 * Math.sin(now / 130);
    // (dans le blizzard, on ne voit plus que lui : plus large, plus vif)
    const reach = 17 + 15 * glow + 24 * foe.storm;
    const strong = (0.2 + 0.5 * glow + 0.4 * foe.storm) * gone * pulse;
    this.heartGlow.show(px, py, pz, reach * (gone || 0.001), strong, camera);
  }

  // ---- Ses rochers, ses feux ----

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

  private renderRocks(now: number) {
    for (const [k, rock] of this.foe.rocks.entries()) {
      const { x, y } = rock;
      const ground = this.heightAt(x, y);
      const grown = rock.back > 0 ? 0 : share((now - rock.up) / 700) ** 0.6;
      this.spot.set(x, -y, ground - 34 * (1 - grown) - 1);
      const mesh = this.rocks[k % 2];
      this.place(mesh, k >> 1, grown > 0 ? 1 : 0, grown > 0 ? 1 : 0, k * 1.9);
      this.spot.z = ground - 0.3;
      this.place(this.rubble, k, rock.back > 0 ? 1 : 0, undefined, k);
    }
    for (const mesh of [...this.rocks, this.rubble]) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private renderFires(now: number, camera: Vector3 | null) {
    const { foe } = this;
    for (const [k, fire] of foe.fires.entries()) {
      const ground = this.heightAt(fire.x, fire.y);
      this.spot.set(fire.x, -fire.y, ground);
      this.place(this.fires, k, 1.2, 1.2, k);
      const age = share((now - fire.since) / 350);
      const burning = fire.lit ? age : 1 - age;
      const flare = fire.lit
        ? 1 + 0.8 * Math.exp(-Math.max(0, now - fire.since) / 260)
        : 1;
      for (let i = 0; i < FLAMES; i++) {
        const flick = Math.sin(now / (63 + i * 17) + k * 2 + i * 1.7);
        const wide = (6.6 - i * 1.9) * burning * (1 + 0.06 * flick);
        const tall = (9.4 - i * 2.1) * burning * flare * (1 + 0.16 * flick);
        this.spot.set(fire.x, -fire.y, ground + 19 + i * 0.6);
        this.place(this.flames, k * FLAMES + i, wide, tall, now / 400 + i);
      }
      // (éteint : une braise qui bat, pour le retrouver dans la neige)
      const ember = 0.55 + 0.3 * Math.sin(now / 260 + k);
      const strong = fire.lit ? 0.42 * burning : ember * foe.storm;
      this.embers[k].show(
        fire.x,
        -fire.y,
        ground + 26,
        fire.lit ? 30 * flare : 19,
        strong,
        camera
      );
    }
    this.fires.instanceMatrix.needsUpdate = true;
    this.flames.instanceMatrix.needsUpdate = true;
  }

  // ---- Ses blocs ----

  private renderBlocks(now: number) {
    const { foe } = this;
    let k = 0;
    // (porté au-dessus de sa tête, arraché au sol)
    if (foe.state === "lift") {
      const up = share(foe.progress(now) * 1.5);
      this.rig.grasp.matrixWorld.decompose(this.spot, this.turn, this.size);
      const ground = this.heightAt(foe.x, foe.y);
      const front = 34 * (1 - up);
      this.spot.x += Math.sin(foe.facing) * front;
      this.spot.y -= Math.cos(foe.facing) * front;
      this.spot.z = ground + (this.spot.z - ground) * up + 4;
      this.place(this.blocks, k++, 0.5 + 1.2 * up, undefined, foe.facing);
    }
    // (son poing au ras du sol : le bloc qu'il va pousser)
    for (const slide of foe.slides) {
      const grown = share((now - slide.from) / 500);
      const x = slide.x + Math.sin(slide.way) * slide.gone;
      const y = slide.y + Math.cos(slide.way) * slide.gone;
      this.spot.set(x, -y, this.heightAt(x, y) + 9 * grown);
      if (k < BLOCKS) {
        this.place(
          this.blocks,
          k++,
          1.45 * grown,
          undefined,
          slide.way + slide.gone / 30
        );
      }
    }
    for (const block of foe.blocks) {
      if (now < block.at || k >= BLOCKS) {
        continue;
      }
      const t = share((now - block.at) / BLOCK_FLIGHT);
      const { from, to } = block;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const start = 128 * (1 - t);
      this.spot.set(
        x,
        -y,
        this.heightAt(x, y) + start + BLOCK_TOP * 4 * t * (1 - t) + 6
      );
      this.place(this.blocks, k++, 1.75, undefined, now / 180);
    }
    this.spot.set(0, 0, 0);
    for (; k < BLOCKS; k++) {
      this.place(this.blocks, k, 0);
    }
    this.blocks.instanceMatrix.needsUpdate = true;
  }

  // ---- Le sol ----

  private renderFrost(now: number) {
    const { list } = this.foe.frost;
    for (let k = 0; k < FROST_MAX; k++) {
      const one = list[k];
      if (!one) {
        this.spot.set(0, 0, 0);
        this.place(this.plates, k, 0);
        this.place(this.rims, k, 0);
        continue;
      }
      const taking = share((now - one.from) / Math.max(1, one.at - one.from));
      const melting = share((one.until - now) / 1100);
      const ground = this.heightAt(one.x, one.y);
      this.spot.set(one.x, -one.y, ground + 0.5 + k * 0.012);
      const wide = one.r * (0.15 + 0.85 * taking) * (0.25 + 0.75 * melting);
      this.place(this.plates, k, wide, 1, one.x + one.y);
      this.spot.z = ground + 1;
      this.place(this.rims, k, taking < 1 ? one.r : 0, 1);
    }
    this.plates.instanceMatrix.needsUpdate = true;
    this.rims.instanceMatrix.needsUpdate = true;
  }

  private showZone(
    zone: Zone,
    x: number,
    y: number,
    radius: number,
    t: number,
    now: number
  ) {
    zone.group.visible = true;
    zone.group.position.set(x, -y, this.heightAt(x, y) + 1.5);
    zone.group.scale.setScalar(radius);
    zone.ring.scale.setScalar(Math.max(0.05, 1 - t));
    zone.fill.opacity = 0.26 + 0.12 * Math.sin(now / (40 + 80 * (1 - t)));
  }

  private showLane(
    lane: Lane,
    at: { x: number; y: number; way: number; long: number },
    half: number,
    t: number,
    now: number
  ) {
    lane.group.visible = at.long > 4;
    lane.group.position.set(at.x, -at.y, this.heightAt(at.x, at.y) + 1.4);
    // (le long de sa course : y du dessin vers (sin, -cos))
    lane.group.rotation.z = at.way + Math.PI;
    lane.group.scale.set(half * 2, at.long, 1);
    lane.bar.position.y = share(t);
    lane.fill.opacity = 0.16 + 0.2 * share(t) + 0.06 * Math.sin(now / 60);
  }

  private renderZones(now: number) {
    const { foe } = this;
    let k = 0;
    for (const block of foe.blocks) {
      if (k < this.zones.length - 1) {
        const t = share((now - block.at) / BLOCK_FLIGHT);
        this.showZone(
          this.zones[k++],
          block.to.x,
          block.to.y,
          BLOCK_RADIUS,
          t,
          now
        );
      }
    }
    if (foe.state === "pound") {
      const at = foe.fists();
      this.showZone(
        this.zones[k++],
        at.x,
        at.y,
        POUND_RADIUS,
        foe.progress(now),
        now
      );
    }
    for (; k < this.zones.length; k++) {
      this.zones[k].group.visible = false;
    }
    let lane = 0;
    if (foe.state === "aim" || (foe.state === "charge" && foe.run)) {
      const t = foe.state === "aim" ? foe.progress(now) : 1;
      this.showLane(this.lanes[lane++], foe.course(), CHARGE_HALF, t, now);
    }
    for (const slide of foe.slides) {
      if (lane < LANES) {
        const t = share((now - slide.from) / (slide.at - slide.from));
        this.showLane(this.lanes[lane++], slide, SLIDE_HALF, t, now);
      }
    }
    for (; lane < LANES; lane++) {
      this.lanes[lane].group.visible = false;
    }
  }

  // ---- Les éclats, la neige soulevée ----

  private renderBits(dt: number) {
    this.fly(this.flying, dt, 62, 0.8, 0.9);
    this.fly(this.clouds, dt, 4, 1.3, 2.4);
    for (let k = 0; k < CHIPS; k++) {
      const bit = this.flying[k];
      this.spot.set(bit?.x ?? 0, bit?.y ?? 0, bit?.z ?? 0);
      const size = bit ? bit.size * Math.min(1, bit.life * 3) * 1.6 : 0;
      this.place(this.chips, k, size, size, bit ? bit.spin + bit.z / 5 : 0);
    }
    for (let k = 0; k < PUFFS; k++) {
      const bit = this.clouds[k];
      this.spot.set(bit?.x ?? 0, bit?.y ?? 0, bit?.z ?? 0);
      const size = bit
        ? bit.size * (1 + 2.2 * (1 - bit.life)) * Math.min(1, bit.life * 2)
        : 0;
      this.place(this.puffs, k, size * 1.5, size);
    }
    this.chips.visible = this.flying.length > 0;
    this.puffs.visible = this.clouds.length > 0;
    this.chips.instanceMatrix.needsUpdate = true;
    this.puffs.instanceMatrix.needsUpdate = true;
  }

  private fly(
    list: Bit[],
    dt: number,
    fall: number,
    fade: number,
    drag: number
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
  }

  dispose() {
    this.root.removeFromParent();
    this.storm.dispose();
    this.heartGlow.dispose();
    for (const ember of this.embers) {
      ember.dispose();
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

/** Une plaque de verglas (rayon 1) : un bord blanc dentelé, un cœur bleu, des fêlures */
export function icePlate(): BufferGeometry {
  const sides = 26;
  const spots: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const tone = (code: string) => new Color(code);
  const rings: [number, Color, number][] = [
    [0, tone("#9adcf7"), 0],
    [0.46, tone("#6fc0ea"), 0.1],
    [0.84, tone("#a8e2fa"), 0.05],
    [1, tone("#f4fbff"), 0.05],
  ];
  for (const [k, [r, color, rough]] of rings.entries()) {
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + (k % 2 ? 0.12 : 0);
      const own = r * (1 - rough + rough * Math.sin(s * 5.3 + k * 2.1));
      spots.push(Math.cos(a) * own, Math.sin(a) * own, 0);
      // (des fêlures claires, une pointe sur quatre)
      const bright = k > 0 && s % 5 === k ? 1.25 : 1;
      colors.push(
        Math.min(1, color.r * bright),
        Math.min(1, color.g * bright),
        Math.min(1, color.b * bright)
      );
    }
  }
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let s = 0; s < sides; s++) {
      const a = k * sides + s;
      const b = k * sides + ((s + 1) % sides);
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(spots), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colors), 3)
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
