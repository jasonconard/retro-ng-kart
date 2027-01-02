import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../shared/i18n/i18n.service";
import { weatherNameIn } from "../../engine/hub/weather/hub-weather-catalog";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import type { HubRaceHud } from "../../engine/hub/race/hub-race";
import { Router } from "@angular/router";
import { HubService } from "../../engine/hub/hub.service";
import { HubStateService } from "../../engine/hub/hub-state.service";
import { IslandSite } from "../../engine/hub/island";
import { DriverService } from "../../engine/services/driver.service";
import { ControlsService } from "../../engine/services/controls.service";
import { CircuitService } from "../../engine/services/circuit.service";
import { ControlsKey } from "../../engine/enums/controls";
import { StickComponent } from "../../engine/stick/stick.component";
import {
  FPS_DISPLAYS,
  SettingsService,
} from "../../shared/services/settings.service";
import { MenuStateService } from "../../menu/menu-state.service";
import { ARENAS, CIRCUITS, CUPS } from "../../menu/catalog";
import { circuitName } from "../../menu/catalog-en";
import { HubMinimapComponent } from "./hub-minimap.component";
import { DeepHudComponent } from "./deep/deep-hud.component";
import { DiveHudComponent } from "./deep/dive-hud.component";
import { AloftHudComponent } from "./aloft/aloft-hud.component";
import { SkyGardenHudComponent } from "./sky-garden/sky-garden-hud.component";
import { SanctuaryHudComponent } from "./sanctuary/sanctuary-hud.component";
import { RIDE_TEXTS, TourHudComponent } from "./airport/tour-hud.component";
import { CoasterHudComponent } from "./coaster/coaster-hud.component";
import { TinyHudComponent } from "./tiny/tiny-hud.component";
import { LavaGaugeComponent } from "./lava-gauge/lava-gauge.component";
import { SkyGaugeComponent } from "./sky-gauge/sky-gauge.component";
import { BossLockButtonComponent } from "./boss-lock/boss-lock-button.component";
import { ShrinkButtonComponent } from "./shrink/shrink-button.component";
import { DeepNewsService } from "../../engine/hub/deep/deep-news.service";
import { HubMapService } from "./hub-map/hub-map.service";
import { HuntMapComponent } from "./hunt-map/hunt-map.component";
import { TREASURE_HUNT } from "../../engine/hub/prelude/fair-catalog";
import { AppVisibilityService } from "../../shared/services/app-visibility.service";
import { VehicleShopService } from "../../menu/vehicle-shop.service";
import { shopZone } from "../../engine/hub/village/zone-merchants";
import { HubPauseComponent, PauseTabId } from "./hub-pause/hub-pause.component";
import { RacePauseComponent } from "./race-pause/race-pause.component";
import { PilotTagsComponent } from "../../shared/pilot-tags/pilot-tags.component";
import {
  PauseInfo,
  arenaGameName,
  arenaPauseInfo,
  racePauseInfo,
} from "./race-pause/pause-info";
import { ChallengeHudComponent } from "./challenge-hud/challenge-hud.component";
import { QuestHudComponent } from "./quest-hud/quest-hud.component";
import { ChallengeResultComponent } from "./challenge-result/challenge-result.component";
import { ChallengeService } from "../../engine/hub/challenges/challenge.service";
import { WEAPON_POWER } from "../../engine/hub/school/weapon-school";
import { MenuSfxService } from "../../shared/services/menu-sfx.service";
import { MusicPillComponent } from "../music/music-pill.component";
import { MenuMusicService } from "../../shared/services/menu-music.service";
import { Driver } from "../../engine/models/driver";
import { POWERS, powerIcon } from "../../engine/models/power";
import { RACE_RULES } from "../../engine/models/rules";
import { PowerSlotComponent } from "../../shared/power-slot/power-slot.component";
import { RaceFxComponent } from "../../shared/race-fx/race-fx.component";
import { ThreatsComponent } from "../../shared/threats/threats.component";
import { HubProfileChoice } from "../../engine/hub/hub-profile";
import type { RendererChoice } from "../../engine/render/renderer-choice";
import { SpeedometerComponent } from "../../shared/speedometer/speedometer.component";

import { GamepadService, PAD } from "../../engine/services/gamepad.service";
import { PadButtonComponent } from "../../shared/pad-key/pad-key.component";
import { CarnetPointerComponent } from "./hub-carnet/carnet-pointer.component";
import { HubTalkComponent } from "./hub-talk/hub-talk.component";
import { NoticePileComponent } from "./notice-pile/notice-pile.component";
import { SteleCardComponent } from "./stele-card/stele-card.component";
import { TreasureService } from "../../engine/hub/treasures/treasure.service";
import { CupWingService } from "../../engine/hub/museum/cup-wing.service";
import { CupWingCardComponent } from "./cup-wing-card/cup-wing-card.component";
import { TreasureCardComponent } from "./treasure-card/treasure-card.component";
import { HintSteleService } from "../../engine/hub/carnet/hint-steles";
import { CoinGainComponent } from "./coin-gain/coin-gain.component";
import { NoticeService } from "../../engine/hub/notices/notice.service";
import { CarnetService } from "../../engine/hub/carnet/carnet.service";
import { QuestService } from "../../engine/hub/quests/quest.service";
import { HubArenaChoiceComponent } from "./hub-arena-choice/hub-arena-choice.component";
import { ArchipelBuildComponent } from "./archipel/archipel-build.component";
import { ArchipelHomeComponent } from "./archipel/archipel-home.component";
import {
  ArchipelRaceComponent,
  ArchipelRaceRules,
} from "./archipel/archipel-race.component";
import { ArchipelPartyService } from "../../engine/hub/archipel/archipel-party.service";
import { ArchipelService } from "../../engine/hub/archipel/archipel.service";
import { HOME, landing } from "../../engine/hub/archipel/ferry";
import { PLOTS, isPlot } from "../../engine/hub/archipel/plot";
import { HubRaceChoiceComponent } from "./hub-race-choice/hub-race-choice.component";
import { CupComposerComponent } from "./cup-composer/cup-composer.component";
import { CupBoardComponent } from "./cup/cup-board.component";
import { CupVeilComponent } from "./cup/cup-veil.component";
import { CupCallComponent } from "./cup-online/cup-call.component";
import { CupTableComponent } from "./cup-online/cup-table.component";
import { CustomCupService } from "../../engine/hub/cup/custom-cup.service";
import { CUP_KARTS, CupPhase } from "../../engine/multi/multi-cup";
import { cupOfHost } from "../../engine/hub/cup/cup-hosts";
import { CupService } from "../../engine/hub/cup/cup.service";
import {
  CUSTOM_CUP,
  CustomCup,
  cupRules,
  cupShare,
} from "../../engine/hub/cup/custom-cup";
import { HubRaceHudComponent } from "./hub-race-hud/hub-race-hud.component";
import { LoanCardComponent } from "./loan-card/loan-card.component";
import { PowerCardComponent } from "./power-card/power-card.component";
import { BossInviteComponent } from "./boss-invite/boss-invite.component";
import { BossHudComponent } from "./boss-hud/boss-hud.component";
import { BossReward, BossService } from "../../engine/hub/boss/boss.service";
import { FULL } from "../../engine/hub/prelude/fair-catalog";
import { FAIR_RULES } from "../../engine/hub/prelude/fair-race";
import { FairService } from "../../engine/hub/prelude/fair.service";
import { MENTOR_ID } from "../../engine/hub/prelude/prelude-catalog";
import type { Challenge } from "../../engine/hub/challenges/challenge-catalog";
import { PreludeService } from "../../engine/hub/prelude/prelude.service";
import { ProgressionService } from "../../engine/hub/progression/progression.service";
import {
  arenaEntry,
  islandBossArenas,
} from "../../engine/hub/boss/kraken-cove";
import { ScoresComponent } from "../scores/scores.component";
import {
  RaceRecords,
  nextTier,
  raceCoins,
  recordRace,
} from "../../engine/hub/race/race-rewards";
import { MultiService } from "../../engine/multi/multi.service";
import { LONG_PAUSE } from "../../engine/multi/multi-config";
import { HubEmotesComponent } from "./hub-emotes/hub-emotes.component";
import { HubHostLostComponent } from "./hub-host-lost/hub-host-lost.component";
import { HubRaceCallComponent } from "./hub-race-call/hub-race-call.component";
import { HubRaceLobbyComponent } from "./hub-race-lobby/hub-race-lobby.component";
import { Presence, RaceSetup, inGame } from "../../engine/multi/multi-protocol";
import { GameMode, Rules } from "../../engine/models/rules";

/** A teleport pad's flash (ms) before its race starts */
const TELEPORT_FLASH = 650;
/**
 * The app hidden less than this (ms) then shown again: its pause closed again (a
 * flicker; shownAgain)
 */
const HIDDEN_FLICKER = 700;
/** An arena's game together: the karts at most (the players, the AIs filling) */
const ARENA_KARTS = 8;
/** ...its AIs' skill (the arena menu's) */
const ARENA_AI_SKILL = 0.92;
/** A view's name shown this long once chosen (ms) */
const VIEW_LABEL_TIME = 1400;
/** L'écran entre deux courses d'une coupe, plein avant que la course soit rangée (ms) */
const CUP_VEIL = 300;
/** Les scores d'une course de coupe en ligne, avant son classement (ms) */
const CUP_SCORES = 5000;

/** Sizes of the touch buttons (the settings) */
const BUTTON_SCALE = { small: 0.85, normal: 1, large: 1.25 } as const;
/**
 * The touch buttons' row (px, before its scale; the stylesheet's sizes): FREIN and
 * SAUT with their gap, a race's object, an online party's emotes, the shrinking once
 * won, each with its gap
 */
export const TOUCH_ROW = {
  base: 64 + 12 + 84,
  item: 64 + 12,
  emote: 48 + 12,
  shrink: 48 + 12,
  lock: 56 + 12,
  dive: 72 + 12,
};

/**
 * The hub: the island, driven freely. A small HUD (the island, the biome, the nearby
 * race, the minimap), the touch controls on the touch screens. Near a race's entrance,
 * Enter launches it (back on the island after; a circuit raced on the island itself,
 * HubService.raceCourse: its race where it lies, under its dome, the island's page
 * staying; the others: their map apart), near an arena's it opens the choice of
 * its game (HubArenaChoiceComponent, over the frozen island; the game played in the
 * arena itself, on the island); driving onto a teleport pad (the alien
 * ship's) launches its race after a flash; Escape (or the Pause button) opens the pause
 * menu over the frozen game. [ / ] (or Page down / up) move the island's clock by an
 * hour, N forces the next weather, V changes the view (the pad's left stick
 * pressed, a touch screen's button by the pause: hub-camera.ts). An online party: T opens the emotes' wheel, 1 to
 * 6 send one (the pad: its right stick pressed; a touch screen: the button near
 * FREIN); its host lost, a guest's banner counts down.
 */
/** A site's kind, over its name (« Village », « Arène »…) */
const SITE_KINDS: Record<string, TextKey> = {
  arena: "island.map.kind.arena",
  village: "island.map.kind.town",
  place: "island.map.kind.place",
};

