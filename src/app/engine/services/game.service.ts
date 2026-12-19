import { capPixelRatio } from "../render/pixel-ratio";
import { DestroyRef, Injectable, inject, signal } from "@angular/core";
import {
  MoveAction,
  Racer,
  RACER_PICS,
  DRIFT_PICS,
  TRICK_BOOST,
  TRICK_MIN_AIR_TICKS,
  TRICK_WINDOW,
  opponentDriftPic,
  viewPic,
  RacerStatus,
  RotateDirection,
} from "../models/racer";
import {
  Cache,
  Color,
  ColorManagement,
  DirectionalLight,
  LinearSRGBColorSpace,
  Material,
  MathUtils,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector2,
  Vector3,
} from "three";
import { forkJoin, Observable } from "rxjs";
import { map, switchMap } from "rxjs/operators";
import { CircuitService } from "./circuit.service";
import {
  AnyRenderer,
  adaptPointsForWebGPU,
  createRenderer,
  ThreeWebGPUModule,
} from "../render/renderer-factory";
import { warmBeforeStart } from "../render/start-warm";
import { Circuit } from "../models/circuit";
import { RacerService } from "./racer.service";
import { ItemService } from "./item.service";
import { ControlsService } from "./controls.service";
import {
  CAMERA_BACK,
  CAMERA_FOCUS,
  CAMERA_HEIGHT,
  CAMERA_MAX,
} from "../kart.constants";
import { SpeedFx, SpeedLines } from "../world/speed-fx";
import {
  MotionBlur,
  motionBlurAmount,
  prefersReducedMotion,
} from "../render/motion-blur";
import { craterHeat, HeatFollower, heatHazeAmount } from "../render/heat-haze";
import { hubProfile } from "../hub/hub-profile";
import { Race } from "../models/race";
import { RaceResult, Standing } from "../models/raceResult";
import { Checkpoint } from "../models/checkpoint";
import {
  CellBlocked,
  NavGrid,
  RacingLine,
  computeRacingLine,
} from "../ai/racing-line";
import {
  RespawnPoint,
  Stall,
  lineProgress,
  respawnPoint,
  stalled,
} from "../ai/respawn";
import {
  Actions,
  driveTowards,
  getAiActions,
  nearestLineIndex,
  normalizeAngle,
} from "../ai/ai-driver";
import {
  BattleGoal,
  chooseGoal,
  clearPath,
  goalPoint,
  sameGoal,
} from "../ai/battle-ai";
import { HeartBadges } from "../world/hearts";
import { Minimap } from "../world/minimap";
import {
  ArenaBoardRow,
  ArenaHost,
  ArenaMode,
  foldSpots,
} from "../arena/arena-mode";
import {
  ArenaHudState,
  ArenaMarker,
  BattleHud,
  hudKart,
} from "../arena/arena-hud";
import { newPin, pinToScreen } from "../../shared/arena-hud/screen-pin";
import {
  HEARTS_OVER_HEAD,
  HEARTS_SPRITE_TOP,
  HeartsArcPlacer,
  battleHeartsShown,
} from "../../shared/hearts-arc/hearts-arc";
import { PilotTags, PilotTagsHost } from "../../shared/pilot-tags/pilot-tags";
import {
  GeigerClick,
  GeigerCounter,
  geigerDuck,
  geigerLevel,
} from "../arena/geiger";
import { createArenaMode, isElimination } from "../arena/arena-games";
import { RacerItem } from "../models/racerItem";
import { CircuitSprite, SpritePosition } from "../models/circuitSprite";
import { AudioService } from "./audio.service";
import { AppVisibilityService } from "../../shared/services/app-visibility.service";
import { SoundKey } from "../models/sound";
import { FALL_SINK_TIME, shiftRacerClocks } from "../models/racer";
import { flipPose, flipping, spinTurn } from "../models/flip";
import { Rain, RAIN_STYLE, SNOW_STYLE } from "../world/rain";
import { Splashes } from "../world/splash";
import { Glows } from "../world/glows";
import {
  ChallengeRules,
  ChallengeStats,
  ChallengeZone,
  emptyStats,
  isFailed,
  starsWon,
} from "../models/challenge";
import { COIN_PICKUP, ChallengeObjects } from "../world/challenge-objects";
import { PowerHost, Powers } from "../world/powers";
import {
  PowerKey,
  poisonAi,
  powerSound,
  rankShare,
  swapKarts,
  topSpeed,
} from "../race/kart-items";
import { railStep } from "../race/rail";
import { stretchAis } from "../ai/top-class";
import { slipstreamGauge, updateSlipstream } from "../race/slipstream";
import { buildLowPoly } from "../world/lowpoly";
import { Volcano } from "../world/volcano";
import { beltPush, Belts } from "../world/belts";
import { Generator } from "../world/generator";
import { ShipLights } from "../world/ship-lights";
import { Traps } from "../traps/traps";
import { AntiGravity } from "../world/antigravity";
import { AntiGravityRig } from "../world/antigravity-rig";
import { SurfacePlacer } from "../world/antigravity-place";
import {
  AmbienceMix,
  CIRCUIT_AMBIENCE_SCALE,
  circuitAmbience,
} from "../hub/ambience";
import { AntiGravityView } from "../world/antigravity-view";
import { playAntiGravitySound } from "../world/antigravity-sound";
import { Honker, playHonkSound } from "../race/honk-sound";
import {
  ItemBeeps,
  ITEM_SOUNDS,
  itemHeard,
  itemLoopsHeard,
  playItemBeep,
} from "../world/item-sounds";
import { HIT_SPIN, spinKart } from "../traps/trap";
import { playTrapSound } from "../traps/trap-sounds";
import { CARRY_RELEASE, CarryPath, Magnets, carryPose } from "../world/magnets";
import { PLAYER_SPRITE_BACK, bumpKarts } from "../race/kart-bumps";
import { MissedCheckpoints } from "../race/missed-checkpoint";
import { PowerId, battlePlace, drawCrazy } from "../models/power";
import { StartGauge, StartHud, aiStart, applyStart } from "../race/start-gauge";
import { Point } from "../models/point";
import {
  LIGHT_RAIN,
  fpsCap,
  frameInterval,
  QUALITY_PIXEL_RATIO,
  RETRO_LINES,
  SettingsService,
} from "../../shared/services/settings.service";

const degToRad = MathUtils.degToRad;

// Keep the pre-r152 color pipeline (no sRGB conversion) so textures render as before.
ColorManagement.enabled = false;

/** The races' renderer: transparent over the 2D canvas (antialiased: the option) */
const RACE_RENDERER = {
  alpha: true,
  powerPreference: "high-performance",
} as const;
// Textures are loaded again on each race (retry): keep them in memory.
Cache.enabled = true;

/** The physics (speeds, drift, items' moves) is tuned for 60 ticks per second. */
const PHYSICS_STEP = 1000 / 60;
/** After a long pause (tab hidden), don't replay the whole lost time. */
const MAX_FRAME_DELTA = 250;
const FPS_SAMPLES = 100;
const ITEM_ROTATION_PER_STEP = 0.05;
/** The circuit's items float this high (world units: their cubes' place) */
const ITEM_HEIGHT = 3;

interface PlacedSprite {
  sprite: CircuitSprite;
  position: SpritePosition;
}

/** 3, 2, 1 before the start, then "GO!" shown a bit (ms) */
const COUNTDOWN_DURATION = 3000;
/**
 * The race's programs compiled before its countdown, waited for this long at most
 * (ms: a slow phone starts anyway, the rest compiled as it comes)
 */
const START_WARM_WAIT = 4000;
const GO_DURATION = 800;
/** Field of view (degrees), widened by a boost (world/speed-fx.ts SPEED_FX) */
const CAMERA_FOV = 100;
/** AI pace by the gap to the player (checkpoints): far ahead, far behind */
const PACE_GAP = 2;
const PACE_AHEAD = 0.95;
const PACE_BEHIND = 1.04;
/** Ground under this value is a wall */
const WALL = 0.05;
/** Physics ticks between two standings updates */
const STANDINGS_TICKS = 6;
/**
 * The player's kart leans into a turn: how far it turns on the sprite at full lean
 * (degrees: the diagonal view), and the lean gained / lost per tick (0..1)
 */
const LEAN_ANGLE = 45;
/** A toxic puddle poisons this long after leaving it (ms) */
const POISON_ZONE_TIME = 1500;
/** A power failure lasts this long (ms) */
const BLACKOUT_TIME = 700;
/** A trick's spin: a full turn in this time (ms) */
const TRICK_SPIN_MS = 450;
const LEAN_IN = 0.09;
const LEAN_OUT = 0.14;
/** A belt's arrows' brightness under a roof (dark tunnels: not glowing) */
const BELT_ARROW_LIGHT = 0.75;
/** Fished out of the water some time after sinking (ms) */
const FALL_RESPAWN_PAUSE = 150;
/** The rain falls around this point ahead of the camera (map pixels) */
const RAIN_AHEAD = 35;
const DEFAULT_RESPAWN_DELAY = 2000;
/** The camera follows the ground's height smoothly (ms to catch up ~63%) */
const CAMERA_GROUND_SMOOTHING = 90;
/**
 * On a slope the camera looks up or down (the ground this far ahead, map pixels),
 * smoothly; never under the ground behind the kart
 */
const CAMERA_SLOPE_PROBE = 46;
const CAMERA_SLOPE_LOOK = 0.9;
const CAMERA_SLOPE_SMOOTHING = 180;
const CAMERA_GROUND_CLEARANCE = 3;
/**
 * Off the road (a slow ground) this long, a magnet comes to carry the kart back onto
 * it (ticks, 60 a second)
 */
const OFFROAD_TICKS = 210;
const OFFROAD_GROUND = 0.9;
/**
 * An AI wedged (against a wall's corner: backing up gets it nowhere) this long, never
 * farther than STUCK_RADIUS map px from where it got stuck: carried back too (ticks)
 */
const STUCK_TICKS = 300;
const STUCK_RADIUS = 12;
/** Carried by a magnet: the camera steps back and up (both seen), smoothly (ms) */
const CARRY_CAMERA_BACK = 10;
const CARRY_CAMERA_UP = 5;
const CARRY_CAMERA_SMOOTHING = 220;
/** A lava bomb landing next to a kart: it spins out (ms), then is safe a while */
const VOLCANO_SPIN = HIT_SPIN;
/**
 * A battle: the AIs choose what to go after every so many ticks; reached closer than
 * this (map pixels), a box is done; the end is shown this long before the results (ms)
 */
const BATTLE_GOAL_TICKS = 20;
const BATTLE_GOAL_REACHED = 8;
/** Along a way found: the next point aimed at is at least this far (map pixels) */
const BATTLE_PATH_AHEAD = 14;
/**
 * A goal is given up on (left aside a while) when the AI gets no closer than this to
 * it for so long (ms); a detour lasts this long
 */
const BATTLE_PROGRESS = 8;
const BATTLE_GIVE_UP = 3000;
const BATTLE_GIVE_UP_TIME = 5000;
const BATTLE_ROAM_TIME = 1500;
const BATTLE_END_DELAY = 1500;
/** The arena's marks pinned on the screen's edge: this far from it (px) */
const EDGE_MARGIN = 56;
/** The pilots' tags: samples looked at for a wall between the player and a kart */
const WALL_SAMPLES = 6;
/** "Crazy" objects: the boxes come back this soon (ms) */
const CRAZY_BOX_RESPAWN = 1200;
/** The mini-map is drawn every so many frames */
const MINIMAP_FRAMES = 3;
/** An arena's game spins a kart out this long (ms) */
const ARENA_SPIN = 1100;
/** An AI's straight path: not up a slope steeper than this */
const AI_MAX_CLIMB = 0.8;
/** Path-finding: steeper than this somewhere in a cell, it is a cliff (a wall) */
const AI_CLIFF_SLOPE = 1;
const AI_CLIFF_MARGIN = 3;

export interface LiveStanding {
  name: string;
  isPlayer: boolean;
}

/** A battle: a kart's hearts left (0: knocked out) */
export interface BattleStanding {
  name: string;
  isPlayer: boolean;
  hearts: number;
}

/**
 * Runs a race: one requestAnimationFrame loop with a fixed 60 Hz physics step and an
 * interpolated rendering (smooth on 60, 90, 120, 144 Hz screens). Angular is zoneless:
 * the loop never triggers change detection, only the HUD signals below do when they change.
 */
@Injectable({
  providedIn: "root",
})
export class GameService {
  private racerService = inject(RacerService);
  private itemService = inject(ItemService);
  private controlsService = inject(ControlsService);
  private circuitService = inject(CircuitService);
  private audioService = inject(AudioService);
  private settings = inject(SettingsService);
  private visibility = inject(AppVisibilityService);

