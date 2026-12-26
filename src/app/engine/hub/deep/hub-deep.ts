import {
  BufferGeometry,
  Fog,
  Group,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  Vector3,
} from "three";
import type { DriveActions, Racer } from "../../models/racer";
import type { SkyState } from "../time-of-day";
import { HubTalk } from "../hub-talk";
import {
  DIVE_SINK,
  DiveKeys,
  DiveWater,
  deepTop,
  diveKeys,
  diveMotion,
  divePitch,
  diveRoll,
  diveStep,
  noDiveKeys,
  stopDive,
} from "../progression/dive";
import { DeepBuilder, rgb } from "./deep-builder";
import {
  CHEST_REACH,
  DEEP_CHESTS,
  DEEP_GATES,
  DEEP_LIFTS,
  DEEP_ORIGIN,
  SEA_GATES,
  DeepGate,
  DeepZone,
  GATE_RADIUS,
  GATE_SEA_RADIUS,
  deepZoneAt,
} from "./deep-layout";
import { DEEP_FOLK, DEEP_PAGES, DeepPage, deepNpcs } from "./deep-lore";
import {
  PEARL_RINGS,
  PearlRound,
  RING_RADIUS,
  RoundMedal,
  medalRank,
  roundMedal,
} from "./deep-race";
import { deepMapRow } from "./deep-map";
import type { DeepService } from "./deep.service";
import { CITY_SHORE, START_WAY } from "./city/city-course";
import type { CityRace } from "./city/city-race";
import { CityStage } from "./city/city-view";
import { DeepView, modelGeometry } from "./deep-view";
import { whaleAt, whaleModel, whalePush } from "./deep-whale";
import { whirlGeometry } from "./deep-whirl";
import { wayTurn } from "./deep-places";

/**
 * Le grand fond, relié à l'île (hub.service.ts n'a que ses quelques branchements) : les
 * remous en mer, la descente sous un voile bleu, le kart qui plonge, la remontée par une
 * colonne de bulles. Le même décor de scène que l'île : à l'arrivée, ce qu'il y a de
 * l'île est caché, le fond montré ; au retour, l'inverse.
 */

/** Ce qui arrive et que la page raconte (un succès, une carte, un son) */
export type DeepNews =
  | { kind: "locked" }
  | { kind: "enter" }
  | { kind: "exit" }
  | { kind: "zone"; zone: DeepZone }
  | { kind: "chest"; coins: number }
  | { kind: "page"; page: DeepPage; found: number; total: number }
  | { kind: "round"; event: "start" | "ring" | "lost" }
  | {
      kind: "round-end";
      time: number;
      medal: RoundMedal | null;
      /** Une meilleure médaille qu'avant : ses pièces */
      better: boolean;
      record: boolean;
    }
  | { kind: "floor" | "bump" | "surface" };

/** Où la caméra se place (les réglages de hub.service.ts) */
export interface DeepRig {
  spriteBack: number;
  /** Derrière le kart (px, négatif), au-dessus de lui, où elle regarde devant */
  back: number;
  height: number;
  focus: number;
  /** Les yeux du pilote (null : une caméra derrière le kart) */
  eye: number | null;
  /** On regarde derrière soi */
  behind: boolean;
}

/** On le prépare quand le kart est à cette distance d'un passage (px) */
const BUILD_NEAR = 2200;
/** … ou de l'arche de la Cité engloutie, sur la plage (sa course prête la plongée) */
const CITY_NEAR = 620;
/** Le temps de préparation par image (ms) : en mer, puis pendant la descente */
const BUILD_BUDGET = 2;
const SINK_BUDGET = 10;
/** Les objets envoyés à la carte graphique par image : en mer, pendant la descente */
const WARM_COUNT = 1;
const SINK_WARM = 8;
/** Les remous se dessinent jusque-là (px) */
const WHIRL_SEEN = 2600;
/** La descente et la remontée sous le voile (s) */
const PASS_TIME = 0.85;
/** L'animation des anneaux et habitants : cachés plus loin (px) */
const FOLK_SEEN = 620;
/** Le kart plus près que ça : un habitant s'arrête et se tourne vers lui (px) */
const FOLK_LOOKS = 130;
const WHALE_SEEN = 900;