/** The island engine's French texts shown here (hub.service.ts), their keys */
const ENGINE_TEXTS: Record<string, TextKey> = {
  "Préparation du rendu": "island.load.render",
  "Lecture de l'île": "island.load.reading",
  "Relief, lieux et circuits": "island.load.relief",
  "Le sol autour du kart": "island.load.ground",
  "Construction du décor": "island.load.scenery",
  "Arrivée du kart": "island.load.kart",
  "Les environs": "island.load.around",
  "Textures du sol": "island.load.textures",
  "L'île n'a pas pu être chargée.": "island.load.error",
  "Rendu WebGPU perdu : l'île repasse en WebGL 2": "island.load.webgpuLost",
  "Rendu perdu : l'île a été rechargée": "island.load.rendererLost",
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-page",
  templateUrl: "./hub-page.component.html",
  styleUrls: ["./hub-page.component.scss", "./hub-page.roam-riders.scss"],
  imports: [
    MusicPillComponent,
    ArchipelBuildComponent,
    ArchipelHomeComponent,
    ArchipelRaceComponent,
    StickComponent,
    HubMinimapComponent,
    HuntMapComponent,
    DeepHudComponent,
    DiveHudComponent,
    AloftHudComponent,
    SkyGardenHudComponent,
    TinyHudComponent,
    CoasterHudComponent,
    TourHudComponent,
    SanctuaryHudComponent,
    ShrinkButtonComponent,
    BossLockButtonComponent,
    SkyGaugeComponent,
    LavaGaugeComponent,
    HubPauseComponent,
    RacePauseComponent,
    PilotTagsComponent,
    ChallengeHudComponent,
    QuestHudComponent,
    ChallengeResultComponent,
    SpeedometerComponent,
    PadButtonComponent,
    CarnetPointerComponent,
    HubTalkComponent,
    NoticePileComponent,
    SteleCardComponent,
    TreasureCardComponent,
    CupWingCardComponent,
    CoinGainComponent,
    HubArenaChoiceComponent,
    HubRaceChoiceComponent,
    CupBoardComponent,
    CupCallComponent,
    CupTableComponent,
    CupComposerComponent,
    CupVeilComponent,
    HubRaceHudComponent,
    BossHudComponent,
    BossInviteComponent,
    LoanCardComponent,
    PowerCardComponent,
    ScoresComponent,
    PowerSlotComponent,
    RaceFxComponent,
    ThreatsComponent,
    HubEmotesComponent,
    HubHostLostComponent,
    HubRaceCallComponent,
    HubRaceLobbyComponent,
    TranslatePipe,
  ],
  host: {
    "(document:keydown)": "onKey($event)",
    "(window:resize)": "hub.resize()",
  },
})
export class HubPageComponent implements OnDestroy {
  readonly hub = inject(HubService);
  private readonly i18n = inject(I18nService);
  private router = inject(Router);
  private menuMusic = inject(MenuMusicService);
  private drivers = inject(DriverService);
  private controls = inject(ControlsService);
  /** The object button's finger slid: its mark on the button */
  protected readonly aimSlide = this.controls.aimSlide;
  private circuits = inject(CircuitService);
  private state = inject(MenuStateService);
  private hubState = inject(HubStateService);
  private readonly settings = inject(SettingsService).settings;
  private sfx = inject(MenuSfxService);
  private visibility = inject(AppVisibilityService);
  /** The island's notebook: its toasts, its badge on the pause button */
  readonly carnet = inject(CarnetService);
  readonly fair = inject(FairService);
  readonly fairTotal = FULL;
  readonly steles = inject(HintSteleService);
  readonly treasures = inject(TreasureService);
  readonly cupWing = inject(CupWingService);
  /** An online party: its chip in the HUD, its messages, its screens */
  readonly multi = inject(MultiService);

  private readonly screen =
    viewChild.required<ElementRef<HTMLElement>>("screen");

  readonly isTouchScreen = this.controls.isTouchDevice;
  private readonly pad = inject(GamepadService);
  /** A pad played with: its buttons' hints, the touch controls hidden */
  readonly padActive = this.pad.active;
  /** The touch controls: on a touch screen, unless a pad is played with */
  readonly showTouch = computed(() => this.isTouchScreen && !this.pad.active());
  readonly keys = ControlsKey;
  /** A race on the island: the object the kart holds, once drawn (the touch button's) */
  readonly racePower = computed(() => {
    const hud = this.hub.raceHud();
    return hud?.power && !hud.powerRolling ? POWERS[hud.power] : null;
  });
  /** A weapons school's exam running: its weapon (the object button shows it) */
  readonly examPower = computed(() => {
    const exam = this.challenges.run()?.challenge.exam;
    return exam ? POWERS[WEAPON_POWER[exam.weapon]] : null;
  });
  /** The object button's icon: as many objects as are left */
  readonly itemIcon = computed(() => {
    const power = this.racePower();
    return power
      ? powerIcon(power.id, this.hub.raceHud()?.powerUses)
      : this.examPower()?.icon;
  });
  /** The frame counter's level: 0 none, 1 the frames, 2 + the quality, 3 + the perf */
  readonly fpsLevel = computed(() =>
    FPS_DISPLAYS.indexOf(this.settings().fpsDisplay)
  );
  /** The frames' dot: green from 50, yellow from 30, else red */
  readonly fpsTone = computed(() => {
    const fps = this.hub.hud().fps;
    if (fps >= 50) {
      return "good";
    }
    return fps >= 30 ? "fair" : "poor";
  });
  readonly showMinimap = computed(
    // (a boss fight: its arena's own radar, boss-hud; the scores screen of a
    // race or an arena game: the map would sit on its title)
    () =>
      this.settings().showMinimap &&
      !this.hub.raceHud()?.boss &&
      !this.hub.raceResult()
  );
  readonly showSpeedometer = computed(() => this.settings().showSpeedometer);
  /** Destruction : le joueur hors course regarde les autres (rien à conduire) */
  readonly watching = computed(() => {
    const game = this.hub.raceHud()?.battle?.game;
    return game?.game === "destruction" && game.watched !== null;
  });
  /** The kart the speedometer follows */
  readonly kart = () => this.hub.kart();
  readonly buttonsLeft = computed(() => this.settings().stickSide === "right");
  readonly buttonScale = computed(
    () => BUTTON_SCALE[this.settings().buttonSize] ?? 1
  );
  /**
   * The touch buttons' row, its width before its scale (px): FREIN and SAUT, a race's
   * object, an online party's emotes (the speedometer kept clear of it)
   */
  readonly touchRow = computed(
    () =>
      TOUCH_ROW.base +
      (this.hub.raceHud()?.items ? TOUCH_ROW.item : 0) +
      (this.canEmote() ? TOUCH_ROW.emote : 0) +
      (this.hub.shrinkHud() ? TOUCH_ROW.shrink : 0) +
      (this.hub.lockHud() === null ? 0 : TOUCH_ROW.lock) +
      (this.hub.diveHud() ? TOUCH_ROW.dive : 0)
  );
  /** The site near the kart, shown under the HUD's row (none in a race) */
  readonly freeSite = computed(() =>
    this.hub.raceHud() ? null : this.hub.hud().site
  );
  /** The race whose entrance the kart is at, if it can be played */
  readonly entrance = computed(() => {
    // (un défi en cours, ou celui dont le donneur est là, passe devant une entrée : son
    // cercle est petit, l'entrée large)
    const site =
      this.challenges.run() ||
      this.challenges.nearby() ||
      this.atCup() ||
      this.hub.bossEntered()
        ? null
        : this.freeSite();
    return site && this.playable(site) ? site : null;
  });
  /**
   * Beside a garage keeper (the village's, the zones'), nothing else to start here: Enter (the pad's A,
   * a touch) opens the garage's shop
   */
  readonly atGarage = computed(
    () =>
      !!this.hub.talk()?.on &&
      !!shopZone(this.hub.talk()?.npc.id) &&
      !this.hub.raceHud() &&
      !this.entrance() &&
      !this.challenges.nearby() &&
      !this.challenges.run() &&
      !this.pauseOpen()
  );
  /** Près de Tante Rustine, son carnet donné : Entrée (A, un toucher) l'ouvre */
  readonly atRustine = computed(
    () =>
      this.fair.met() &&
      !!this.hub.talk()?.on &&
      this.hub.talk()?.npc.id === MENTOR_ID &&
      !this.hub.raceHud() &&
      !this.entrance() &&
      !this.challenges.nearby() &&
      !this.challenges.run() &&
      !this.pauseOpen()
  );
  /** Un pouvoir tout juste gagné : sa carte, une fois le combat et ses fenêtres finis */
  readonly newPower = computed(() =>
    this.pauseOpen() ||
    this.teleporting() ||
    this.choosing() ||
    this.lobbyOpen() ||
    this.archipel.building() ||
    this.hub.loading() ||
    !!this.hub.raceHud() ||
    !!this.hub.raceResult() ||
    !!this.challenges.run() ||
    !!this.challenges.result()
      ? null
      : (this.bosses.freshPowers()[0] ?? null)
  );
  private readonly powerView = viewChild(PowerCardComponent);
  powerSeen() {
    this.bosses.powerSeen();
  }

  /** Près d'un boss ouvert : son invite, « Combattre » (Entrée, A, un toucher) */
  readonly atBoss = computed(() =>
    !this.hub.raceHud() &&
    !this.challenges.nearby() &&
    !this.challenges.run() &&
    !this.pauseOpen() &&
    !this.newPower() &&
    !this.multi.active()
      ? this.hub.bossEntered()
      : null
  );
  fightBoss() {
    const id = this.atBoss();
    if (id) {
      this.startBoss(id);
    }
  }
  /** Sur le quai du Grand Tour : Entrée (A, un toucher) fait monter */
  readonly atCoaster = computed(
    () =>
      this.hub.coasterNear() &&
      !this.hub.raceHud() &&
      !this.entrance() &&
      !this.challenges.run() &&
      !this.pauseOpen()
  );
  boardCoaster() {
    this.hub.boardCoaster();
  }
  /** Derrière la rampe de l'avion : Entrée (A, un toucher) fait monter */
  readonly atTour = computed(
    () =>
      !!this.hub.tourNear() &&
      !this.hub.raceHud() &&
      !this.entrance() &&
      !this.challenges.run() &&
      !this.pauseOpen()
  );
  readonly rideTexts = RIDE_TEXTS;
  boardTour() {
    this.hub.boardTour();
  }
  // ---- Les coupes (engine/hub/cup) ----

  readonly cups = inject(CupService);
  /**
   * Tout près d'un commissaire : sa coupe, avant la course du circuit dont il garde le
   * départ (son cercle est petit, l'entrée large). En ligne : celle à composer
   * seulement, pour l'hôte
   */
  readonly atCup = computed(() => {
    const cup = cupOfHost(this.hub.cupHost());
    if (
      !cup ||
      this.hub.raceHud() ||
      this.challenges.nearby() ||
      this.challenges.run() ||
      this.pauseOpen() ||
      (this.multi.active() &&
        (this.multi.role() !== "host" || cup !== CUSTOM_CUP)) ||
      this.cupVeil()
    ) {
      return null;
    }
    // (en ligne : une coupe neuve, celle courue seul attend)
    const run = this.multi.active() ? null : this.cups.run();
    return {
      id: cup,
      own: cup === CUSTOM_CUP,
      // (chez l'organisateur : le nom de la sienne, si elle l'attend)
      name: (run?.cup === cup && run.custom?.name) || this.cupName(cup),
      // (commencée, puis quittée : sa prochaine course)
      resume:
        run?.cup === cup ? { n: run.done + 1, total: run.races.length } : null,
    };
  });
  /** Sa cylindrée se choisit, l'île arrêtée */
  readonly cupChoice = signal<{
    id: string;
    name: string;
    races: string[];
    instead: string | null;
  } | null>(null);
  /** Chez l'organisateur : la coupe à composer, l'île arrêtée */
  readonly composing = signal(false);
  private readonly composer = viewChild(CupComposerComponent);
  /** La coupe en cours, qu'une autre remplacerait */
  readonly runningCup = computed(() => {
    const run = this.cups.run();
    return run && (run.custom?.name ?? this.cupName(run.cup));
  });
  /** La course de coupe qui se prépare, puis son titre sur le plan de caméra */
  readonly cupVeil = signal<{
    cup: string;
    name: string;
    n: number;
    total: number;
  } | null>(null);
  readonly cupLoading = signal(false);
  // ---- La coupe en ligne (engine/multi/multi-cup-party.ts) ----