  constructor() {
    // The app in the background: the race paused (its pause shown when back)
    const sub = this.visibility.hidden$.subscribe((hidden) => {
      if (hidden) {
        this.setPaused(true);
      }
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  /** Set when the race is over. */
  public readonly result = signal<RaceResult | null>(null);
  public readonly points = signal(0);
  /** Race time in seconds (the HUD's chrono). */
  public readonly time = signal(0);
  /** Current lap, from 1 */
  public readonly lap = signal(1);
  /** Finished laps' times in ms */
  public readonly lapTimes = signal<number[]>([]);
  public readonly receivedItems = signal<RacerItem[]>([]);
  public readonly fps = signal(0);
  /** Player's position, from 1 */
  public readonly position = signal(1);
  /** Karts from the first to the last */
  public readonly standings = signal<LiveStanding[]>([]);
  /** Seconds before the start (3, 2, 1), 0: "GO!", null: no countdown shown */
  public readonly countdown = signal<number | null>(null);
  /**
   * The race being prepared (0..1: its circuit, its decor and karts, its renderer,
   * its programs compiled); null: ready, or no race
   */
  public readonly preparing = signal<number | null>(null);
  /** The start gauge during the countdown, then the start's label (start-gauge.ts) */
  public readonly startGauge = signal<StartHud | null>(null);
  /** A challenge: what the player has done so far, null: not a challenge */
  public readonly challengeStats = signal<ChallengeStats | null>(null);
  /** The player's slipstream gauge (0..1) and the time of its last boost */
  public readonly slipstream = signal(0);
  public readonly slipstreamBoost = signal(0);
  /** The player's object (item boxes): which one, its uses, still drawn; poisoned */
  public readonly playerPower = signal<PowerId | null>(null);
  public readonly playerPowerUses = signal(0);
  public readonly playerPowerRolling = signal(false);
  public readonly poisoned = signal(false);
  /** A power failure (circuits with flickering lights): how dark the screen is, 0..1 */
  public readonly blackout = signal(0);
  /** A battle: every kart's hearts (the player first), seconds left */
  public readonly battleStandings = signal<BattleStanding[]>([]);
  public readonly timeLeft = signal(0);
  /** An arena's game: its line for the player, its board */
  public readonly arenaStatus = signal<string | null>(null);
  public readonly arenaBoard = signal<ArenaBoardRow[]>([]);
  /** An arena's HUD (« 13 · Arènes »): its state, its marks in the arena (their labels) */
  public readonly arenaHud = signal<ArenaHudState | null>(null);
  public readonly arenaMarkers = signal<ArenaMarker[]>([]);
  /** Where the marks are placed on the screen, every frame (set by the HUD) */
  public arenaMarkerLayer: HTMLElement | null = null;
  /** A Bataille: the player's hearts' arc (the arena HUD's), placed every frame */
  public heartsArcSlot: HTMLElement | null = null;
  private readonly heartsArc = new HeartsArcPlacer();
  /** The pilots' tags over the karts (shared/pilot-tags), their layer's */
  private pilotTags: PilotTags | null = null;
  set pilotTagLayer(layer: HTMLElement | null) {
    this.pilotTags = layer ? new PilotTags(layer) : null;
  }
  /** What a tag shows beside the name: the place, the hearts, the flag, a wall */
  private readonly tagHost: PilotTagsHost = {
    place: (racer) =>
      this.race?.rules.battle ? null : this.ranking.indexOf(racer) + 1,
    hearts: (racer) =>
      this.race?.rules.battle?.game === "battle" ? racer.hearts : null,
    carrying: (racer) => this.arenaMode?.carries?.(racer) ?? false,
    team: (racer) => this.arenaMode?.teamColor?.(racer) ?? null,
    hidden: (fromX, fromY, toX, toY) => {
      // (a wall of the map on the way: a few samples between the two karts)
      for (let i = 1; i < WALL_SAMPLES; i++) {
        const t = i / WALL_SAMPLES;
        if (
          this.racerService.getGround(
            fromX + (toX - fromX) * t,
            fromY + (toY - fromY) * t
          ) <= WALL
        ) {
          return true;
        }
      }
      return false;
    },
  };
  private readonly markerAt = new Vector3();
  /** A mark's or a tag's place on the HUD (shared/arena-hud/screen-pin.ts) */
  private readonly pin = newPin();
  /** The race paused (Start, P): the karts, the clock and the engine stopped */
  public readonly paused = signal(false);
  private pausedAt = -1;
  /** The player's last spin-out, fall and object draw seen (the pad's rumble) */
  private feltSpin = -1;
  private feltFall = -1;
  private feltRoll = -1;

  private container: HTMLElement | null = null;
  private camera: PerspectiveCamera | null = null;
  private scene: Scene | null = null;
  private renderer: AnyRenderer | null = null;
  private threeCanvas: HTMLCanvasElement | null = null;
  /** WebGPU: the scene's adaptations undone (a WebGL renderer back) */
  private undoWebGPU: (() => void) | null = null;
  private race: Race | null = null;
  private line: RacingLine | null = null;
  /**
   * A checkpoint missed (a kart cut the track across): carried back to the last one
   * it validated (race/missed-checkpoint.ts, the island's races' rule too); null: no
   * laps to lose (an arena, a challenge's zone, the sandbox)
   */
  private missedRule: MissedCheckpoints | null = null;

  private animation = 0;
  /** performance.now() when the karts can go (after the countdown) */
  private startTime = 0;
  /** The player's start gauge for this race (a countdown's) */
  private gauge = new StartGauge();
  private lastFrameTime = 0;
  private accumulator = 0;
  /** Physics ticks done, drives the drifting animation. */
  private ticks = 0;
  private lapStartTime = 0;
  /** Laps done when the last lap time was recorded */
  private lastTurn = 0;
  /** Karts from the first to the last */
  private ranking: Racer[] = [];

  private frameDeltas = new Float32Array(FPS_SAMPLES);
  private frameDeltaIndex = 0;
  private frameDeltaCount = 0;
  private frameDeltaSum = 0;

  private placedSprites: PlacedSprite[] = [];
  private challengeObjects: ChallengeObjects | null = null;
  private powers: Powers | null = null;
  /** The circuit's ambience (its loops, its weather's) */
  private ambienceMix = new AmbienceMix();
  /** The next power failure (ms) */
  private blackoutAt = 0;
  /** The object key was held at the last tick (one use per press) */
  private readonly powerKey = new PowerKey();
  /** The challenge can't be won anymore: the race stops */
  private challengeFailed = false;
  /** The player's kart leaning into a turn: -1 (right) to 1 (left) */
  private playerLean = 0;
  /** The last gate driven through: a kart fallen into the water comes back there */
  private lastGate: { a: Point; b: Point } | null = null;
  private coinsTaken = 0;
  private gatesPassed = 0;
  private rain: Rain | null = null;
  private splashes: Splashes | null = null;
  private glows: Glows | null = null;
  private volcano: Volcano | null = null;
  private belts: Belts | null = null;
  /** Anti-gravity sections: the karts and the camera laid on them, their drawing */
  private antiGravity: AntiGravityRig | null = null;
  private antiGravityView: AntiGravityView | null = null;
  /** What is not a kart (boxes, objects, rings) laid on the anti-gravity sections */
  private surface: SurfacePlacer | null = null;
  /** The player on a section (its hum played going in) */
  private onAntiGravity = false;
  /** Another kart bumping the player: a honk, not too often */
  private readonly honker = new Honker();
  /** The UFOs' beeps, the missile alarm */
  private readonly itemBeeps = new ItemBeeps();
  /** Where the camera looks (the player's kart ahead) */
  private readonly lookTarget = new Vector3();
  private generator: Generator | null = null;
  private shipLights: ShipLights | null = null;
  private traps: Traps | null = null;
  private magnets: Magnets | null = null;
  /** The karts in play (a battle takes the ones knocked out off it) */
  private active: Racer[] = [];
  /** A battle: what each AI goes after, the hearts over the karts, when it ends */
  private readonly goals = new Map<Racer, BattleGoal>();
  private readonly paths = new Map<Racer, Point[]>();
  /** The point an arena's game sent each AI to (its way found for it) */
  private readonly customTargets = new Map<Racer, Point>();
  /** When each AI chose its goal, its closest approach to it (and when) */
  private readonly goalSince = new Map<Racer, number>();
  private readonly goalBest = new Map<Racer, number>();
  private readonly goalBestAt = new Map<Racer, number>();
  private readonly givenUp = new Map<
    Racer,
    { goal: BattleGoal; until: number }[]
  >();
  private nav: NavGrid | null = null;
  private hearts: HeartBadges | null = null;
  /** The mini-map, the drivers' heads drawn on it, frames drawn */
  private minimap: Minimap | null = null;
  private readonly heads = new Map<Racer, HTMLImageElement>();
  private frameCount = 0;
  /** The arena's game (survival, bomb...; null: a battle or a race) */
  private arenaMode: ArenaMode | null = null;
  /** The Épidémie's Geiger counter, its clicks (the effects' volume: none when muted) */
  private readonly geiger = new GeigerCounter();
  private readonly geigerClick = (click: GeigerClick) =>
    this.audioService.playFile(
      click.url,
      geigerLevel(
        click.volume,
        this.audioService.effectsGain,
        this.audioService.masterGain
      ),
      click.rate,
      "effects",
      click.delay
    );
  private battleOverAt = 0;
  /** The karts a magnet is carrying back to the road */
  private readonly carries = new Map<
    Racer,
    CarryPath & {
      start: number;
      rotationFrom: number;
      rotationTo: number;
      /** Where it is put down (a checkpoint missed); null: back where it left */
      target: RespawnPoint | null;
    }
  >();
  /** Ticks each kart has been off the road */
  private readonly offroad = new Map<Racer, number>();
  /** Where each AI has been since when (ticks): not getting away, it is wedged */
  private readonly wedged = new Map<Racer, Point & { ticks: number }>();
  /** How far each AI got along the line, since when: getting no further, it is lost */
  private readonly stalls = new Map<Racer, Stall>();
  /** How far up (+) or down the camera looks on a slope (smoothed) */
  private cameraPitch = 0;
  /** 0..1: the camera's step back while the player is carried by a magnet */
  private carryView = 0;
  private readonly rainTarget = new Vector3();
  /** Ground height the camera follows (smoothed) */
  private cameraGround = 0;
  /** The boost's speed effects (world/speed-fx.ts): FOV, recoil, shake, lines */
  private readonly speedFx = new SpeedFx();
  private speedLines: SpeedLines | null = null;
  /** The boost's motion blur (render/motion-blur.ts; drawn only while it shows) */
  private motionBlur: MotionBlur | null = null;
  /** The heat near a circuit's volcano, followed smoothly (render/heat-haze.ts) */
  private readonly heat = new HeatFollower();
  private readonly light: [number, number, number] = [1, 1, 1];

  private readonly onWindowResize = () => {
    if (!this.container || !this.camera || !this.renderer) {
      return;
    }
    // (no size: the renderer's textures would be invalid, kept as they are)
    if (!this.container.clientWidth || !this.container.clientHeight) {
      return;
    }
    this.camera.aspect =
      this.container.clientWidth / this.container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(
      this.container.clientWidth,
      this.container.clientHeight
    );
  };

  /**
   * The renderer's pixels per CSS pixel: by the quality chosen (at most the screen's
   * own), or a few lines high, scaled up (retro pixels)
   */
  private pixelRatio(): number {
    const { quality, retroPixels } = this.settings.value;
    if (retroPixels && this.container) {
      return RETRO_LINES / Math.max(1, this.container.clientHeight);
    }
    return capPixelRatio(
      Math.min(window.devicePixelRatio, QUALITY_PIXEL_RATIO[quality]),
      this.container
    );
  }

  initScene(container: HTMLElement, race: Race): Observable<Race> {
    return new Observable<Race>((observer) => {
      this.container = container;
      this.race = race;
      this.result.set(null);
      this.points.set(race.player.points);
      this.time.set(0);
      this.lap.set(1);
      this.lapTimes.set([]);
      this.receivedItems.set(race.player.receivedItems);
      this.position.set(race.racers.length);
      this.standings.set([]);
      this.countdown.set(null);
      this.preparing.set(0);
      this.startGauge.set(null);
      this.challengeStats.set(race.rules.challenge ? emptyStats() : null);
      this.slipstream.set(0);
      this.slipstreamBoost.set(0);
      this.challengeFailed = false;
      this.playerLean = 0;
      this.powerKey.release();
      this.blackoutAt = 0;
      this.blackout.set(0);
      this.playerPower.set(null);
      this.playerPowerRolling.set(false);
      this.poisoned.set(false);
      this.coinsTaken = 0;
      this.gatesPassed = 0;
      this.lastGate = null;
      this.active = [...race.racers];
      this.goals.clear();
      this.battleOverAt = 0;
      this.paused.set(false);
      this.pausedAt = -1;
      this.feltSpin = this.feltFall = this.feltRoll = -1;
      const battle = race.rules.battle;
      for (const racer of race.racers) {
        racer.hearts = battle?.hearts ?? 0;
        racer.outAt = -1;
        racer.hitsGiven = 0;
        racer.knockOutsGiven = 0;
      }
      this.timeLeft.set(battle ? Math.ceil(battle.duration / 1000) : 0);
      this.updateBattleStandings();

      this.camera = new PerspectiveCamera(
        CAMERA_FOV,
        container.clientWidth / container.clientHeight,
        1,
        CAMERA_MAX
      );
      this.camera.position.set(0, 0, race.player.z);
      this.camera.up.set(0, 0, 1);
      this.camera.lookAt(0, CAMERA_FOCUS, 0);

      const directionalLight = new DirectionalLight(0xff_ff_ff, 0.9 * Math.PI);
      directionalLight.position.set(750, -750, 1500);

      this.scene = new Scene();
      this.scene.add(directionalLight);
      this.magnets = new Magnets(this.scene);

      const weather = this.circuitService.weather;
      // (the settings: light rain, or none)
      const rainLevel = this.settings.value.weather;
      this.rain =
        weather && rainLevel !== "off"
          ? new Rain(
              this.scene,
              weather.density * (rainLevel === "light" ? LIGHT_RAIN : 1),
              (x, y) =>
                // (world y = -map y)
                this.circuitService.heightAt(x, -y),
              weather.type === "snow" ? SNOW_STYLE : RAIN_STYLE,
              (x, y) => GameService.sheltered(race.circuit, x, -y)
            )
          : null;
      this.splashes = race.circuit.water ? new Splashes(this.scene) : null;

      window.addEventListener("resize", this.onWindowResize);

      // The circuit's music, loaded with the scene (plays once loaded)
      if (race.circuit.music) {
        this.audioService.setSound(SoundKey.stageMusic, {
          url: race.circuit.music,
          volume: race.circuit.musicVolume ?? 0.5,
          loop: true,
        });
      }

      this.ambienceMix = new AmbienceMix();
      const sub = this.loadResources().subscribe({
        next: () => {
          this.preparing.set(0.6);
          this.prepareAi();
          this.placeChallengeObjects();
          if (race.rules.items) {
            this.powers = new Powers(
              this.scene,
              this.active,
              this.powerHost(),
              this.line,
              {
                spots: this.boxSpots(),
                respawn: race.rules.battle?.crazy
                  ? CRAZY_BOX_RESPAWN
                  : undefined,
                surface: this.surface,
                battle: !!race.rules.battle,
              }
            );
          }
          const battle = race.rules.battle;
          if (battle?.game === "battle") {
            this.hearts = new HeartBadges(
              this.scene,
              race.racers.filter((racer) => racer.ai)
            );
          }
          this.arenaMode = battle
            ? createArenaMode(battle, this.arenaHost())
            : null;

          // WebGPURenderer (WebGPU, or its WebGL 2 backend: the setting),
          // initialised first (no frame drawn before)
          const scene = this.scene;
          const created = createRenderer({
            choice: this.settings.value.renderer,
            ...RACE_RENDERER,
            antialias: this.settings.value.antialias,
            onDeviceLost: () => this.fallBackToWebGL(),
          });
          void created.then(
            ({ renderer, webgpu }) => {
              if (this.scene !== scene) {
                // (the race left meanwhile)
                renderer.dispose();
                return;
              }
              this.undoWebGPU = adaptPointsForWebGPU(scene, webgpu);
              this.mountRenderer(renderer, webgpu);
              this.buildMinimap();
              this.preparing.set(0.75);
              // Every program made before the countdown (karts, circuit, decor,
              // objects): no hitch at the start on a small device
              return warmBeforeStart(
                renderer,
                scene,
                this.camera,
                START_WARM_WAIT
              ).then(() => {
                if (this.scene !== scene) {
                  return;
                }
                this.preparing.set(null);
                this.begin();
                observer.next(race);
                observer.complete();
              });
            },
            (err) => observer.error(err)
          );
        },
        error: (err) => observer.error(err),
      });

      return () => sub.unsubscribe();
    });
  }

  /** The race prepared: its countdown, its music */
  private begin() {
    this.startAnimate();
    this.audioService.stopSound(SoundKey.stageFailed);
    this.audioService.stopSound(SoundKey.stageSuccess);
    this.audioService.playSound(SoundKey.stageMusic);
    // (started in the background: paused at once, no time lost)
    if (this.visibility.hidden()) {
      this.setPaused(true);
    }
  }

  /** The renderer set up and its canvas laid over the 2D one (alpha: see through) */
  private mountRenderer(renderer: AnyRenderer, webgpu: ThreeWebGPUModule) {
    const container = this.container;
    this.renderer = renderer;
    renderer.outputColorSpace = LinearSRGBColorSpace;
    // By the quality chosen (sharp on high density screens, lighter on the
    // phones), or retro pixels: few, big
    renderer.setPixelRatio(this.pixelRatio());
    renderer.setSize(container.clientWidth, container.clientHeight);

    this.threeCanvas = renderer.domElement;
    this.threeCanvas.style.zIndex = "13";
    this.threeCanvas.style.imageRendering = this.settings.value.retroPixels
      ? "pixelated"
      : "";
    container.append(this.threeCanvas);
    this.speedLines?.dispose();
    this.speedLines = new SpeedLines(container, "14");
    this.speedFx.reset();
    this.motionBlur?.dispose();
    this.motionBlur = new MotionBlur(webgpu);
    this.heat.reset();
    // (the blur or the haze on: their pipelines made now, not at the first boost)
    if (
      this.scene &&
      this.camera &&
      (this.settings.value.motionBlur ||
        (this.settings.value.heatHaze && this.race?.circuit.volcano)) &&
      !prefersReducedMotion()
    ) {
      void this.motionBlur.prime(renderer, this.scene, this.camera);
    }

    this.controlsService.bindTouching(this.threeCanvas);
  }

  /**
   * The device lost mid-race: the race goes on with a renderer on the WebGL 2
   * backend (a new canvas in place of the old one; the points stay sprites)
   */
  private fallBackToWebGL() {
    const lost = this.renderer;
    const scene = this.scene;
    if (!lost || !this.container || !scene) {
      return;
    }
    this.threeCanvas?.remove();
    try {
      lost.dispose();
    } catch {
      // (the device is gone already)
    }
    void createRenderer({
      choice: "webgl2",
      ...RACE_RENDERER,
      antialias: this.settings.value.antialias,
    }).then(({ renderer, webgpu }) => {
      if (this.scene !== scene || this.renderer !== lost) {
        renderer.dispose();
        return;
      }
      this.mountRenderer(renderer, webgpu);
    });
  }

  /**
   * The circuit first (its water and light are computed with it: the decor is lit
   * with them), then the rest.
   */
  private loadResources(): Observable<void[]> {
    const scene = this.scene;
    return this.circuitService.loadCircuit().pipe(
      map((circuit) => {
        this.preparing.set(0.3);
        scene.add(circuit.three.mesh, circuit.background3d.mesh);
        const reliefs = this.circuitService.buildReliefs();
        if (reliefs) {
          scene.add(reliefs);
        }
        if (circuit.antiGravity?.length) {
          const track = new AntiGravity(circuit.antiGravity);
          this.antiGravity = new AntiGravityRig(track);
          this.surface = new SurfacePlacer(track);
          this.antiGravityView = new AntiGravityView(
            scene,
            track,
            circuit.three.tex,
            circuit.width,
            circuit.height
          );
        }
        const heightAt = (x: number, y: number) =>
          this.circuitService.heightAt(x, y);
        const props = circuit.models
          ? buildLowPoly(circuit.models, heightAt)
          : null;
        if (props) {
          scene.add(props);
        }
        const belts = Belts.wanted(circuit.conveyors);
        this.belts =
          belts.length > 0
            ? new Belts(
                scene,
                belts,
                heightAt,
                circuit.lighting?.shelterAmbient === undefined
                  ? 1
                  : BELT_ARROW_LIGHT
              )
            : null;
        this.volcano = circuit.volcano
          ? new Volcano(scene, circuit.volcano, {
              heightAt,
              hit: (racer, now) => this.hitKart(racer, now),
            })
          : null;
        this.traps = circuit.traps?.length
          ? new Traps(scene, circuit.traps, {
              heightAt,
              isWall: (x, y) =>
                this.racerService.getGround(x, y) <= WALL &&
                !this.circuitService.isWater(x, y),
              hit: (racer, now) => this.hitKart(racer, now),
              hopHeight: (racer, now) =>
                this.racerService.getJumpHeight(racer, now),
              active: (racer) => !this.carries.has(racer),
              fall: (racer, now) => this.startFall(racer, now),
              sound: (kind, volume) =>
                this.audioService.synth((ctx, out) =>
                  playTrapSound(ctx, out, kind, volume)
                ),
            })
          : null;
        const traps = this.traps;
        this.racerService.obstacle = traps
          ? (racer, x, y) => traps.blocks(racer, x, y)
          : null;
        this.generator = circuit.generator
          ? new Generator(scene, circuit.generator)
          : null;
        this.shipLights = circuit.models
          ? ShipLights.build(scene, circuit.models, heightAt)
          : null;
      }),
      switchMap(() => this.loadDecorAndKarts())
    );
  }

  private loadDecorAndKarts(): Observable<void[]> {
    const scene = this.scene;
    return forkJoin([
      this.circuitService.loadItems().pipe(
        map((objs) => {
          for (const obj of objs) {
            scene.add(obj);
          }
        })
      ),
      this.circuitService.loadBuildings().pipe(
        map((buildings) => {
          for (const building of buildings) {
            scene.add(building.obj);
          }
        })
      ),
      this.circuitService.loadBarriers().pipe(
        map((barriers) => {
          if (barriers) {
            scene.add(barriers);
          }
        })
      ),
      this.circuitService.loadClosures().pipe(
        map((closures) => {
          if (closures) {
            scene.add(closures);
          }
        })
      ),
      this.circuitService.loadSprites().pipe(
        map((sprites) => {
          this.glows = this.circuitService.buildGlows();
          if (this.glows) {
            scene.add(this.glows.build());
          }
          this.placedSprites = [];
          for (const sprite of sprites) {
            for (const position of sprite.positions) {
              scene.add(position.obj);
              this.placedSprites.push({ sprite, position });
            }
          }
        })
      ),
      forkJoin(
        this.race.racers.map((racer) =>
          this.racerService.loadDesignElement(racer)
        )
      ).pipe(
        map((designs) => {
          for (const design of designs) {
            scene.add(design.obj);
          }
        })
      ),
    ]);
  }

  /** The racing line is computed once per circuit (the grounds are loaded by now). */
  private prepareAi() {
    const race = this.race;
    const aiRacers = race.racers.filter((racer) => racer.ai);
    const circuit = race.circuit;
    // (cliffs: driven off, not up; the paths go round them)
    // (steep banks: the same, off the road only)
    const steep = circuit.ledges ?? circuit.banks;
    const cliffs = steep ? this.cliffCells(!circuit.ledges) : undefined;
    // (also where the karts fallen into the water are put back)
    const needed = aiRacers.length > 0 || !!circuit.water || !!race.rules.items;
    // (a race's checkpoints driven through are the line's, sealed past their ends)
    if (needed || !race.rules.battle) {
      circuit.racingLine ??= computeRacingLine(
        circuit.mapGrounds,
        circuit.checkpoints,
        cliffs
      );
    }
    const lapped =
      !race.rules.battle &&
      !race.rules.challenge?.zone &&
      race.rules.laps !== null &&
      !!circuit.racingLine?.checkpointIndexes?.length;
    this.missedRule = lapped
      ? new MissedCheckpoints(circuit.racingLine, circuit.checkpoints)
      : null;
    if (!needed) {
      this.line = null;
      return;
    }
    this.line = circuit.racingLine;
    this.nav = race.rules.battle
      ? new NavGrid(circuit.mapGrounds, cliffs)
      : null;
    for (const racer of aiRacers) {
      racer.ai.lineIndex = nearestLineIndex(racer, this.line);
    }
  }

  private startAnimate() {
    cancelAnimationFrame(this.animation);

    for (const racer of this.race.racers) {
      this.savePrevious(racer);
    }
    for (const item of this.race.circuit.items) {
      item.prevPos = { ...item.tempPos };
    }

    const now = performance.now();
    this.startTime = now + (this.race.rules.countdown ? COUNTDOWN_DURATION : 0);
    this.gauge = new StartGauge();
    this.lastFrameTime = now;
    this.lapStartTime = this.startTime;
    this.lastTurn = 0;
    this.accumulator = 0;
    this.ticks = 0;
    this.ranking = [...this.race.racers].reverse();
    const player = this.race.player;
    this.cameraGround = this.circuitService.heightAt(player.x, player.y);

    this.animation = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number) => {
    if (!this.race) {
      return;
    }
    // (the display's frame rate at most: none on auto)
    const maxFps = fpsCap(this.settings.value.maxFps, 0);
    if (maxFps > 0 && now - this.lastFrameTime < frameInterval(maxFps)) {
      this.animation = requestAnimationFrame(this.frame);
      return;
    }

    const delta = Math.min(now - this.lastFrameTime, MAX_FRAME_DELTA);
    this.lastFrameTime = now;
    this.computeFPS(delta);
    // (a game pad: read once a frame, before the physics)
    this.controlsService.gamepad.poll(now);
    if (this.paused()) {
      // (Start pressed during this frame: no frame more until the race resumes)
      this.animation = 0;
      return;
    }

    this.accumulator += delta;
    while (this.accumulator >= PHYSICS_STEP) {
      this.updatePhysics(now);
      this.accumulator -= PHYSICS_STEP;
    }

    this.render(this.accumulator / PHYSICS_STEP, delta, now);
    this.updateHud(now);

    if (this.isGameFinished()) {
      this.animation = 0;
      this.sendResult();
    } else {
      this.animation = requestAnimationFrame(this.frame);
    }
  };

  /**
   * Pauses the race, or resumes it: while paused no frame is drawn (the last one stays
   * on screen), the engine is silent and the music waits where it was; on resuming, the clocks (the race's, the
   * karts' boosts, spins, jumps) move on by the time paused.
   */
  setPaused(paused: boolean) {
    const race = this.race;
    if (!race || paused === this.paused()) {
      return;
    }
    // (the race over: nothing to pause)
    if (paused && (!this.animation || this.result())) {
      return;
    }
    const now = performance.now();
    if (paused) {
      this.pausedAt = now;
      this.paused.set(true);
      // (an object aimed or held: kept, neither thrown nor held, at the pause)
      this.powerKey.cancel(this.powers, race.player, now);
      this.audioService.stopSound(SoundKey.engine);
      this.audioService.stopSound(SoundKey.drift);
      this.audioService.pauseSound(SoundKey.stageMusic);
      return;
    }
    const waited = Math.max(0, now - this.pausedAt);
    const after = this.pausedAt;
    this.startTime += waited;
    this.gauge.shift(waited);
    this.lapStartTime += waited;
    if (this.battleOverAt > 0) {
      this.battleOverAt += waited;
    }
    for (const racer of race.racers) {
      GameService.shiftClocks(racer, after, waited);
    }
    this.pausedAt = -1;
    this.paused.set(false);
    this.lastFrameTime = now;
    this.accumulator = 0;
    this.audioService.resumeSound(SoundKey.stageMusic);
    cancelAnimationFrame(this.animation);
    this.animation = requestAnimationFrame(this.frame);
  }

  /** A kart's clocks (performance.now) still running at the pause, moved on */
  static shiftClocks(racer: Racer, pausedAt: number, waited: number) {
    shiftRacerClocks(racer, pausedAt, waited);
  }

  /** The player's hits, falls and objects drawn: a rumble of the pad (if any) */
  private feel(player: Racer, now: number) {
    const pad = this.controlsService.gamepad;
    if (!pad.isConnected) {
      return;
    }
    if (player.spinUntil > now && player.spinUntil !== this.feltSpin) {
      this.feltSpin = player.spinUntil;
      pad.rumble("hit");
    }
    if (player.fallStart >= 0 && player.fallStart !== this.feltFall) {
      this.feltFall = player.fallStart;
      pad.rumble("hit");
    }
    if (
      player.powerRollUntil > now &&
      player.powerRollUntil !== this.feltRoll
    ) {
      this.feltRoll = player.powerRollUntil;
      pad.rumble("item");
    }
  }

  private isGameFinished() {
    return (
      this.race.player.finishTime !== null ||
      this.challengeFailed ||
      (this.battleOverAt > 0 && performance.now() >= this.battleOverAt)
    );
  }

  private sendResult() {
    const race = this.race;
    if (race.rules.battle) {
      this.sendBattleResult();
      return;
    }
    this.updateRanking();
    const standings: Standing[] = this.ranking.map((racer, i) => ({
      position: i + 1,
      name: racer.name,
      driverId: racer.driver.id,
      isPlayer: !racer.ai,
      time: racer.finishTime,
    }));

    race.result = {
      mode: race.rules.mode,
      position: this.ranking.indexOf(race.player) + 1,
      raceTime: race.player.finishTime,
      lapTimes: this.lapTimes(),
      standings,
      points: race.player.points,
      itemNb: race.player.totalItems.length,
    };
    const challenge = race.rules.challenge;
    if (challenge) {
      const stats = this.currentChallengeStats(performance.now());
      race.result.challenge = {
        stats,
        stars: starsWon(challenge, stats),
        failed: this.challengeFailed,
      };
    }

    this.audioService.stopSound(SoundKey.drift);
    this.audioService.stopSound(SoundKey.engine);
    this.audioService.stopSound(SoundKey.stageMusic);
    this.audioService.playSound(SoundKey.stageSuccess);

    this.result.set(race.result);
  }

  private computeFPS(delta: number) {
    if (delta <= 0) {
      return;
    }
    if (this.frameDeltaCount === FPS_SAMPLES) {
      this.frameDeltaSum -= this.frameDeltas[this.frameDeltaIndex];
    } else {
      this.frameDeltaCount++;
    }
    this.frameDeltas[this.frameDeltaIndex] = delta;
    this.frameDeltaSum += delta;
    this.frameDeltaIndex = (this.frameDeltaIndex + 1) % FPS_SAMPLES;
    this.race.fps = Math.round(
      (1000 * this.frameDeltaCount) / this.frameDeltaSum
    );
  }

  /** A start gauge in this race: a countdown, not a battle's */
  private get gauged(): boolean {
    return this.race.rules.countdown && !this.race.rules.battle;
  }

  /**
   * At GO, once: the player's start from its gauge, the AIs' drawn by the class
   * (a drift's boost, or stalled: start-gauge.ts)
   */
  private giveStarts(now: number) {
    const result = this.gauge.resolve(now);
    if (result === null) {
      return;
    }
    const setBonus = (racer: Racer, amount: number, duration: number) =>
      this.racerService.setBonus(racer, amount, duration);
    applyStart(this.race.player, result, now, setBonus);
    for (const racer of this.race.racers) {
      if (racer.ai) {
        applyStart(racer, aiStart(this.race.rules.difficulty), now, setBonus);
      }
    }
  }

  /** The start gauge's HUD: its cursor to the hundredth, the label after GO */
  private updateStartHud(now: number) {
    const hud = this.gauged ? this.gauge.hud(now, now < this.startTime) : null;
    const level = hud?.level == null ? null : Math.round(hud.level * 100) / 100;
    const current = this.startGauge();
    if (current?.level !== level || current?.result !== hud?.result) {
      this.startGauge.set(hud ? { level, result: hud.result } : null);
    }
  }

  /** The signals only notify the template when their value changes. */
  private updateHud(now: number) {
    const player = this.race.player;
    this.feel(player, now);
    this.playerPower.set(player.power);
    this.playerPowerUses.set(player.powerUses);
    this.playerPowerRolling.set(player.powerRollUntil > now);
    this.poisoned.set(player.poisonUntil > now);
    const race = this.race;
    race.time = Math.max(0, now - this.startTime);
    this.time.set(Math.floor(race.time / 1000));
    // (from 1, never more than the laps to do once finished)
    this.lap.set(
      Math.max(1, Math.min(race.player.turn + 1, race.rules.laps ?? Infinity))
    );
    this.points.set(race.player.points);
    this.receivedItems.set(race.player.receivedItems);
    this.fps.set(race.fps);

    this.updateStartHud(now);
    if (!race.rules.countdown) {
      this.countdown.set(null);
    } else if (now < this.startTime) {
      this.countdown.set(Math.ceil((this.startTime - now) / 1000));
    } else {
      this.countdown.set(now < this.startTime + GO_DURATION ? 0 : null);
    }
  }

  // ---- Physics (fixed 60 Hz step) ----

  private updatePhysics(now: number) {
    const race = this.race;
    this.ticks++;

    for (const racer of race.racers) {
      this.savePrevious(racer);
    }

    // Before the start: the karts wait on the grid, the player's start gauge filled
    // while it accelerates
    if (now < this.startTime) {
      if (this.gauged) {
        this.gauge.step(this.controlsService.startThrottle(), 1000 / 60);
      }
      this.defineDriverSound();
      return;
    }
    if (this.gauged) {
      this.giveStarts(now);
    }

    for (const racer of race.racers) {
      if (racer.outAt >= 0) {
        continue;
      }
      if (this.carries.has(racer)) {
        this.updateCarry(racer, now);
        continue;
      }
      if (racer.fallStart >= 0) {
        this.updateFall(racer, now);
        if (!racer.ai) {
          this.defineDriverSound();
        }
        continue;
      }
      const next = this.missedRule?.next(racer) ?? -1;
      // Hit: spins out, no control
      const spinning = racer.spinUntil > now;
      // (the comet, the elek ball: the kart rides the middle of the road as on a
      // rail, its stats aside; a battle has no line, the kart keeps its wheels)
      const railed =
        !race.rules.battle &&
        railStep(racer, this.line, now, (dx, dy) =>
          this.racerService.push(racer, dx, dy)
        );
      if (racer.ai) {
        if (!railed) {
          this.applyActions(
            racer,
            spinning
              ? GameService.SPIN_ACTIONS
              : poisonAi(racer, this.trapAi(racer, now), now)
          );
        }
        this.powers?.updateAi(racer, now);
      } else {
        const input = this.controlsService.getAction();
        const actions = spinning ? GameService.SPIN_ACTIONS : input;
        if (!railed) {
          this.applyActions(racer, actions);
        }
        this.powerKey.press(
          this.powers,
          racer,
          input,
          now,
          this.controlsService.aimPointer()
        );
        this.defineDriverMaterial(actions, now);
        this.defineDriverSound();
      }
      this.updateHeight(racer, now);
      this.updateFloor(racer, now);
      this.checkWater(racer, now);
      if (!race.rules.battle) {
        this.checkOffroad(racer, now, next);
      }
    }

    this.collideKarts();
    this.powers?.update(now);
    if (this.powers) {
      for (const beep of this.itemBeeps.update(
        now,
        race.player,
        this.powers.homing()
      )) {
        this.audioService.synth((ctx, out) => playItemBeep(beep, ctx, out));
      }
    }
    this.volcano?.tick(now, race.racers, race.player);
    this.traps?.tick(now, now - this.startTime, race.racers, race.player);
    this.updateSlipstream();
    this.updateItems();
    this.updateChallenge(now);
    if (race.rules.battle) {
      this.updateBattle(now);
      return;
    }

    const player = race.player;
    if (player.turn > this.lastTurn) {
      this.lastTurn = player.turn;
      this.lapTimes.update((times) => [...times, now - this.lapStartTime]);
      this.lapStartTime = now;
    }

    const laps = race.rules.laps;
    if (laps !== null) {
      for (const racer of race.racers) {
        if (racer.finishTime === null && racer.turn >= laps) {
          racer.finishTime = now - this.startTime;
        }
      }
    }

    if (this.ticks % STANDINGS_TICKS === 0 && race.racers.length > 1) {
      this.updateRanking();
    }
  }

  // ---- Battles: hearts, knock-outs, the AIs hunting ----

  /** An AI's driving: along the racing line, or after a box or a kart (a battle) */
  private aiActions(racer: Racer, now: number): Actions {
    const top = topSpeed(racer);
    if (!this.race.rules.battle) {
      return getAiActions(racer, this.line, top);
    }
    // (each AI on its own tick: the paths are spread)
    const turn = this.race.racers.indexOf(racer) * 3;
    const custom = this.arenaMode?.aiTarget?.(racer, now) ?? null;
    if (custom) {
      return this.driveTo(racer, custom, top, turn);
    }
    let goal = this.goals.get(racer) ?? null;
    const since = this.goalSince.get(racer) ?? now;
    if (goal?.kind === "kart" && goal.racer.outAt >= 0) {
      goal = null;
    }
    const reached =
      goal &&
      goal.kind !== "kart" &&
      Math.hypot(goal.x - racer.x, goal.y - racer.y) < BATTLE_GOAL_REACHED;
    if (racer.ai.recoverTicks === 1) {
      // Stuck going there (it backed up): another goal, after a short detour
      this.giveUp(racer, goal, now);
      goal = this.setGoal(racer, this.roamGoal(), now);
    } else if (
      goal &&
      goal.kind !== "roam" &&
      this.noProgress(racer, goal, now)
    ) {
      // Not getting any closer (circling, a kart running away): another one
      this.giveUp(racer, goal, now);
      goal = this.pickGoal(racer, now);
    } else if (
      !goal ||
      reached ||
      (goal.kind === "roam" && now - since > BATTLE_ROAM_TIME) ||
      ((this.ticks + turn) % BATTLE_GOAL_TICKS === 0 && goal.kind !== "roam")
    ) {
      goal = this.pickGoal(racer, now);
    }
    const target = goalPoint(goal);
    // Nothing in the way: straight to it, else along the way found
    if (clearPath(racer, target, (a, b) => this.aiPassable(a, b))) {
      return driveTowards(racer, target, top, true);
    }
    const path = this.paths.get(racer) ?? [];
    while (
      path.length > 1 &&
      Math.hypot(path[0].x - racer.x, path[0].y - racer.y) < BATTLE_PATH_AHEAD
    ) {
      path.shift();
    }
    return driveTowards(racer, path[0] ?? target, top, true);
  }

  /**
   * To a point an arena's game chose: straight if nothing is in the way, else along a
   * way found again now and then (the point moves)
   */
  private driveTo(
    racer: Racer,
    target: Point,
    topSpeed: number,
    turn: number
  ): Actions {
    if (clearPath(racer, target, (a, b) => this.aiPassable(a, b))) {
      return driveTowards(racer, target, topSpeed, true);
    }
    const last = this.customTargets.get(racer);
    if (
      !last ||
      Math.hypot(last.x - target.x, last.y - target.y) > 30 ||
      (this.ticks + turn) % BATTLE_GOAL_TICKS === 0
    ) {
      this.customTargets.set(racer, target);
      this.paths.set(racer, this.nav?.path(racer, target) ?? []);
    }
    const path = this.paths.get(racer) ?? [];
    while (
      path.length > 1 &&
      Math.hypot(path[0].x - racer.x, path[0].y - racer.y) < BATTLE_PATH_AHEAD
    ) {
      path.shift();
    }
    return driveTowards(racer, path[0] ?? target, topSpeed, true);
  }

  /** A new goal for the AI (a box, a kart, the player first), and the way there */
  private pickGoal(racer: Racer, now: number): BattleGoal {
    const current = this.goals.get(racer) ?? null;
    const skipped = this.givenUp.get(racer) ?? [];
    const goal =
      chooseGoal(
        racer,
        this.active,
        this.powers?.availableBoxes(now) ?? [],
        now,
        (candidate) =>
          skipped.some(
            (entry) => entry.until > now && sameGoal(entry.goal, candidate)
          )
      ) ?? this.roamGoal();
    // (the same goal: its progress goes on)
    return sameGoal(goal, current) ? current : this.setGoal(racer, goal, now);
  }

  private setGoal(racer: Racer, goal: BattleGoal, now: number): BattleGoal {
    this.goals.set(racer, goal);
    this.goalSince.set(racer, now);
    const target = goalPoint(goal);
    this.goalBest.set(
      racer,
      Math.hypot(target.x - racer.x, target.y - racer.y)
    );
    this.goalBestAt.set(racer, now);
    // The way there, round the walls and the cliffs
    this.paths.set(racer, this.nav?.path(racer, target) ?? []);
    return goal;
  }

  /** No closer to the goal for a while */
  private noProgress(racer: Racer, goal: BattleGoal, now: number): boolean {
    const target = goalPoint(goal);
    const dist = Math.hypot(target.x - racer.x, target.y - racer.y);
    if (dist < (this.goalBest.get(racer) ?? Infinity) - BATTLE_PROGRESS) {
      this.goalBest.set(racer, dist);
      this.goalBestAt.set(racer, now);
      return false;
    }
    return now - (this.goalBestAt.get(racer) ?? now) > BATTLE_GIVE_UP;
  }

  /** Left aside a while (unreachable for now, or it keeps running away) */
  private giveUp(racer: Racer, goal: BattleGoal, now: number) {
    if (!goal || goal.kind === "roam") {
      return;
    }
    const kept = (this.givenUp.get(racer) ?? []).filter(
      (entry) => entry.until > now
    );
    kept.push({ goal, until: now + BATTLE_GIVE_UP_TIME });
    this.givenUp.set(racer, kept);
  }

  /** Somewhere to go with nothing better to do: a box's place, a start */
  private roamGoal(): BattleGoal {
    const circuit = this.race.circuit;
    const spots = [...(circuit.itemSpots ?? []), ...(circuit.spawns ?? [])];
    const spot = spots[Math.floor(Math.random() * spots.length)] ?? {
      x: circuit.startPosition.x,
      y: circuit.startPosition.y,
    };
    return { kind: "roam", x: spot.x, y: spot.y };
  }

  /**
   * The cells of a path-finding grid on a cliff (circuits with ledges): their ground
   * too steep somewhere (heights read every half cell); `offRoad` (circuits with steep
   * banks): none on the road (its full-speed ground)
   */
  private cliffCells(offRoad = false): CellBlocked {
    const heightAt = (x: number, y: number) =>
      this.circuitService.heightAt(x, y);
    // (a margin round the cell: the karts are stopped a bit before the cliffs)
    const samples = 4;
    return (x0, y0, size) => {
      if (
        offRoad &&
        this.circuitService.getGroundValue(x0 + size / 2, y0 + size / 2) >= 1
      ) {
        return false;
      }
      const from = { x: x0 - AI_CLIFF_MARGIN, y: y0 - AI_CLIFF_MARGIN };
      const step = (size + 2 * AI_CLIFF_MARGIN) / samples;
      for (let i = 0; i <= samples; i++) {
        for (let j = 0; j <= samples; j++) {
          const x = from.x + i * step;
          const y = from.y + j * step;
          const h = heightAt(x, y);
          if (
            (i < samples &&
              Math.abs(heightAt(x + step, y) - h) > step * AI_CLIFF_SLOPE) ||
            (j < samples &&
              Math.abs(heightAt(x, y + step) - h) > step * AI_CLIFF_SLOPE)
          ) {
            return true;
          }
        }
      }
      return false;
    };
  }

  /** A step an AI can drive straight: no wall, not up a cliff */
  private aiPassable(a: Point, b: Point): boolean {
    if (this.racerService.getGround(b.x, b.y) <= WALL) {
      return false;
    }
    const rise =
      this.circuitService.heightAt(b.x, b.y) -
      this.circuitService.heightAt(a.x, a.y);
    return rise / (Math.hypot(b.x - a.x, b.y - a.y) || 1) < AI_MAX_CLIMB;
  }

  /**
   * Hit by an object in the arena: a heart lost in a battle (the last one: knocked
   * out), the other games decide
   */
  private loseHeart(racer: Racer, now: number, by: Racer | null) {
    const battle = this.race.rules.battle;
    if (!battle || racer.outAt >= 0 || this.battleOverAt > 0) {
      return;
    }
    if (by) {
      by.hitsGiven++;
    }
    if (battle.game !== "battle") {
      this.arenaMode?.hit?.(racer, by, now);
      return;
    }
    racer.hearts = Math.max(0, racer.hearts - 1);
    this.hearts?.lose(racer, now);
    if (racer.hearts === 0) {
      if (by && by !== racer) {
        by.knockOutsGiven++;
      }
      this.knockOut(racer, now);
    }
    this.updateBattleStandings();
  }

  /** Out of the game: it explodes (it leaves the arena after the tick) */
  private knockOut(racer: Racer, now: number) {
    if (racer.outAt >= 0) {
      return;
    }
    racer.outAt = Math.max(0, now - this.startTime);
    racer.power = null;
    racer.powerUses = 0;
    this.powers?.burst(racer.x, racer.y, now);
    this.audioService.playSound(SoundKey.superbonus);
  }

  /** An arena's floor (its middle, its radius), else round the map's middle */
  private static arenaOf(circuit: Race["circuit"]) {
    return (
      circuit.arena ?? {
        x: circuit.width / 2,
        y: circuit.height / 2,
        radius: Math.min(circuit.width, circuit.height) * 0.35,
      }
    );
  }

  // ---- The mini-map ----

  /**
   * The mini-map (the settings): a race's track outline, or the whole arena, and the
   * drivers' heads
   */
  private buildMinimap() {
    const race = this.race;
    if (!this.settings.value.showMinimap || !this.container || !race) {
      return;
    }
    const circuit = race.circuit;
    const touch = this.controlsService.isTouchDevice;
    let background: ReturnType<typeof Minimap.raceBackground> | null = null;
    // (an arena's façade unfolded beside it: a rounded square, not a disc)
    const folds = this.surface?.track.folds ?? [];
    if (race.rules.battle) {
      const map = circuit.three?.tex?.image as CanvasImageSource | undefined;
      if (map) {
        background = Minimap.arenaBackground(
          map,
          GameService.arenaOf(circuit),
          touch,
          folds,
          (x, y) => this.racerService.getGround(x, y) > WALL
        );
      }
    } else {
      // (no AI: the line computed for the mini-map anyway, once per circuit)
      circuit.racingLine ??= computeRacingLine(
        circuit.mapGrounds,
        circuit.checkpoints
      );
      background = Minimap.raceBackground(
        circuit.racingLine.points,
        circuit.checkpoints.at(-1) ?? null,
        touch
      );
    }
    if (!background) {
      return;
    }
    this.minimap = new Minimap(
      this.container,
      background.image,
      background.bounds,
      touch,
      !!race.rules.battle && folds.length === 0
    );
    this.heads.clear();
    for (const racer of race.racers) {
      const head = new Image();
      head.src = `assets/players/${racer.driver.id}/head.png`;
      this.heads.set(racer, head);
    }
  }

  private drawMinimap(now: number) {
    const minimap = this.minimap;
    if (!minimap || this.frameCount++ % MINIMAP_FRAMES !== 0) {
      return;
    }
    const mode = this.arenaMode;
    const karts = this.race.racers
      .filter((racer) => racer.outAt < 0)
      .map((racer) => ({
        x: racer.x,
        y: racer.y,
        head: this.heads.get(racer) ?? null,
        color: racer.ai
          ? (mode?.minimapColor?.(racer) ?? "#f5f2fa")
          : Minimap.ACCENT,
        player: !racer.ai,
      }));
    minimap.draw(karts, mode?.minimapMarkers?.(now) ?? [], now);
  }

  /**
   * An arena's boxes: its places, and some on its anti-gravity folds (the Toit Néon's
   * façade: cubes standing on the wall). A race: none (rows across its line).
   */
  private boxSpots(): Point[] | undefined {
    const spots = this.race.circuit.itemSpots;
    const folds = this.surface?.track.folds ?? [];
    if (!spots || folds.length === 0) {
      return spots;
    }
    const open = (x: number, y: number) =>
      this.racerService.getGround(x, y) > WALL;
    return [...spots, ...foldSpots(folds, open)];
  }

  /** What an arena's game needs from the game */
  private arenaHost(): ArenaHost {
    const race = this.race;
    const circuit = race.circuit;
    const arena = GameService.arenaOf(circuit);
    const bases = circuit.bases ?? [
      { x: arena.x - arena.radius * 0.8, y: arena.y },
      { x: arena.x + arena.radius * 0.8, y: arena.y },
    ];
    const open = (x: number, y: number) =>
      this.racerService.getGround(x, y) > WALL;
    // (the Toit Néon's façade: a zone, meteors can be there too)
    const wallSpots = foldSpots(this.surface?.track.folds ?? [], open);
    return {
      scene: this.scene,
      racers: race.racers,
      player: race.player,
      active: () => this.active,
      heightAt: (x, y) => this.circuitService.heightAt(x, y),
      surface: this.surface,
      open,
      arena,
      spots: [
        ...(circuit.itemSpots ?? []),
        ...(circuit.spawns ?? []),
        ...wallSpots,
      ],
      wallSpots,
      bases: [bases[0], bases[1]],
      knockOut: (racer, now) => this.knockOut(racer, now),
      spin: (racer, now) => this.powers?.hit(racer, now, ARENA_SPIN) ?? false,
      sound: (kind) => {
        const keys = {
          good: SoundKey.superbonus,
          bad: SoundKey.bonus,
          boom: SoundKey.superbonus,
        };
        this.audioService.playSound(keys[kind]);
      },
      elapsed: (now) => Math.max(0, now - this.startTime),
      boost: (racer, amount, duration) =>
        this.racerService.setBonus(racer, amount, duration),
    };
  }

  /**
   * After the tick: the karts knocked out leave the game; the end (the player out, one
   * kart left, the time up) is shown a moment
   */
  private updateBattle(now: number) {
    const battle = this.race.rules.battle;
    this.arenaMode?.tick(now);
    // (the Épidémie's Geiger counter: a contaminated kart near the healthy player)
    this.geiger.update(
      now,
      this.battleOverAt > 0 ? null : (this.arenaMode?.danger?.() ?? null),
      PHYSICS_STEP,
      this.geigerClick
    );
    this.audioService.setEngineDuck(geigerDuck(this.geiger.rate));
    for (let i = this.active.length - 1; i >= 0; i--) {
      const racer = this.active[i];
      if (racer.outAt >= 0) {
        this.active.splice(i, 1);
        this.goals.delete(racer);
        this.paths.delete(racer);
        this.offroad.delete(racer);
        this.wedged.delete(racer);
      }
    }
    const elapsed = now - this.startTime;
    this.timeLeft.set(
      battle.duration
        ? Math.max(0, Math.ceil((battle.duration - elapsed) / 1000))
        : 0
    );
    if (this.ticks % STANDINGS_TICKS === 0) {
      this.updateArenaHud(now);
    }
    if (this.battleOverAt > 0) {
      return;
    }
    const eliminated =
      isElimination(battle) &&
      (this.race.player.outAt >= 0 || this.active.length <= 1);
    if (eliminated || this.timeUp(now) || !!this.arenaMode?.over(now)) {
      this.battleOverAt = now + BATTLE_END_DELAY;
      this.updateArenaHud(now);
    }
  }

  private timeUp(now: number): boolean {
    const duration = this.race.rules.battle?.duration ?? 0;
    return duration > 0 && now - this.startTime >= duration;
  }

  /** The HUD of an arena's game: its line for the player, its board */
  private updateArenaHud(now: number) {
    const mode = this.arenaMode;
    this.arenaHud.set(mode?.hud?.(now) ?? this.battleHud());
    const markers = mode?.markers?.(now) ?? [];
    if (JSON.stringify(markers) !== JSON.stringify(this.arenaMarkers())) {
      this.arenaMarkers.set(markers);
    }
    if (!mode) {
      return;
    }
    this.arenaStatus.set(mode.status(now));
    const board = mode.board();
    if (JSON.stringify(board) !== JSON.stringify(this.arenaBoard())) {
      this.arenaBoard.set(board);
    }
  }

  /** A battle's HUD (no game of its own: the hearts) */
  private battleHud(): BattleHud | null {
    const race = this.race;
    const battle = race?.rules.battle;
    if (!battle || battle.game !== "battle") {
      return null;
    }
    const player = race.player;
    let lastOut: Racer | null = null;
    for (const racer of race.racers) {
      if (racer.outAt >= 0 && (!lastOut || racer.outAt > lastOut.outAt)) {
        lastOut = racer;
      }
    }
    return {
      game: "battle",
      hearts: player.hearts,
      maxHearts: battle.hearts,
      left: race.racers.filter((racer) => racer.outAt < 0).length,
      rivals: race.racers
        .filter((racer) => racer !== player)
        .map((racer) => ({ ...hudKart(racer), out: racer.outAt >= 0 })),
      lastOut: lastOut?.name ?? null,
      hitsGiven: player.hitsGiven,
    };
  }

  /**
   * The arena's marks over their places, every frame (the HUD's layer: its children in
   * the marks' order); those kept on the edge (the zone, the base) pinned to it when
   * out of view, an arrow toward them
   */
  private placeArenaMarkers(now: number) {
    const layer = this.arenaMarkerLayer;
    const camera = this.camera;
    const canvas = this.threeCanvas;
    if (!layer || !camera || !canvas) {
      return;
    }
    const markers = this.arenaMode?.markers?.(now) ?? [];
    const slots = layer.children;
    const box = canvas.getBoundingClientRect();
    const host = layer.getBoundingClientRect();
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i] as HTMLElement;
      const marker = markers[i];
      if (!marker) {
        slot.style.visibility = "hidden";
        continue;
      }
      const at = this.markerAt
        .set(
          marker.x,
          -marker.y,
          this.circuitService.heightAt(marker.x, marker.y) + marker.z
        )
        .project(camera);
      const pin = pinToScreen(
        at.x,
        at.y,
        at.z,
        box,
        host,
        EDGE_MARGIN,
        this.pin
      );
      const out = pin.out;
      if (out && !marker.edge) {
        slot.style.visibility = "hidden";
        continue;
      }
      let px = pin.x;
      const py = pin.y;
      if (out) {
        slot.style.setProperty("--toward", `${Math.round(pin.toward)}deg`);
      }
      if (marker.edge && !out) {
        // (in view near a side: its bubble kept whole on the screen)
        px = Math.min(
          box.width - EDGE_MARGIN * 1.5,
          Math.max(EDGE_MARGIN * 1.5, px)
        );
      }
      slot.classList.toggle("off", out);
      slot.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      slot.style.visibility = "visible";
    }
  }

  /**
   * A Bataille: the player's hearts in an arc over its kart, every frame (in play;
   * knocked out, its last heart's burst a moment; not after the end, nor under the
   * scores)
   */
  private placeHeartsArc(now: number) {
    const slot = this.heartsArcSlot;
    if (!slot) {
      return;
    }
    const camera = this.camera;
    const canvas = this.threeCanvas;
    const battle = this.race?.rules.battle;
    const player = this.race?.player;
    const obj = player?.design?.obj;
    const out = player ? player.outAt : -1;
    if (
      !camera ||
      !canvas ||
      !player ||
      !obj ||
      battle?.game !== "battle" ||
      !battleHeartsShown(
        this.battleOverAt > 0,
        out >= 0 ? now - this.startTime - out : -1,
        !!this.result()
      )
    ) {
      this.heartsArc.hide(slot);
      return;
    }
    // (over the kart's sprite, its object at its middle)
    this.heartsArc.place(
      slot,
      camera,
      canvas.getBoundingClientRect(),
      obj.position.x,
      obj.position.y,
      obj.position.z +
        player.driver.stats.width * HEARTS_SPRITE_TOP +
        HEARTS_OVER_HEAD,
      Math.max(battle.hearts, player.hearts),
      null
    );
  }

  /** The pilots' tags over the karts, every frame (none under the scores) */
  private placePilotTags() {
    const tags = this.pilotTags;
    const canvas = this.threeCanvas;
    if (!tags || !this.camera || !canvas || !this.race) {
      return;
    }
    if (this.result()) {
      tags.clear();
      return;
    }
    tags.update(
      this.camera,
      canvas.getBoundingClientRect(),
      this.race.racers,
      this.race.player,
      this.settings.value.pilotLabels,
      this.tagHost,
      this.heartsArc.shown && this.heartsArcSlot ? this.heartsArc.box : null
    );
  }

  /** The karts in play by hearts left, then the ones out (the last out first) */
  private battleRanking(): Racer[] {
    const racers = this.race.racers;
    const inPlay = racers
      .filter((racer) => racer.outAt < 0)
      .sort((a, b) => b.hearts - a.hearts || b.hitsGiven - a.hitsGiven);
    const out = racers
      .filter((racer) => racer.outAt >= 0)
      .sort((a, b) => b.outAt - a.outAt);
    return [...inPlay, ...out];
  }

  private updateBattleStandings() {
    const race = this.race;
    if (!race?.rules.battle) {
      this.battleStandings.set([]);
      return;
    }
    this.battleStandings.set(
      this.battleRanking().map((racer) => ({
        name: racer.name,
        isPlayer: !racer.ai,
        hearts: racer.hearts,
      }))
    );
  }

  private sendBattleResult() {
    const race = this.race;
    const now = performance.now();
    const outcome = this.arenaMode?.outcome(
      this.timeUp(now - BATTLE_END_DELAY) && !this.arenaMode.over(now)
    );
    const ranking = outcome?.ranking ?? this.battleRanking();
    race.result = {
      mode: race.rules.mode,
      position: ranking.indexOf(race.player) + 1,
      raceTime: Math.max(0, now - this.startTime - BATTLE_END_DELAY),
      lapTimes: [],
      standings: ranking.map((racer, i) => ({
        position: i + 1,
        name: racer.name,
        driverId: racer.driver.id,
        isPlayer: !racer.ai,
        time: null,
        hearts: racer.hearts,
        score: outcome?.scores.get(racer),
        facts:
          outcome?.facts?.get(racer) ??
          (racer.outAt >= 0
            ? { outAt: racer.outAt, kos: racer.knockOutsGiven }
            : { kos: racer.knockOutsGiven }),
      })),
      points: 0,
      itemNb: 0,
      battle: {
        knockedOut: race.player.outAt >= 0,
        timeUp: race.player.outAt < 0 && this.active.length > 1,
        title: outcome?.title,
        game: race.rules.battle?.game ?? "battle",
        duration: race.rules.battle?.duration ?? 0,
        stat: outcome ? outcome.stat : race.player.hitsGiven,
        teams: outcome?.teams,
      },
    };
    this.audioService.stopSound(SoundKey.drift);
    this.audioService.stopSound(SoundKey.engine);
    this.audioService.stopSound(SoundKey.stageMusic);
    const lost = outcome
      ? ranking.indexOf(race.player) >= Math.ceil(ranking.length / 2)
      : race.player.outAt >= 0;
    this.audioService.playSound(
      lost ? SoundKey.stageFailed : SoundKey.stageSuccess
    );
    this.result.set(race.result);
  }

  // ---- Challenges: coins, gates, the player's stats ----

  /** The coins and the numbered gates of the challenge */
  private placeChallengeObjects() {
    const challenge = this.race.rules.challenge;
    if (!challenge?.coins?.length && !challenge?.gates?.length) {
      return;
    }
    this.challengeObjects = new ChallengeObjects(
      this.scene,
      challenge.coins ?? [],
      challenge.gates ?? [],
      (x, y) => this.circuitService.heightAt(x, y)
    );
  }

  private updateChallenge(now: number) {
    const challenge = this.race.rules.challenge;
    if (!challenge) {
      return;
    }
    const player = this.race.player;
    const objects = this.challengeObjects;
    if (objects && player.fallStart < 0 && player.finishTime === null) {
      for (const coin of objects.coins) {
        if (
          !coin.taken &&
          Math.hypot(coin.x - player.x, coin.y - player.y) < COIN_PICKUP
        ) {
          objects.take(coin);
          this.coinsTaken++;
          this.audioService.playSound(SoundKey.bonus);
        }
      }
      // Only the next gate counts: they are driven through in their order
      const gate = objects.next;
      if (
        gate &&
        this.racerService.isThroughCheckpoint(
          player.prevX,
          player.prevY,
          player.x,
          player.y,
          gate.a,
          gate.b
        )
      ) {
        objects.pass(gate);
        this.gatesPassed++;
        this.lastGate = gate;
        this.audioService.playSound(SoundKey.superbonus);
      }
    }
    if (challenge.zone && player.finishTime === null) {
      this.updateZone(now, challenge);
    }

    const stats = this.currentChallengeStats(now);
    if (player.finishTime === null && isFailed(challenge, stats)) {
      this.challengeFailed = true;
    }
    if (this.ticks % 6 === 0 || this.challengeFailed) {
      this.challengeStats.set(stats);
    }
  }

  /**
   * A challenge in a zone, without laps: done with the last gate or the last coin;
   * at the time limit, failed with gates left, else done.
   */
  private updateZone(now: number, challenge: ChallengeRules) {
    const player = this.race.player;
    const elapsed = now - this.startTime;
    const objects = this.challengeObjects;
    const gatesLeft = !!challenge.gates?.length && !!objects?.next;
    const coinsLeft =
      !!challenge.coins?.length && this.coinsTaken < challenge.coins.length;
    const objectiveDone =
      (!!challenge.gates?.length && !gatesLeft) ||
      (!challenge.gates?.length && !!challenge.coins?.length && !coinsLeft);
    if (objectiveDone) {
      player.finishTime = elapsed;
    } else if (elapsed >= challenge.zone.limit) {
      if (gatesLeft) {
        this.challengeFailed = true;
      } else {
        player.finishTime = challenge.zone.limit;
      }
    }
  }

  private currentChallengeStats(now: number): ChallengeStats {
    const player = this.race.player;
    const rank = this.ranking.indexOf(player);
    return {
      time: player.finishTime ?? Math.max(0, now - this.startTime),
      finished: player.finishTime !== null,
      position: rank === -1 ? this.race.racers.length : rank + 1,
      falls: player.falls,
      walls: player.wallHits,
      miniTurbos: player.miniTurbos,
      coins: this.coinsTaken,
      gates: this.gatesPassed,
    };
  }

  // ---- Water: the karts fall in, are fished out and put back on the road ----

  private get respawnDelay(): number {
    return this.race.circuit.water?.respawnDelay ?? DEFAULT_RESPAWN_DELAY;
  }

  /** In the water (and not jumping over it): falls in; else remembers the ground */
  private checkWater(racer: Racer, now: number) {
    // (flying over the water: falls in where it lands)
    if (racer.jumpStart >= 0 || racer.airborne) {
      return;
    }
    if (this.circuitService.isWater(racer.x, racer.y)) {
      this.startFall(racer, now);
      this.splashes?.splash(
        racer.x,
        -racer.y,
        this.circuitService.heightAt(racer.x, racer.y)
      );
    } else if (this.racerService.getGround(racer.x, racer.y) > WALL) {
      racer.lastDryX = racer.x;
      racer.lastDryY = racer.y;
    }
  }

  /**
   * The kart falls (in the water, through a trapdoor): it sinks, then is put back on
   * the road from `lastDryX`, `lastDryY`
   */
  private startFall(racer: Racer, now: number) {
    if (racer.fallStart >= 0) {
      return;
    }
    racer.fallStart = now;
    racer.falls++;
    racer.trick = false;
    racer.respawned = false;
    racer.accelerationLevel = 0;
    racer.speed = 0;
    this.racerService.cancelDrift(racer);
    if (!racer.ai) {
      this.audioService.stopSound(SoundKey.drift);
    }
  }

  private updateFall(racer: Racer, now: number) {
    const t = now - racer.fallStart;
    if (!racer.respawned && t >= FALL_SINK_TIME + FALL_RESPAWN_PAUSE) {
      this.respawn(racer);
    }
    if (t >= this.respawnDelay) {
      racer.fallStart = -1;
      racer.respawned = false;
    }
  }

  // ---- Off the road too long: a magnet carries the kart back onto it ----

  /**
   * After a kart's move (`before`: its next checkpoint's index before it): a
   * checkpoint missed, too long off the road, an AI lost: carried back
   */
  private checkOffroad(racer: Racer, now: number, before: number) {
    if (racer.fallStart >= 0 || racer.airborne || racer.finishTime !== null) {
      return;
    }
    if (this.missedRule?.missed(racer, before)) {
      this.offroad.set(racer, 0);
      this.wedged.delete(racer);
      // (to the last checkpoint it validated, not to where it is)
      this.startCarry(racer, now, this.missedRule.respawn(racer));
      return;
    }
    const ground = this.racerService.getGround(racer.x, racer.y);
    const off = ground > WALL && ground < OFFROAD_GROUND;
    const ticks = off ? (this.offroad.get(racer) ?? 0) + 1 : 0;
    this.offroad.set(racer, ticks);
    if (ticks >= OFFROAD_TICKS) {
      this.offroad.set(racer, 0);
      this.wedged.delete(racer);
      this.startCarry(racer, now);
    } else if (racer.ai && (this.isWedged(racer) || this.isStalled(racer))) {
      this.wedged.delete(racer);
      this.startCarry(racer, now);
    }
  }

  /** An AI no further along the line than STALL_TICKS ago (since put on the road) */
  private isStalled(racer: Racer): boolean {
    if (!this.line || !racer.checkpoint) {
      return false;
    }
    let stall = this.stalls.get(racer);
    if (!stall) {
      stall = { best: -Infinity, ticks: 0 };
      this.stalls.set(racer, stall);
    }
    const next = this.race.circuit.checkpoints.indexOf(racer.checkpoint);
    return stalled(
      stall,
      lineProgress(this.line, racer.ai.lineIndex, racer.nbCheckpoint, next)
    );
  }

  /** An AI still about the place it was STUCK_TICKS ago (counted from this tick) */
  private isWedged(racer: Racer): boolean {
    const spot = this.wedged.get(racer);
    if (
      !spot ||
      Math.hypot(racer.x - spot.x, racer.y - spot.y) > STUCK_RADIUS
    ) {
      this.wedged.set(racer, { x: racer.x, y: racer.y, ticks: 0 });
      return false;
    }
    spot.ticks++;
    return spot.ticks >= STUCK_TICKS;
  }

  /** `to`: where it is put down (a checkpoint missed), else back where it left the road */
  private startCarry(
    racer: Racer,
    now: number,
    to: RespawnPoint | null = null
  ) {
    racer.lastDryX = racer.x;
    racer.lastDryY = racer.y;
    const target = to ?? this.respawnTarget(racer);
    const heightAt = (x: number, y: number) =>
      this.circuitService.heightAt(x, y);
    // (the highest ground on the way: the kart is carried over it)
    let top = -Infinity;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      top = Math.max(
        top,
        heightAt(
          racer.x + (target.x - racer.x) * t,
          racer.y + (target.y - racer.y) * t
        )
      );
    }
    this.carries.set(racer, {
      from: { x: racer.x, y: racer.y, z: heightAt(racer.x, racer.y) },
      to: { x: target.x, y: target.y, z: heightAt(target.x, target.y) },
      top,
      start: now,
      rotationFrom: racer.rotation,
      rotationTo: target.rotation,
      target: to,
    });
    racer.speed = 0;
    racer.accelerationLevel = 0;
    racer.trick = false;
    this.racerService.cancelDrift(racer);
    if (racer.design?.obj) {
      this.magnets?.start(racer.design.obj, now);
    }
    if (!racer.ai) {
      this.audioService.stopSound(SoundKey.drift);
    }
  }

