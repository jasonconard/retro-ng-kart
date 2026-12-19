import { StartGaugeComponent } from "../../shared/start-gauge/start-gauge.component";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgClass } from "@angular/common";
import { DriverService } from "../services/driver.service";
import { CircuitService } from "../services/circuit.service";
import { GameService } from "../services/game.service";
import { MenuMusicService } from "../../shared/services/menu-music.service";
import { ControlsService } from "../services/controls.service";
import { RaceService } from "../services/race.service";
import { Rules } from "../models/rules";
import { POWERS } from "../models/power";
import { ControlsKey } from "../enums/controls";
import { StickComponent } from "../stick/stick.component";
import { GamepadService, PAD } from "../services/gamepad.service";
import { SpeedometerComponent } from "../../shared/speedometer/speedometer.component";
import { TimePipe } from "../../shared/pipes/time.pipe";
import { LapTimePipe } from "../../shared/pipes/lap-time.pipe";
import { ArenaHudComponent } from "../../shared/arena-hud/arena-hud.component";
import { PowerSlotComponent } from "../../shared/power-slot/power-slot.component";
import { RaceFxComponent } from "../../shared/race-fx/race-fx.component";
import { RacePauseComponent } from "../../pages/hub/race-pause/race-pause.component";
import { PilotTagsComponent } from "../../shared/pilot-tags/pilot-tags.component";
import {
  PauseInfo,
  arenaPauseInfo,
  racePauseInfo,
} from "../../pages/hub/race-pause/pause-info";
import {
  BUTTON_SCALE,
  SettingsService,
} from "../../shared/services/settings.service";

