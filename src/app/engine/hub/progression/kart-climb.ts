import { Object3D, PerspectiveCamera, Scene, Vector3 } from "three";
import type { Actions } from "../../ai/ai-driver";
import { MoveAction, Racer } from "../../models/racer";
import { canyonCrags } from "../canyon/canyon-layout";
import { brumevaseCrags } from "../brumevase/brumevase-layout";
import { toriiCrags } from "../torii/torii-layout";
import { fairCrags } from "../fair/fair-layout";
import { kermesseCrags } from "../kermesse/kermesse-layout";
import { relayCrags } from "../relay/relay-layout";
import { blackCrags } from "../eastcoast/black-layout";
import { cargoCrags } from "../eastcoast/cargo-layout";
import { canopyCrags } from "../canopy/canopy-layout";
import { airportCrags } from "../airport/airport-layout";
import { meteoriteCrags } from "../meteorite/meteorite-layout";
import { stadiumCrags } from "../stadium/stadium-layout";
import { balloonCrags } from "../balloons/balloons-layout";
import { bayouCrags } from "../bayou/bayou-layout";
import { orreryCrags } from "../orrery/orrery-layout";
import { golfCrags } from "../golf/golf-layout";
import { sandwormCrags } from "../sandworm/sandworm-layout";
import { ixcaluneCrags, ixcaluneRail } from "../ixcalune/ixcalune-layout";
import { museumCrags } from "../museum/museum-layout";
import { wingCrags } from "../museum/cup-wing";
import { pillarCrags } from "../treasures/hideouts";
import { CLIMB_WALLS } from "./climb-places";
import { CLIMB_SITES, siteCrags } from "./climb-sites";
import { ClimbSitesView } from "./climb-sites-view";
import { frostCrags } from "./frost-runs";
import { FrostRunsView } from "./frost-runs-view";
import { ClimbRig, layOnWall } from "./climb-rig";
import { ClimbView } from "./climb-view";
import { TREE_WALLS } from "../oldtree/old-tree";
import { SANCTUARY_WALLS } from "../sanctuary/sanctuary";
import {
  CLAW_REACH,
  Climber,
  ClimbEvent,
  ClimbWall,
  Crag,
  CragGround,
  wallAxes,
  wallTop,
} from "./climber";

/** Les griffes sortent (rentrent) en ce temps (ms) */
const CLAWS_TIME = 220;
/** Une marche de rocher plus haute (px) est un mur */
const CRAG_STEP = 8;
/** La clé des rochers de l'île dans `crags` ; celle d'une arène de boss */
const ISLAND = "island";
const ARENA = "arena";
/** … celle d'un mur qui n'est là que pendant un combat (la cascade de la Carpe) */
const FIGHT = "fight";
const SITES = "sites";
const FROST = "frost";
const CANYON = "canyon";
const BRUMEVASE = "brumevase";
const TORIIS = "toriis";
const FAIR = "foire";
const KERMESSE = "kermesse";
const GOLF = "golf";
const SANDWORM = "dormeur";
const IXCALUNE = "ixcalune";
const CARGO = "cargo";
const BLACK = "cote-noire";
const CANOPY = "hautebranche";
const RELAY = "relais";
const ORRERY = "planetaire";
const METEORITE = "meteorite";
const AIRPORT = "aeroport";
const STADIUM = "stade";
const BALLOONS = "montgolfieres";
const BAYOU = "bayou";
const TREASURES = "tresors";
const MUSEUM = "musee";

/** Celles que leur lieu dessine : le vieil arbre, le sanctuaire */
const BARE_WALLS = [...TREE_WALLS, ...SANCTUARY_WALLS];

export const wallCrags = (walls: readonly ClimbWall[]): Crag[] =>
  walls.map((wall) => ({ kind: "wall", wall }));

/**
 * Le grimpeur branché sur l'île (HubService n'a que des appels d'une ligne) : les parois
 * et leurs rochers, le kart du joueur dessus (climber.ts), sa pose et sa caméra
 * (climb-rig.ts), le dessin des parois (climb-view.ts), les griffes de ses roues.
 */