  private updateCarry(racer: Racer, now: number) {
    const carry = this.carries.get(racer);
    if (!carry) {
      return;
    }
    const t = now - carry.start;
    if (t >= CARRY_RELEASE) {
      // Put down: exactly as fished out of the water (checkpoints, heading)
      this.carries.delete(racer);
      this.respawn(racer, carry.target);
      return;
    }
    const pose = carryPose(carry, t);
    racer.prevH = Number.isNaN(racer.h) ? pose.z : racer.h;
    racer.x = pose.x;
    racer.y = pose.y;
    racer.h = pose.z;
    racer.airborne = true;
    racer.vz = 0;
    racer.speed = 0;
    // Turned the way of the race on the way
    const turn =
      ((((carry.rotationTo - carry.rotationFrom) % 360) + 540) % 360) - 180;
    racer.rotation = (carry.rotationFrom + turn * pose.progress + 360) % 360;
    racer.heading = racer.rotation;
  }

  /** Where a kart is put back (the racing line's point closest to where it left) */
  private respawnTarget(racer: Racer): {
    x: number;
    y: number;
    rotation: number;
  } {
    const zone = this.race.rules.challenge?.zone;
    if (zone) {
      const last = this.lastGate;
      const from = last
        ? { x: (last.a.x + last.b.x) / 2, y: (last.a.y + last.b.y) / 2 }
        : zone.start;
      return { x: from.x, y: from.y, rotation: racer.rotation };
    }
    if (!this.line?.points.length) {
      return { x: racer.lastDryX, y: racer.lastDryY, rotation: racer.rotation };
    }
    return this.respawnPoint(racer);
  }

