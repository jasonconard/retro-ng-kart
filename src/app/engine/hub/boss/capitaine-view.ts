import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  DoubleSide,
  Euler,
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
  BARRELS_MOST,
  BLAST_RADIUS,
  Capitaine,
  CapitaineEvents,
  CREW_MOST,
  DASH_HALF,
  FLING_HALF,
  IMPACT_RADIUS,
  LANE,
  LEAP_RADIUS,
  ORDER_TIME,
  RAMP_TOP,
  SABRE_WARN,
  SLASH_REACH,
  WHIRL_WARN,
} from "./capitaine";
import { CapitaineRig, Pose, still } from "./capitaine-rig";
import { Glow, glowDisc } from "./colosse-storm";
import {
  DECK_END,
  DECK_Z,
  deckZ,
  GATE,
  HULL_HALF,
  keelWay,
  onShip,
  PORTS,
  PORT_Z,
  shipPoint,
} from "./ghost-ship";
import { ramps } from "./wukong-view";
import { frameStep } from "./frame-step";

/**
 * Le Capitaine fantôme dessiné (capitaine.ts dit où il est et ce qu'il fait) : son corps
 * (capitaine-rig.ts), son équipage, ses boulets, ses barils, l'ancre et sa chaîne, la
 * grille de la rampe, la lame verte, les annonces au sol. Son navire : ghost-ship-view.ts.
 *
 * Tout est fait au début du combat (compilé avec la course) : ensuite on ne fait que
 * montrer et cacher.
 */

const SHOTS = 11;
const LINKS = 34;
const CHIPS = 90;
const PUFFS = 34;
const ZONES = 16;
const LANES = 3;
const ARROWS = 3;
/** Ce qui est à plat au sol : dessiné avant le kart, jamais par-dessus */
const FLAT_ORDER = 10;
const DANGER = "#ff4f5e";
/** À prendre, à pousser ; le couloir libre */
const GOOD = "#ffd75a";
const SAFE = "#6cffb0";
const GHOST = "#59f2a0";
/** Un baril couché roule sur son flanc, à cette hauteur (px) */
const KEG_LOW = 8.7;
const KEG_UP = 8.4;
/** Un boulet monte jusque là en vol (px) */
const BALL_TOP = 95;

const loader = new GLTFLoader();
let LOADING: Promise<GLTF | null> | null = null;

interface Zone {
  group: Group;
  tints: MeshBasicMaterial[];
  fill: MeshBasicMaterial;
  ring: Mesh;
}