export class KartClimb {
  readonly crags = new CragGround();
  readonly climber: Climber;
  readonly rig = new ClimbRig();
  view: ClimbView | null = null;
  private sites: ClimbSitesView | null = null;
  /** Les langues de glace (les pneus à crampons, studs.ts) : du même sol */
  private frost: FrostRunsView | null = null;
  /** Ses griffes sorties (0..1), pour le dessin */
  claws = 0;
  private walls: readonly ClimbWall[];
  private jumpHeld = false;
  private readonly spot = new Vector3();

  /** `more` : des parois sans rocher ni dessin à elles (`bare`) */
  constructor(
    island: readonly ClimbWall[] = CLIMB_WALLS,
    more: readonly ClimbWall[] = island === CLIMB_WALLS ? BARE_WALLS : []
  ) {
    this.walls = [...island, ...more];
    this.climber = new Climber(this.walls);
    this.crags.set(ISLAND, wallCrags(island));
    this.crags.set(SITES, CLIMB_SITES.flatMap(siteCrags));
    this.crags.set(FROST, frostCrags());
    this.crags.set(CANYON, canyonCrags());
    this.crags.set(BRUMEVASE, brumevaseCrags());
    this.crags.set(TORIIS, toriiCrags());
    this.crags.set(FAIR, fairCrags());
    this.crags.set(KERMESSE, kermesseCrags());
    this.crags.set(GOLF, golfCrags());
    this.crags.set(SANDWORM, sandwormCrags());
    this.crags.set(IXCALUNE, ixcaluneCrags());
    this.crags.set(CARGO, cargoCrags());
    this.crags.set(BLACK, blackCrags());
    this.crags.set(CANOPY, canopyCrags());
    this.crags.set(RELAY, relayCrags());
    this.crags.set(ORRERY, orreryCrags());
    this.crags.set(METEORITE, meteoriteCrags());
    this.crags.set(AIRPORT, airportCrags());
    this.crags.set(STADIUM, stadiumCrags());
    this.crags.set(BALLOONS, balloonCrags());
    this.crags.set(BAYOU, bayouCrags());
    this.crags.set(TREASURES, pillarCrags());
    this.crags.set(MUSEUM, [...museumCrags(), ...wingCrags()]);
  }

  get on(): boolean {
    return this.climber.on;
  }

  /** Le repaire d'un boss : ses parois et ses rochers, en plus de ceux de l'île */
  setArena(walls: readonly ClimbWall[], crags: readonly Crag[]) {
    this.arenaWalls = walls;
    this.climber.walls = [...this.walls, ...walls, ...this.fightWalls];
    this.crags.set(ARENA, [...wallCrags(walls), ...crags]);
  }

  private arenaWalls: readonly ClimbWall[] = [];
  private fightWalls: readonly ClimbWall[] = [];

  /** Un mur du combat en cours, ou aucun (null) : dit à chaque pas, posé une fois */
  setFight(wall: ClimbWall | null) {
    if ((this.fightWalls[0] ?? null) === wall) {
      return;
    }
    this.fightWalls = wall ? [wall] : [];
    this.climber.walls = [
      ...this.walls,
      ...this.arenaWalls,
      ...this.fightWalls,
    ];
    this.crags.set(FIGHT, wallCrags(this.fightWalls));
    if (
      !wall &&
      this.climber.climb &&
      !this.climber.walls.includes(this.climber.climb.wall)
    ) {
      this.reset();
    }
  }

  show(
    scene: Scene,
    farScene: Scene,
    reach: number,
    found: (id: string) => boolean
  ) {
    this.view?.dispose();
    this.view = new ClimbView(
      scene,
      farScene,
      reach,
      this.climber.walls.filter((wall) => !wall.bare),
      found
    );
    this.sites?.dispose();
    this.sites = new ClimbSitesView(scene, farScene, reach);
    this.frost?.dispose();
    this.frost = new FrostRunsView(scene, farScene, reach, found);
  }

  /** Une image : les parois et les lieux, de près ou de loin de la caméra */
  render(dt: number, cameraX: number, cameraY: number) {
    this.view?.render(dt, cameraX, cameraY);
    this.sites?.render(dt, cameraX, cameraY);
    this.frost?.render(dt, cameraX, cameraY);
  }

  /**
   * (x, y) est dans un rocher plus haut que le kart : sa face est un mur, même frôlée
   * (RacerService n'y voit pas de falaise, le kart entrait puis surgissait au sommet).
   * Déjà dedans, il peut en sortir
   */
  into(racer: Racer, x: number, y: number): boolean {
    const over = racer.h + CRAG_STEP;
    return (
      (this.crags.at(x, y) > over &&
        !(this.crags.at(racer.x, racer.y) > over)) ||
      ixcaluneRail(racer, racer.h, x, y)
    );
  }