  /**
   * The racing line's point closest to where the kart left the ground, on the way to
   * its next checkpoint (never past it: a lap lost; nor a section back)
   */
  private respawnPoint(racer: Racer): RespawnPoint {
    const next = racer.checkpoint
      ? this.race.circuit.checkpoints.indexOf(racer.checkpoint)
      : -1;
    return respawnPoint(
      this.line,
      { x: racer.lastDryX, y: racer.lastDryY },
      next >= 0 ? next : null
    );
  }

  /**
   * Back on the racing line, at the point closest to where the kart left the ground,
   * facing the way of the race.
   */
  private respawn(racer: Racer, to: RespawnPoint | null = null) {
    racer.respawned = true;
    // (put back a little behind: its progress counted afresh)
    this.stalls.delete(racer);
    const zone = this.race.rules.challenge?.zone;
    if (zone) {
      this.respawnInZone(racer, zone);
      return;
    }
    if (!to && !this.line?.points.length) {
      racer.x = racer.lastDryX;
      racer.y = racer.lastDryY;
      this.racerService.resetHeight(racer);
      this.savePrevious(racer);
      return;
    }
    // (before its next checkpoint: the kart drives through it, none is skipped; a
    // checkpoint missed: just past the last one it validated)
    const point = to ?? this.respawnPoint(racer);
    this.missedRule?.placed(racer, point.index);
    racer.x = point.x;
    racer.y = point.y;
    racer.lastDryX = point.x;
    racer.lastDryY = point.y;
    racer.rotation = point.rotation;
    racer.heading = racer.rotation;
    racer.accelerationLevel = 0;
    racer.speed = 0;
    if (racer.ai) {
      racer.ai.lineIndex = point.index;
      racer.ai.stuckTicks = 0;
      racer.ai.recoverTicks = 0;
    }
    this.racerService.resetHeight(racer);
    this.savePrevious(racer);
  }