interface Lane {
  group: Group;
  tints: MeshBasicMaterial[];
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

interface Crew {
  body: InstancedMesh;
  eyes: InstancedMesh;
  legs: InstancedMesh[];
  arms: InstancedMesh[];
  heap: InstancedMesh;
  /** Là où s'attachent jambes et bras (px, debout) */
  hips: Vector3[];
  shoulders: Vector3[];
}

/** Un coup se lit sur lui si longtemps (ms) */
const HURT_SHOW = 520;

const share = (t: number) => Math.min(1, Math.max(0, t));

export class CapitaineView {
  readonly root = new Group();
  private readonly rig: CapitaineRig;
  private readonly lampGlow: Glow;
  private readonly crew: Crew;
  private readonly kegs: InstancedMesh;
  private readonly fuses: InstancedMesh;
  private readonly balls: InstancedMesh;
  private readonly links: InstancedMesh;
  private readonly iron: Mesh;
  private readonly gate: Mesh;
  private readonly gateLook: MeshBasicMaterial;
  private readonly blades: Mesh[] = [];
  private readonly arrows: InstancedMesh;
  private readonly chips: InstancedMesh;
  private readonly puffs: InstancedMesh;
  private readonly wisps: InstancedMesh;
  private readonly flashes: { glow: Glow; at: Vector3; since: number }[] = [];
  private readonly zones: Zone[] = [];
  private readonly lanes: Lane[] = [];
  private readonly flying: Bit[] = [];
  private readonly smoke: Bit[] = [];
  private readonly flames: Bit[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: (MeshBasicMaterial | MeshToonMaterial)[] = [];
  private readonly cloth: MeshToonMaterial;
  private readonly lit: MeshBasicMaterial;
  /** Son manteau à lui : il blanchit sous un coup, pas ceux des marins */
  private readonly skin: MeshToonMaterial;
  private readonly disc: BufferGeometry;
  private readonly edge: BufferGeometry;
  private readonly strip: BufferGeometry;
  private readonly matrix = new Matrix4();
  private readonly base = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3(1, 1, 1);
  private readonly turn = new Quaternion();
  private readonly euler = new Euler(0, 0, 0, "ZXY");
  private readonly fist = new Vector3();
  private readonly rest = still();
  private readonly floor: number;
  private readonly keel: number;
  private last = -1;
  private nextFlash = 0;
  private wisping = 0;

  static load(): Promise<GLTF | null> {
    LOADING ??= loader
      .loadAsync("assets/models/boss-capitaine.glb")
      .catch((error: unknown) => {
        console.error(error);
        LOADING = null;
        return null;
      });
    return LOADING;
  }

  constructor(
    scene: Scene,
    private readonly foe: Capitaine,
    model: GLTF,
    heightAt: (x: number, y: number) => number
  ) {
    const { arena } = foe;
    this.floor = arena.floor ?? heightAt(arena.x, arena.y);
    this.keel = keelWay(arena);
    this.cloth = this.own(
      new MeshToonMaterial({
        vertexColors: true,
        gradientMap: ramps().cloth,
        side: DoubleSide,
      })
    );
    this.skin = this.own(this.cloth.clone());
    this.lit = this.own(
      new MeshBasicMaterial({ vertexColors: true, fog: false })
    );
    this.disc = this.keep(new CircleGeometry(1, 26));
    this.edge = this.keep(new RingGeometry(0.92, 1, 30));
    this.strip = this.keep(new PlaneGeometry(1, 1));
    this.rig = new CapitaineRig(this.root, model, this.skin, this.lit);
    const part = (name: string) => this.part(model, name);
    const place = (name: string) => {
      const at = model.scene.getObjectByName(name)?.position ?? new Vector3();
      return new Vector3(at.x, -at.z, at.y);
    };
    this.crew = {
      body: this.instances(part("Marin_body"), CREW_MOST),
      eyes: this.instances(part("Marin_eyes"), CREW_MOST, this.lit),
      legs: ["L", "R"].map((side) =>
        this.instances(part("Marin_leg" + side), CREW_MOST)
      ),
      arms: ["L", "R"].map((side) =>
        this.instances(part("Marin_arm" + side), CREW_MOST)
      ),
      heap: this.instances(part("Marin_heap"), CREW_MOST),
      hips: ["L", "R"].map((side) => place("Marin_leg" + side)),
      shoulders: ["L", "R"].map((side) => place("Marin_arm" + side)),
    };
    const kegs = BARRELS_MOST + CREW_MOST;
    this.kegs = this.instances(part("Baril"), kegs);
    const cone = this.keep(new ConeGeometry(1, 2, 5));
    cone.rotateX(Math.PI / 2);
    cone.translate(0, 0, 1);
    this.fuses = this.instances(cone, kegs, this.plain("#ffd46b"));
    this.wisps = this.instances(cone, 26, this.plain("#4ff0a0"));
    this.balls = this.instances(part("Boulet"), SHOTS);
    this.links = this.instances(part("Maillon"), LINKS);
    this.iron = this.single(part("Ancre"), this.cloth);
    this.iron.rotation.order = "ZXY";
    this.gateLook = this.own(
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        side: DoubleSide,
      })
    );
    this.gate = this.single(part("Grille"), this.gateLook);
    const foot = shipPoint(arena, (GATE.from + GATE.to) / 2, 0);
    this.gate.position.set(
      foot.x,
      -foot.y,
      this.floor + deckZ((GATE.from + GATE.to) / 2)
    );
    this.gate.rotation.z = this.keel;
    const crescent = this.keep(blade());
    const edgeLook = this.own(
      new MeshBasicMaterial({
        color: SAFE,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
      })
    );
    for (let k = 0; k < 2; k++) {
      this.blades.push(this.single(crescent, edgeLook));
    }
    const arrow = this.keep(chevron());
    this.arrows = this.instances(
      arrow,
      BARRELS_MOST * ARROWS,
      this.own(
        new MeshBasicMaterial({
          color: GOOD,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          side: DoubleSide,
        })
      )
    );
    this.arrows.renderOrder = 6 - FLAT_ORDER;
    this.chips = this.instances(part("Eclat"), CHIPS);
    this.puffs = this.instances(
      this.keep(new SphereGeometry(1, 7, 5)),
      PUFFS,
      this.own(
        new MeshToonMaterial({
          color: "#e8e4dc",
          emissive: "#4a4650",
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
        })
      )
    );
    for (let k = 0; k < ZONES; k++) {
      this.zones.push(this.zone());
    }
    for (let k = 0; k < LANES; k++) {
      this.lanes.push(this.lane());
    }
    const glow = this.keep(glowDisc());
    this.lampGlow = new Glow(this.root, glow, GHOST);
    for (let k = 0; k < 4; k++) {
      this.flashes.push({
        glow: new Glow(this.root, glow, k % 2 ? "#ffb347" : "#ffe9a0"),
        at: new Vector3(),
        since: -Infinity,
      });
    }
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

  private plain(color: string): MeshBasicMaterial {
    return this.own(new MeshBasicMaterial({ color, fog: false }));
  }