  /** Le sol là où les rochers le recouvrent : `under`, le relief, ailleurs */
  groundOver(x: number, y: number, under: number): number {
    const top = this.crags.at(x, y);
    return Number.isNaN(top) ? under : top;
  }

  /**
   * Avant la conduite de toujours (HubService.applyActions) : vrai, le kart est sur une
   * paroi, ou vient de la quitter, et ce pas est fait. `max` : sa vitesse de pointe
   */
  drive(
    racer: Racer,
    actions: Actions,
    more: {
      may: boolean;
      hit: boolean;
      max: number;
      ground: (x: number, y: number) => number;
    },
    tell: (event: ClimbEvent) => void
  ): boolean {
    const held = !!actions[MoveAction.jump];
    const event = this.climber.tick(
      racer,
      {
        forward: !!actions[MoveAction.go_forward],
        back: !!actions[MoveAction.go_backward],
        left: !!actions[MoveAction.turn_left],
        right: !!actions[MoveAction.turn_right],
        jump: held && !this.jumpHeld,
        may: more.may,
        hit: more.hit,
      },
      more.ground
    );
    this.jumpHeld = held;
    if (event) {
      tell(event);
    }
    if (this.climber.on) {
      racer.jumpHeld = held;
      // (son moteur monte dans les tours : une côte raide)
      racer.accelerationLevel = more.max * 0.6 * Math.abs(racer.speed);
      return true;
    }
    if (event && event !== "refused") {
      racer.jumpHeld = held;
      racer.accelerationLevel = more.max * this.climber.pace;
      return true;
    }
    return false;
  }

  /** Poussé sur la carte (une bourrasque) : le long de la paroi. Faux : il n'y est pas */
  push(dx: number, dy: number): boolean {
    const climb = this.climber.climb;
    if (!climb) {
      return false;
    }
    const { lx, ly } = wallAxes(climb.wall);
    climb.push += dx * lx + dy * ly;
    return true;
  }

  /** Une image : ses griffes, près d'une paroi */
  animate(racer: Racer, may: boolean, delta: number): number {
    const near =
      this.on ||
      (may && this.climber.near(racer.x, racer.y, CLAW_REACH) !== null);
    this.claws = Math.min(
      1,
      Math.max(0, this.claws + ((near ? 1 : -1) * delta) / CLAWS_TIME)
    );
    return this.claws;
  }

  /** Après la pose à plat du kart et de sa caméra (HubService.renderPlayer) */
  pose(
    obj: Object3D,
    camera: PerspectiveCamera,
    target: Vector3,
    kart: { x: number; y: number; h: number; rotation: number },
    ground: number,
    delta: number,
    first: boolean
  ) {
    this.rig.place(
      this.climber.last,
      this.on,
      obj,
      camera,
      target,
      kart,
      ground,
      delta,
      first
    );
  }

  /** Le kart d'un autre joueur, sur la paroi en (x, y, z) */
  layRemote(obj: Object3D, x: number, y: number, z: number) {
    const wall = this.climber.near(x, y, 14);
    if (wall && z < wallTop(wall) + 6) {
      layOnWall(obj, wall, { x, y, h: z }, 1, z - 9, this.spot);
    }
  }

  /** Une caméra derrière un rocher ramenée devant : (x, y) monde, y au nord */
  keepCamera(
    kart: { x: number; y: number; h: number },
    at: { x: number; y: number }
  ) {
    const k = this.crags.clear(kart.x, kart.y, kart.h, at.x, -at.y);
    if (k < 1) {
      at.x = kart.x + (at.x - kart.x) * k;
      at.y = -kart.y + (at.y + kart.y) * k;
    }
  }

  reset() {
    this.climber.reset();
    this.rig.reset();
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
    this.sites?.dispose();
    this.sites = null;
    this.frost?.dispose();
    this.frost = null;
    // (l'île quittée accroché, ou dans le repaire d'un boss : rien n'en reste la fois d'après)
    this.setFight(null);
    this.setArena([], []);
    this.reset();
    this.claws = 0;
    this.jumpHeld = false;
  }
}