  private readonly customs = inject(CustomCupService);
  /** Son salon : l'hôte compose, ses amis regardent et proposent, l'île arrêtée */
  readonly cupLobby = computed(() => this.multi.cup.phase() === "compose");
  private cupLobbyWas = false;
  private readonly cupCallView = viewChild(CupCallComponent);
  /** L'hôte invite à sa coupe : la carte, sur l'île seulement */
  readonly cupCalling = computed(
    () =>
      this.multi.cup.invited() &&
      !this.hub.raceHud() &&
      this.multi.reconnectUntil() === null
  );
  /** Son classement à l'écran : les scores lus, ou un moment après */
  readonly cupTable = signal(false);
  private cupTableTimer = 0;
  /** Les scores sont là depuis (performance.now ; 0 : pas encore) */
  private scoresAt = 0;
  /** Les scores lus : le classement de la coupe à leur place */
  readonly cupBoardOpen = signal(false);
  /** La fin d'une coupe à l'écran, le joueur dans les trois premiers */
  private readonly onPodium = computed(() => {
    if (this.cupTable()) {
      const cup = this.multi.cup;
      const place = (cup.view()?.rows ?? []).findIndex(
        (row) => row.id === cup.me
      );
      return cup.phase() === "final" && place >= 0 && place < 3;
    }
    const place = this.cupBoardOpen() && this.cups.board()?.final?.place;
    return !!place && place <= 3;
  });
  readonly cupNext = computed(() => this.courseName(this.cups.next()));
  /** Le nom de la coupe courue (gardé quand elle vient de finir) */
  readonly cupTitle = signal("");

  private readonly shop = inject(VehicleShopService);
  private readonly quests = inject(QuestService);
  private launching = false;
  /** A teleport pad's flash on screen (its race about to start) */
  readonly teleporting = signal(false);
  private teleportTimer = 0;
  /** The island's map asked for (openMapAt): the pause on its Carte tab */
  private readonly maps = inject(HubMapService);
  /** The cinema view: black bars above and below */
  readonly letterbox = computed(() => this.hub.view() === "cinema");
  /** The view just chosen: its name, a moment */
  readonly viewLabel = signal<string | null>(null);
  private viewLabelTimer = 0;
  /** The wind indicator's bars (1-5) */
  readonly windBars = [1, 2, 3, 4, 5];
  readonly challenges = inject(ChallengeService);
  readonly archipel = inject(ArchipelService);
  /** En ligne : les îles de l'hôte pour tout le monde */
  private readonly party = inject(ArchipelPartyService);
  private readonly buildView = viewChild(ArchipelBuildComponent);
  private readonly archipelHomeView = viewChild(ArchipelHomeComponent);
  private readonly archipelRaceView = viewChild(ArchipelRaceComponent);
  private readonly bosses = inject(BossService);
  /** The prelude (its basin, its lessons, its fights: engine/hub/prelude) */
  readonly prelude = inject(PreludeService);
  /** The seals and the relays (étape 2): their counts kept up to date */
  readonly progression = inject(ProgressionService);
  private readonly deepNews = inject(DeepNewsService);
  /** A boss beaten: its victory's rewards (given the first time), null: none yet */
  readonly bossReward = signal<BossReward | null>(null);
  private readonly notices = inject(NoticeService);
  private readonly resultView = viewChild(ChallengeResultComponent);
  /** The island's progress: the menu Progression's percentage */
  readonly explored = this.bosses.islandPercent;
  /** A race on the island or a challenge run: the reduced pause */
  readonly shortPause = computed(
    () => !!this.hub.raceHud() || !!this.challenges.run()
  );
  /** The pause menu open: the game frozen under it */
  readonly pauseOpen = signal(false);
  /** The compilations' detail under the FPS (a tap on it): its text, null closed */
  readonly compileDetail = signal<string | null>(null);
  /** The detail copied (a moment's word on its button) */
  readonly compileCopied = signal(false);
  private readonly pauseView = viewChild(HubPauseComponent);
  private readonly racePauseView = viewChild(RacePauseComponent);
  private readonly huntMapView = viewChild(HuntMapComponent);
  /** La carte de la Chasse au trésor, à la place de la pause d'un défi */
  private readonly huntMapOn = signal(false);
  readonly huntMap = computed(() => this.huntMapOn() && this.pauseOpen());
  /** The pause's tab (Carte, Défis, Carnet, Garage, En ligne, Options) */
  readonly pauseTab = signal<PauseTabId>("map");
  /** An arena's entrance: its game chosen over the frozen island (the arena) */
  readonly arenaChoice = signal<IslandSite | null>(null);
  private readonly arenaView = viewChild(HubArenaChoiceComponent);
  /** Le départ d'une course : sa cylindrée choisie, l'île arrêtée (sinon : 200cc) */
  readonly raceChoice = signal<IslandSite | null>(null);
  private readonly raceView = viewChild(HubRaceChoiceComponent);
  /** Un de ces deux panneaux ouvert */
  private readonly choosing = computed(
    () =>
      !!this.arenaChoice() ||
      !!this.raceChoice() ||
      !!this.cupChoice() ||
      this.composing() ||
      this.cupLobby()
  );
  /** The pilots' tags' layer (a race, a battle on the island): placed by the hub */
  private readonly tagsView = viewChild(PilotTagsComponent);
  /**
   * A race's HUD on the island (a battle: its hearts' arc; another arena game: its
   * marks' layer; both placed by the hub)
   */
  private readonly raceHudView = viewChild(HubRaceHudComponent);
  /** A code to join at once (a link opened), given to the En ligne tab */
  readonly multiCode = signal<string | null>(null);
  /** The emotes' wheel: an online party on the island (not in a race on it) */
  private readonly emotesView = viewChild(HubEmotesComponent);
  readonly canEmote = computed(
    () =>
      this.multi.active() &&
      !this.hub.raceHud() &&
      this.multi.reconnectUntil() === null
  );
  /** The pause menu's line « Jouer à plusieurs »: its party's state, if any */
  readonly online = computed(() =>
    this.multi.active() ? `En ligne · ${this.multi.players().length}` : null
  );
  // ---- The races together (an online party) ----

  /** The host's lobby open (MP06): the island frozen under it */
  readonly lobbyOpen = computed(() => this.multi.lobby() !== null);
  private readonly lobbyView = viewChild(HubRaceLobbyComponent);
  private readonly callView = viewChild(HubRaceCallComponent);
  /** A race called (an invitation unanswered, a proposal): Enter / A says yes */
  readonly calling = computed(
    () =>
      this.cupCalling() ||
      this.multi.invitation()?.mine === null ||
      (this.multi.proposal() !== null && !this.multi.invitation())
  );
  /** The proposal's circuit's name; an arena's game: « Bombe · Dojo » */
  readonly proposalName = computed(() => {
    const proposal = this.multi.proposal();
    if (!proposal) {
      return "";
    }
    if (proposal.game) {
      const arena = this.hub.arenaCourse(proposal.course)?.name ?? "";
      return `${arenaGameName(proposal.game)} · ${arena}`;
    }
    return (
      this.hub.raceCourse(proposal.course)?.name ??
      // (une île dont l'hôte vient de rouvrir la boucle)
      this.plotAt(proposal.course)?.name ??
      ""
    );
  });
  /** L'île construite qui a cet identifiant de course */
  private plotAt(id: string) {
    const at = PLOTS.findIndex((plot) => plot.id === id);
    return this.archipel.plots()[at] ?? null;
  }
  /** How far the kart is from a circuit's entrance (the proposal's card) */
  readonly distanceToSite = (id: string) => this.hub.distanceToSite(id);
  /**
   * A guest at a circuit raced on the island: it proposes it to the host; at an
   * arena: one of its games (chosen first)
   */
  readonly proposing = computed(() => {
    const site = this.entrance();
    if (this.multi.role() !== "guest" || !site) {
      return false;
    }
    if (site.kind === "arena") {
      return this.hub.arenaCourse(site.id) !== null;
    }
    const course = this.hub.raceCourse(site.id);
    return site.kind === "race" && course !== null && !course.solo;
  });
  /**
   * A race's scores (not a battle's): its circuit, the coins won (paid once, at the
   * finish), its records, the next tier
   */
  readonly raceScores = signal<{
    course: string;
    laps: number;
    coins: number;
    records: RaceRecords | null;
    next: { place: number; coins: number } | null;
  } | null>(null);
  /** The race run together: its results' note on the host (the others still racing) */
  readonly stillRacing = computed(() => {
    if (this.inCup()) {
      return this.cupStill();
    }
    if (!this.hub.raceResult() || this.multi.role() !== "host") {
      return null;
    }
    const ids = this.multi.racingGuests();
    const names = this.multi
      .others()
      .filter((p) => ids.includes(p.id) && inGame(p.presence))
      .map((p) => p.name);
    return names.length > 0 ? names.join(", ") : null;
  });
  /** La course de la coupe en ligne, courue ou qui se prépare */
  readonly inCup = computed(
    () => !!this.multi.raceSetup()?.settings.cup && this.hub.onlineRacing()
  );
  /** Qui le classement de la coupe attend encore */
  private cupStill(): string | null {
    if (!this.hub.raceResult()) {
      return null;
    }
    // (leurs arrivées ne sont pas des signaux : relues avec le bandeau de la course)
    this.hub.raceHud();
    const here = new Set(this.multi.others().map((one) => one.id));
    const names = (this.multi.raceSetup()?.grid ?? [])
      .filter(({ id, ai }) => {
        const finish = this.multi.progressOf(id)?.[1] ?? -1;
        return !ai && here.has(id) && finish < 0;
      })
      .map((slot) => slot.name);
    return names.length > 0
      ? this.i18n.t("online.cup.still", { names: names.join(", ") })
      : this.i18n.t("online.cup.soon");
  }
  private togetherStarting = false;
  /** La course en ligne lancée ici */
  private together: RaceSetup | null = null;
  /** In a race on the island (« race »), an arena's game (« arena »), none: null */
  private readonly playing = computed<Presence | null>(() => {
    const race = this.hub.raceHud();
    return race ? (race.battle ? "arena" : "race") : null;
  });

  /** A long pause: shown away to the others of an online party */
  private presenceTimer = 0;
  /** What the pause may change, as it was when it opened */
  private beforePause: {
    driver: Driver;
    profile: HubProfileChoice;
    viewDistance: string;
    farModels: string;
    renderer: RendererChoice;
    antialias: boolean;
    maxSharpness: string;
    adaptiveResolution: string;
    maxFps: string;
    retroPixels: boolean;
  } | null = null;
  /** Where the kart waits, in the pause menu */
  /** Free ride: the place's name, big (its region above), « Île n°1 » off the sites */
  readonly spot = computed(() => {
    const hud = this.hub.hud();
    if (this.hub.plotHere() >= 0) {
      return {
        eyebrow: this.archipel.title(),
        name: this.archipel.name(),
      };
    }
    // (a touch screen has no site's pill: the place's kind over its name, top left)
    const kind =
      hud.site && this.showTouch() && !this.hub.raceHud()
        ? this.i18n.t(SITE_KINDS[hud.site.kind] ?? "island.map.kind.circuit")
        : null;
    return {
      eyebrow:
        kind ??
        (hud.site
          ? hud.biome
          : this.i18n.t(
              this.hub.inDeep() ? "hud.deep.name" : "island.islandOne"
            )),
      name: hud.site ? this.siteName(hud.site) : hud.biome,
    };
  });
  readonly place = computed(() => {
    const hud = this.hub.hud();
    const race = this.hub.raceHud();
    if (race?.battle) {
      return `${arenaGameName(race.battle.gameId ?? "battle")} · ${race.name}`;
    }
    if (race) {
      return this.i18n.t("island.pause.racePlace", {
        name: race.name,
        lap: race.lap,
        laps: race.laps,
      });
    }
    if (this.hub.plotHere() >= 0) {
      return [this.archipel.title(), this.archipel.name(), hud.clock]
        .filter(Boolean)
        .join(" · ");
    }
    return [
      this.i18n.t(this.hub.inDeep() ? "hud.deep.name" : "island.islandOne"),
      hud.biome,
      hud.clock,
    ]
      .filter(Boolean)
      .join(" · ");
  });
  /** A race's or a battle's pause (« Pause · en course », « 9 · Pause en arène ») */
  readonly racePause = computed<PauseInfo | null>(() => {
    const race = this.hub.raceHud();
    if (!race) {
      return null;
    }
    const battle = race.battle;
    if (battle) {
      return arenaPauseInfo(
        battle.gameId ?? "battle",
        race.name,
        battle.game ?? {
          game: "battle",
          hearts: battle.hearts,
          maxHearts: battle.maxHearts ?? battle.hearts,
          left: battle.left,
          rivals: [],
          lastOut: null,
          hitsGiven: battle.hitsGiven ?? 0,
        },
        battle.timeLeft,
        true,
        this.hub.onlineRacing() ? this.multi.role() : "none"
      );
    }
    return racePauseInfo({
      name: race.name,
      lap: race.lap,
      laps: race.laps,
      position: race.position,
      count: race.count,
      time: race.time,
      note: this.raceGiveUp(),
    });
  });
  /** Giving up a race: what it does (a race together: the host's ends it for all) */
  private raceGiveUp(): string {
    if (!this.hub.onlineRacing()) {
      return this.i18n.t("island.pause.giveUpSolo");
    }
    if (this.inCup()) {
      return this.i18n.t(
        this.multi.role() === "host"
          ? "online.cup.giveUpHost"
          : "online.cup.giveUp"
      );
    }
    return this.multi.role() === "host"
      ? this.i18n.t("island.pause.giveUpHost")
      : this.i18n.t("race.together");
  }