  /**
   * In a challenge's zone (the racing line may be out of it): back at the last gate
   * driven through (or the start), heading to the next one
   */
  private respawnInZone(racer: Racer, zone: ChallengeZone) {
    const last = this.lastGate;
    const from = last
      ? { x: (last.a.x + last.b.x) / 2, y: (last.a.y + last.b.y) / 2 }
      : zone.start;
    const next = this.challengeObjects?.next;
    const to = next
      ? { x: (next.a.x + next.b.x) / 2, y: (next.a.y + next.b.y) / 2 }
      : null;
    racer.x = from.x;
    racer.y = from.y;
    racer.lastDryX = from.x;
    racer.lastDryY = from.y;
    // The karts head to (sin(rotation), cos(rotation))
    racer.rotation = to
      ? ((Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI + 360) % 360
      : zone.start.direction;
    racer.heading = racer.rotation;
    racer.accelerationLevel = 0;
    racer.speed = 0;
    this.racerService.resetHeight(racer);
    this.savePrevious(racer);
  }

  private savePrevious(racer: Racer) {
    racer.prevX = racer.x;
    racer.prevY = racer.y;
    racer.prevRotation = racer.rotation;
  }

  private applyActions(racer: Racer, actions: Actions) {
    if (actions[MoveAction.go_backward]) {
      this.racerService.move(racer, MoveAction.go_backward);
    }
    if (actions[MoveAction.go_forward]) {
      this.racerService.move(racer, MoveAction.go_forward);
    }
    racer.braking = !!actions[MoveAction.brake_turn];
    if (racer.braking) {
      this.racerService.move(racer, MoveAction.brake_turn);
    }
    if (actions[MoveAction.no_move]) {
      this.racerService.move(racer, MoveAction.no_move);
      this.racerService.cancelDrift(racer);
    }

    if (actions[MoveAction.turn_left]) {
      this.racerService.rotate(racer, RotateDirection.left);
    }
    if (actions[MoveAction.turn_right]) {
      this.racerService.rotate(racer, RotateDirection.right);
    }
    if (actions[MoveAction.no_turn]) {
      this.racerService.rotate(racer, RotateDirection.front);
    }

    // One hop per press (holding the key keeps the drift, does not hop again)
    const jumpPressed = !!actions[MoveAction.jump] && !racer.jumpHeld;
    racer.jumpHeld = !!actions[MoveAction.jump];
    if (actions[MoveAction.jump]) {
      if (jumpPressed && racer.airborne) {
        // Just after the take-off: a trick
        if (racer.airTicks * PHYSICS_STEP < TRICK_WINDOW) {
          this.startTrick(racer);
        }
      } else if (jumpPressed) {
        this.racerService.jump(racer);
      }
    } else {
      this.racerService.driftTurbo(racer);
    }
  }

  /**
   * The kart's height: it flies off the ramps, banks and bridges' edges, lands with a
   * boost if it did a trick
   */
  private updateHeight(racer: Racer, now: number) {
    const event = this.racerService.updateHeight(racer);
    if (event === "takeOff") {
      // The hop began just before the take-off: a trick too
      if (racer.jumpStart >= 0 && now - racer.jumpStart < TRICK_WINDOW) {
        this.startTrick(racer);
      }
    } else if (event === "landing") {
      if (racer.trick && racer.airTicks >= TRICK_MIN_AIR_TICKS) {
        this.racerService.setBonus(racer, TRICK_BOOST.boost, TRICK_BOOST.time);
        if (!racer.ai) {
          this.audioService.playSound(SoundKey.superbonus);
        }
      }
      racer.trick = false;
    }
  }

  private startTrick(racer: Racer) {
    if (racer.ai || racer.trick) {
      return;
    }
    racer.trick = true;
    racer.trickStart = performance.now();
  }

  /** A kart hit spins out: it lifts off, no steering */
  private static readonly SPIN_ACTIONS: Actions = {
    [MoveAction.no_move]: true,
    [MoveAction.no_turn]: true,
  };

  /** An AI's driving, careful before the traps (waits for a laser to stop...) */
  private trapAi(racer: Racer, now: number): Actions {
    const actions = this.aiActions(racer, now);
    return this.traps ? this.traps.aiActions(racer, actions) : actions;
  }

  /** The floor's traps: conveyor belts push the karts, toxic puddles poison them */
  private updateFloor(racer: Racer, now: number) {
    if (racer.airborne) {
      return;
    }
    const circuit = this.race.circuit;
    for (const belt of circuit.conveyors ?? []) {
      const push = beltPush(belt, racer);
      if (push) {
        this.pushKart(racer, push[0], push[1]);
      }
    }
    for (const zone of circuit.poisonZones ?? []) {
      if (
        racer.shieldUntil <= now &&
        Math.hypot(racer.x - zone.x, racer.y - zone.y) < zone.radius
      ) {
        racer.poisonUntil = now + POISON_ZONE_TIME;
      }
    }
  }

  /** Hit by the circuit (a lava bomb, a trap): spins out, unless protected; true: hit */
  private hitKart(racer: Racer, now: number): boolean {
    if (this.powers) {
      return this.powers.hit(racer, now, VOLCANO_SPIN);
    }
    return spinKart(racer, now, VOLCANO_SPIN);
  }

  /** What the objects need from the game */
  private powerHost(): PowerHost {
    return {
      heightAt: (x, y) => this.circuitService.heightAt(x, y),
      isWall: (x, y) =>
        this.racerService.getGround(x, y) <= WALL &&
        !this.circuitService.isWater(x, y),
      // (the circuit's traps that stop a kart: a shooting star bounces off them)
      obstacle: (racer, x, y) =>
        this.racerService.obstacle?.(racer, x, y) ?? false,
      setBonus: (racer, amount, duration) =>
        this.racerService.setBonus(racer, amount, duration),
      push: (racer, dx, dy) => this.pushKart(racer, dx, dy),
      rankOf: (racer) => {
        const battle = this.race.rules.battle;
        if (battle) {
          // (fewer hearts left: better objects)
          return battlePlace(racer.hearts, battle.hearts);
        }
        return rankShare(this.ranking, racer);
      },
      swap: (a, b) => this.swapKarts(a, b),
      draw: this.race.rules.battle?.crazy ? () => drawCrazy() : undefined,
      onHit: (racer, now, by) => this.loseHeart(racer, now, by),
      sound: (kind) => {
        const key = powerSound(kind);
        if (key !== null) {
          const sound = ITEM_SOUNDS[key];
          this.audioService.playFile(sound.url, sound.volume);
        }
      },
      itemSound: (kind, x, y, heardBy) => {
        const volume = itemHeard(x, y, this.race.player, heardBy);
        if (volume > 0) {
          const sound = ITEM_SOUNDS[kind];
          this.audioService.playFile(sound.url, sound.volume * volume);
        }
      },
    };
  }

  /** Two karts swap their places (the magic hat): the AIs find their line again */
  private swapKarts(a: Racer, b: Racer) {
    swapKarts(a, b);
    for (const racer of [a, b]) {
      this.missedRule?.placed(racer);
      if (racer.ai && this.line) {
        racer.ai.lineIndex = nearestLineIndex(racer, this.line);
      }
    }
  }

  /**
   * The karts bump each other (race/kart-bumps.ts): pushed apart and knocked away by
   * their weight, slowed by the hit. Never into a wall.
   */
  private collideKarts() {
    bumpKarts(
      this.active,
      (racer) => this.carries.has(racer),
      (racer, dx, dy) => this.pushKart(racer, dx, dy),
      (a, b) => {
        this.powers?.contact(a, b, performance.now());
        this.arenaMode?.contact?.(a, b, performance.now());
      },
      undefined,
      (a, b, impulse) => {
        const player = this.race?.player;
        if (
          player &&
          this.honker.bumped(player, a, b, impulse, performance.now())
        ) {
          this.audioService.synth((ctx, out) => playHonkSound(ctx, out));
        }
      }
    );
  }

  /**
   * Slipstream (race/slipstream.ts): a kart going fast right behind another one fills
   * its gauge; full, it gets a boost
   */
  private updateSlipstream() {
    updateSlipstream(
      this.active,
      topSpeed,
      (racer, amount, duration) =>
        this.racerService.setBonus(racer, amount, duration),
      (racer) => {
        if (!racer.ai) {
          this.slipstreamBoost.set(performance.now());
        }
      }
    );
    this.slipstream.set(slipstreamGauge(this.race.player));
  }

  private pushKart(racer: Racer, dx: number, dy: number) {
    this.racerService.push(racer, dx, dy);
  }

  private updateItems() {
    for (const item of this.race.circuit.items) {
      if (item.obj && item.available) {
        item.prevPos.x = item.tempPos.x;
        item.prevPos.y = item.tempPos.y;
        this.itemService.nextFrame(item);
      }
    }
  }

  /**
   * Finished karts first (by time), then by distance done: checkpoints crossed and how
   * close the next one is.
   */
  private updateRanking() {
    const race = this.race;
    const progress = new Map(
      race.racers.map((racer) => [racer, this.getProgress(racer)])
    );
    const ranking = [...race.racers].sort((a, b) => {
      if (a.finishTime !== null || b.finishTime !== null) {
        return (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity);
      }
      return progress.get(b) - progress.get(a);
    });

    // The AIs far ahead of the player ease off, the ones far behind push
    const player = progress.get(race.player);
    for (const racer of race.racers) {
      if (racer.ai) {
        const gap = progress.get(racer) - player;
        racer.ai.pace = 1;
        if (gap > PACE_GAP) {
          racer.ai.pace = PACE_AHEAD;
        } else if (gap < -PACE_GAP) {
          racer.ai.pace = PACE_BEHIND;
        }
      }
    }
    // (200cc: the AIs behind the player pulled on, ai/top-class.ts)
    if (!race.rules.battle) {
      stretchAis(race.racers, race.player, (racer) => progress.get(racer));
    }

    const changed = ranking.some((racer, i) => racer !== this.ranking[i]);
    this.ranking = ranking;
    this.position.set(ranking.indexOf(race.player) + 1);
    if (changed || this.standings().length === 0) {
      this.standings.set(
        ranking.map((racer) => ({ name: racer.name, isPlayer: !racer.ai }))
      );
    }
  }

  private getProgress(racer: Racer): number {
    const checkpoints = this.race.circuit.checkpoints;
    const count = checkpoints.length;
    const next = racer.checkpoint;
    const previous =
      checkpoints[(((racer.nbCheckpoint - 1) % count) + count) % count];
    const middle = (c: Checkpoint) => ({
      x: (c.a.x + c.b.x) / 2,
      y: (c.a.y + c.b.y) / 2,
    });
    const to = middle(next);
    const from = middle(previous);
    const segment = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const left = Math.hypot(to.x - racer.x, to.y - racer.y);
    return racer.nbCheckpoint + Math.min(1, Math.max(0, 1 - left / segment));
  }

  private defineDriverSound() {
    this.audioService.playSound(SoundKey.engine);
    const player = this.race.player;
    if (player.status === RacerStatus.drifting) {
      this.audioService.playSound(SoundKey.drift);
    } else {
      this.audioService.stopSound(SoundKey.drift);
    }

    const now = performance.now();
    this.audioService.updateEngine(player, now, this.race.racers);
    this.audioService.updateLoops(
      itemLoopsHeard(this.powers?.soundLoops(now) ?? [], player)
    );
    // (the circuit's ambience, quiet under its music: faded in at the start)
    const circuit = this.race.circuit;
    this.ambienceMix.step(
      circuitAmbience(circuit.id, circuit.weather?.type ?? null),
      1 / 60
    );
    this.audioService.updateAmbience(
      this.ambienceMix.heard(CIRCUIT_AMBIENCE_SCALE)
    );
  }

  private defineDriverMaterial(actions: Actions, now: number) {
    const player = this.race.player;

    // Leans into the turn little by little (the views in between), back the same way
    let target = 0;
    if (actions[MoveAction.turn_left]) {
      target = 1;
    } else if (actions[MoveAction.turn_right]) {
      target = -1;
    }
    const rate =
      Math.abs(target) > Math.abs(this.playerLean) ? LEAN_IN : LEAN_OUT;
    this.playerLean += Math.max(
      -rate,
      Math.min(rate, target - this.playerLean)
    );
    if (player.status === RacerStatus.drifting) {
      // (drifting: the lean waits on the drift's side)
      this.playerLean = player.driftDirection === RotateDirection.left ? 1 : -1;
    }

    let racerPic: Vector2 = RACER_PICS.GO_FORWARD;

    if (player.status === RacerStatus.drifting) {
      const shake = this.ticks % 10;
      let frameValue = 1;
      if (shake > 6) {
        frameValue = 2;
      } else if (shake < 3) {
        frameValue = 0;
      }

      if (
        player.driftDirection === RotateDirection.left ||
        player.driftDirection === RotateDirection.right
      ) {
        const fire = this.racerService.getDriftingFire(player, now);
        racerPic = DRIFT_PICS[player.driftDirection][fire][frameValue];
      }
    } else if (player.spinUntil > now && !flipping(player, now)) {
      // Hit: spins round and round (a heavy hit: a somersault instead)
      racerPic = viewPic((now / 2.2) % 360, player.driver.turntable);
    } else if (player.trick && player.airborne) {
      // A trick: the kart spins (a full turn on the turntable's views)
      const spin = (now - player.trickStart) / TRICK_SPIN_MS;
      racerPic = viewPic(Math.min(1, spin) * 360, player.driver.turntable);
    } else {
      racerPic = viewPic(this.playerLean * LEAN_ANGLE, player.driver.turntable);
    }

    // Looking behind: the kart seen from the front
    if (this.controlsService.lookingBack && player.spinUntil <= now) {
      racerPic = viewPic(
        180 - this.playerLean * LEAN_ANGLE,
        player.driver.turntable
      );
    }
    this.racerService.updateRacerPic(player, racerPic);
  }

  // ---- Rendering (every screen frame, interpolated between two ticks) ----

  private render(alpha: number, delta: number, now: number) {
    const cameraRotation = this.renderPlayer(alpha, now, delta);
    this.renderBoost(delta);
    this.renderOpponents(alpha, now, cameraRotation);
    this.magnets?.render(now);
    this.hearts?.render(now, this.camera);
    this.arenaMode?.render(now, this.camera);
    this.placeArenaMarkers(now);
    this.placeHeartsArc(now);
    this.placePilotTags();
    this.drawMinimap(now);
    this.renderItems(alpha, delta);
    this.renderSprites();
    this.challengeObjects?.update(now, this.race.player.design?.obj.position);
    this.powers?.render(now);
    this.volcano?.render(now);
    this.belts?.render(now);
    this.antiGravityView?.render(now);
    this.generator?.render(now);
    this.shipLights?.render(now);
    this.traps?.render(now, now - this.startTime, this.race.racers);
    this.glows?.update(this.camera.quaternion, now);
    this.updateBlackout(now);
    this.renderWeather(delta, cameraRotation);
    const renderer = this.renderer;
    const draw = () => renderer.render(this.scene, this.camera);
    if (this.motionBlur) {
      // (a boost on the Ultra profile: through the blur's target, else as is)
      this.motionBlur.render(
        renderer,
        motionBlurAmount(this.settings.value, this.speedFx.blur),
        draw,
        this.hazeAmount(delta)
      );
    } else {
      draw();
    }
  }

  /**
   * The heat haze's strength this frame: near a circuit's volcano (its lava lake),
   * the setting on, not on a phone's profile
   */
  private hazeAmount(delta: number): number {
    const settings = this.settings.value;
    const volcano = this.race.circuit.volcano;
    if (!settings.heatHaze || !volcano) {
      return 0;
    }
    const phone = hubProfile(settings.hubProfile).id === "phone";
    const player = this.race.player;
    const heat = this.heat.update(delta, () =>
      craterHeat(volcano, player.x, player.y)
    );
    return heatHazeAmount(settings, heat, phone, prefersReducedMotion());
  }

  /**
   * Now and then (every 5 to 11 s) the power fails: a few dark blinks over 0.7 s
   * (circuits whose lighting flickers)
   */
  private updateBlackout(now: number) {
    if (!this.race.circuit.lighting?.flicker) {
      return;
    }
    if (this.blackoutAt === 0) {
      this.blackoutAt = now + 4000 + Math.random() * 5000;
    }
    const t = now - this.blackoutAt;
    let dark = 0;
    if (t > BLACKOUT_TIME) {
      this.blackoutAt = now + 5000 + Math.random() * 6000;
    } else if (t > 0) {
      dark = Math.floor(t / 90) % 2 === 0 ? 0.75 : 0.15;
    }
    this.blackout.set(dark);
  }

  /** A boost widens the view (the speed is felt), back smoothly after */
  private renderBoost(delta: number) {
    const camera = this.camera;
    const settings = this.settings.value;
    const fx = this.speedFx;
    this.speedLines?.draw(settings.speedLines ? fx.lines : 0, fx.tint, delta);
    const fov = CAMERA_FOV + (settings.speedEffect ? fx.fov : 0);
    if (Math.abs(fov - camera.fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  /** Rain around the point the camera looks at, splashes of the fallen karts */
  private renderWeather(delta: number, cameraRotation: number) {
    const dt = delta / 1000;
    this.splashes?.update(dt);
    if (!this.rain) {
      return;
    }
    const angle = degToRad(cameraRotation - 90);
    const camera = this.camera.position;
    this.rainTarget.set(
      camera.x + RAIN_AHEAD * Math.cos(angle),
      camera.y + RAIN_AHEAD * Math.sin(angle),
      0
    );
    this.rain.update(dt, this.rainTarget, angle, camera.x, camera.y);
  }

  /** The kart's colors at its place: dark at night but under the lamps */
  private lightKart(racer: Racer, x: number, y: number) {
    const lighting = this.race.circuit.lighting;
    // (the rainbow flower: the kart's colours running through the rainbow)
    const now = performance.now();
    const rainbow = racer.rainbowUntil > now;
    const material = racer.design.material;
    if (!lighting) {
      if (rainbow) {
        material.color.setHSL((now / 400) % 1, 1, 0.75);
        this.rainbowKarts.add(racer);
      } else if (this.rainbowKarts.delete(racer)) {
        material.color.setRGB(1, 1, 1);
        if (racer.tint !== null) {
          material.color.multiply(this.tintColor.setHex(racer.tint));
        }
      }
      return;
    }
    const light = this.circuitService.lightAt(x, y, this.light);
    const min = lighting.minKartLight;
    material.color.setRGB(
      Math.max(min, light[0]),
      Math.max(min, light[1]),
      Math.max(min, light[2])
    );
    if (racer.tint !== null) {
      material.color.multiply(this.tintColor.setHex(racer.tint));
    }
    if (rainbow) {
      material.color.multiply(
        this.rainbowColor.setHSL((now / 400) % 1, 1, 0.75)
      );
    }
  }

  /** The karts tinted by the rainbow flower (their colours given back after it) */
  private readonly rainbowKarts = new Set<Racer>();
  private readonly rainbowColor = new Color();

  private readonly tintColor = new Color();

  /** Interpolated rotation of a kart (the angles wrap at 360) */
  private static interpolateRotation(racer: Racer, alpha: number): number {
    return (
      racer.prevRotation +
      normalizeAngle(racer.rotation - racer.prevRotation) * alpha
    );
  }

  /** Safe after a hit: the kart blinks (hidden one frame out of two, every 80 ms) */
  /** Under one of the circuit's roofs (map pixels): no rain */
  private static sheltered(circuit: Circuit, x: number, y: number): boolean {
    return (
      circuit.shelters?.some(
        ([sx, sy, w, h]) => x >= sx && x <= sx + w && y >= sy && y <= sy + h
      ) ?? false
    );
  }

  private static blinkOff(racer: Racer, now: number): boolean {
    return racer.safeUntil > now && Math.floor(now / 80) % 2 === 0;
  }

  /** The kart's height between two ticks (the ground before the start) */
  private kartHeight(racer: Racer, x: number, y: number, alpha: number) {
    if (Number.isNaN(racer.h)) {
      return this.circuitService.heightAt(x, y);
    }
    return racer.prevH + (racer.h - racer.prevH) * alpha;
  }

  /**
   * A kart's bluish glow on an anti-gravity section (its number: 0 the player), under
   * it on the surface (its object's place less its height along the normal), trailing
   * behind it (its heading: world radians)
   */
  private surfaceGlow(
    index: number,
    obj: Object3D,
    pose: { nx: number; ny: number; nz: number; strength: number } | null,
    heading: number,
    height: number
  ) {
    const view = this.antiGravityView;
    if (!view) {
      return;
    }
    if (!pose || !obj.visible) {
      view.glow(index, 0, 0, 0, 0, 0, 1, 0, 0);
      return;
    }
    view.glow(
      index,
      obj.position.x - pose.nx * height,
      obj.position.y - pose.ny * height,
      obj.position.z - pose.nz * height,
      pose.nx,
      pose.ny,
      pose.nz,
      heading,
      pose.strength
    );
  }

  /** Places the player's kart and the camera behind it; returns the camera's rotation. */
  private renderPlayer(alpha: number, now: number, delta: number): number {
    const player = this.race.player;
    const driverObj = player.design?.obj;
    const rotation = GameService.interpolateRotation(player, alpha);
    if (!driverObj) {
      return rotation;
    }

    const x = player.prevX + (player.x - player.prevX) * alpha;
    const y = player.prevY + (player.y - player.prevY) * alpha;

    const angle = degToRad(rotation - 90);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    driverObj.position.x = x - PLAYER_SPRITE_BACK * cos;
    driverObj.position.y = -y - PLAYER_SPRITE_BACK * sin;
    const fall = this.racerService.getFallView(player, now, this.respawnDelay);
    const ground = this.kartHeight(player, x, y, alpha);
    driverObj.position.z =
      ground +
      player.zBeforeJump +
      this.racerService.getJumpHeight(player, now) +
      fall.z;
    driverObj.visible =
      fall.visible && !GameService.blinkOff(player, now) && player.outAt < 0;
    // Looking behind (R): the camera in front of the kart, facing it
    const back = this.controlsService.lookingBack;
    const view = back ? -1 : 1;
    player.design.plane.rotation.y = degToRad(rotation - (back ? 0 : 180));
    player.design.plane.rotation.z = flipPose(player, now).angle;
    this.lightKart(player, x, y);

    // The camera follows the kart's height, smoothly (no shaking on small bumps, a
    // jump is seen going up); at once when a magnet carries it
    const carried = this.carries.has(player);
    this.cameraGround = carried
      ? ground
      : this.cameraGround +
        (ground - this.cameraGround) *
          (1 - Math.exp(-delta / CAMERA_GROUND_SMOOTHING));
    this.carryView +=
      ((carried ? 1 : 0) - this.carryView) *
      (1 - Math.exp(-delta / CARRY_CAMERA_SMOOTHING));
    this.speedFx.update(player, delta);
    const behind =
      CAMERA_BACK -
      CARRY_CAMERA_BACK * this.carryView -
      (this.settings.value.speedEffect ? this.speedFx.recoil : 0);
    // On a slope: looking up (climbing) or down (going down), smoothly
    const ahead = this.circuitService.heightAt(
      x + CAMERA_SLOPE_PROBE * cos * view,
      y - CAMERA_SLOPE_PROBE * sin * view
    );
    const pitch = player.airborne ? 0 : (ahead - ground) * CAMERA_SLOPE_LOOK;
    this.cameraPitch +=
      (pitch - this.cameraPitch) *
      (1 - Math.exp(-delta / CAMERA_SLOPE_SMOOTHING));
    const camera = this.camera;
    camera.position.x = driverObj.position.x + behind * cos * view;
    camera.position.y = driverObj.position.y + behind * sin * view;
    camera.position.z = Math.max(
      this.cameraGround + player.z + CARRY_CAMERA_UP * this.carryView,
      this.circuitService.heightAt(camera.position.x, -camera.position.y) +
        CAMERA_GROUND_CLEARANCE
    );
    // A volcano's rumble, a lava bomb landing or a crusher slamming close: the view shakes
    const shake = this.settings.value.cameraShake
      ? (this.volcano?.shake(now, x, y) ?? 0) +
        (this.traps?.shake(now, x, y) ?? 0) +
        this.speedFx.shake
      : 0;
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.z += (Math.random() - 0.5) * shake;
    }
    this.lookTarget.set(
      driverObj.position.x + CAMERA_FOCUS * cos * view,
      driverObj.position.y + CAMERA_FOCUS * sin * view,
      this.cameraGround + player.z - CAMERA_HEIGHT + this.cameraPitch
    );
    // An anti-gravity section: the kart on its surface, the camera rolling with it
    if (this.antiGravity) {
      const height = driverObj.position.z - ground;
      const pose = this.antiGravity.placeKart(driverObj, x, y, ground);
      this.antiGravity.placeCamera(
        camera,
        this.lookTarget,
        x,
        y,
        ground,
        pose,
        delta
      );
      this.surfaceGlow(0, driverObj, pose, angle, height);
      const on = (pose?.strength ?? 0) > 0.5;
      if (on && !this.onAntiGravity) {
        this.audioService.synth((ctx, out) => playAntiGravitySound(ctx, out));
      }
      this.onAntiGravity = on;
    }
    camera.lookAt(this.lookTarget);

    // Drifting: the kart shakes
    if (player.status === RacerStatus.drifting && this.ticks % 10 > 5) {
      driverObj.position.x += 0.1;
    }
    return back ? (rotation + 180) % 360 : rotation;
  }

  /**
   * The other karts face the camera (sprites): the view (back, left or right side)
   * depends on their direction compared with the camera's one.
   */
  private renderOpponents(alpha: number, now: number, cameraRotation: number) {
    const facing = degToRad(cameraRotation - 180);
    for (const [index, racer] of this.race.racers.entries()) {
      const obj = racer.design?.obj;
      if (!racer.ai || !obj) {
        continue;
      }
      if (racer.outAt >= 0) {
        obj.visible = false;
        this.antiGravityView?.glow(index + 1, 0, 0, 0, 0, 0, 1, 0, 0);
        continue;
      }
      const x = racer.prevX + (racer.x - racer.prevX) * alpha;
      const y = racer.prevY + (racer.y - racer.prevY) * alpha;
      obj.position.x = x;
      obj.position.y = -y;
      const fall = this.racerService.getFallView(racer, now, this.respawnDelay);
      obj.position.z =
        this.kartHeight(racer, x, y, alpha) +
        racer.zBeforeJump +
        this.racerService.getJumpHeight(racer, now) +
        fall.z;
      // (three skips what is out of the camera's view)
      obj.visible = fall.visible && !GameService.blinkOff(racer, now);
      if (this.antiGravity) {
        const ground = this.kartHeight(racer, x, y, alpha);
        const height = obj.position.z - ground;
        const pose = this.antiGravity.placeKart(obj, x, y, ground);
        this.surfaceGlow(
          index + 1,
          obj,
          pose,
          degToRad(GameService.interpolateRotation(racer, alpha) - 90),
          height
        );
      }
      if (!obj.visible) {
        continue;
      }
      this.lightKart(racer, x, y);

      racer.design.plane.rotation.y = facing;
      // (a heavy hit: its somersault, the sprite turned in its plane)
      racer.design.plane.rotation.z = flipPose(racer, now).angle;
      // Its view by its angle to the camera, every 11.25° (side, front...)
      const spin = spinTurn(racer, now);
      const relative = normalizeAngle(
        GameService.interpolateRotation(racer, alpha) - cameraRotation + spin
      );
      this.racerService.updateRacerPic(
        racer,
        this.driftPic(racer, relative, now) ??
          viewPic(relative, racer.driver.turntable)
      );
    }
  }

  /**
   * An AI drifting, seen from behind: its drift's frame (smoke, then sparks), as the
   * player's; null: its usual view
   */
  private driftPic(
    racer: Racer,
    relative: number,
    now: number
  ): Vector2 | null {
    return opponentDriftPic(
      racer,
      relative,
      now,
      this.racerService.getDriftingFire(racer, now),
      this.ticks
    );
  }

  private renderItems(alpha: number, delta: number) {
    const rotation = (ITEM_ROTATION_PER_STEP * delta) / PHYSICS_STEP;
    for (const item of this.race.circuit.items) {
      const obj = item.obj;
      if (!obj) {
        continue;
      }
      if (!item.available) {
        obj.visible = false;
        continue;
      }

      obj.rotation.x += rotation;
      obj.rotation.y += rotation;
      obj.position.x =
        item.prevPos.x + (item.tempPos.x - item.prevPos.x) * alpha;
      obj.position.y =
        item.prevPos.y + (item.tempPos.y - item.prevPos.y) * alpha;
      obj.visible = true;
      // (on an anti-gravity section: on its surface; world y is the map's -y)
      if (this.surface) {
        const x = obj.position.x;
        const y = -obj.position.y;
        const ground = this.circuitService.heightAt(x, y);
        if (!this.surface.place(obj, x, y, ground, ITEM_HEIGHT)) {
          obj.position.z = ITEM_HEIGHT;
        }
      }
    }
  }

  /**
   * The autorotate sprites face the camera. All are always shown (three skips what is
   * out of the camera's view): no popping in the distance.
   */
  private renderSprites() {
    const spriteRotation = this.race.player.design.plane.rotation.y;
    for (const { sprite, position } of this.placedSprites) {
      if (sprite.autorotate) {
        position.obj.rotation.y = spriteRotation;
      }
    }
  }

  public clearRace() {
    cancelAnimationFrame(this.animation);
    this.animation = 0;
    this.preparing.set(null);
    this.paused.set(false);

    window.removeEventListener("resize", this.onWindowResize);

    this.volcano?.dispose();
    this.volcano = null;
    this.belts?.dispose();
    this.belts = null;
    this.antiGravityView?.dispose();
    this.antiGravityView = null;
    this.antiGravity = null;
    this.surface = null;
    this.onAntiGravity = false;
    this.generator?.dispose();
    this.generator = null;
    this.shipLights?.dispose();
    this.shipLights = null;
    this.traps?.dispose();
    this.traps = null;
    this.racerService.obstacle = null;
    this.hearts?.dispose();
    this.hearts = null;
    this.arenaMode?.dispose();
    this.arenaMode = null;
    this.geiger.reset();
    this.audioService.setEngineDuck(1);
    this.minimap?.dispose();
    this.minimap = null;
    this.heads.clear();
    this.arenaStatus.set(null);
    this.arenaBoard.set([]);
    this.arenaHud.set(null);
    this.arenaMarkers.set([]);
    this.active = [];
    this.goals.clear();
    this.paths.clear();
    this.customTargets.clear();
    this.goalSince.clear();
    this.goalBest.clear();
    this.goalBestAt.clear();
    this.givenUp.clear();
    this.nav = null;
    this.battleOverAt = 0;
    this.battleStandings.set([]);
    this.timeLeft.set(0);
    this.magnets?.dispose();
    this.magnets = null;
    this.carries.clear();
    this.offroad.clear();
    this.wedged.clear();
    this.stalls.clear();
    this.missedRule = null;
    this.carryView = 0;
    this.cameraPitch = 0;
    if (this.scene) {
      GameService.disposeObject(this.scene);
    }
    this.racerService.disposeRacerGeometries();

    this.undoWebGPU = null;
    if (this.renderer) {
      this.renderer.dispose();
    }
    this.threeCanvas?.remove();
    this.speedLines?.dispose();
    this.speedLines = null;
    this.motionBlur?.dispose();
    this.motionBlur = null;

    this.threeCanvas = null;
    this.container = null;
    this.camera = null;
    this.scene = null;
    this.renderer = null;
    this.race = null;
    this.line = null;
    this.ranking = [];
    this.placedSprites = [];
    this.challengeObjects?.dispose();
    this.powers?.dispose();
    this.powers = null;
    this.playerPower.set(null);
    this.poisoned.set(false);
    this.challengeObjects = null;
    this.challengeStats.set(null);
    this.rain = null;
    this.splashes = null;
    this.glows = null;

    this.frameDeltas.fill(0);
    this.frameDeltaIndex = 0;
    this.frameDeltaCount = 0;
    this.frameDeltaSum = 0;
    this.points.set(0);
    this.time.set(0);
    this.lap.set(1);
    this.lapTimes.set([]);
    this.receivedItems.set([]);
    this.fps.set(0);
    this.position.set(1);
    this.standings.set([]);
    this.countdown.set(null);

    this.audioService.stopSound(SoundKey.drift);
    this.audioService.stopSound(SoundKey.engine);
    this.audioService.stopSound(SoundKey.stageMusic);
  }

  /** Frees the GPU memory of the race's meshes (they are created again on each race). */
  private static disposeObject(root: Object3D) {
    const disposed = new Set<{ dispose(): void }>();
    const dispose = (resource: { dispose(): void } | null | undefined) => {
      if (resource && !disposed.has(resource)) {
        disposed.add(resource);
        resource.dispose();
      }
    };

    root.traverse((obj) => {
      const mesh = obj as Mesh;
      if (mesh.geometry) {
        dispose(mesh.geometry);
      }
      if (mesh.material) {
        const materials: Material[] = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const material of materials) {
          dispose((material as Material & { map?: Texture }).map);
          dispose(material);
        }
      }
    });
  }
}