export class HubDeep {
  readonly view = new DeepView();
  /** Le kart est au fond */
  active = false;
  readonly talker = new HubTalk(deepNpcs());
  readonly round = new PearlRound();
  readonly water: DiveWater;
  /** Le voile (0..1) : la descente ou la remontée en cours */
  veil = 0;
  private readonly free = diveMotion();
  /** La course de la Cité engloutie, tant qu'on la court */
  race: CityRace | null = null;
  /** Ses balises, ses portes, son fil de lumières (city/city-view.ts) */
  private readonly city = new CityStage(this.view);
  private readonly keys: DiveKeys = noDiveKeys();
  private pass: { way: "in" | "out"; gate: DeepGate; t: number } | null = null;
  /** Le passage par où l'on vient d'arriver : à quitter avant de le reprendre */
  private held: DeepGate | null = null;
  private gate: DeepGate = DEEP_GATES[0];
  private hidden: Object3D[] = [];
  private fogWas: { near: number; far: number; color: number } | null = null;
  private zone: DeepZone | null = null;
  private readonly whirls: { gate: DeepGate; mesh: Mesh }[] = [];
  private readonly folk: {
    mesh: Mesh;
    at: Vector3;
    turn: number;
    /** Sa part de promenade (0 : à sa place, 1 : il va et vient) */
    away: number;
  }[] = [];
  /** La jeune baleine, où elle est (deep-whale.ts) */
  private whale: Mesh | null = null;
  private readonly whaleSpot = whaleAt(0, { u: 0, v: 0, h: 0, turn: 0 });
  /** Les coffres ouverts montrés : ceux de cette sauvegarde-là */
  private shownChests: ReadonlySet<string> | null = null;
  private rings: Mesh[] = [];
  private ringNext: BufferGeometry | null = null;
  private ringWait: BufferGeometry | null = null;
  private readonly whirl = whirlGeometry();
  private cameraGround = 0;
  private pull = 1;
  /** Le kart peut plonger (sinon, rien à préparer) */
  private may = false;
  private readonly local = new Vector3();
  private readonly foot = new Vector3();

  constructor(
    private readonly scene: Scene,
    private readonly save: DeepService,
    private readonly tell: (news: DeepNews) => void
  ) {
    const ground = this.view.ground;
    const { x: ox, y: oy } = DEEP_ORIGIN;
    this.water = {
      surface: ground.surface,
      floorAt: (x, y) => ground.floorAt(x - ox, y - oy),
      solid: (x, y, h) => ground.solid(x - ox, y - oy, h),
      current: (x, y, h, out) => {
        ground.current(x - ox, y - oy, h, out);
        whalePush(this.whaleSpot, x - ox, y - oy, h, out);
      },
    };
    scene.add(this.view.group);
    const light = this.view.lightMaterial;
    for (const gate of SEA_GATES) {
      const mesh = new Mesh(this.whirl, light);
      mesh.scale.z = gate.beam ?? 1;
      mesh.position.set(gate.sea.x, -gate.sea.y, 2);
      mesh.renderOrder = 7;
      this.whirls.push({ gate, mesh });
      scene.add(mesh);
    }
  }

  readonly gates = SEA_GATES;

  /** L'élan du kart : le sien, ou celui de la course */
  private get motion() {
    return this.race?.karts.of(this.race.player).motion ?? this.free;
  }

  /** La hauteur du fond sous un point de l'île (les bulles des habitants) */
  readonly heightAt = (x: number, y: number) => this.water.floorAt(x, y);

  /** Où l'on est (u, v) et ce qu'on y voit, pour les cartes ; null : pas au fond */
  where(player: Racer): { u: number; v: number; zone: DeepZone } {
    return {
      u: player.x - DEEP_ORIGIN.x,
      v: player.y - DEEP_ORIGIN.y,
      zone:
        this.zone ??
        deepZoneAt(player.x - DEEP_ORIGIN.x, player.y - DEEP_ORIGIN.y),
    };
  }