  /** La géométrie d'un objet du modèle, debout (haut en z) */
  private part(gltf: GLTF, name: string): BufferGeometry {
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

  private single(
    geometry: BufferGeometry,
    material: MeshToonMaterial | MeshBasicMaterial
  ): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  private flat(
    geometry: BufferGeometry,
    opacity: number,
    order: number,
    parent: Object3D,
    tints: MeshBasicMaterial[] | null
  ): Mesh {
    const material = this.own(
      new MeshBasicMaterial({
        color: tints ? DANGER : "#ffffff",
        transparent: true,
        opacity,
        depthWrite: false,
        side: DoubleSide,
      })
    );
    tints?.push(material);
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order - FLAT_ORDER;
    parent.add(mesh);
    return mesh;
  }

  /** Une annonce ronde au sol : son fond, son bord, un anneau qui se resserre */
  private zone(): Zone {
    const group = new Group();
    const tints: MeshBasicMaterial[] = [];
    const fill = this.flat(this.disc, 0.3, 5, group, tints);
    this.flat(this.edge, 0.95, 6, group, tints);
    const ring = this.flat(this.edge, 0.8, 6, group, null);
    group.visible = false;
    this.root.add(group);
    return { group, tints, fill: fill.material as MeshBasicMaterial, ring };
  }

  /** Un couloir annoncé : son fond, ses bords, une barre qui avance */
  private lane(): Lane {
    const group = new Group();
    const tints: MeshBasicMaterial[] = [];
    const fill = this.flat(this.strip, 0.25, 5, group, tints);
    fill.position.y = 0.5;
    for (const side of [-1, 1]) {
      const line = this.flat(this.strip, 0.95, 6, group, tints);
      line.position.set(side * 0.48, 0.5, 0);
      line.scale.x = 0.05;
    }
    const bar = this.flat(this.strip, 0.7, 6, group, null);
    bar.scale.y = 0.02;
    group.visible = false;
    this.root.add(group);
    return { group, tints, fill: fill.material as MeshBasicMaterial, bar };
  }

  // ---- Ce qui vient d'arriver ----

  moved(events: CapitaineEvents, now: number) {
    const { foe, floor } = this;
    if (events.fired !== null) {
      const at = shipPoint(foe.arena, PORTS[events.fired], HULL_HALF + 18);
      this.flash(at, floor + PORT_Z, now);
      this.puff(at, floor + PORT_Z, 4, 1);
    }
    if (events.splashed) {
      this.puff(events.splashed, floor + 2, 4, 1);
      this.burst(events.splashed, floor, 4, 0.8);
    }
    if (events.thudded) {
      this.puff(events.thudded, floor + 1, 3, 0.7);
    }
    if (events.hulled) {
      this.flash(events.hulled, floor + events.hulled.z, now);
      this.burst(events.hulled, floor + events.hulled.z, 26, 1.7);
      this.puff(events.hulled, floor + events.hulled.z, 7, 1.7);
    }
    if (events.blasted) {
      this.flash(events.blasted, floor + events.blasted.z + 8, now);
      this.burst(events.blasted, floor + events.blasted.z, 16, 1.2);
      this.puff(events.blasted, floor + events.blasted.z, 7, 1.5);
    }
    if (events.raised) {
      this.puff(events.raised, floor + 1, 3, 0.8);
    }
    if (events.boned) {
      this.burst(events.boned, floor + 8, 8, 0.9);
    }
    if (events.landed || events.planted || events.lodged) {
      const at = events.landed ?? events.planted ?? events.lodged!;
      this.puff(at, floor + foe.z + 1, 8, 1.4);
      this.burst(at, floor + foe.z, 8, 1);
    }
    if (events.hurt) {
      const z = floor + events.hurt.z;
      this.flash(events.hurt, z + 26, now);
      this.burst(events.hurt, z + 26, 26, 1.5);
      this.wisp(events.hurt, z + 14, 18);
    }
    if (events.parried) {
      this.burst(events.parried, floor + events.parried.z + 20, 6, 0.7);
      this.wisp(events.parried, floor + events.parried.z + 16, 4);
    }
    if (events.blinked) {
      this.wisp(events.blinked, floor + foe.z, 9);
    }
    if (events.phaseUp || events.gusted) {
      this.wisp(foe, floor + foe.z + 6, 10);
    }
    if (events.died) {
      this.wisp(foe, floor + foe.z + 6, 20);
    }
  }

  private flash(at: { x: number; y: number }, z: number, now: number) {
    const one = this.flashes[this.nextFlash++ % this.flashes.length];
    one.at.set(at.x, -at.y, z);
    one.since = now;
  }

  private burst(
    at: { x: number; y: number },
    z: number,
    count: number,
    big: number
  ) {
    this.scatter(this.flying, CHIPS, at, z, count, big, 20, 1);
  }

  private puff(
    at: { x: number; y: number },
    z: number,
    count: number,
    big: number
  ) {
    this.scatter(this.smoke, PUFFS, at, z, count, big * 2.4, 12, 0.3);
  }

  private wisp(at: { x: number; y: number }, z: number, count: number) {
    this.scatter(this.flames, 26, at, z, count, 1.7, 5, 0.9);
  }

  private scatter(
    list: Bit[],
    most: number,
    { x, y }: { x: number; y: number },
    z: number,
    count: number,
    big: number,
    wide: number,
    lift: number
  ) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const out = wide * (0.5 + Math.random() * 2);
      if (list.length >= most) {
        list.shift();
      }
      list.push({
        x,
        y: -y,
        z: z + Math.random() * 5,
        vx: Math.cos(a) * out,
        vy: Math.sin(a) * out,
        vz: (16 + Math.random() * 40) * lift,
        size: (0.8 + Math.random() * 1.2) * big,
        life: 1,
        spin: Math.random() * 6,
      });
    }
  }

  render(now: number, camera: Vector3 | null) {
    const dt = frameStep(now, this.last);
    this.last = now;
    this.renderBody(now, dt, camera);
    this.renderAnchor(now);
    this.renderCrew(now);
    this.renderKegs(now);
    this.renderBalls(now);
    this.renderGate(now);
    this.renderBlades(now);
    this.renderZones(now);
    this.renderLanes(now);
    this.renderBits(dt);
    for (const { glow, at, since } of this.flashes) {
      const t = (now - since) / 320;
      glow.show(at.x, at.y, at.z, 16 + 26 * t, t < 1 ? 1 - t : 0, camera);
    }
  }

  /** Les lumières de son navire : elles s'éteignent avec lui */
  shipLights(now: number): number {
    return this.foe.state === "dead"
      ? 1 - share((now - this.foe.since) / 1900)
      : 1;
  }

  // ---- Lui ----