  /** A challenge's pause: its name, its note */
  readonly challengePause = computed<PauseInfo | null>(() => {
    const run = this.challenges.run();
    return run
      ? {
          eyebrow: this.i18n.t("ch.pause"),
          title: run.challenge.name,
          chips: [],
          recap: null,
          note: this.i18n.t("ch.giveUpSub"),
        }
      : null;
  });
  /** The pause upright: the area and the time over the place's name */
  readonly pauseWhere = computed(() => {
    const hud = this.hub.hud();
    const race = this.hub.raceHud();
    if (race) {
      return {
        eyebrow: race.battle
          ? arenaGameName(race.battle.gameId ?? "battle")
          : this.i18n.t("island.pause.lap", { lap: race.lap, laps: race.laps }),
        name: race.name,
      };
    }
    if (this.hub.inDeep()) {
      return {
        eyebrow: [this.i18n.t("hud.deep.name"), hud.clock]
          .filter(Boolean)
          .join(" · "),
        name: hud.biome,
      };
    }
    if (this.hub.plotHere() >= 0) {
      return {
        eyebrow: [this.archipel.title(), hud.clock].join(" · "),
        name: this.archipel.name(),
      };
    }
    return {
      eyebrow: [hud.biome, hud.clock].filter(Boolean).join(" · "),
      name: hud.site
        ? this.siteName(hud.site)
        : this.i18n.t("island.islandOne"),
    };
  });

  /**
   * A text of the island's engine (the loading's steps, its error, the renderer's
   * notice: hub.service.ts writes them in French) in the language shown
   */
  engineText(text: string): string {
    if (this.i18n.language() !== "en") {
      return text;
    }
    const materials = /^Préparation des matériaux · (.+)$/.exec(text);
    if (materials) {
      return this.i18n.t("island.load.materials", { n: materials[1] });
    }
    const key = ENGINE_TEXTS[text];
    return key ? this.i18n.t(key) : text;
  }

  /** A weather's (or the wind's) name in the language shown */
  weatherWord(name: string): string {
    return weatherNameIn(name, this.i18n.language());
  }

  /** The loading bar's share, as a whole percentage */
  percent(value: number) {
    return Math.round(value * 100);
  }

  /** The minimap tapped, M, Select: the pause menu on its Carte tab (no race on) */
  openMapTab() {
    if (!this.hub.racing()) {
      this.openPause(true, "map");
      this.huntMapOn.set(
        this.pauseOpen() &&
          this.challenges.run()?.challenge.id === TREASURE_HUNT
      );
    }
  }

  /** « Oui » à ce qu'un ami propose : sa coupe, sa course */
  private answerCall() {
    if (this.cupCalling()) {
      this.cupCallView()?.yes();
    } else {
      this.callView()?.yes();
    }
  }

  /** The keys: to the pause menu while it is open, else the island's ones */
  onKey(event: KeyboardEvent) {
    if (this.newPower()) {
      this.powerView()?.onKey(event);
      return;
    }
    if (this.archipel.building()) {
      // (un ami propose une course : Entrée, sauf sur un bouton)
      if (
        event.key === "Enter" &&
        event.isTrusted &&
        this.calling() &&
        !(event.target as Element | null)?.closest?.("button, input")
      ) {
        event.preventDefault();
        this.answerCall();
        return;
      }
      (
        this.buildView() ??
        this.archipelRaceView() ??
        this.archipelHomeView()
      )?.onKey(event);
      return;
    }
    // (the host's lobby: its keys)
    if (this.lobbyOpen()) {
      this.lobbyView()?.onKey(event);
      return;
    }
    // (le classement de la coupe en ligne prend ses touches lui-même)
    if (this.cupTable()) {
      return;
    }
    // (a race's results: their own keys, Escape back to the island)
    if (this.hub.raceResult()) {
      // (the scores take their keys themselves)
      if (event.key === "Escape" && this.hub.raceResult()?.battle) {
        this.leaveRace();
      }
      return;
    }
    if (this.arenaChoice()) {
      this.arenaView()?.onKey(event);
      return;
    }
    if (this.cupVeil() && !this.pauseOpen()) {
      if (event.key === "Enter" || event.key === "Escape") {
        this.hub.skipRaceIntro();
      }
      return;
    }
    if (this.composing() || this.cupLobby()) {
      this.composer()?.onKey(event);
      return;
    }
    if (this.raceChoice() || this.cupChoice()) {
      this.raceView()?.onKey(event);
      return;
    }
    if (this.challenges.result() && !this.pauseOpen()) {
      this.resultView()?.onKey(event);
      return;
    }
    if (this.pauseOpen()) {
      if (this.huntMap()) {
        this.huntMapView()?.onKey(event);
      } else if (this.shortPause()) {
        this.racePauseView()?.onKey(event);
      } else {
        this.pauseView()?.onKey(event);
      }
      return;
    }
    // (an online party: T and 1 to 6, the emotes; the wheel open, its keys)
    if (this.emotesView()?.onKey(event)) {
      return;
    }
    if (event.key === "Escape") {
      this.back();
    } else if (event.key === "Enter" && this.calling()) {
      // (a race called: yes)
      this.answerCall();
    } else if (event.key === "Enter" && this.dock()) {
      void this.board();
    } else if (event.key === "Enter" && this.onArchipel()) {
      this.actOnPlot();
    } else if (event.key === "Enter") {
      this.startHere();
    } else if (event.key === "Backspace" && !event.repeat) {
      this.otherHere();
    } else {
      this.clockKey(event);
    }
  }

  /**
   * [ / ] or Page down / up: an hour less / more (to see the light); N / Shift+N: the
   * next / previous weather forced everywhere (back to the island's after the last);
   * M the pause on its Carte tab, V the next view (a guest too)
   */
  clockKey(event: KeyboardEvent) {
    // (an online party's guest: the host's clock and weather, not its own)
    const guest = this.multi.role() === "guest";
    // (M: the letter, whatever the keyboard; AZERTY's M is not QWERTY's place)
    if (event.key.toLowerCase() === "m" && !event.repeat) {
      this.openMapTab();
    } else if (event.code === "KeyV" && !event.repeat) {
      this.cycleView();
    } else if (guest) {
      return;
    } else if (event.key === "[" || event.key === "PageDown") {
      this.hub.clock.shift(-1);
      this.multi.worldChanged();
    } else if (event.key === "]" || event.key === "PageUp") {
      this.hub.clock.shift(1);
      this.multi.worldChanged();
    } else if (event.code === "KeyN") {
      this.hub.cycleWeather(event.shiftKey ? -1 : 1);
      this.multi.worldChanged();
    }
  }