  /** En mer, l'endroit du passage par où l'on reviendrait */
  get seaSpot(): { x: number; y: number } {
    return this.gate.sea;
  }

  /**
   * Un pas du kart libre sur l'île : le passage le plus proche. Vrai pendant la
   * descente (le kart n'est plus conduit)
   */
  watch(player: Racer, may: boolean, free: boolean): boolean {
    this.may = may;
    if (this.pass) {
      this.sink(player);
      return true;
    }
    if (this.held) {
      const { x, y } = this.held.sea;
      if (Math.hypot(player.x - x, player.y - y) > GATE_SEA_RADIUS * 1.8) {
        this.held = null;
      }
      return false;
    }
    if (!free) {
      return false;
    }
    for (const gate of SEA_GATES) {
      const { x, y } = gate.sea;
      if (Math.hypot(player.x - x, player.y - y) < GATE_SEA_RADIUS) {
        this.held = gate;
        if (may) {
          this.gate = gate;
          this.pass = { way: "in", gate, t: 0 };
          this.tell({ kind: "enter" });
          return true;
        }
        this.tell({ kind: "locked" });
      }
    }
    return false;
  }

  /**
   * L'île (re)commence avec le kart là : dans des remous, pas repris aussitôt (un
   * réglage changé en pause au fond la refait, le kart à son passage)
   */
  startAt(x: number, y: number) {
    this.held =
      SEA_GATES.find(
        ({ sea }) => Math.hypot(x - sea.x, y - sea.y) < GATE_SEA_RADIUS * 1.8
      ) ?? null;
  }

  /** Aspiré par les remous : il tourne vers leur milieu, le voile monte */
  private sink(player: Racer) {
    const pass = this.pass!;
    pass.t += 1 / 60 / PASS_TIME;
    this.veil = Math.min(1, pass.t * 1.15);
    const { x, y } = pass.gate.sea;
    player.x += (x - player.x) * 0.06;
    player.y += (y - player.y) * 0.06;
    player.rotation = (player.rotation + 7) % 360;
    player.heading = player.rotation;
    if (pass.t >= 1) {
      this.arrive(player, pass.gate);
    }
  }

  /** Posé au fond, devant la colonne de bulles d'un passage */
  private arrive(player: Racer, gate: DeepGate) {
    const a = (gate.way * Math.PI) / 180;
    this.gate = gate;
    this.put(
      player,
      gate.u + Math.sin(a) * 58,
      gate.v + Math.cos(a) * 58,
      gate.way,
      34
    );
  }

  /** Le kart au fond en (u, v), à `up` px du sol (le voile finit de s'effacer) */
  put(player: Racer, u: number, v: number, way: number, up = 14) {
    this.pass = null;
    this.veil = 0;
    while (!this.prepare(50)) {
      // (arrivé avant la fin : ce qui restait à faire)
    }
    this.view.cool();
    this.shownChests = null;
    this.showChests();
    player.x = player.prevX = DEEP_ORIGIN.x + u;
    player.y = player.prevY = DEEP_ORIGIN.y + v;
    player.h = player.prevH = this.water.floorAt(player.x, player.y) + up;
    player.rotation = player.prevRotation = player.heading = way;
    player.angle = (way * Math.PI) / 180;
    player.speed = 0;
    player.accelerationLevel = 0;
    player.fallStart = -1;
    player.airborne = false;
    player.sunk = 0;
    this.cameraGround = player.h;
    this.pull = 1;
    stopDive(this.free);
    this.round.stop();
    this.view.settle();
    this.zone = null;
    if (!this.active) {
      this.active = true;
      this.show(player);
    }
  }

  /**
   * Les coffres ouverts ou non d'après la sauvegarde : une autre a pu être chargée, ou
   * la progression remise à zéro depuis la pause, le kart au fond
   */
  private showChests() {
    const open = this.save.chests();
    if (open === this.shownChests) {
      return;
    }
    this.shownChests = open;
    for (const { id } of DEEP_CHESTS) {
      this.view.setChest(id, open.has(id));
    }
  }