  private renderBody(now: number, dt: number, camera: Vector3 | null) {
    const { foe, rig, floor } = this;
    const rate = this.pose(now, rig.want);
    rig.settle(dt, rate);
    // (touché : il se cabre et blanchit, un instant)
    const hurt = 1 - share((now - foe.hurtAt) / HURT_SHOW);
    rig.flinch = foe.state === "dead" ? 0 : hurt * hurt;
    this.skin.color.setScalar(1 + 2.4 * rig.flinch);
    const there = foe.shown(now);
    // (mort : il salue, puis monte et s'efface dans sa flamme)
    const gone =
      foe.state === "dead" ? share((now - foe.since - 1700) / 1700) : 0;
    const wide = Math.max(0.001, there * (1 - gone * gone));
    rig.stand(
      foe.x,
      foe.y,
      floor + foe.z + gone * 30,
      foe.facing,
      wide,
      Math.max(0.001, 1 + 0.5 * (1 - there) + 0.7 * gone),
      now
    );
    if (dt > 0 && (gone > 0 || foe.state === "tumble") && gone < 1) {
      this.wisping += dt;
      if (this.wisping > 0.06) {
        this.wisping = 0;
        this.wisp(foe, floor + foe.z + 20 * Math.random() + gone * 30, 1);
      }
    }
    // Sa lampe : elle bat, et s'enflamme quand on peut le toucher
    const open = foe.open(now);
    const beat = open
      ? 0.75 + 0.25 * Math.sin(now / 90)
      : 0.34 + 0.05 * Math.sin(now / 400);
    this.spot.setFromMatrixPosition(rig.lamp.matrixWorld);
    this.lampGlow.show(
      this.spot.x,
      this.spot.y,
      this.spot.z,
      ((open ? 34 : 15) + 30 * rig.flinch) * wide,
      Math.min(1, beat + rig.flinch) * wide,
      camera
    );
  }

  /** Sa posture du moment ; rend à quelle vitesse il la prend (par seconde) */
  private pose(now: number, want: Pose): number {
    const { foe } = this;
    Object.assign(want, this.rest);
    const breath = Math.sin(now / 560);
    want.rise = 1.2 * breath;
    want.lean = 0.04 + 0.03 * breath;
    want.wideL = 0.14;
    want.wideR = 0.2 + 0.03 * breath;
    want.foreL = want.foreR = -0.35;
    want.armR = -0.1;
    want.blade = 0.8;
    want.look = 0.12 * Math.sin(now / 900);
    const age = now - foe.since;
    const t = foe.progress(now);
    switch (foe.state) {
      case "order": {
        // (le sabre levé ; il l'abat, les canons partent)
        const chop = age > ORDER_TIME - 80;
        want.armR = chop ? -1.25 : -2.9;
        want.foreR = chop ? -0.1 : -0.25;
        want.blade = chop ? 1.35 : 1.5;
        want.lean = chop ? 0.28 : -0.14;
        want.nod = chop ? 0 : -0.2;
        return chop ? 26 : 8;
      }
      case "kick":
      case "roll": {
        const swing = t > 0.3;
        want.armL = swing ? -1.7 : 0.9;
        want.wideL = 0.5;
        want.twist = swing ? -0.5 : 0.5;
        want.lean = swing ? 0.3 : -0.12;
        return swing ? 20 : 12;
      }
      case "call": {
        want.armL = -2.8;
        want.foreL = -0.3 + 0.2 * Math.sin(now / 60);
        want.nod = -0.35;
        want.lean = -0.12;
        want.rise = 5 * Math.sin(t * Math.PI);
        return 9;
      }
      case "tumble": {
        want.lean = -0.9;
        want.armL = want.armR = -1.7;
        want.wideL = want.wideR = 1.1;
        want.sway = 0.5 * Math.sin(now / 90);
        return 14;
      }
      case "dazed":
      case "stunned": {
        // (à genoux dans sa flamme, sa tête tourne)
        want.rise = -11;
        want.lean = 0.42 + 0.05 * Math.sin(now / 300);
        want.sway = 0.1 * Math.sin(now / 260);
        want.nod = 0.3 + 0.12 * Math.sin(now / 190);
        want.look = 0.35 * Math.sin(now / 240);
        want.armL = want.armR = -0.45;
        want.foreL = want.foreR = -0.1;
        want.blade = 1.2;
        return 9;
      }
      case "gust": {
        want.lean = age < 350 ? -0.35 : 0.4;
        want.nod = age < 350 ? -0.4 : -0.15;
        want.armL = want.armR = age < 350 ? 0.7 : -1.2;
        want.wideL = want.wideR = 1;
        want.rise = 4;
        return 13;
      }
      case "leap": {
        want.armL = want.armR = -2.3;
        want.wideL = want.wideR = 0.55;
        want.lean = t < 0.6 ? -0.2 : 0.35;
        want.blade = 1.1;
        return 10;
      }
      case "whirl": {
        // (penché loin de l'ancre, le bras tendu sur le côté)
        const grown = share(age / WHIRL_WARN);
        want.wideL = 1.5;
        want.armL = -0.35;
        want.foreL = 0;
        want.sway = -0.26 * grown;
        want.lean = -0.08;
        want.wideR = 0.8;
        want.rise = 3;
        return 12;
      }
      case "fling": {
        want.armL = 1.25;
        want.wideL = 0.5;
        want.twist = 0.75;
        want.lean = -0.22;
        want.armR = -0.9;
        return 9;
      }
      case "flung": {
        want.armL = -1.6;
        want.foreL = 0;
        want.twist = -0.5;
        want.lean = 0.42;
        return 26;
      }
      case "planted": {
        // (il tire, par secousses)
        const pull = Math.sin(now / 130);
        want.armL = want.armR = -1.25 + 0.12 * pull;
        want.foreL = want.foreR = -0.45 - 0.2 * pull;
        want.lean = -0.32 - 0.14 * pull;
        want.nod = 0.15;
        want.blade = 1.5;
        want.sway = 0.05 * Math.sin(now / 90);
        return 15;
      }
      case "yank": {
        const pull = share(t / 0.45);
        want.armL = want.armR = -1.5 + 1.9 * (t > 0.45 ? 1 : 0);
        want.lean = t > 0.45 ? -0.55 : 0.2 + 0.1 * pull;
        want.twist = t > 0.45 ? 0.5 : 0;
        return 18;
      }
      case "sabre": {
        const cut = age > SABRE_WARN - 60;
        want.armR = -1.45;
        want.wideR = cut ? -0.7 : 1.35;
        want.foreR = 0;
        want.blade = 1.45;
        want.twist = cut ? 0.7 : -0.75;
        want.lean = cut ? 0.25 : -0.05;
        return cut ? 30 : 8;
      }
      case "dash": {
        want.lean = 0.5;
        want.armR = 0.75;
        want.foreR = -0.9;
        want.blade = 0.2;
        want.nod = -0.4;
        want.armL = -0.8;
        want.rise = -4 + 0.8 * Math.sin(now / 40);
        return 9;
      }
      case "charge": {
        want.lean = 0.75;
        want.armR = -1.35;
        want.foreR = 0;
        want.blade = 0.6;
        want.nod = -0.6;
        want.armL = 0.9;
        want.rise = -3;
        return 26;
      }
      case "lodged": {
        // (la lame dans le pont : il s'arc-boute)
        const pull = Math.sin(now / 105);
        want.lean = 0.62 - 0.12 * pull;
        want.armR = -0.75 - 0.1 * pull;
        want.armL = -0.9 - 0.1 * pull;
        want.wideL = -0.3;
        want.foreR = -0.1;
        want.blade = 1.6;
        want.rise = -8;
        want.nod = -0.2;
        return 18;
      }
      case "phase": {
        const roar = Math.sin(share(t * 1.1) * Math.PI);
        want.lean = 0.04 - 0.35 * roar;
        want.nod = -0.5 * roar + 0.03 * Math.sin(now / 30);
        want.armL = -0.6 * roar;
        want.wideL = 0.14 + 1.1 * roar;
        want.wideR = 0.2 + 1.1 * roar;
        want.rise = 7 * roar;
        return 9;
      }
      case "dead": {
        // (un dernier salut, la main au chapeau)
        const salute = age > 500;
        want.lean = salute ? -0.06 : 0.45;
        want.armL = salute ? -2.35 : -0.3;
        want.wideL = salute ? 0.25 : 0.2;
        want.foreL = salute ? -1.5 : -0.2;
        want.nod = salute ? 0.12 : 0.4;
        want.blade = 1.3;
        want.rise = salute ? 2 : -9;
        want.look = 0;
        return 6;
      }
      default: {
        return 6;
      }
    }
  }