/**
 * The race screen: the Three.js canvas and the HUD. The HUD reads the game's signals,
 * so Angular only refreshes it when the lap, the time or the received items change.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "kart-race",
  templateUrl: "./race.component.html",
  styleUrls: ["./race.component.scss", "./race-touch.scss"],
  imports: [
    StartGaugeComponent,
    StickComponent,
    NgClass,
    TimePipe,
    LapTimePipe,
    SpeedometerComponent,
    PowerSlotComponent,
    RaceFxComponent,
    ArenaHudComponent,
    RacePauseComponent,
    PilotTagsComponent,
  ],
})
export class RaceComponent implements OnInit, OnDestroy {
  private driverService = inject(DriverService);
  private circuitService = inject(CircuitService);
  private gameService = inject(GameService);
  private raceService = inject(RaceService);
  private controlsService = inject(ControlsService);
  /** The object button's finger slid: its mark on the button */
  protected readonly aimSlide = this.controlsService.aimSlide;

  private readonly screenRef =
    viewChild.required<ElementRef<HTMLElement>>("screen");

  readonly exitRace = output<void>();

  readonly rules = input.required<Rules>();

  public readonly race = this.raceService.race;
  public readonly isLoading = this.raceService.loading;
  /** The race prepared before its countdown: its label, how far (%) */
  protected readonly prepLabel = computed(() =>
    this.race()?.rules.battle
      ? "Préparation de l'arène…"
      : "Préparation de la course…"
  );
  protected readonly prepPercent = computed(() =>
    Math.round((this.gameService.preparing() ?? 0) * 100)
  );
  public readonly time = this.gameService.time;
  public readonly position = this.gameService.position;
  public readonly standings = this.gameService.standings;
  public readonly countdown = this.gameService.countdown;
  public readonly startGauge = this.gameService.startGauge;
  public readonly lap = this.gameService.lap;
  public readonly lapTimes = this.gameService.lapTimes;
  /** Slipstream gauge (0..1), and its boost (keyed: the text pops at each one) */
  public readonly slipstream = this.gameService.slipstream;
  public readonly slipstreamBoost = this.gameService.slipstreamBoost;
  /** The object held (item boxes), drawn like a slot machine; the blurred view */
  public readonly powerId = this.gameService.playerPower;
  public readonly power = computed(() => {
    const id = this.gameService.playerPower();
    return id ? POWERS[id] : null;
  });
  public readonly powerUses = this.gameService.playerPowerUses;
  public readonly powerRolling = this.gameService.playerPowerRolling;
  public readonly poisoned = this.gameService.poisoned;
  public readonly blackout = this.gameService.blackout;
  /** Item boxes in this race */
  public readonly hasItems = computed(() => !!this.race()?.rules.items);
  public readonly bestLapTime = computed(() => {
    const times = this.lapTimes();
    return times.length > 0 ? Math.min(...times) : null;
  });
  public readonly receivedItems = this.gameService.receivedItems;
  /** A battle: everyone's hearts, the time left (s), the player's hearts (full or not) */
  public readonly battleStandings = this.gameService.battleStandings;
  public readonly timeLeft = this.gameService.timeLeft;
  /** An arena's HUD (« 13 · Arènes »): its state, its marks (placed by the game) */
  public readonly arenaHud = this.gameService.arenaHud;
  public readonly arenaMarkers = this.gameService.arenaMarkers;
  private readonly arenaView = viewChild(ArenaHudComponent);
  private readonly tagsView = viewChild(PilotTagsComponent);
  public readonly jumpButtonPushed = this.controlsService.jumpPushed;
  /** FREIN held by the jump's finger slid onto it */
  public readonly brakeSlid = this.controlsService.brakeSlid;

  public readonly circuitBackground = signal("");

  public readonly isTouchScreen = this.controlsService.isTouchDevice;
  private readonly pad = inject(GamepadService);
  private readonly menuMusic = inject(MenuMusicService);
  /** The touch controls: on a touch screen, unless a pad is played with */
  public readonly showTouch = computed(
    () => this.isTouchScreen && !this.pad.active()
  );
  /** The race paused (Start, P): a small menu over it */
  public readonly paused = this.gameService.paused;
  /** The race over: the HUD and the touch buttons gone, under the scores */
  public readonly over = computed(() => !!this.gameService.result());
  private readonly pauseView = viewChild(RacePauseComponent);
  /**
   * What the pause shows (« Pause · en course », « 9 · Pause en arène »): read when it
   * opens (the race stopped meanwhile)
   */
  public readonly pauseInfo = computed<PauseInfo | null>(() => {
    const race = this.race();
    if (!this.paused() || !race) {
      return null;
    }
    const battle = race.rules.battle;
    if (battle) {
      return arenaPauseInfo(
        battle.game,
        race.circuit.name,
        this.arenaHud(),
        battle.duration > 0 ? this.timeLeft() : null,
        false
      );
    }
    return racePauseInfo({
      name: race.circuit.name,
      lap: this.lap(),
      laps: race.rules.laps ?? 3,
      position: this.position(),
      count: race.racers.length,
      time: this.time(),
      note: "Abandonner : retour au menu, la course ne compte pas.",
    });
  });
  public readonly padActive = this.pad.active;
  /** The settings: the frames per second shown, the touch buttons' side and size */
  private readonly settings = inject(SettingsService).settings;
  public readonly showFps = computed(
    () => this.settings().fpsDisplay !== "none"
  );
  public readonly showSpeedometer = computed(
    () => this.settings().showSpeedometer
  );
  /** The kart the speedometer follows: the player's */
  readonly kart = () => this.race()?.player ?? null;
  public readonly fps = this.gameService.fps;
  public readonly buttonsLeft = computed(
    () => this.settings().stickSide === "right"
  );
  public readonly buttonScale = computed(
    () => BUTTON_SCALE[this.settings().buttonSize]
  );
  readonly keys = ControlsKey;

  constructor() {
    // A menu over the race (the pause, the results): the pad navigates it
    effect(() => {
      this.pad.setOverlay("race-pause", this.paused());
      this.pad.setOverlay("race-result", !!this.gameService.result());
    });
    // The pause menu: the menus' music under it (Lap of Leisure)
    effect(() => this.menuMusic.pauseMenu(this.paused()));
    // (the pilots' tags: placed every frame by the game, in their layer)
    effect(() => {
      this.gameService.pilotTagLayer =
        this.tagsView()?.layer().nativeElement ?? null;
    });
    // (the arena's marks: placed every frame by the game, in the HUD's layer)
    effect(() => {
      this.gameService.arenaMarkerLayer =
        this.arenaView()?.marks()?.nativeElement ?? null;
    });
    // (a Bataille: the player's hearts' arc over its kart, placed every frame too)
    effect(() => {
      this.gameService.heartsArcSlot =
        this.arenaView()?.heartsArc()?.nativeElement ?? null;
    });
    const presses = this.pad.pressed$.subscribe(({ button }) => {
      if (button === PAD.START) {
        this.togglePause();
      }
    });
    // (the capture: the pause gets its keys before the page, Escape resumes)
    const onKey = (event: KeyboardEvent) => this.pauseKey(event);
    document.addEventListener("keydown", onKey, true);
    inject(DestroyRef).onDestroy(() => {
      presses.unsubscribe();
      document.removeEventListener("keydown", onKey, true);
      this.pad.setOverlay("race-pause", false);
      this.pad.setOverlay("race-result", false);
      this.menuMusic.pauseMenu(false);
    });
  }

  togglePause() {
    this.gameService.setPaused(!this.paused());
  }

  resume() {
    this.gameService.setPaused(false);
  }

  /** Start it again from its pause */
  restart() {
    this.gameService.setPaused(false);
    this.raceService.retry();
  }

  /** Quit the race from its pause (the page goes back where it came from) */
  quit() {
    this.gameService.setPaused(false);
    this.exitRace.emit();
  }

  /**
   * P pauses the race (or resumes it); paused, the keys are the pause's: Escape (or P)
   * resumes, the arrows move between its buttons, Enter presses one; the page gets
   * none of them (its Escape would quit)
   */
  private pauseKey(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.matches?.("input, textarea, select")) {
      return;
    }
    if (!this.paused()) {
      if (event.code === "KeyP" && !event.repeat && this.race()) {
        event.preventDefault();
        this.togglePause();
      }
      return;
    }
    event.stopImmediatePropagation();
    event.preventDefault();
    const view = this.pauseView();
    if (event.code === "KeyP" && !view?.optionsOpen()) {
      this.resume();
      return;
    }
    // (the pause's own keys: ↑ ↓ ← → choose, Enter, Escape resumes or leaves its options)
    view?.onKey(event);
  }

  ngOnDestroy(): void {
    this.controlsService.setRacing(false);
    this.gameService.arenaMarkerLayer = null;
    this.gameService.heartsArcSlot = null;
    this.gameService.pilotTagLayer = null;
    this.raceService.clearRace();
  }

  /** A touch button pressed or released (the touch keeps its own events) */
  touch(event: Event, key: ControlsKey, pressed: boolean) {
    event.preventDefault();
    this.controlsService.touchButton(key, pressed);
  }

  /**
   * The object button's finger: put (the object pressed), slid (its aim: up ahead,
   * down behind, aside; its length the reach), lifted (used)
   */
  itemTouch(event: TouchEvent, phase: "start" | "move" | "end") {
    this.controlsService.aimSlid(event, phase);
    if (phase !== "move") {
      this.touch(event, this.keys.obj, phase === "start");
    }
  }

  /** SAUT's finger moved: slid onto FREIN, a drift braking */
  jumpSlid(event: TouchEvent) {
    this.controlsService.jumpSlid(event);
  }

  ngOnInit(): void {
    this.controlsService.setRacing(true);
    const driver = this.driverService.currentDriver;
    const circuit = this.circuitService.currentCircuit;

    if (!driver || !circuit) {
      this.exitRace.emit();
      return;
    }

    this.circuitBackground.set(circuit.bgColor);

    this.raceService.initRace(this.screenRef().nativeElement, this.rules());
  }
}