  /** Le fond montré à la place de l'île */
  private show(player: Racer) {
    this.hidden = [];
    const kart = player.design?.obj;
    for (const child of this.scene.children) {
      const light = child.children.some(
        (one) => (one as { isLight?: boolean }).isLight
      );
      if (
        child.visible &&
        child !== kart &&
        child !== this.view.group &&
        !light &&
        !(child as { isLight?: boolean }).isLight
      ) {
        child.visible = false;
        this.hidden.push(child);
      }
    }
    this.view.group.visible = true;
    const fog = this.scene.fog as Fog | null;
    if (fog) {
      this.fogWas = {
        near: fog.near,
        far: fog.far,
        color: fog.color.getHex(),
      };
    }
  }

  /**
   * L'île remontrée, telle qu'on l'a laissée (le kart : à celui qui appelle) ;
   * pendant la descente, elle s'arrête là (une course, un voyage qui commencent)
   */
  leave() {
    if (this.pass?.way === "in") {
      this.held = this.pass.gate;
    }
    this.may = false;
    this.pass = null;
    this.veil = 0;
    if (!this.active) {
      return;
    }
    this.active = false;
    this.round.stop();
    this.talker.reset();
    for (const child of this.hidden) {
      child.visible = true;
    }
    this.hidden = [];
    this.view.group.visible = false;
    const fog = this.scene.fog as Fog | null;
    if (fog && this.fogWas) {
      fog.near = this.fogWas.near;
      fog.far = this.fogWas.far;
      fog.color.setHex(this.fogWas.color);
    }
    this.held = this.gate;
  }

  /**
   * Un pas au fond : la conduite, les courants, ce qu'on trouve. La colonne de bulles
   * prise : le passage par où remonter, une fois le voile monté (null : on reste)
   */
  step(player: Racer, actions: DriveActions): DeepGate | null {
    this.flow();
    player.prevX = player.x;
    player.prevY = player.y;
    player.prevRotation = player.rotation;
    const pass = this.pass;
    if (pass) {
      pass.t += 1 / 60 / PASS_TIME;
      this.veil = Math.min(1, pass.t * 1.15);
      player.prevH = player.h;
      player.h = Math.min(-2, player.h + 1.3);
      player.x += (DEEP_ORIGIN.x + pass.gate.u - player.x) * 0.05;
      player.y += (DEEP_ORIGIN.y + pass.gate.v - player.y) * 0.05;
      player.rotation = (player.rotation + 4) % 360;
      player.heading = player.rotation;
      if (pass.t < 1) {
        return null;
      }
      this.pass = null;
      this.gate = pass.gate;
      return pass.gate;
    }
    const event = diveStep(
      player,
      this.motion,
      diveKeys(actions, this.keys),
      this.water,
      // (Luna Star y file un peu plus vite : race/talents.ts)
      deepTop(player.difficulty) * (player.aura ?? 1)
    );
    if (event) {
      this.tell({ kind: event });
    }
    const u = player.x - DEEP_ORIGIN.x;
    const v = player.y - DEEP_ORIGIN.y;
    this.passGates(u, v);
    this.discover(u, v, player.h);
    this.runRound(u, v, player.h);
    return null;
  }

  /** Le temps du fond avance d'un pas : ses courants, sa baleine */
  flow() {
    const ground = this.view.ground;
    ground.time += 1 / 60;
    whaleAt(ground.time, this.whaleSpot);
  }

  private passGates(u: number, v: number) {
    for (const gate of DEEP_LIFTS) {
      const d = Math.hypot(u - gate.u, v - gate.v);
      if (d < GATE_RADIUS * 0.75) {
        this.pass = { way: "out", gate, t: 0 };
        this.round.stop();
        this.tell({ kind: "exit" });
        return;
      }
    }
  }