  // ---- L'ancre et sa chaîne ----

  private renderAnchor(now: number) {
    const { foe, floor, iron, links } = this;
    const shown = foe.phaseShown === 2 && foe.state !== "dead";
    iron.visible = links.visible = shown;
    if (!shown) {
      return;
    }
    this.fist.setFromMatrixPosition(this.rig.fist.matrixWorld);
    const out = foe.chain > 0 && foe.state !== "fling";
    let ex: number;
    let ey: number;
    let ez: number;
    if (out) {
      // (son anneau, un peu en deçà : ses pattes au bout du couloir)
      ex = foe.iron.x - Math.sin(foe.iron.way) * 13;
      ey = -(foe.iron.y - Math.cos(foe.iron.way) * 13);
      ez = floor + Math.max(4, foe.iron.z);
      this.euler.set(
        foe.state === "planted" || foe.state === "yank" ? 0.55 : 0,
        0,
        foe.iron.way
      );
    } else {
      // (elle pend à son poing)
      ex = this.fist.x;
      ey = this.fist.y;
      ez = Math.max(floor + foe.z + 25, this.fist.z - 4);
      this.euler.set(Math.PI / 2 + 0.08 * Math.sin(now / 420), 0, foe.facing);
    }
    iron.position.set(ex, ey, ez);
    iron.quaternion.setFromEuler(this.euler);
    const { x, y, z } = this.fist;
    const long = Math.hypot(ex - x, ey - y, ez - z);
    const count = out ? LINKS : 2;
    const way = Math.atan2(ey - y, ex - x) - Math.PI / 2;
    const slack = out && foe.state !== "planted" ? long * 0.05 : 0;
    const tilt = Math.atan2(ez - z, Math.hypot(ex - x, ey - y) || 0.01);
    const big = Math.max(0.9, Math.min(1.5, long / count / 5.6));
    for (let k = 0; k < LINKS; k++) {
      const t = (k + 0.5) / count;
      const on = k < count;
      this.spot.set(
        x + (ex - x) * t,
        y + (ey - y) * t,
        Math.max(floor + 1.5, z + (ez - z) * t - slack * 4 * t * (1 - t))
      );
      this.euler.set(tilt, k % 2 ? Math.PI / 2 : 0, way);
      this.turn.setFromEuler(this.euler);
      this.size.setScalar(on ? big : 0);
      links.setMatrixAt(
        k,
        this.matrix.compose(this.spot, this.turn, this.size)
      );
    }
    links.instanceMatrix.needsUpdate = true;
  }

  // ---- Son équipage ----