  constructor() {
    // (the page opened straight on the island: its loadout, as from the title)
    this.state.mode.set(GameMode.hub);
    this.deepNews.listen();
    this.archipel.attach();
    // Le kart arrive sur une de ses îles : c'est d'elle qu'on parle
    effect(() => {
      this.hub.hud();
      const at = this.hub.plotHere();
      if (at >= 0 && !this.archipel.building() && !this.hub.raceHud()) {
        untracked(() => this.archipel.select(at));
      }
    });
    // Des pièces gagnées sur l'île : leur bruit
    effect(() => {
      if (this.challenges.coinGain()) {
        untracked(() => this.hub.playCoins());
      }
    });
    // A race's end: its rewards (coins, records) once, for the scores
    effect(() => {
      const result = this.hub.raceResult();
      untracked(() => {
        if (!result) {
          this.raceScores.set(null);
          return;
        }
        if (result.battle || this.raceScores()) {
          return;
        }
        const hud = this.hub.raceHud();
        const times = result.lapTimes;
        // (une coupe en ligne : pour le plaisir, rien n'est gagné ni gardé)
        if (this.inCup()) {
          this.raceScores.set({
            course: hud?.name ?? "",
            laps: hud?.laps ?? times.length,
            coins: 0,
            records: null,
            next: null,
          });
          return;
        }
        // (une piste construite : ses temps, ni pièces ni médailles ; celle d'un ami :
        // ses temps non plus, les siens sont rangés sous le même nom)
        const own = !!hud && isPlot(hud.id);
        const timed = !own || this.archipel.host() === null;
        // (une coupe composée : des courses plus ou moins longues, plus ou moins de
        // rivaux ; pièces, exploits et records selon ses réglages)
        const settings = this.cups.racing()
          ? this.cups.run()?.custom?.settings
          : undefined;
        const share = settings ? cupShare(settings) : 1;
        const usual = !settings || settings.length === "normal";
        // (sa place, et ce qu'il a ramassé en route)
        const coins = own
          ? 0
          : Math.round(raceCoins(result.position) * share) + (hud?.coins ?? 0);
        this.fair.raced(hud?.id ?? "", result.position);
        this.challenges.earn(this.cups.score(result.standings));
        if (!own) {
          this.challenges.earn(coins);
          if (!settings || (settings.opponents === 7 && share >= 1)) {
            this.shop.raceDone(hud?.id ?? "", result.position);
          }
        }
        this.raceScores.set({
          course: hud?.name ?? "",
          laps: hud?.laps ?? times.length,
          coins,
          records:
            hud?.id && timed && usual
              ? recordRace(
                  hud.id,
                  result.raceTime,
                  times.length > 0 ? Math.min(...times) : null,
                  own
                    ? { of: this.archipel.trackOf(hud.id), laps: hud.laps }
                    : undefined
                )
              : null,
          next: own || share !== 1 ? null : nextTier(result.position),
        });
      });
    });
    // (une course de coupe quittée, d'où que ce soit : la coupe attend)
    effect(() => {
      if (!this.hub.raceHud()) {
        untracked(() => {
          if (this.cups.racing() && !this.launching) {
            this.cups.leave();
            this.cupBoardOpen.set(false);
          }
        });
      }
    });
    // (le plan fini, ou la course quittée : son titre s'en va)
    effect(() => {
      if (!this.hub.raceIntro() && !this.cupLoading()) {
        this.cupVeil.set(null);
      }
    });
    effect(() => {
      const on = this.onPodium();
      untracked(() => this.hub.podiumMusic(on));
    });
    // (the pilots' tags over the karts: placed every frame by the island)
    effect(() => {
      this.hub.pilotTagLayer = this.tagsView()?.layer().nativeElement ?? null;
    });
    // (a battle: the player's hearts' arc over its kart, placed every frame too)
    effect(() => {
      this.hub.battleHeartsSlot =
        this.raceHudView()?.arena()?.heartsArc()?.nativeElement ?? null;
    });
    // (an arena's game: its marks over the karts and the places, placed every frame)
    effect(() => {
      this.hub.arenaView.layer =
        this.raceHudView()?.arena()?.marks()?.nativeElement ?? null;
    });
    // The challenges: their clock while the island shows, stopped under the pause
    this.challenges.attach();
    this.quests.attach();
    effect(() =>
      this.challenges.frozen.set(this.pauseOpen() || this.cupLobby())
    );
    // (le résultat d'un défi : plus personne au volant, au clavier non plus)
    effect(() => {
      this.hub.handsOff = !!this.challenges.result();
    });
    // The hint steles' cards: none during a challenge
    effect(() => this.steles.blocked.set(!!this.challenges.run()));
    // (a touch screen: one small card at a time)
    this.notices.compact.set(this.isTouchScreen);
    // The notifications' pile: paused under the pause, a challenge's result and a
    // race's scores (a vehicle won by its place: told once they are closed)
    effect(() =>
      this.notices.setPaused(
        this.pauseOpen() ||
          !!this.newPower() ||
          !!this.challenges.result() ||
          this.cupTable() ||
          !!this.hub.raceResult()
      )
    );
    // Un pouvoir gagné : le jeu attend sous sa carte
    let carded = false;
    effect(() => {
      const card = !!this.newPower();
      if (card !== carded) {
        carded = card;
        untracked(() => this.hub.setPaused(card, true));
      }
    });
    // The pause menu, the archipelago's screens: the menus' music (Lap of Leisure)
    effect(() =>
      this.menuMusic.pauseMenu(this.pauseOpen() || this.archipel.building())
    );
    // A menu over the island (the pause, a teleport's flash): the pad
    // navigates it instead of driving
    effect(() => {
      const open =
        this.pauseOpen() ||
        this.teleporting() ||
        this.choosing() ||
        this.lobbyOpen() ||
        this.archipel.building() ||
        !!this.newPower() ||
        !!this.challenges.result() ||
        this.cupTable() ||
        !!this.hub.raceResult();
      this.pad.setOverlay("hub", open);
      // (the menus' sounds there too: the island's route is not a menu's)
      this.sfx.setOverlay(open && !this.teleporting());
    });
    // The map asked for (from anywhere: HubMapService): the pause on its Carte tab
    let mapAsked = this.maps.requests();
    effect(() => {
      const asked = this.maps.requests();
      if (asked !== mapAsked) {
        mapAsked = asked;
        untracked(() => this.openMapTab());
      }
    });
    const presses = this.pad.pressed$.subscribe(({ button, driving }) =>
      this.padPress(button, driving)
    );
    // La manette perdue en jouant : la pause (en ligne, les autres continuent)
    const losses = this.pad.lost$.subscribe(() => {
      if (
        !this.hub.loading() &&
        !this.hub.error() &&
        !this.challenges.result()
      ) {
        this.openPause(false);
      }
    });
    // The app in the background: the pause menu (it stays open when back)
    const hides = this.visibility.hidden$.subscribe((hidden) => {
      if (hidden) {
        this.pauseHidden();
      } else {
        this.shownAgain();
      }
    });
    // (hidden while the island loaded: paused once it is there)
    effect(() => {
      if (!this.hub.loading() && this.visibility.hidden()) {
        untracked(() => this.pauseHidden());
      }
    });
    inject(DestroyRef).onDestroy(() => {
      presses.unsubscribe();
      hides.unsubscribe();
      losses.unsubscribe();
      this.pad.setOverlay("hub", false);
      this.sfx.setOverlay(false);
      this.menuMusic.pauseMenu(false);
    });
    // An online party: in a race on the island, or a long pause, the others don't
    // see the kart (its presence)
    effect(() => {
      const playing = this.playing();
      const paused = this.pauseOpen() || this.archipel.building();
      untracked(() => this.presence(playing, paused));
    });
    // A party's link opened (…/#/rejoindre/CODE): its screen, once the island is there
    effect(() => {
      const code = this.multi.pendingCode();
      if (code && !this.hub.loading() && !this.hub.error()) {
        untracked(() => {
          this.multi.pendingCode.set(null);
          if (this.multi.active()) {
            return;
          }
          this.openPause(false, "online");
          this.multiCode.set(code);
        });
      }
    });
    // A race together: started when the host gives its grid, left when it is over
    // (the party still on: back to the island; the party over: finished alone)
    effect(() => {
      const setup = this.multi.raceSetup();
      untracked(() => {
        if (setup && (!this.hub.onlineRacing() || setup !== this.together)) {
          void this.startTogether(setup);
        } else if (
          !setup &&
          this.hub.onlineRacing() &&
          // (the party over: a race finished alone; a guest's arena game, its host
          // gone, over too, back to the island)
          (this.multi.active() || this.hub.partyOver() === "island")
        ) {
          this.hub.endRace();
          if (this.pauseOpen()) {
            this.resume();
          }
        }
      });
    });
    // Le salon d'une coupe en ligne : l'île s'arrête dessous, repart quand il se ferme
    effect(() => {
      const open = this.cupLobby();
      untracked(() => {
        if (open && !this.cupLobbyWas) {
          this.settleForCup();
          this.hub.setPaused(true, true);
        } else if (!open && this.cupLobbyWas && !this.multi.raceSetup()) {
          this.hub.setPaused(this.pauseOpen(), true);
        }
        this.cupLobbyWas = open;
      });
    });
    // Son classement : après les scores, ou tout de suite sans eux
    effect(() => {
      const phase = this.multi.cup.phase();
      const result = !!this.hub.raceResult();
      untracked(() => this.showCupTable(phase, result));
    });
    // The host's lobby closed (called off): the island drives again
    effect(() => {
      const open = this.lobbyOpen();
      untracked(() => {
        if (!open && this.lobbyWas && !this.multi.raceSetup()) {
          this.hub.setPaused(this.pauseOpen(), true);
        }
        this.lobbyWas = open;
      });
    });
    // The garage's look: the island's kart in 3D (vehicle, wheels, accessory, effects)
    // (online: the others see it too, at once)
    effect(() => {
      this.hub.setLook(this.state.kartLook());
      untracked(() => this.multi.lookChanged());
    });
    // The bosses open on the island (their zone's 3 challenges in bronze), the garage's accessory
    // (its defence: the fights' health points)
    // (and the prelude's fights open: its range, its guardian)
    effect(() =>
      this.hub.setBosses([...this.bosses.unlocked(), ...this.prelude.fights()])
    );
    // The open boss not beaten yet: its arena's guide at the top (« Arène du boss »)
    effect(() => {
      const id = this.bosses.guide();
      // (the island's description: read once it is loaded)
      const arena =
        id && !this.hub.loading()
          ? islandBossArenas(this.hub.islandInfo()).find(
              (entry) => entry.id === id
            )
          : undefined;
      this.challenges.bossGuide.set(arena ? arenaEntry(arena) : null);
    });
    effect(() => this.hub.setGadget(this.state.loadout().gadget));
    this.challenges.onFair = (challenge) => this.startFair(challenge);
    // A boss beaten: its reward (the first time), given at once (the fight left before
    // its outcome shows: kept), told in its outcome
    effect(() => {
      const boss = this.hub.raceHud()?.boss;
      untracked(() => {
        if (!boss?.won) {
          this.bossReward.set(null);
        } else if (this.bossReward() === null) {
          this.bossReward.set(
            this.prelude.defeated(boss) ??
              this.bosses.defeated(boss.id, boss.time)
          );
        }
      });
    });
    // Onto a teleport pad: a flash, then its race
    effect(() => {
      const pad = this.hub.padEntered();
      if (pad) {
        untracked(() => this.teleport(pad));
      }
    });
    afterNextRender(() => {
      // (the driver and the parts chosen in the garage)
      this.state.commitDriver();
      const driver = this.drivers.currentDriver ?? this.drivers.drivers()[0];
      this.hub.start(
        this.screen().nativeElement,
        driver,
        this.hubState.takeReturn()
      );
    });
  }

  ngOnDestroy() {
    this.challenges.detach();
    this.quests.detach();
    this.archipel.close();
    clearTimeout(this.teleportTimer);
    clearTimeout(this.presenceTimer);
    clearTimeout(this.viewLabelTimer);
    // (off to a race or an arena: away from the island meanwhile)
    if (this.multi.active()) {
      this.multi.setPresence("race");
    }
    this.hub.stop();
  }

  private lobbyWas = false;

  /** The kart on a teleport pad: the screen flashes, the kart waits, its race starts */
  private teleport(site: IslandSite) {
    // (a guest of an online party: its race proposed to the host)
    if (this.propose(site)) {
      return;
    }
    if (!this.playable(site) || this.launching || this.teleporting()) {
      return;
    }
    this.teleporting.set(true);
    this.hub.setPaused(true);
    this.teleportTimer = window.setTimeout(
      () => this.enter(site),
      TELEPORT_FLASH
    );
  }

  private playable(site: IslandSite): boolean {
    // (an arena: its games played where it lies on the island)
    if (site.kind === "arena") {
      return (
        ARENAS.some((arena) => arena.id === site.id && arena.available) &&
        this.hub.arenaCourse(site.id) !== null
      );
    }
    // (a race of the island alone, with no map apart nor entry in the menus: Gorge
    // rouage's « Cité rouage »)
    return (
      site.kind === "race" &&
      (CIRCUITS.some(
        (circuit) => circuit.id === site.id && circuit.available
      ) ||
        this.hub.raceCourse(site.id) !== null)
    );
  }

  /**
   * A pad's button: Start pauses (or resumes), Select opens (or closes) the map (on the
   * archipelago: its ferry, its island's construction), A at a race's entrance launches
   * it (as Enter); the menus get their keys from the pad
   */
  private padPress(button: number, driving: boolean) {
    if (this.archipel.building()) {
      // (ses écrans prennent leurs boutons eux-mêmes ; un ami propose une course :
      // Select, A y pose une pièce)
      if (button === PAD.SELECT && this.calling()) {
        this.answerCall();
      }
      return;
    }
    if (this.hub.raceResult() || this.cupTable()) {
      // (its buttons are the pad's; Start: back to the island)
      if (
        button === PAD.START &&
        !this.cups.racing() &&
        !this.inCup() &&
        !this.cupTable()
      ) {
        this.leaveRace();
      }
      return;
    }
    if (this.cupVeil() && !this.pauseOpen()) {
      if (button === PAD.A || button === PAD.START) {
        this.hub.skipRaceIntro();
      }
      return;
    }
    if (this.choosing()) {
      // (its keys come from the pad: A launches, B closes; Start closes too)
      if (button === PAD.START) {
        this.closeRace();
        this.closeArena();
      }
      return;
    }
    if (button === PAD.START) {
      if (this.pauseOpen()) {
        this.resume();
      } else {
        this.openPause();
      }
    } else if (button === PAD.SELECT && driving && this.dock()) {
      // (l'archipel, sur Select : A accélère, et l'on y roule partout)
      void this.board();
    } else if (button === PAD.SELECT && driving && this.onArchipel()) {
      this.actOnPlot();
    } else if (button === PAD.SELECT) {
      // (Select: the pause on its Carte tab; again on that tab: back to the game)
      if (!this.pauseOpen()) {
        this.openMapTab();
      } else if (
        this.huntMap() ||
        (!this.shortPause() && this.pauseView()?.tab() === "map")
      ) {
        this.resume();
      }
    } else if (button === PAD.LS && driving && !this.pauseOpen()) {
      // (the left stick pressed: the next view, as V)
      this.cycleView();
    } else if (
      button === PAD.RS &&
      !this.pauseOpen() &&
      !this.controls.isDown(ControlsKey.obj)
    ) {
      // (an online party: the emotes' wheel, the cross then picks, A sends; not
      // while the object's button is held, the right stick aiming it)
      this.emotesView()?.toggle();
    } else if (button === PAD.A && this.calling() && !this.pauseOpen()) {
      this.answerCall();
    } else if (
      button === PAD.A &&
      driving &&
      (this.entrance() ||
        !!this.atBoss() ||
        this.challenges.nearby() ||
        this.atGarage() ||
        this.atRustine() ||
        this.atCoaster() ||
        this.atTour() ||
        this.atCup() ||
        this.quests.offer())
    ) {
      this.startHere();
    } else if (button === PAD.Y && driving && !this.pauseOpen()) {
      this.otherHere();
    }
  }