  private discover(u: number, v: number, h: number) {
    const zone = deepZoneAt(u, v);
    // (la fosse : une fois dedans, pas en passant au-dessus)
    if (zone !== this.zone && !(zone.id === "fosse" && h > -330)) {
      this.zone = zone;
      if (this.save.add("zones", zone.id)) {
        this.tell({ kind: "zone", zone });
      }
    }
    for (const chest of DEEP_CHESTS) {
      if (
        Math.hypot(u - chest.u, v - chest.v) < CHEST_REACH &&
        Math.abs(h - this.view.ground.floorAt(chest.u, chest.v) - chest.up) <
          24 &&
        this.save.add("chests", chest.id)
      ) {
        this.showChests();
        this.tell({ kind: "chest", coins: chest.coins });
      }
    }
    for (const page of DEEP_PAGES) {
      if (
        Math.hypot(u - page.u, v - page.v) < page.r &&
        h < this.view.ground.floorAt(page.u, page.v) + 170 &&
        this.save.add("pages", page.id)
      ) {
        this.tell({
          kind: "page",
          page,
          found: this.save.pages().size,
          total: DEEP_PAGES.length,
        });
      }
    }
  }

  private runRound(u: number, v: number, h: number) {
    const round = this.round;
    const event = round.step(u, v, h, 1 / 60);
    // (sorti du village : la ronde s'arrête)
    if (round.running && this.zone?.id !== "village") {
      round.stop();
      this.tell({ kind: "round", event: "lost" });
      return;
    }
    if (event === "end") {
      const medal = roundMedal(round.time);
      const before = this.save.round(round.time);
      this.tell({
        kind: "round-end",
        time: round.time,
        medal,
        better:
          medalRank(medal) >
          medalRank(before === null ? null : roundMedal(before)),
        record: before === null || round.time < before,
      });
    } else if (event) {
      this.tell({ kind: "round", event });
    }
  }

  /**
   * Le fond préparé encore un peu (`budget` ms) : sculpté, puis ce qui bouge, puis sa
   * carte ; vrai : tout est prêt
   */
  prepare(budget: number): boolean {
    const until = performance.now() + budget;
    for (;;) {
      if (!this.view.ready) {
        this.view.build(0);
      } else if (this.folk.length < DEEP_FOLK.length) {
        this.addFolk(DEEP_FOLK[this.folk.length]);
      } else if (!this.whale) {
        const b = new DeepBuilder();
        whaleModel(b);
        this.whale = this.view.addModel(b.take()!);
      } else if (this.rings.length === 0) {
        this.addRings();
      } else if (!this.city.ready) {
        this.city.build();
      } else if (deepMapRow(this.view.ground)) {
        return true;
      }
      if (performance.now() >= until) {
        return false;
      }
    }
  }

  private addFolk(one: (typeof DEEP_FOLK)[number]) {
    const ground = this.view.ground;
    const mesh = this.view.addModel(modelGeometry(one.model));
    const at = new Vector3(
      one.u,
      -one.v,
      ground.floorAt(one.u, one.v) + one.up
    );
    mesh.position.copy(at);
    mesh.scale.setScalar(one.scale);
    mesh.rotation.z = wayTurn(one.way);
    this.folk.push({ mesh, at, turn: wayTurn(one.way), away: 0 });
  }

  private addRings() {
    this.ringNext = ringGeometry("#ffd34d", 1);
    this.ringWait = ringGeometry("#8fe6ff", 0.55);
    this.rings = PEARL_RINGS.map((ring) => {
      const mesh = this.view.addModel(this.ringWait!);
      mesh.position.set(ring.u, -ring.v, ring.h);
      mesh.rotation.z = wayTurn(ring.way);
      return mesh;
    });
  }