  private renderCrew(now: number) {
    const { foe, crew, floor } = this;
    for (let k = 0; k < CREW_MOST; k++) {
      const one = foe.crew[k];
      const down = one?.state === "down";
      const age = one ? now - one.since : 0;
      const grown =
        one?.state === "rise" ? share(age / (one.until - one.since)) : 1;
      const up = one && !down ? 1.25 : 0;
      const step = one ? one.walked / 7 : 0;
      this.spot.set(
        one?.x ?? 0,
        one ? -one.y : 0,
        floor - 27 * (1 - grown) + Math.abs(Math.sin(step)) * 1.2
      );
      this.euler.set(0, 0.06 * Math.sin(step), one?.facing ?? 0);
      this.turn.setFromEuler(this.euler);
      this.size.setScalar(up);
      this.base.compose(this.spot, this.turn, this.size);
      crew.body.setMatrixAt(k, this.base);
      crew.eyes.setMatrixAt(k, this.base);
      const swing = Math.sin(step) * 0.6;
      for (const side of [0, 1]) {
        this.limb(crew.legs[side], k, crew.hips[side], side ? -swing : swing);
        let arm = side ? -0.2 - swing * 0.5 : -0.2 + swing * 0.5;
        if (one?.bearer && one.state !== "rise") {
          arm = -2.5;
        } else if (one?.state === "slash" && side === 1) {
          const t = age / (one.until - one.since);
          arm = t < 0.8 ? -2.6 : -0.3;
        } else if (one?.state === "rise") {
          arm = -2.7 + 0.3 * Math.sin(now / 70 + k);
        }
        this.limb(crew.arms[side], k, crew.shoulders[side], arm);
      }
      // (en morceaux : le tas s'enfonce dans le sable à la fin)
      const left = one && down ? share((one.until - now) / 900) : 0;
      const fell = one && down ? share(age / 160) : 0;
      this.spot.set(one?.x ?? 0, one ? -one.y : 0, floor - 6 * (1 - left));
      this.size.setScalar(left > 0 ? 1.25 * fell : 0);
      this.euler.set(0, 0, k * 1.7);
      this.turn.setFromEuler(this.euler);
      crew.heap.setMatrixAt(
        k,
        this.matrix.compose(this.spot, this.turn, this.size)
      );
    }
    for (const mesh of [
      crew.body,
      crew.eyes,
      crew.heap,
      ...crew.legs,
      ...crew.arms,
    ]) {
      mesh.visible = foe.crew.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Un membre d'un marin, tourné à son articulation */
  private limb(mesh: InstancedMesh, k: number, at: Vector3, angle: number) {
    // (devant : -y du modèle debout)
    this.euler.set(angle, 0, 0);
    this.turn.setFromEuler(this.euler);
    this.size.setScalar(1);
    this.matrix.compose(at, this.turn, this.size).premultiply(this.base);
    mesh.setMatrixAt(k, this.matrix);
  }

  // ---- Ses barils, ses boulets ----

  private renderKegs(now: number) {
    const { foe, floor, kegs, fuses } = this;
    const most = kegs.count;
    let k = 0;
    const put = (
      x: number,
      y: number,
      z: number,
      lie: number,
      way: number,
      rolled: number,
      size: number,
      spark: number
    ) => {
      this.spot.set(x, -y, z);
      // (couché, il roule autour de son axe, en travers de sa route)
      this.euler.set(rolled, lie ? Math.PI / 2 : 0, way);
      this.turn.setFromEuler(this.euler);
      this.size.setScalar(size);
      kegs.setMatrixAt(k, this.matrix.compose(this.spot, this.turn, this.size));
      this.spot.z += (lie ? 7 : 11) * size;
      this.euler.set(0, 0, now / 90 + k);
      this.turn.setFromEuler(this.euler);
      this.size.set(spark * 1.6, spark * 1.6, spark * 2.6);
      fuses.setMatrixAt(
        k,
        this.matrix.compose(this.spot, this.turn, this.size)
      );
      k++;
    };
    for (const one of foe.barrels) {
      if (k >= most) {
        break;
      }
      const sits = one.state === "sit";
      const lie = one.state === "roll" || one.state === "loose";
      const age = now - one.since;
      const left = one.fuse - now;
      // (près de sauter : il gonfle, de plus en plus vite)
      const swell =
        sits && left < 1500 ? 0.12 * Math.abs(Math.sin(left / 75)) : 0;
      const spark = 1 + 0.35 * Math.sin(now / 38 + k);
      const spin = lie ? age / 60 : sits ? 0 : age / 110;
      const low = lie ? KEG_LOW : KEG_UP;
      put(
        one.x,
        one.y,
        floor + (one.state === "fly" && age < 0 ? foe.z + 24 : one.z) + low,
        lie ? 1 : 0,
        one.way,
        spin,
        1.12 + swell,
        spark
      );
    }
    for (const one of foe.crew) {
      if (one.bearer && one.state !== "down" && k < most) {
        const grown =
          one.state === "rise"
            ? share((now - one.since) / (one.until - one.since))
            : 1;
        const flare = one.state === "flare" ? 1.9 : 1;
        put(
          one.x,
          one.y,
          floor + 40 - 27 * (1 - grown),
          0,
          one.facing,
          0,
          0.92 + (flare > 1 ? 0.1 * Math.abs(Math.sin(now / 45)) : 0),
          flare * (1 + 0.3 * Math.sin(now / 38 + k))
        );
      }
    }
    kegs.visible = fuses.visible = k > 0;
    while (k < most) {
      put(0, 0, 0, 0, 0, 0, 0, 0);
    }
    kegs.instanceMatrix.needsUpdate = true;
    fuses.instanceMatrix.needsUpdate = true;
  }

  private renderBalls(now: number) {
    const { foe, balls, floor } = this;
    let k = 0;
    this.turn.identity();
    for (const shot of foe.shots) {
      if (now < shot.at || k >= SHOTS) {
        continue;
      }
      const t = share((now - shot.at) / (shot.lands - shot.at));
      const from = shipPoint(foe.arena, PORTS[shot.port], HULL_HALF + 14);
      this.spot.set(
        from.x + (shot.to.x - from.x) * t,
        -(from.y + (shot.to.y - from.y) * t),
        floor + PORT_Z * (1 - t) + BALL_TOP * 4 * t * (1 - t) + 3
      );
      this.size.setScalar(1.25);
      balls.setMatrixAt(
        k++,
        this.matrix.compose(this.spot, this.turn, this.size)
      );
    }
    balls.visible = k > 0;
    this.size.setScalar(0);
    for (; k < SHOTS; k++) {
      balls.setMatrixAt(
        k,
        this.matrix.compose(this.spot, this.turn, this.size)
      );
    }
    balls.instanceMatrix.needsUpdate = true;
  }

  // ---- La grille, la lame verte ----

  private renderGate(now: number) {
    const { foe, gate } = this;
    const age = share((now - foe.shutSince) / 600);
    const up = foe.shut ? age : 1 - age;
    gate.visible = up > 0.01;
    gate.scale.set(1, 1, Math.max(0.01, up));
    this.gateLook.opacity = (0.62 + 0.14 * Math.sin(now / 210)) * up;
  }

  private renderBlades(now: number) {
    const { foe } = this;
    const at = foe.bladeAt(now);
    let k = 0;
    if (at !== null) {
      for (const lane of [-1, 0, 1]) {
        if (lane === foe.sabre.free) {
          continue;
        }
        const mesh = this.blades[k++];
        const { x, y } = shipPoint(foe.arena, at, lane * LANE);
        mesh.visible = true;
        mesh.position.set(x, -y, this.floor + deckZ(at) + 1);
        mesh.rotation.z =
          this.keel + (foe.sabre.to > foe.sabre.from ? 0 : Math.PI);
        mesh.scale.set(LANE, 13, 21 + 3 * Math.sin(now / 45 + lane));
      }
    }
    for (; k < this.blades.length; k++) {
      this.blades[k].visible = false;
    }
  }

  // ---- Les annonces ----

  private renderZones(now: number) {
    const { foe, zones, floor } = this;
    let k = 0;
    const show = (
      at: { x: number; y: number },
      radius: number,
      t: number,
      good = false
    ) => {
      if (k >= zones.length) {
        return;
      }
      const zone = zones[k++];
      zone.group.visible = true;
      zone.group.position.set(at.x, -at.y, floor + 1.5 + k * 0.02);
      zone.group.scale.setScalar(radius);
      zone.ring.scale.setScalar(Math.max(0.05, 1 - share(t)));
      for (const tint of zone.tints) {
        tint.color.set(good ? GOOD : DANGER);
      }
      zone.fill.opacity = good
        ? 0.16
        : 0.26 + 0.12 * Math.sin(now / (40 + 80 * (1 - share(t))));
    };
    const landing = foe.landing();
    if (landing) {
      show(landing, LEAP_RADIUS, foe.progress(now));
    }
    for (const shot of foe.shots) {
      show(
        shot.to,
        IMPACT_RADIUS,
        (now - shot.from) / (shot.lands - shot.from)
      );
    }
    for (const one of foe.crew) {
      const t = (now - one.since) / (one.until - one.since);
      switch (one.state) {
        case "slash": {
          show(one, SLASH_REACH, t);

          break;
        }
        case "flare": {
          show(one, BLAST_RADIUS, t);

          break;
        }
        case "rise": {
          show(one, 12, t, true);

          break;
        }
        // No default
      }
    }
    for (const one of foe.barrels) {
      if (one.state === "fly") {
        show(one.to, 16, (now - one.since) / (one.until - one.since), true);
      } else if (one.state === "sit" && one.fuse - now < 1500) {
        show(one, BLAST_RADIUS, 1 - (one.fuse - now) / 1500);
      }
    }
    for (; k < zones.length; k++) {
      zones[k].group.visible = false;
    }
    this.renderArrows(now);
  }

  /** Autour d'un baril posé, des chevrons montrent vers où le pousser : les canons */
  private renderArrows(now: number) {
    const { foe, arrows, floor } = this;
    let k = 0;
    for (const one of foe.barrels) {
      if (one.state !== "sit" || k + ARROWS > arrows.count) {
        continue;
      }
      const { s } = onShip(foe.arena, one.x, one.y);
      let port: number = PORTS[0];
      for (const other of PORTS) {
        if (Math.abs(other - s) < Math.abs(port - s)) {
          port = other;
        }
      }
      const to = shipPoint(foe.arena, port, HULL_HALF);
      const way = Math.atan2(to.x - one.x, to.y - one.y);
      for (let i = 0; i < ARROWS; i++) {
        const out = 19 + i * 11;
        const beat = (now / 700 - i * 0.2) % 1;
        this.spot.set(
          one.x + Math.sin(way) * out,
          -(one.y + Math.cos(way) * out),
          floor + 1.8
        );
        this.euler.set(0, 0, way);
        this.turn.setFromEuler(this.euler);
        this.size.setScalar(5.4 + 2.6 * Math.max(0, 1 - beat * 2));
        arrows.setMatrixAt(
          k++,
          this.matrix.compose(this.spot, this.turn, this.size)
        );
      }
    }
    arrows.visible = k > 0;
    this.size.setScalar(0);
    for (; k < arrows.count; k++) {
      arrows.setMatrixAt(
        k,
        this.matrix.compose(this.spot, this.turn, this.size)
      );
    }
    arrows.instanceMatrix.needsUpdate = true;
  }

  private showLane(
    lane: Lane,
    at: { x: number; y: number },
    z: number,
    way: number,
    long: number,
    half: number,
    t: number,
    now: number,
    good = false
  ) {
    lane.group.visible = long > 4;
    lane.group.position.set(at.x, -at.y, z + 1.6);
    // (le long de sa course : y du dessin vers (sin, -cos))
    lane.group.rotation.z = way + Math.PI;
    lane.group.scale.set(half * 2, long, 1);
    lane.bar.position.y = share(t);
    lane.bar.visible = !good;
    for (const tint of lane.tints) {
      tint.color.set(good ? SAFE : DANGER);
    }
    lane.fill.opacity = good
      ? 0.2
      : 0.16 + 0.2 * share(t) + 0.06 * Math.sin(now / 60);
  }

  private renderLanes(now: number) {
    const { foe, lanes, floor } = this;
    let k = 0;
    const { state } = foe;
    if (state === "fling" || state === "flung" || state === "yank") {
      const t = state === "fling" ? foe.progress(now) : 1;
      const { way, long } = foe.iron;
      this.showLane(lanes[k++], foe, floor, way, long, FLING_HALF, t, now);
    }
    const deck = floor + DECK_Z;
    if (state === "dash" || state === "charge") {
      const { from, to, t: side } = foe.run;
      const at = shipPoint(foe.arena, from, side);
      this.showLane(
        lanes[k++],
        at,
        deck,
        this.keel + (to > from ? 0 : Math.PI),
        Math.abs(to - from) + DASH_HALF,
        DASH_HALF,
        state === "dash" ? foe.progress(now) : 1,
        now
      );
    }
    if (state === "sabre") {
      const clip = (s: number) => Math.min(DECK_END, Math.max(RAMP_TOP + 4, s));
      const [from, to] = [clip(foe.sabre.from), clip(foe.sabre.to)];
      const t = (now - foe.since) / SABRE_WARN;
      for (const side of [-1, 0, 1]) {
        this.showLane(
          lanes[k++],
          shipPoint(foe.arena, from, side * LANE),
          deck,
          this.keel + (to > from ? 0 : Math.PI),
          Math.abs(to - from),
          LANE / 2 - 1,
          t,
          now,
          side === foe.sabre.free
        );
      }
    }
    for (; k < LANES; k++) {
      lanes[k].group.visible = false;
    }
  }

  // ---- Les éclats, la fumée, les flammèches ----

  private renderBits(dt: number) {
    this.fly(this.flying, dt, 90, 0.9, 0.9);
    this.fly(this.smoke, dt, -5, 1.1, 2.4);
    this.fly(this.flames, dt, -30, 0.9, 1.2);
    const lists: [InstancedMesh, Bit[]][] = [
      [this.chips, this.flying],
      [this.puffs, this.smoke],
      [this.wisps, this.flames],
    ];
    for (const [mesh, list] of lists) {
      for (let k = 0; k < mesh.count; k++) {
        const bit = list[k];
        this.spot.set(bit?.x ?? 0, bit?.y ?? 0, bit?.z ?? 0);
        const fade = bit ? Math.min(1, bit.life * 2.5) : 0;
        const size = bit ? bit.size * fade : 0;
        this.euler.set(0, 0, bit ? bit.spin + bit.z / 7 : 0);
        this.turn.setFromEuler(this.euler);
        if (mesh === this.chips) {
          this.size.set(size * 2, size * 2, size * 2);
        } else if (mesh === this.puffs) {
          this.size.setScalar(size * (1 + 2 * (1 - (bit?.life ?? 1))));
        } else {
          this.size.set(size, size, size * 2.4);
        }
        mesh.setMatrixAt(
          k,
          this.matrix.compose(this.spot, this.turn, this.size)
        );
      }
      mesh.visible = list.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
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
      bit.z = Math.max(this.floor + 0.5, bit.z + bit.vz * dt);
      if (bit.life <= 0) {
        list.splice(k, 1);
      }
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.lampGlow.dispose();
    for (const { glow } of this.flashes) {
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

function shape(spots: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(spots), 3)
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** La lame verte (large de 1 en x, haute de 1) : un croissant qui avance vers -y */
function blade(): BufferGeometry {
  const spots: number[] = [];
  const index: number[] = [];
  const cuts = 8;
  for (let k = 0; k <= cuts; k++) {
    const f = k / cuts;
    const x = f - 0.5;
    const bow = -Math.sin(f * Math.PI);
    const tall = 0.25 + 0.75 * Math.sin(f * Math.PI) ** 0.7;
    spots.push(
      x,
      bow * 0.4 + 0.6,
      0,
      x,
      bow,
      tall * 0.55,
      x,
      bow * 0.5 + 0.7,
      tall
    );
    if (k < cuts) {
      const a = k * 3;
      index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      index.push(a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
    }
  }
  return shape(spots, index);
}

/** Un chevron plat (rayon 1), pointe vers -y */
function chevron(): BufferGeometry {
  return shape(
    [
      0, -0.7, 0, 0.9, 0.2, 0, 0.9, 0.7, 0, 0, -0.1, 0, -0.9, 0.7, 0, -0.9, 0.2,
      0,
    ],
    [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]
  );
}