  // ---- L'archipel (pages/hub/archipel) ----

  /** Le kart se balade sur l'île construite : sa carte (construire, courir, rentrer) */
  readonly onArchipel = computed(() => {
    this.hub.hud();
    return (
      this.hub.plotHere() >= 0 &&
      !this.dock() &&
      !this.hub.raceHud() &&
      !this.challenges.run() &&
      !this.pauseOpen() &&
      !this.teleporting() &&
      !this.archipel.building()
    );
  });
  /** Sur un ponton de la navette : lequel ; null : aucun, ou pas maintenant */
  readonly dock = computed(() => {
    this.hub.hud();
    const free =
      !this.hub.raceHud() &&
      !this.challenges.run() &&
      !this.pauseOpen() &&
      !this.teleporting() &&
      !this.archipel.building();
    return free ? this.hub.dock() : null;
  });

  /**
   * La navette : d'une île construite à la grande ; de la grande à la sienne, ou à
   * l'accueil de l'archipel quand il faut choisir
   */
  async board() {
    const dock = this.dock();
    if (!dock) {
      return;
    }
    if (dock !== HOME) {
      if (await this.sail(HOME)) {
        // (revenu par la mer : « Rentrer » n'a plus d'ancien endroit où ramener)
        this.archipelFrom = null;
      }
    } else if (this.archipel.count() > 1) {
      await this.openArchipelHome();
    } else {
      await this.toPlot(0);
    }
  }

  /** Au pied de ce ponton ; false : pas maintenant */
  private async sail(dock: string): Promise<boolean> {
    const { x, y, rotation } = landing(dock);
    this.teleporting.set(true);
    const crossed = !!(await this.hub.teleport(x, y, rotation));
    this.teleporting.set(false);
    if (!crossed) {
      this.sfx.play("back");
    }
    return crossed;
  }

  /** Sur une de ses îles (son rang), le kart au pied de son ponton */
  async toPlot(at: number) {
    // (« Rentrer » ramène d'où l'on vient ; de la navette, au pied de son ponton)
    const from =
      this.hub.plotHere() >= 0
        ? null
        : this.hub.dock() === HOME
          ? landing(HOME)
          : this.hub.position();
    if (await this.sail(PLOTS[at].id)) {
      this.archipel.select(at);
      this.archipelFrom = from ?? this.archipelFrom;
    }
    this.archipel.close();
  }

  /** L'accueil de l'archipel : ses îles, celles à acheter */
  async openArchipelHome() {
    if (this.pauseOpen()) {
      this.resume();
    }
    if (this.launching || this.hub.racing() || this.teleporting()) {
      return;
    }
    if (!(await this.archipel.openHome())) {
      this.sfx.play("back");
    }
  }

  /** De l'accueil à la construction d'une de ses îles */
  async buildPlot(at: number) {
    this.archipel.select(at);
    await this.openArchipel();
  }

  /** D'où le kart est venu : « Rentrer » l'y ramène */
  private archipelFrom: { x: number; y: number; rotation: number } | null =
    null;

  /** Vers l'île construite : la construction, ou le départ de sa course */
  async openArchipel(screen: "build" | "race" = "build") {
    if (this.pauseOpen()) {
      this.resume();
    }
    if (this.launching || this.hub.racing() || this.teleporting()) {
      return;
    }
    const from = this.hub.plotHere() >= 0 ? null : this.hub.position();
    this.teleporting.set(!!from);
    const opened = await this.archipel.open(screen);
    this.teleporting.set(false);
    if (!opened) {
      this.sfx.play("back");
    } else if (from) {
      this.archipelFrom = from;
    }
  }

  /** Retour où le kart était avant l'île ; sinon au village */
  async leaveArchipel() {
    const { archipelFrom: from } = this;
    this.archipelFrom = null;
    const home = this.hub
      .islandInfo()
      ?.sites.find((site) => site.kind === "village");
    const to = from ?? (home && { x: home.x, y: home.y, rotation: 0 });
    if (to && !(await this.hub.teleport(to.x, to.y, to.rotation))) {
      this.sfx.play("back");
    }
  }

  /** Entrée, A sur une île : la construire ; chez un ami, proposer d'y courir */
  private actOnPlot() {
    if (this.archipel.host() === null) {
      void this.openArchipel();
    } else {
      this.proposePlot();
    }
  }

  /** « Courir » sur son île : avec ses amis s'il y en a, sinon le départ habituel */
  raceArchipel() {
    if (!this.openLobby(this.archipel.id())) {
      void this.openArchipel("race");
    }
  }

  /** Chez un ami : une course sur une de ses îles, proposée à l'hôte */
  proposePlot(at = this.archipel.at()) {
    const plot = this.archipel.plots()[at];
    if (this.multi.role() !== "guest" || !this.archipel.raceable(at)) {
      this.sfx.play("back");
      return;
    }
    this.multi.propose(PLOTS[at].id, plot.circuit);
  }

  /** La course sur sa propre piste */
  launchArchipel(rules: ArchipelRaceRules) {
    const id = this.archipel.prepareRace();
    if (!id || this.launching) {
      this.sfx.play("back");
      return;
    }
    // (le kart sur sa piste : c'est là qu'il revient après la course)
    if (!this.archipel.tryTrack()) {
      this.archipel.close();
    }
    // (des amis sur l'île : ils sont invités)
    if (this.openLobby(id)) {
      return;
    }
    this.launching = true;
    void this.hub
      .startRace(id, { ...this.state.raceRules(), ...rules })
      .then((started) => {
        this.launching = false;
        if (!started) {
          this.sfx.play("back");
        }
      });
  }

  /** The next view (V, the pad's left stick, the touch button), its name a moment */
  cycleView() {
    if (this.hub.loading() || this.hub.error()) {
      return;
    }
    this.hub.cycleView();
    this.viewLabel.set(
      this.i18n.t(`island.view.${this.hub.view()}` as TextKey)
    );
    clearTimeout(this.viewLabelTimer);
    this.viewLabelTimer = window.setTimeout(
      () => this.viewLabel.set(null),
      VIEW_LABEL_TIME
    );
  }

  /**
   * At a race's entrance (or on its pad): its class chosen first (raceChoice), then
   * off to it (the kart comes back here after); an arena's: its game (openArena)
   */
  enter(site = this.entrance()) {
    if (!site || this.launching || this.choosing() || this.hub.racing()) {
      return;
    }
    if (site.kind === "arena") {
      this.openArena(site);
      return;
    }
    if (this.propose(site)) {
      return;
    }
    // (an online party's host: its lobby has the class too)
    if (this.hub.raceCourse(site.id) && this.openLobby(site.id)) {
      clearTimeout(this.teleportTimer);
      this.teleporting.set(false);
      return;
    }
    clearTimeout(this.teleportTimer);
    this.teleporting.set(false);
    this.raceChoice.set(site);
    this.hub.setPaused(true, true);
  }

  /** The race's class chosen: off to it, or back to the island */
  launchRace() {
    const site = this.raceChoice();
    if (site) {
      this.closeRace();
      this.launch(site);
    }
  }

  closeRace() {
    if (this.cupLobby()) {
      return;
    }
    if (this.raceChoice() || this.cupChoice() || this.composing()) {
      this.raceChoice.set(null);
      this.cupChoice.set(null);
      this.composing.set(false);
      this.hub.setPaused(false);
    }
  }

  /** Enter, the pad's A: a race's entrance, else the challenge whose start it is */
  startHere() {
    if (this.hub.coasterHud() || this.hub.tourHud()) {
      return;
    }
    if (this.atBoss()) {
      this.fightBoss();
      return;
    }
    if (this.entrance()) {
      this.enter();
      return;
    }
    if (this.atGarage()) {
      this.openShop();
      return;
    }
    if (this.atCoaster()) {
      this.boardCoaster();
      return;
    }
    if (this.atTour()) {
      this.boardTour();
      return;
    }
    if (this.atRustine()) {
      this.openFairBook();
      return;
    }
    if (this.atCup()) {
      this.openCup();
      return;
    }
    if (
      this.challenges.nearby() &&
      !this.hub.racing() &&
      !this.challenges.run()
    ) {
      this.challenges.accept();
    } else {
      this.quests.accept();
    }
  }

  /** Retour arrière, le Y de la manette : le second bouton de ce qui est proposé ici */
  otherHere() {
    if (this.hub.coasterHud() || this.hub.tourHud()) {
      return;
    }
    if (this.atCup()?.resume) {
      this.openCup(true);
      return;
    }
    if (
      !this.entrance() &&
      !this.hub.racing() &&
      !this.challenges.run() &&
      !this.challenges.closed() &&
      !this.challenges.other()
    ) {
      this.quests.other();
    }
  }

  private cupName(id: string): string {
    const name = `cup.name.${id}`;
    const said = this.i18n.t(name as TextKey);
    return said === name
      ? (CUPS.find((cup) => cup.id === id)?.name ?? id)
      : said;
  }

  private courseName(id: string | null): string {
    const name =
      (id && this.hub.raceCourse(id)?.name) ||
      (CIRCUITS.find((circuit) => circuit.id === id)?.name ?? "");
    return this.siteName({ id: id ?? "", name });
  }

  /** The name of a circuit, of a place, as this language says it */
  siteName({ id, name }: { id: string; name: string }): string {
    return circuitName(id, name, this.i18n.language());
  }

  /** Chez un commissaire : sa coupe reprise où elle en est, ou neuve (`fresh`) */
  openCup(fresh = false) {
    const here = this.atCup();
    if (!here || this.launching || this.choosing() || this.hub.racing()) {
      return;
    }
    if (here.resume && !fresh) {
      void this.cupRace();
      return;
    }
    if (this.multi.active()) {
      this.openCupTogether();
      return;
    }
    if (here.own) {
      this.composing.set(true);
      this.hub.setPaused(true, true);
      return;
    }
    const races = CUPS.find((cup) => cup.id === here.id)?.races ?? [];
    const other = this.cups.run();
    this.cupChoice.set({
      id: here.id,
      name: here.name,
      races: races
        .filter((race) => typeof race === "string")
        .map((race) => this.courseName(race)),
      instead: other && other.cup !== here.id ? this.runningCup() : null,
    });
    this.hub.setPaused(true, true);
  }

  /** La cylindrée choisie : la coupe commence */
  launchCup() {
    const choice = this.cupChoice();
    if (!choice) {
      return;
    }
    this.closeRace();
    if (this.cups.start(choice.id, this.state.difficultyId())) {
      void this.cupRace();
    }
  }

  /** La coupe composée : elle commence */
  launchOwnCup(cup: CustomCup) {
    this.closeRace();
    if (this.cups.startCustom(cup)) {
      void this.cupRace();
    }
  }

  // ---- La coupe en ligne ----

  /** L'hôte ouvre son salon (au stand, à l'onglet En ligne) ; un ami y entre */
  openCupTogether() {
    if (this.multi.role() === "guest") {
      this.multi.cup.join();
      if (this.pauseOpen()) {
        this.resume();
      }
      return;
    }
    this.customs.open();
    const cup = this.customs.cup();
    if (
      !cup ||
      this.hub.racing() ||
      this.launching ||
      this.multi.lobby() ||
      !this.multi.cup.start(
        {
          name: cup.name,
          races: cup.races,
          settings: cup.settings,
          ais: CUP_KARTS,
        },
        (count, drivers) => this.hub.pickAis(count, drivers)
      )
    ) {
      this.sfx.play("back");
    }
  }

  launchCupTogether() {
    if (!this.multi.cup.launch()) {
      this.sfx.play("back");
    }
  }

  /** La coupe quittée (l'hôte : pour tous) : l'île */
  leaveCup() {
    this.multi.cup.leave();
    this.sfx.play("back");
  }