  /** Une image sur l'île : les remous tournent, le fond se prépare quand on approche */
  renderSea(player: Racer, dt: number) {
    if (this.active) {
      return;
    }
    let near =
      Math.hypot(player.x - CITY_SHORE.x, player.y - CITY_SHORE.y) < CITY_NEAR
        ? 0
        : Infinity;
    const may = this.may || near === 0;
    const u = this.view.uniforms;
    u.uDeepTime.value = (u.uDeepTime.value + dt) % 7200;
    u.uDeepLook.value.set(1700, 620, 0, 1);
    for (const { gate, mesh } of this.whirls) {
      const d = Math.hypot(player.x - gate.sea.x, player.y - gate.sea.y);
      near = Math.min(near, d);
      mesh.visible = d < WHIRL_SEEN;
      mesh.rotation.z += dt * 0.9;
    }
    this.view.group.visible = false;
    if (may && near < BUILD_NEAR && !this.view.warmed) {
      const sinks = this.pass !== null;
      if (this.prepare(sinks ? SINK_BUDGET : BUILD_BUDGET)) {
        this.view.warm(sinks ? SINK_WARM : WARM_COUNT);
      }
    }
  }

  /** Une image au fond : les habitants, les anneaux, l'eau */
  render(player: Racer, camera: Vector3, dt: number, day: number) {
    const kart = player.design?.obj?.position;
    if (!kart) {
      return;
    }
    this.foot.set(kart.x, kart.y, kart.z - player.zBeforeJump);
    // (en piqué, des bulles tout le long)
    const plunge = Math.max(0, -this.motion.vh - DIVE_SINK * 1.5) * 90;
    this.view.update(
      dt,
      camera,
      this.foot,
      day,
      Math.abs(player.speed) * 60 + plunge
    );
    const time = this.view.uniforms.uDeepTime.value;
    const u = kart.x - DEEP_ORIGIN.x;
    const y = kart.y + DEEP_ORIGIN.y;
    this.showChests();
    this.moveWhale(u, y);
    this.city.update(camera, dt, time, this.race);
    for (let k = 0; k < this.folk.length; k++) {
      const one = this.folk[k];
      const { mesh, at } = one;
      const du = u - at.x;
      const dy = y - at.y;
      const d = Math.hypot(du, dy);
      mesh.visible = d < FOLK_SEEN;
      if (!mesh.visible) {
        continue;
      }
      const wanted = this.stroll(one, k, time, d < FOLK_LOOKS, dt);
      const facing = d < FOLK_LOOKS ? Math.atan2(dy, du) : wanted;
      const gap =
        ((((facing - mesh.rotation.z) % (2 * Math.PI)) + 3 * Math.PI) %
          (2 * Math.PI)) -
        Math.PI;
      mesh.rotation.z += gap * (1 - Math.exp(-dt * 4));
    }
    const { next, running } = this.round;
    for (const [k, mesh] of this.rings.entries()) {
      mesh.visible = running
        ? k >= next && k < next + 3
        : k === 0 && this.zone?.id === "village";
      mesh.geometry = k === next ? this.ringNext! : this.ringWait!;
      mesh.scale.setScalar(k === next ? 1 + Math.sin(time * 5) * 0.05 : 1);
    }
    const fog = this.scene.fog as Fog | null;
    if (fog) {
      const { uDeepWater, uDeepLook } = this.view.uniforms;
      fog.color.copy(uDeepWater.value);
      fog.near = uDeepLook.value.x * 0.2;
      fog.far = uDeepLook.value.x * 1.9;
    }
  }

  /**
   * Un habitant sans visite fait les cent pas (en nageant : un petit rond) ; le kart
   * approche, il revient à sa place. Rend où il regarde
   */
  private stroll(
    one: { mesh: Mesh; at: Vector3; turn: number; away: number },
    k: number,
    time: number,
    met: boolean,
    dt: number
  ): number {
    const { stroll = 0, up, model } = DEEP_FOLK[k];
    const { mesh, at, turn } = one;
    const swims = up > 0 && model !== "tortue";
    one.away += ((met ? 0 : 1) - one.away) * (1 - Math.exp(-dt * 1.6));
    const r = stroll * one.away;
    // (en travers de son regard : jamais dans le mur derrière lui)
    const a = time * (swims ? 0.5 : 0.62) + k * 1.7;
    const side = Math.sin(a) * r;
    const ahead = swims ? Math.cos(a) * r * 0.5 : 0;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    mesh.position.set(
      at.x - sin * side + cos * ahead,
      at.y + cos * side + sin * ahead,
      at.z +
        (swims
          ? Math.sin(time * 1.6 + k) * 2.2
          : Math.abs(Math.sin(time * 5 + k)) * 0.7 * Math.min(1, r))
    );
    return stroll > 0 ? turn + Math.sign(Math.cos(a)) * 1.25 * one.away : turn;
  }