  /** Rien d'autre à l'écran que la coupe */
  private settleForCup() {
    clearTimeout(this.teleportTimer);
    this.teleporting.set(false);
    this.arenaChoice.set(null);
    this.raceChoice.set(null);
    this.cupChoice.set(null);
    this.composing.set(false);
    this.archipel.close();
    if (this.pauseOpen()) {
      this.resume();
    }
  }

  private showCupTable(phase: CupPhase | null, result: boolean) {
    this.scoresAt = result ? this.scoresAt || performance.now() : 0;
    clearTimeout(this.cupTableTimer);
    if (phase === null || phase === "compose") {
      this.cupTable.set(false);
      return;
    }
    // (une course : celui d'avant reste jusqu'à ce que le voile le couvre)
    if (phase === "race" || this.cupTable()) {
      return;
    }
    const wait = this.scoresAt + CUP_SCORES - performance.now();
    if (result && wait > 0 && phase !== "stopped") {
      this.cupTableTimer = window.setTimeout(() => this.openCupTable(), wait);
    } else {
      this.openCupTable();
    }
  }

  private openCupTable() {
    this.settleForCup();
    this.cupTable.set(true);
  }

  /**
   * La prochaine course de la coupe, d'où que soit le kart : l'écran plein pendant que
   * son circuit se prépare, son plan de caméra, puis le départ
   */
  private async cupRace() {
    const run = this.cups.run();
    const id = this.cups.next();
    if (!run || !id || this.launching) {
      return;
    }
    this.launching = true;
    const cup = run.custom?.name ?? this.cupName(run.cup);
    this.cupTitle.set(cup);
    this.cupVeil.set({
      cup,
      name: this.courseName(id),
      n: run.done + 1,
      total: run.races.length,
    });
    this.cupLoading.set(true);
    this.hub.setPaused(true, true);
    let started = false;
    try {
      // (l'écran plein avant que rien ne bouge dessous)
      await new Promise((done) => setTimeout(done, CUP_VEIL));
      this.cups.board.set(null);
      this.cupBoardOpen.set(false);
      const rules = cupRules(
        id,
        run.cc,
        this.cups.rivals(),
        run.custom?.settings
      );
      this.cups.racing.set(true);
      started = this.hub.racing()
        ? await this.hub.nextRace(id, rules)
        : await this.hub.startRace(id, rules, null, true);
    } finally {
      this.launching = false;
      this.hub.setPaused(false);
      this.cupLoading.set(false);
      if (!started) {
        console.warn(`Coupe : ${id} n'a pas pu partir`, document.hidden);
        // (elle attend chez son commissaire)
        this.cups.leave();
        this.cupVeil.set(null);
        this.sfx.play("back");
      }
    }
  }

  /** Les scores lus : le classement de la coupe, ou l'île */
  closeScores() {
    if (this.inCup()) {
      // (le classement n'est pas encore là : on attend les autres)
      const phase = this.multi.cup.phase();
      if (phase === "board" || phase === "final") {
        clearTimeout(this.cupTableTimer);
        this.openCupTable();
      }
      return;
    }
    if (this.cups.board()) {
      this.cupBoardOpen.set(true);
    } else {
      this.leaveRace();
    }
  }

  /** Le classement lu : la course suivante, ou l'île */
  continueCup() {
    if (this.cups.board()?.final) {
      this.leaveRace();
    } else {
      void this.cupRace();
    }
  }

  /** Le carnet de fête : la page du prélude, dans l'onglet Progression */
  openFairBook() {
    this.carnet.openId.set(null);
    this.carnet.zone.set("prelude");
    this.openPause(true, "progression");
  }

  /** The garage's shop, in the pause's Garage tab, on the merchant's zone's own goods */
  openShop() {
    const zone = shopZone(this.hub.talk()?.npc.id);
    this.openPause(true, "garage");
    // (the pause may refuse to open: a race launching…)
    if (this.pauseOpen()) {
      this.shop.openAt(zone);
    }
  }

  /** The challenge's pause: « Recommencer » from its start */
  retryChallenge() {
    this.pauseOpen.set(false);
    void this.challenges.retry();
  }

  /** The challenge's pause: « Abandonner », the kart left where it is */
  giveUpChallenge() {
    this.challenges.cancel();
    this.resume();
  }

  /**
   * A guest of an online party at a circuit raced on the island: proposed to the
   * host (MP07), true; otherwise false
   */
  private propose(site: IslandSite): boolean {
    const course = this.hub.raceCourse(site.id);
    if (
      this.multi.role() !== "guest" ||
      site.kind !== "race" ||
      !course ||
      course.solo
    ) {
      return false;
    }
    this.multi.propose(site.id, site.name);
    return true;
  }

  /**
   * An arena's game on the island: the Bombe in the player's hands (its pill up in
   * portrait, the object's box with it — any game: the box under the pill)
   */
  bombIsMine(race: HubRaceHud): boolean {
    const game = race.battle?.game;
    return game?.game === "bomb" && !!game.holder?.isPlayer;
  }

  /** An arena's game chosen over the frozen island (its game, its settings) */
  openArena(site: IslandSite) {
    if (this.pauseOpen() || this.hub.loading() || this.hub.error()) {
      return;
    }
    clearTimeout(this.teleportTimer);
    this.teleporting.set(false);
    this.arenaChoice.set(site);
    this.hub.setPaused(true, true);
  }

  /** Back to the island from the arena's choice */
  closeArena() {
    if (!this.arenaChoice()) {
      return;
    }
    this.arenaChoice.set(null);
    this.hub.setPaused(false);
  }

  /**
   * The arena's game chosen (MenuStateService: its game, its settings): off to it;
   * an online party's guest: proposed to the host (MP07), the island driven again
   */
  launchArena() {
    const site = this.arenaChoice();
    if (!site) {
      return;
    }
    if (this.multi.role() === "guest") {
      const game = this.state.arenaGame();
      this.multi.propose(
        site.id,
        `${arenaGameName(game)} · ${site.name}`,
        game
      );
      this.closeArena();
      return;
    }
    this.launch(site);
  }

  /** Off to the race or the arena (the kart comes back here after) */
  private launch(site: IslandSite) {
    if (this.launching) {
      return;
    }
    // An arena's games: all played on the island itself, where it lies
    if (site.kind === "arena") {
      this.battleOnIsland(site);
      return;
    }
    // A circuit raced on the island itself: its race where it lies, this page staying
    if (this.hub.raceCourse(site.id)) {
      this.launchOnIsland(site);
      return;
    }
    this.launching = true;
    this.hubState.returnTo.set(this.hub.position());
    this.state.circuitId.set(site.id);
    this.circuits.selectCircuit(site.id).subscribe({
      next: () => this.router.navigate(["/course"]),
      error: () => {
        this.launching = false;
        this.hubState.returnTo.set(null);
        if (this.teleporting()) {
          this.teleporting.set(false);
          this.hub.setPaused(false);
        }
      },
    });
  }

  /**
   * The circuit's race run on the island (HubService.startRace): its own number of
   * laps, the cylinder class chosen at its start, its item boxes (the races'
   * rules)
   */
  private launchOnIsland(site: IslandSite) {
    this.launching = true;
    // (a race of the island alone: the menus' circuit left as it is, the races'
    // number of laps)
    const listed = CIRCUITS.some((circuit) => circuit.id === site.id);
    if (listed) {
      this.state.circuitId.set(site.id);
    }
    const rules = listed
      ? this.state.raceRules()
      : { ...this.state.raceRules(), laps: RACE_RULES.laps };
    clearTimeout(this.teleportTimer);
    void this.hub.startRace(site.id, rules).then((started) => {
      this.launching = false;
      if (this.teleporting()) {
        this.teleporting.set(false);
        this.hub.setPaused(false);
      }
      if (!started) {
        this.sfx.play("back");
      }
    });
  }

  /**
   * The arena's game played on the island (HubService.startBattle: the Bataille, the
   * Survie, the Bombe, the Épidémie, the Zone, the Drapeau, the Peinture): the arena
   * menu's game and settings (its hearts, its time, its rivals, its objects), alone;
   * an online party's host: its friends invited first (its lobby)
   */
  private battleOnIsland(site: IslandSite) {
    this.state.arenaId.set(site.id);
    const rules = this.state.arenaRules();
    this.arenaChoice.set(null);
    clearTimeout(this.teleportTimer);
    if (this.openArenaLobby(site.id, rules)) {
      this.teleporting.set(false);
      return;
    }
    this.launching = true;
    void this.hub.startBattle(site.id, rules).then((started) => {
      this.launching = false;
      if (this.teleporting()) {
        this.teleporting.set(false);
      }
      this.hub.setPaused(false);
      if (!started) {
        this.sfx.play("back");
      }
    });
  }

  /**
   * The host enters a circuit raced on the island (or takes a proposal): its friends
   * on the island invited, its lobby over the frozen island. False: nobody to invite
   */
  private openLobby(id: string): boolean {
    const course = this.hub.raceCourse(id);
    // (la Cité engloutie : chacun la court seul)
    if (this.multi.role() !== "host" || !course || course.solo) {
      return false;
    }
    const listed = CIRCUITS.find((circuit) => circuit.id === id);
    const plot = this.plotAt(id);
    const opened = this.multi.openLobby(
      id,
      course.name,
      {
        cc: this.state.difficulty().value,
        laps: plot?.laps ?? listed?.laps ?? RACE_RULES.laps ?? 3,
        // (the objects: yes by default, as alone; an island's: as its owner likes)
        items: plot?.items ?? true,
        ai: plot ? plot.opponents > 0 : true,
      },
      course.grid.length,
      (count, players) => this.hub.pickAis(count, players)
    );
    if (opened) {
      // (une proposition prise pendant qu'on construisait)
      this.archipel.close();
      this.hub.setPaused(true, true);
    }
    return opened;
  }

  /**
   * The host plays an arena's game (its settings chosen): its friends on the island
   * invited, its lobby over the frozen island; the AIs fill the arena's starts.
   * False: nobody to invite (alone)
   */
  private openArenaLobby(id: string, rules: Rules): boolean {
    const arena = this.hub.arenaCourse(id);
    if (this.multi.role() !== "host" || !arena || !rules.battle) {
      return false;
    }
    const opened = this.multi.openLobby(
      id,
      arena.name,
      {
        cc: rules.difficulty,
        laps: 1,
        items: rules.items,
        ai: true,
        arena: { ...rules.battle },
      },
      Math.min(ARENA_KARTS, arena.spawns.length),
      (count, players) => this.hub.pickAis(count, players)
    );
    if (opened) {
      this.hub.setPaused(true, true);
    }
    return opened;
  }

  /**
   * « On y va tous »: the guest's proposal taken, as if the host entered there; an
   * arena's game: its menu opened on that game (its settings the host's), then its
   * lobby as usual
   */
  takeProposal() {
    const proposal = this.multi.takeProposal();
    if (!proposal) {
      return;
    }
    // (rien ne s'ouvre : son ami le sait)
    const refuse = () => {
      this.sfx.play("back");
      this.multi.declineProposal(proposal);
    };
    if (this.hub.racing()) {
      refuse();
      return;
    }
    if (proposal.game) {
      const site = this.hub
        .islandInfo()
        ?.sites.find((s) => s.id === proposal.course && s.kind === "arena");
      if (site && this.playable(site) && !this.arenaChoice()) {
        // (prise en pleine construction : ses réglages par-dessus le jeu)
        this.archipel.close();
        this.state.arenaGame.set(proposal.game);
        this.openArena(site);
      } else {
        refuse();
      }
      return;
    }
    if (!this.openLobby(proposal.course)) {
      refuse();
    }
  }

  /**
   * A race together starts (the host's grid): every screen over the island closed,
   * the kart taken to its place on the grid, ready when its karts are there
   */
  private async startTogether(setup: RaceSetup) {
    if (this.togetherStarting) {
      return;
    }
    this.togetherStarting = true;
    this.together = setup;
    // (une coupe : la course suivante part de celle d'avant, sans revoir l'île)
    const cup = setup.settings.cup ? this.multi.cup.view() : null;
    const goesOn = !!cup && this.hub.onlineRacing();
    clearTimeout(this.teleportTimer);
    this.teleporting.set(false);
    this.arenaChoice.set(null);
    this.raceChoice.set(null);
    this.archipel.close();
    if (this.pauseOpen()) {
      this.resume();
    }
    if (cup) {
      this.cupTitle.set(cup.name);
      this.cupVeil.set({
        cup: cup.name,
        name: this.courseName(setup.course),
        n: cup.done + 1,
        total: cup.races.length,
      });
      this.cupLoading.set(true);
      this.hub.setPaused(true, true);
      // (l'écran plein avant que rien ne bouge dessous)
      await new Promise((done) => setTimeout(done, CUP_VEIL));
      this.cupTable.set(false);
    }
    if (this.hub.racing() && !goesOn) {
      this.hub.endRace();
    }
    // (l'île de l'hôte telle qu'elle est maintenant)
    this.party.settle();
    this.hub.setPaused(false);
    const together = {
      setup,
      me: this.multi.myId(),
      host: this.multi.role() === "host",
    };
    const arena = setup.settings.arena;
    // (an arena's game together: its rules the host's, as the arena menu makes them)
    const rules: Rules = arena
      ? {
          mode: GameMode.arena,
          laps: null,
          items: setup.settings.items,
          difficulty: setup.settings.cc,
          opponents: setup.grid.length - 1,
          countdown: true,
          aiSkill: ARENA_AI_SKILL,
          battle: { ...arena },
        }
      : {
          ...RACE_RULES,
          mode: GameMode.race,
          difficulty: setup.settings.cc,
          laps: setup.settings.laps,
          items: setup.settings.items,
          opponents: setup.grid.length - 1,
          ...(setup.settings.sky ? { sky: setup.settings.sky } : {}),
        };
    const started = arena
      ? await this.hub.startBattle(setup.course, rules, together)
      : goesOn && this.hub.racing()
        ? await this.hub.nextRace(setup.course, rules, together)
        : await this.hub.startRace(setup.course, rules, together);
    this.togetherStarting = false;
    this.cupLoading.set(false);
    // (la coupe déjà plus loin : cette course-ci n'est plus à courir)
    const now = this.multi.raceSetup();
    if (cup && now && now !== setup) {
      void this.startTogether(now);
      return;
    }
    if (!started) {
      this.multi.leaveRace();
      this.sfx.play("back");
    } else if (this.multi.raceSetup() === setup) {
      this.multi.raceReady();
    } else if (this.multi.active() || this.hub.partyOver() === "island") {
      // (called off meanwhile; the party over: a guest's arena game too)
      this.hub.endRace();
    }
  }

  /** A boss's fight (boss/hub-boss.ts), alone, where its arena lies */
  private startBoss(id: string) {
    if (this.launching || this.hub.racing() || this.multi.active()) {
      return;
    }
    this.launching = true;
    void this.hub.startBoss(id).then((started) => {
      this.launching = false;
      if (!started) {
        this.sfx.play("back");
      }
    });
  }

  /** Une attraction de la kermesse qui se joue dans une arène, ou en course */
  private startFair({ fair }: Challenge) {
    if (!fair || "run" in fair) {
      return;
    }
    if ("fight" in fair) {
      this.startBoss(fair.fight);
    } else if (!this.launching && !this.hub.racing() && !this.multi.active()) {
      this.launching = true;
      void this.hub.startRace(fair.race, FAIR_RULES).then((started) => {
        this.launching = false;
        if (!started) {
          this.sfx.play("back");
        }
      });
    }
  }

  /** The results' « Rejouer »: the same race again, from its grid */
  retryRace() {
    if (this.launching) {
      return;
    }
    this.launching = true;
    void this.hub.retryRace().then(() => (this.launching = false));
  }

  /**
   * « Retour à l'île » (the pause menu's, the results'): the race left, its dome and
   * its karts gone, the kart back where the race was launched, the island as before
   */
  leaveRace() {
    this.hub.endRace();
    // (a race together: the others told; the host's leaving ends it for all)
    this.multi.leaveRace();
    if (this.pauseOpen()) {
      this.resume();
    }
  }

  // ---- Online (from the pause) ----

  /** The party's chip in the HUD: the pause's En ligne tab */
  showParty() {
    this.openPause(true, "online");
  }

  /**
   * This kart's presence for the others: on the island, in a race on it, away after
   * a long pause
   */
  private presence(playing: Presence | null, paused: boolean) {
    clearTimeout(this.presenceTimer);
    if (playing) {
      this.multi.setPresence(playing);
      return;
    }
    this.multi.setPresence("island");
    if (paused) {
      this.presenceTimer = window.setTimeout(
        () => this.multi.setPresence("away"),
        LONG_PAUSE
      );
    }
  }

  /** Escape: the pause menu */
  back() {
    this.openPause();
  }

  /**
   * The app hidden: the pause menu opened (already open: left as it is); the island
   * loading or a race about to start: nothing to pause
   */
  private pauseHidden() {
    if (
      this.pauseOpen() ||
      this.choosing() ||
      this.launching ||
      this.teleporting() ||
      this.hub.loading() ||
      this.hub.error()
    ) {
      return;
    }
    this.openPause(false);
    this.hiddenPauseAt = this.pauseOpen() ? Date.now() : -1;
  }

  /**
   * Shown again: a pause opened by a hide that hardly lasted (a flicker: a reload's
   * first instants, another tab or window caught the focus for an instant, the
   * console's `hubDebug.go` right after a reload) closed again, nothing touched in it;
   * a real stay in the background (Date.now: counted even while the page was
   * frozen) keeps it open
   */
  private shownAgain() {
    const at = this.hiddenPauseAt;
    this.hiddenPauseAt = -1;
    if (
      at >= 0 &&
      Date.now() - at < HIDDEN_FLICKER &&
      this.pauseOpen() &&
      this.pauseTab() === "map"
    ) {
      this.resume();
    }
  }

  /** The pause opened by the app hidden: when (Date.now; -1: none, or touched since) */
  private hiddenPauseAt = -1;

  /** The pause menu over the game: the kart, the clock, the physics and the engine stop */
  openPause(sound = true, tab: PauseTabId = "map") {
    if (
      this.pauseOpen() ||
      this.launching ||
      this.teleporting() ||
      this.archipel.building() ||
      this.choosing() ||
      // (les scores d'une course finie : rien à mettre en pause, ni à recommencer)
      this.cupTable() ||
      !!this.hub.raceResult()
    ) {
      return;
    }
    // (the island not there: nothing to pause, back to the title as before)
    if (this.hub.loading() || this.hub.error()) {
      this.router.navigate(["/"]);
      return;
    }
    this.beforePause = {
      driver: this.state.preparedDriver(),
      profile: this.settings().hubProfile,
      viewDistance: this.settings().viewDistance,
      farModels: this.settings().farModels,
      renderer: this.settings().renderer,
      antialias: this.settings().antialias,
      maxSharpness: this.settings().maxSharpness,
      adaptiveResolution: this.settings().adaptiveResolution,
      maxFps: this.settings().maxFps,
      retroPixels: this.settings().retroPixels,
    };
    this.hub.setPaused(true, true);
    this.pauseTab.set(tab);
    this.pauseOpen.set(true);
    if (sound) {
      this.sfx.play("confirm");
    }
  }

  /**
   * Back to the game: a new driver or new parts put on the kart (its sprite reloaded),
   * a new island profile rebuilds the island where the kart is
   */
  resume() {
    if (!this.pauseOpen()) {
      return;
    }
    this.hiddenPauseAt = -1;
    this.pauseOpen.set(false);
    this.huntMapOn.set(false);
    this.multiCode.set(null);
    const before = this.beforePause;
    this.beforePause = null;
    const prepared = this.state.preparedDriver();
    const driverChanged = !!before && before.driver !== prepared;
    if (driverChanged) {
      this.state.commitDriver();
      this.multi.lookChanged();
    }
    // (another profile, another renderer or its antialiasing: the island built
    // again where the kart is)
    if (
      before &&
      (before.profile !== this.settings().hubProfile ||
        before.viewDistance !== this.settings().viewDistance ||
        before.farModels !== this.settings().farModels ||
        before.renderer !== this.settings().renderer ||
        before.antialias !== this.settings().antialias)
    ) {
      const at = this.hub.position();
      this.hub.start(this.screen().nativeElement, prepared, at);
      return;
    }
    if (driverChanged) {
      void this.hub.setDriver(prepared);
    }
    if (
      before &&
      (before.maxSharpness !== this.settings().maxSharpness ||
        before.adaptiveResolution !== this.settings().adaptiveResolution ||
        before.maxFps !== this.settings().maxFps ||
        before.retroPixels !== this.settings().retroPixels)
    ) {
      this.hub.resolutionChanged();
    }
    // (a challenge's countdown: the kart waits on)
    if (this.challenges.run()?.countdown) {
      this.hub.setPaused(true, true);
    } else {
      this.hub.setPaused(false);
    }
  }

  /** Back to the title screen (confirmed in the pause menu) */
  quitToTitle() {
    this.pauseOpen.set(false);
    // (the island left: the online party with it)
    if (this.multi.active()) {
      this.multi.quit();
    }
    this.router.navigate(["/"]);
  }

  /** The touch button of the emotes: to their wheel */
  emotes(event: PointerEvent, what: "press" | "drag" | "release") {
    const view = this.emotesView();
    if (!view) {
      return;
    }
    if (what === "press") {
      view.press(event);
    } else if (what === "drag") {
      view.drag(event);
    } else {
      view.release();
    }
  }

  /** The focus held: the camera on the last discovery */
  focus(event: Event, held: boolean) {
    event.preventDefault();
    this.hub.holdFocus(held);
  }

  touch(event: Event, key: ControlsKey, pressed: boolean) {
    event.preventDefault();
    this.controls.touchButton(key, pressed);
  }

  /**
   * The object button's finger: put (the object pressed), slid (its aim: up ahead,
   * down behind, aside; its length the reach), lifted (used)
   */
  itemTouch(event: TouchEvent, phase: "start" | "move" | "end") {
    this.controls.aimSlid(event, phase);
    if (phase !== "move") {
      this.touch(event, this.keys.obj, phase === "start");
    }
  }

  /** SAUT's finger moved: slid onto FREIN, a drift braking */
  jumpSlid(event: TouchEvent) {
    this.controls.jumpSlid(event);
  }

  /** FREIN held by the jump's finger slid onto it */
  protected readonly brakeSlid = this.controls.brakeSlid;

  /** The FPS tapped: the compilations' detail shown (taken now), or closed */
  toggleCompileDetail() {
    this.compileCopied.set(false);
    this.compileDetail.set(
      this.compileDetail() === null ? this.hub.compileReport() : null
    );
  }

  /** The detail taken again (what was compiled since) */
  refreshCompileDetail() {
    this.compileCopied.set(false);
    this.compileDetail.set(this.hub.compileReport());
  }

  /** The layer-by-layer measure running (its progress in the detail) */
  readonly sweeping = signal(false);

  /**
   * The island's cost layer by layer (hubDebug.perfSweep): its progress in the
   * detail, then its text there, to copy
   */
  async runPerfSweep() {
    if (this.sweeping()) {
      return;
    }
    this.sweeping.set(true);
    this.compileCopied.set(false);
    try {
      const text = await this.hub.debugPerfSweep({}, (done, total, step) =>
        this.compileDetail.set(
          `Mesure par couche : ${done} / ${total}${step ? ` · ${step}` : ""}\n` +
            "Ne pas toucher l'écran, le kart immobile."
        )
      );
      this.compileDetail.set(text);
    } finally {
      this.sweeping.set(false);
    }
  }

  /** The detail copied, to be sent */
  copyCompileDetail() {
    const text = this.compileDetail();
    if (text === null) {
      return;
    }
    void navigator.clipboard?.writeText(text).then(
      () => this.compileCopied.set(true),
      () => undefined
    );
  }
}