  /** La jeune baleine à sa place, cachée de loin */
  private moveWhale(u: number, y: number) {
    const { whale, whaleSpot: at } = this;
    if (whale) {
      whale.visible = Math.hypot(u - at.u, y + at.v) < WHALE_SEEN;
      whale.position.set(at.u, -at.v, at.h);
      whale.rotation.z = at.turn;
    }
  }

  /** Le kart dessiné et la caméra derrière lui */
  place(
    player: Racer,
    alpha: number,
    camera: PerspectiveCamera,
    target: Vector3,
    rig: DeepRig,
    dt: number
  ): { angle: number; pitch: number; roll: number } {
    const obj = player.design!.obj;
    const x = player.prevX + (player.x - player.prevX) * alpha;
    const y = player.prevY + (player.y - player.prevY) * alpha;
    const h = player.prevH + (player.h - player.prevH) * alpha;
    const gap = ((player.rotation - player.prevRotation + 540) % 360) - 180;
    const angle = ((player.prevRotation + gap * alpha - 90) * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const pitch = divePitch(this.motion);
    const bob = Math.sin(this.view.uniforms.uDeepTime.value * 1.9) * 0.35;
    const lift = this.motion.onFloor ? 0 : bob;
    obj.position.set(
      x - rig.spriteBack * cos,
      -y - rig.spriteBack * sin,
      // (son image et son modèle comptent depuis leur milieu, comme sur l'île)
      h + lift + player.zBeforeJump
    );
    obj.quaternion.identity();
    obj.visible = true;
    this.cameraGround += (h - this.cameraGround) * (1 - Math.exp(-dt / 0.14));
    const view = rig.behind ? -1 : 1;
    camera.up.set(0, 0, 1);
    if (rig.eye === null) {
      const back = this.clearBack(
        obj.position,
        rig,
        cos * view,
        sin * view,
        dt
      );
      camera.position.set(
        obj.position.x + back * cos * view,
        obj.position.y + back * sin * view,
        this.clearHeight(
          obj.position.x + back * cos * view,
          obj.position.y + back * sin * view,
          this.cameraGround + rig.height - Math.sin(pitch) * 5,
          h
        )
      );
      target.set(
        obj.position.x + rig.focus * cos * view,
        obj.position.y + rig.focus * sin * view,
        this.cameraGround + Math.tan(pitch * 0.7) * rig.focus * view
      );
    } else {
      camera.position.set(
        x + 2 * cos * view,
        -y + 2 * sin * view,
        obj.position.z + rig.eye
      );
      target.set(
        x + rig.focus * cos * view,
        -y + rig.focus * sin * view,
        camera.position.z - 2 + Math.tan(pitch) * rig.focus * view
      );
    }
    camera.lookAt(target);
    return { angle, pitch, roll: diveRoll(this.motion) };
  }

  /** La caméra au-dessus du sol, sous une voûte */
  private clearHeight(x: number, y: number, z: number, h: number): number {
    const floor = this.water.floorAt(x, -y) + 3;
    const roof = this.view.ground.roofAt(
      x - DEEP_ORIGIN.x,
      -y - DEEP_ORIGIN.y,
      h
    );
    return Math.max(floor, Math.min(z, roof - 4));
  }

  /** Le recul de la caméra : raccourci devant une paroi, puis rendu en douceur */
  private clearBack(
    at: Vector3,
    rig: DeepRig,
    cos: number,
    sin: number,
    dt: number
  ): number {
    let free = 1;
    for (let k = 1; k <= 4; k++) {
      const back = (rig.back * k) / 4;
      const x = at.x + back * cos;
      const y = -(at.y + back * sin);
      const z = this.cameraGround + rig.height * 0.6;
      if (this.water.floorAt(x, y) > z + 14 || this.water.solid?.(x, y, z)) {
        free = Math.max(0.3, (k - 1) / 4);
        break;
      }
    }
    this.pull =
      free < this.pull
        ? free
        : this.pull + (free - this.pull) * (1 - Math.exp(-dt * 5));
    return rig.back * this.pull;
  }

  /** La lumière du kart au fond (hub-light.ts), d'après l'heure de l'île */
  tint(sky: SkyState) {
    const { uDeepSun, uDeepAmbient, uDeepKart } = this.view.uniforms;
    const sun = uDeepSun.value;
    const lamp = Math.min(1, uDeepKart.value.w) * 0.28;
    sky.sunDir.set(0.25, 0.2, 0.95).normalize();
    sky.sun.setRGB(sun.r * 0.6, sun.g * 0.68, sun.b * 0.8);
    sky.moon.setRGB(0, 0, 0);
    const a = uDeepAmbient.value;
    sky.ambient.setRGB(a.r + lamp, a.g * 1.02 + lamp, a.b * 1.05 + lamp * 0.8);
  }

  /** Le jour (0..1) qui descend dans l'eau, d'après l'heure de l'île */
  static dayOf(sky: SkyState): number {
    return 1 - Math.min(1, Math.max(0, sky.night)) * 0.62;
  }

  /** Un lieu du fond (la console) : [u, v, cap, au-dessus du sol] */
  static spot(where: string): [number, number, number, number] | null {
    const spots: Record<string, [number, number, number, number]> = {
      ...Object.fromEntries(
        SEA_GATES.map((gate) => {
          const a = (gate.way * Math.PI) / 180;
          return [
            gate.id,
            [
              gate.u + Math.sin(a) * 58,
              gate.v + Math.cos(a) * 58,
              gate.way,
              30,
            ],
          ];
        })
      ),
      cite: [START_WAY.u, START_WAY.v, START_WAY.way, 40],
      temple: [1980, 960, 180, 16],
      galion: [2700, 1430, 145, 20],
      "sous-marin": [2960, 1640, 130, 20],
      carrefour: [1760, 1700, 180, 20],
      fosse: [1840, 2470, 80, 26],
      baleine: [1820, 2566, 84, 20],
      cloche: [905, 1095, 142, 16],
      cheminees: [2200, 2360, 200, 26],
      passage: [2370, 2560, 65, 14],
      village: [2990, 2832, 82, 14],
      ronde: [PEARL_RINGS[0].u - 60, PEARL_RINGS[0].v, 90, 22],
    };
    return spots[where] ?? null;
  }

  static readonly places = [
    ...SEA_GATES.map((gate) => gate.id as string),
    "cite",
    "temple",
    "galion",
    "sous-marin",
    "carrefour",
    "fosse",
    "baleine",
    "cloche",
    "cheminees",
    "passage",
    "village",
    "ronde",
  ];

  dispose() {
    this.leave();
    this.view.group.removeFromParent();
    for (const { mesh } of this.whirls) {
      mesh.removeFromParent();
    }
    this.whirl.dispose();
    this.ringNext?.dispose();
    this.ringWait?.dispose();
    this.city.dispose();
    this.view.dispose();
  }

  /** De quoi préparer les matières au chargement (hub.service.ts start) */
  samples(): Group {
    const group = DeepView.samples(this.view);
    group.position.copy(this.local.set(DEEP_ORIGIN.x, -DEEP_ORIGIN.y, 0));
    return group;
  }
}

/** Un anneau de perles debout, son axe selon x */
function ringGeometry(hex: string, glow: number): BufferGeometry {
  const b = new DeepBuilder();
  const color = rgb(hex);
  const n = 20;
  b.lit(glow, () => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const r = k % 5 === 0 ? 2.6 : 1.7;
      b.ball(
        0,
        Math.cos(a) * RING_RADIUS,
        Math.sin(a) * RING_RADIUS,
        r,
        r,
        r,
        6,
        color,
        4
      );
    }
  });
  return b.take()!;
}
