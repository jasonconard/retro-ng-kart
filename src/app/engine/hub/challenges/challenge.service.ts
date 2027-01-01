import { CHALLENGE_MUSIC, DUEL_MUSIC } from "../../music/library/music-catalog";
import type { AbilityId } from "../progression/abilities";
import { missingPower } from "../progression/allowed";
import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { HubService } from "../hub.service";
import { movedStarts } from "./challenge-starts";
import { CarnetService } from "../carnet/carnet.service";
import { NoticeService } from "../notices/notice.service";
import { CoinGain, addGain } from "../notices/coin-gain";
import { RacerStatus } from "../../models/racer";
import { addHubDebug } from "../hub-debug-views";
import {
  CHALLENGES,
  COSMETICS,
  Challenge,
  MEDAL_COINS,
  BASE_KINDS,
  formerMedalOf,
  medalFor,
  legacyMedalOf,
  medalOf,
} from "./challenge-catalog";
import { SettingsService } from "../../../shared/services/settings.service";
import { HubClockService } from "../hub-clock.service";
import { I18nService, TextKey } from "../../../shared/i18n/i18n.service";
import { ThemeRules, ThemeState, ThemeText } from "./theme-rules";
import { REDRAWN } from "./redrawn-courses";
import {
  REMATCHES,
  championPaint,
  courseIdOf,
  isRematch,
  rematchIn,
} from "./rematch";
import { closedReason, themeRules } from "./theme-run";
import { StyleRewardsService } from "../../../menu/style-rewards.service";
import {
  EXAM_CHALLENGES,
  WEAPON_NAMES,
  LEVEL_NAMES,
} from "../school/exam-specs";
import {
  ExamLevel,
  WEAPONS,
  examLocked,
  nextExam,
  permitLevels,
  weaponBoost,
} from "../school/weapon-school";
import { WeaponSchoolService } from "../school/weapon-school.service";
import { FAIR_CHALLENGES, isFair } from "../prelude/fair-catalog";
import type { StartHud } from "../../race/start-gauge";
import {
  DriftScorer,
  JumpScorer,
  KartSample,
  TrialProgress,
  ChallengeTip,
  driftTip,
  jumpTip,
} from "./challenge-rules";
import {
  GHOSTS_STORAGE_KEY,
  GhostPoint,
  GhostRecorder,
  decodeGhost,
  encodeGhost,
  ghostAt,
} from "./challenge-ghost";

export const CHALLENGES_STORAGE_KEY = "retro-ng-kart.challenges.v1";

/**
 * Every challenge the save knows: the zones' (CHALLENGES), the weapons' school's
 * exams (étape 3: school/exam-specs.ts, their medals kept here as the others') and the
 * champions' rematches (rematch.ts)
 */
export const ALL_CHALLENGES: readonly Challenge[] = [
  ...CHALLENGES,
  ...EXAM_CHALLENGES,
  ...REMATCHES,
];
/** Tous ceux dont la sauvegarde garde le résultat : avec les attractions de la kermesse */
const KNOWN: readonly Challenge[] = [...ALL_CHALLENGES, ...FAIR_CHALLENGES];
/** An exam's start (its weapon's pad on the range): the kart this close to it (px) */
export const EXAM_RADIUS = 20;

/** A challenge's start: the kart within this distance of it (map px) */
export const START_RADIUS = 130;
/** The countdown before a run (s) */
const COUNTDOWN = 3;
/** A time trial given up past its bronze time this many times */
const TRIAL_LIMIT = 1.6;
/** A jump's landing shown this long (s) before the next try, from the run-up */
const LANDING_PAUSE = 1.2;
/** A gain's line in the HUD (« +150 · chaîne ×2 ») shown this long (s) */
const GAIN_TIME = 1.6;
/**
 * The challenges' rules the save knows: 3 since 2026-12-25 (the island at 200cc: every
 * course and medal set again); 2 from v0.1.62 (gates, targets, ghosts), none before.
 * The records of former rules are turned into kept medals (`kept`), their ghosts gone
 */
export const CHALLENGE_RULE = 3;

/** The medal a record of these former rules gave; null: this challenge has not changed */
function formerMedal(
  challenge: Challenge,
  value: number,
  rule: number | undefined
): number | null {
  if (
    rule === CHALLENGE_RULE ||
    ["exam", "carnet"].includes(challenge.kind) ||
    isFair(challenge)
  ) {
    return null;
  }
  return (rule ?? 1) < 2 && BASE_KINDS.includes(challenge.kind)
    ? legacyMedalOf(challenge, value)
    : formerMedalOf(challenge, value);
}

export interface ChallengeSave {
  /** Each challenge's record (s or m) */
  best: Record<string, number>;
  coins: number;
  /** The cosmetics bought */
  owned: string[];
  /** The challenge followed (its arrow in the HUD), null: none */
  tracked: string | null;
  /** The notebook's challenges' medals already paid in coins */
  paid: Record<string, number>;
  /**
   * The medals won under the former rules (CHALLENGE_RULE), kept: a boss woken by them
   * stays awake, the island's progress keeps them; the records start again
   */
  kept: Record<string, number>;
  /** The rules the save knows (CHALLENGE_RULE) */
  rule: number;
  /** The redrawn challenges' versions the records belong to (redrawn-courses.ts) */
  redrawn: Record<string, number>;
  /** The time trials' ghost shown (the pause, Progression) */
  ghost: boolean;
}

/** What the island draws of the run (hub.service.ts showChallenge) */
export interface ChallengeMarks {
  challenge: Challenge;
  /** The gate to pass next (its index; drift and time trial), -1: none */
  next: number;
  /** The ghost where it is now (a time trial), null: none */
  ghost: GhostPoint | null;
  /** A theme's state (its rival, its front, the items taken…), null: none */
  theme: ThemeState | null;
  /** An itinerary's arrows on the ground shown (the setting « Flèches au sol ») */
  arrows: boolean;
}

/** What the HUD shows of a theme's run (its line translated) */
export interface ThemeHud {
  line: string;
  count: [number, number] | null;
  /** 0 safe … 1 caught (the front, the runaway getting away, the cargo's bumps) */
  danger: number;
  /** La kermesse : la jauge de départ et son décompte, la part de l'aspiration */
  start?: { countdown: number | null; gauge: StartHud | null } | null;
  draft?: number;
}

export interface ChallengeRun {
  challenge: Challenge;
  /** Seconds left before the start (0: running) */
  countdown: number;
  /** Seconds run (a jump: this try's) */
  elapsed: number;
  /** The points (a drift, a jump) */
  value: number;
  /**
   * The next gate's or the finish's distance (map px), its way on the screen (rad;
   * a drift, a time trial)
   */
  distance: number;
  bearing: number | null;
  /** The gates passed, in all (a drift, a time trial) */
  gate: number;
  gates: number;
  /** A drift's chain (×1 to ×4: 0 none), its mini-turbos waiting for the next gate */
  chain: number;
  bank: number;
  /** A jump: its try (1…), its tries, each one's points */
  attempt: number;
  attempts: number;
  scores: number[];
  /** A jump landed: the next try in this many seconds (0: flying or rolling) */
  landed: number;
  /** The last gain's line (« +150 », « Porte sans dérapage »), its time left (s) */
  gain: { text: string; points: number; left: number } | null;
  /** What to do, said under the figures: the drift's gesture, a missed jump; null: none */
  tip: ChallengeTip | null;
  /** A time trial against its ghost: ahead (< 0) or behind it (s), null: none */
  ghostGap: number | null;
  /** A theme's HUD (étape 2), null: a base challenge */
  theme: ThemeHud | null;
}

export type ChallengeDetail =
  | { drifted: number; gates: number; chain: number; done: boolean }
  | { scores: number[] }
  | {
      lines: string[];
      /** A theme's failure (its title: « Rattrapé ! », « Colis cassé ! »), its key */
      fail?: string;
    };

export interface ChallengeResult {
  challenge: Challenge;
  /** The time, the drift, the jump; null: not finished in time */
  value: number | null;
  medal: number;
  record: boolean;
  coins: number;
  /** The next medal: its goal (null: gold won) */
  next: { medal: number; goal: number } | null;
  /** How it went (a drift: its gates drifted, its best chain; a jump: its tries) */
  detail: ChallengeDetail | null;
  /** Le geste compris : le tampon d'une attraction de la kermesse (fair.service.ts) */
  learned: boolean;
}

/** Un résultat gardé : sa médaille, ses pièces (`record`, `finish`) */
export interface ChallengeOutcome {
  medal: number;
  medalBefore: number;
  record: boolean;
  coins: number;
}

function emptySave(): ChallengeSave {
  return {
    best: {},
    coins: 0,
    owned: [],
    tracked: null,
    paid: {},
    kept: {},
    rule: CHALLENGE_RULE,
    redrawn: Object.fromEntries(
      Object.entries(REDRAWN).map(([id, { version }]) => [id, version])
    ),
    ghost: true,
  };
}

function cleanSave(saved: unknown): ChallengeSave {
  const save = emptySave();
  if (!saved || typeof saved !== "object") {
    return save;
  }
  const data = saved as Partial<ChallengeSave>;
  for (const [id, value] of Object.entries(data.kept ?? {})) {
    if (
      KNOWN.some((c) => c.id === id) &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 3
    ) {
      save.kept[id] = value;
    }
  }
  // (a save of the former rules: its records' medals kept, the records dropped)
  for (const [id, value] of Object.entries(data.best ?? {})) {
    const challenge = KNOWN.find((c) => c.id === id);
    if (!challenge || !Number.isFinite(value)) {
      continue;
    }
    const redrawn = REDRAWN[id];
    const medal =
      formerMedal(challenge, value, data.rule) ??
      (redrawn && data.redrawn?.[id] !== redrawn.version
        ? medalFor(redrawn.medals, challenge.lower, value)
        : null);
    if (medal === null) {
      save.best[id] = value;
    } else {
      if (medal > (save.kept[id] ?? 0)) {
        save.kept[id] = medal;
      }
    }
  }
  save.ghost = data.ghost !== false;
  for (const [id, value] of Object.entries(data.paid ?? {})) {
    if (Number.isInteger(value) && value >= 0 && value <= 3) {
      save.paid[id] = value;
    }
  }
  save.coins =
    Number.isFinite(data.coins) && (data.coins ?? 0) > 0
      ? Math.floor(data.coins!)
      : 0;
  save.owned = (data.owned ?? []).filter((id) =>
    COSMETICS.some((c) => c.id === id)
  );
  save.tracked = KNOWN.some((c) => c.id === data.tracked)
    ? data.tracked!
    : null;
  return save;
}

/** The ghosts whose challenge has a record (dropped with the former rules': no ghost) */
function withRecord(
  ghosts: Record<string, unknown>,
  save: ChallengeSave
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(ghosts).filter(([id]) => save.best[id] !== undefined)
  );
}

/**
 * The island's challenges (challenge-catalog.ts): their records, medals and coins
 * (kept in the browser), the cosmetics bought with them, the one followed, and the run
 * of one: its countdown (the kart waiting), its clock, its finish. The hub's page
 * attaches it while the island shows and freezes it under the pause and the map.
 */
/** Ce que dit un défi fermé faute d'un pouvoir */
const LOCKED_BY: Partial<Record<AbilityId, TextKey>> = {
  grimpeur: "ch.locked.climb",
  planeur: "ch.locked.glide",
  "super-saut": "ch.locked.superJump",
  vol: "ch.locked.fly",
};

@Injectable({ providedIn: "root" })
export class ChallengeService {
  private readonly hub = inject(HubService);
  private readonly carnet = inject(CarnetService);
  private readonly clock = inject(HubClockService);
  private readonly i18n = inject(I18nService);
  private readonly settings = inject(SettingsService);

  private readonly save = signal<ChallengeSave>(ChallengeService.load());
  readonly coins = computed(() => this.save().coins);
  readonly owned = computed(() => this.save().owned);
  readonly tracked = computed(
    () => KNOWN.find((c) => c.id === this.save().tracked) ?? null
  );
  readonly best = computed(() => this.save().best);
  readonly kept = computed(() => this.save().kept);
  readonly ghostOn = computed(() => this.save().ghost);

  /** The challenge whose start the kart is on (none running) */
  readonly nearby = signal<Challenge | null>(null);
  /**
   * Challenges of no zone, their starts looked for as the others' (the prelude's
   * lessons: prelude.service.ts); not in the medals nor the counts
   */
  readonly extras = signal<readonly Challenge[]>([]);
  /** Why the challenge the kart is on does not open now (« Revenez la nuit »), null */
  readonly closed = computed(() => {
    const nearby = this.nearby();
    const reason = nearby ? this.closedWhy(nearby) : null;
    return reason ? this.i18n.t(reason) : null;
  });
  readonly run = signal<ChallengeRun | null>(null);
  readonly result = signal<ChallengeResult | null>(null);
  /** The challenge followed: its start's distance (map px), its way on the screen */
  /**
   * An open boss's arena not beaten yet (set by the hub page from BossService), its
   * guide: its distance, its way on the screen (« Arène du boss · 1,2 km »)
   */
  readonly bossGuide = signal<{ x: number; y: number } | null>(null);
  readonly bossAim = signal<{
    distance: number;
    bearing: number | null;
  } | null>(null);
  readonly trackedAim = signal<{
    distance: number;
    bearing: number | null;
  } | null>(null);
  /** The pause, the map: the clock stopped */
  readonly frozen = signal(false);
  /** The coins a success just gave: the line where the total goes up (coin-gain.ts) */
  readonly coinGain = signal<CoinGain | null>(null);
  private readonly notices = inject(NoticeService);

  /** Each challenge's medal (0 to 3) */
  readonly medals = computed(() => {
    const best = this.save().best;
    const counts = this.carnet.regionCounts();
    const medals: Record<string, number> = {};
    for (const challenge of KNOWN) {
      medals[challenge.id] =
        challenge.kind === "carnet"
          ? medalOf(challenge, counts[challenge.region]?.found ?? 0)
          : Math.max(
              medalOf(challenge, best[challenge.id] ?? null),
              this.save().kept[challenge.id] ?? 0
            );
    }
    return medals;
  });
  /** Gold, silver, bronze medals won */
  readonly medalCounts = computed(() => {
    const counts = [0, 0, 0, 0];
    for (const [id, medal] of Object.entries(this.medals())) {
      // (une revanche se gagne ou se perd : pas une médaille de plus)
      // (les attractions de la kermesse ont leur carnet)
      if (!isRematch({ id }) && !isFair({ id })) {
        counts[medal]++;
      }
    }
    return { gold: counts[3], silver: counts[2], bronze: counts[1] };
  });
  /** The zones' challenges with a medal / in all (the school's exams apart) */
  readonly done = computed(
    () => CHALLENGES.filter((c) => this.medals()[c.id] > 0).length
  );
  readonly total = CHALLENGES.length;

  private readonly school = inject(WeaponSchoolService);
  private readonly style = inject(StyleRewardsService);
  /**
   * The weapons' permits (étape 3): those given elsewhere (the prelude), then each
   * exam won with a bronze, in order (school/weapon-school.ts)
   */
  readonly permits = computed(() =>
    permitLevels(this.medals(), this.school.grants())
  );
  /** The starts where the kart really goes (moved off the entrances, taken there) */
  private starts = new Map<string, { x: number; y: number }>();
  private startsReady = false;
  private frame = 0;
  private last = 0;
  private ticks = 0;
  /** The island draws a run's marks (showChallenge) */
  private marked = false;
  /** The ghost as last drawn (the marks sent again as they were) */
  private markedGhost: GhostPoint | null = null;
  private drift: DriftScorer | null = null;
  private jump: JumpScorer | null = null;
  /** In a drift since (ms), null: not drifting */
  private driftSince: number | null = null;
  private trial: TrialProgress | null = null;
  private recorder: GhostRecorder | null = null;
  /** The time trial's ghost raced (its points), null: none */
  private ghost: GhostPoint[] | null = null;
  private ghosts: Record<string, unknown> = withRecord(
    ChallengeService.loadGhosts(),
    this.save()
  );
  /** A theme's rules (theme-rules.ts), null: a base challenge */
  private themeRun: ThemeRules | null = null;
  /** The fog this run called (a fog's course): taken away at its end */
  private fogged = false;
  /** The notebook's medals already there at the start: paid without a toast */
  private primed = false;

  constructor() {
    // (the console: `hubDebug.defi("drift-desert")` taken to a challenge and started,
    // `hubDebug.defis()` their list)
    addHubDebug("defi", async (id: string) => {
      const challenge = CHALLENGES.find((c) => c.id === id);
      if (!challenge?.start) {
        return `Défis : ${CHALLENGES.filter((c) => c.start)
          .map((c) => c.id)
          .join(", ")}`;
      }
      if (await this.travel(challenge)) {
        this.begin(challenge);
        return `${challenge.name} (${challenge.id})`;
      }
      return "Pas possible ici (une course en cours ?)";
    });
    // (`hubDebug.theme("escape")`, `hubDebug.theme("night", "ville")` : un défi
    // thématique d'une famille, la nuit mise s'il en demande une)
    addHubDebug("theme", async (family?: string, zone?: string) => {
      const challenge = CHALLENGES.find(
        (c) => c.theme && c.kind === family && (!zone || c.region === zone)
      );
      if (!challenge) {
        return `Familles : duel, chase, escape, delivery, rings, precision, collect, night — ${CHALLENGES.filter(
          (c) => c.theme
        )
          .map((c) => c.id)
          .join(", ")}`;
      }
      if (closedReason(challenge, this.clock.hour())) {
        this.hub.debugHour(22);
      }
      if (await this.travel(challenge)) {
        this.begin(challenge);
        return `${challenge.name} (${challenge.id})`;
      }
      return "Pas possible ici (une course en cours ?)";
    });
    // (`hubDebug.duel()` liste les champions, `hubDebug.duel("desert")` lance le duel)
    addHubDebug("duel", async (zone?: string) => {
      const duels = CHALLENGES.filter((c) => c.kind === "duel");
      const challenge = duels.find((c) => c.region === zone);
      if (!challenge) {
        return duels.map((c) => `${c.region} : ${c.name}`).join("\n");
      }
      if (await this.travel(challenge)) {
        this.begin(challenge);
        return `${challenge.name} (${challenge.id})`;
      }
      return "Pas possible ici (une course en cours ?)";
    });
    // (`hubDebug.revanche()` les liste, `hubDebug.revanche("desert")` la lance, même
    // sans avoir gagné le duel)
    addHubDebug("revanche", async (zone?: string) => {
      const challenge = REMATCHES.find((c) => c.region === zone);
      if (!challenge) {
        return REMATCHES.map((c) => `${c.region} : ${c.name}`).join("\n");
      }
      if (await this.travel(challenge)) {
        this.begin(challenge);
        return `${challenge.name} (${challenge.id})`;
      }
      return "Pas possible ici (une course en cours ?)";
    });
    // (l'école des armes : `hubDebug.examen("missile", 2)` y emmène et lance
    // l'examen, `hubDebug.permis()` les permis, `hubDebug.permis("rock", 3)` en donne)
    addHubDebug("examen", async (weapon?: string, level?: number) => {
      const challenge = EXAM_CHALLENGES.find(
        (c) => c.exam?.weapon === weapon && c.exam.level === (level ?? 1)
      );
      if (!challenge) {
        return `Armes : ${WEAPONS.join(", ")} ; niveaux 1 (débutant), 2 (majeur), 3 (maître)`;
      }
      if (await this.travel(challenge)) {
        this.begin(challenge, true);
        return `${challenge.name} (${challenge.id})`;
      }
      return "Pas possible ici (une course en cours ?)";
    });
    // (les essais : le kart du joueur, pour le viser depuis la console)
    addHubDebug("kart", () => this.hub.kart());
    // (les essais : l'examen en cours, ses cibles et ses tirs, pour un pilote
    // automatique écrit dans la console)
    addHubDebug("examenEtat", () => this.themeRun?.state ?? null);
    addHubDebug("permis", (weapon?: string, level?: number) => {
      if (weapon && WEAPONS.includes(weapon as never) && level) {
        this.school.grant(
          weapon as (typeof WEAPONS)[number],
          level as ExamLevel
        );
      }
      const permits = this.permits();
      return WEAPONS.map(
        (w) =>
          `${WEAPON_NAMES[w][0]} : ${permits[w] ? LEVEL_NAMES[permits[w] as ExamLevel][0] : "aucun"}`
      ).join("\n");
    });
    addHubDebug("defis", () =>
      CHALLENGES.filter((c) => c.start)
        .map((c) => `${c.id} : ${c.name}`)
        .join("\n")
    );
    // (any travel during a run gives it up: HubService.teleport)
    this.hub.onTravel = () => this.leave();
    // (un champion battu ne parle plus comme avant : hub-talk.ts)
    this.hub.giverLines = (id) => this.beatenLines(id);
    effect(() => {
      localStorage.setItem(CHALLENGES_STORAGE_KEY, JSON.stringify(this.save()));
    });
    // (the permits' upgrades: the races of the island read them, world/powers.ts)
    effect(() => {
      this.hub.setPermits(this.permits());
    });
    // (the starts on the island, coloured by their medal: hub-challenge-starts.ts)
    effect(() => {
      const medals = this.medals();
      untracked(() => this.markStarts(medals));
    });
    // (« Flèches au sol » switched, in the pause too: the run's marks at once)
    const arrows = computed(() => this.settings.settings().routeArrows);
    effect(() => {
      arrows();
      untracked(() => {
        if (this.marked) {
          this.mark(this.markedGhost);
        }
      });
    });
    // The notebook's challenges: their coins as their medals come
    effect(() => {
      const medals = this.medals();
      const save = this.save();
      let coins = 0;
      const paid = { ...save.paid };
      let won: Challenge | null = null;
      for (const challenge of CHALLENGES) {
        if (challenge.kind !== "carnet") {
          continue;
        }
        const medal = medals[challenge.id];
        const before = paid[challenge.id] ?? 0;
        if (medal > before) {
          coins += MEDAL_COINS[medal] - MEDAL_COINS[before];
          paid[challenge.id] = medal;
          won = challenge;
        }
      }
      if (coins > 0) {
        this.save.update((s) => ({ ...s, coins: s.coins + coins, paid }));
        if (won && this.primed) {
          const name = won.name;
          untracked(() => this.toast(name, coins));
        }
      }
      this.primed = true;
    });
  }

  /**
   * Les répliques d'un champion une fois son duel gagné (l'argent) : il propose sa
   * revanche ; sa revanche gagnée aussi, il s'incline. null : les siennes
   */
  private beatenLines(id: string): readonly string[] | null {
    const duel = CHALLENGES.find((c) => c.id === id && c.kind === "duel");
    const giver = duel?.theme?.entry.giver;
    if (!duel || !giver || (this.medals()[id] ?? 0) < 2) {
      return null;
    }
    const english = this.i18n.language() === "en";
    const beaten = (english ? giver.beatenEn : null) ?? giver.beaten ?? [];
    if (this.medals()[`rematch-${duel.region}`] !== 3) {
      return [this.i18n.t("th.rematch.ask"), ...beaten];
    }
    const crowned = english ? giver.crownedEn : giver.crowned;
    return crowned ? [crowned, ...beaten] : beaten;
  }

  private static loadGhosts(): Record<string, unknown> {
    try {
      const saved = JSON.parse(
        localStorage.getItem(GHOSTS_STORAGE_KEY) ?? "{}"
      ) as unknown;
      return saved && typeof saved === "object"
        ? (saved as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }

  private static load(): ChallengeSave {
    try {
      return cleanSave(
        JSON.parse(localStorage.getItem(CHALLENGES_STORAGE_KEY) ?? "null")
      );
    } catch {
      return emptySave();
    }
  }

  // ---- The save (Options › Données) ----

  snapshot(): ChallengeSave {
    return structuredClone(this.save());
  }

  /**
   * The save loaded back (Options › Données): its time trials' ghosts with it —
   * a file without them (before v0.1.62) none kept, the records being its own
   */
  import(saved: unknown, ghosts?: unknown) {
    this.save.set(cleanSave(saved));
    this.ghosts =
      ghosts && typeof ghosts === "object" && !Array.isArray(ghosts)
        ? withRecord(ghosts as Record<string, unknown>, this.save())
        : {};
    this.storeGhosts();
  }

  /** The time trials' ghosts as kept (the save file) */
  ghostsSnapshot(): Record<string, unknown> {
    return structuredClone(this.ghosts);
  }

  reset() {
    this.save.set(emptySave());
    this.ghosts = {};
    this.storeGhosts();
    this.run.set(null);
    this.result.set(null);
    this.unmark();
  }

  /** The time trials' ghost shown or not */
  setGhost(on: boolean) {
    this.save.update((s) => ({ ...s, ghost: on }));
  }

  /** A time trial's ghost kept (null: none) */
  hasGhost(id: string): boolean {
    return !!this.ghosts[id];
  }

  private storeGhosts() {
    try {
      localStorage.setItem(GHOSTS_STORAGE_KEY, JSON.stringify(this.ghosts));
    } catch {
      // (no storage: kept as long as the page)
    }
  }

  // ---- Following, the cosmetics ----

  track(challenge: Challenge | null) {
    this.save.update((s) => ({
      ...s,
      tracked: s.tracked === challenge?.id ? null : (challenge?.id ?? null),
    }));
  }

  /** A cosmetic bought: true when it could be */
  buy(id: string): boolean {
    const cosmetic = COSMETICS.find((c) => c.id === id);
    const save = this.save();
    if (!cosmetic || save.owned.includes(id) || save.coins < cosmetic.price) {
      return false;
    }
    this.save.set({
      ...save,
      coins: save.coins - cosmetic.price,
      owned: [...save.owned, id],
    });
    return true;
  }

  /** Coins spent (the garage's shop): false when there are not enough */
  spend(price: number): boolean {
    const save = this.save();
    if (!(price > 0) || save.coins < price) {
      return false;
    }
    this.save.set({ ...save, coins: save.coins - price });
    return true;
  }

  /** The garage's effects' extra colours (the cosmetics bought) */
  readonly extraColors = computed(() =>
    COSMETICS.filter((c) => this.save().owned.includes(c.id)).map(
      (c) => c.color
    )
  );

  /** Where a challenge starts on this island (null: the notebook's) */
  startOf(challenge: Challenge): { x: number; y: number } | null {
    return this.starts.get(courseIdOf(challenge)) ?? challenge.start;
  }

  /** The starts moved off the entrances, once the island is known (challenge-starts.ts) */
  private placeStarts() {
    const sites = this.hub.islandInfo()?.sites;
    if (!sites) {
      return;
    }
    this.starts = movedStarts(CHALLENGES, sites);
    this.startsReady = true;
    this.markStarts(this.medals());
  }

  /** The zones' challenges' starts marked on the island, their medals */
  private markStarts(medals: Record<string, number>) {
    this.hub.setChallengeStarts(
      "zones",
      CHALLENGES.flatMap((challenge) => {
        const start = this.startOf(challenge);
        return start
          ? [{ x: start.x, y: start.y, medal: medals[challenge.id] ?? 0 }]
          : [];
      })
    );
  }

  // ---- Les deux boutons (un duel, sa revanche) ----

  /**
   * Ce que propose le départ où est le kart : le défi, puis ce que fait le second
   * bouton — un champion battu : sa revanche d'abord, son duel en second ; un duel :
   * « Plus tard » (`second` null, `later`) ; les autres : un seul bouton
   */
  readonly offer = computed(() => {
    const near = this.nearby();
    if (!near) {
      return null;
    }
    const rematch =
      near.kind === "duel" && this.medals()[near.id] >= 2
        ? rematchIn(near.region)
        : null;
    return {
      first: rematch ?? near,
      second: rematch ? near : null,
      later: near.kind === "duel" && !rematch,
    };
  });

  /** Le départ remis à plus tard : plus proposé tant que le kart n'en est pas parti */
  private putOff: string | null = null;

  /** Le premier bouton : le défi proposé, lancé */
  accept() {
    const offer = this.offer();
    if (offer) {
      this.begin(offer.first);
    }
  }

  /** Le second bouton : le duel d'origine, ou « Plus tard » ; false : il n'y en a pas */
  other(): boolean {
    const offer = this.offer();
    if (offer?.second) {
      this.begin(offer.second);
      return true;
    }
    if (offer?.later) {
      this.putOff = offer.first.id;
      this.nearby.set(null);
      return true;
    }
    return false;
  }

  // ---- A run ----

  /** The kart taken to a challenge's start: true when there */
  async travel(challenge: Challenge): Promise<boolean> {
    const start = this.startOf(challenge);
    if (!start || this.hub.racing()) {
      return false;
    }
    // (the run on given up: hub.onTravel, as any travel)
    const spot = await this.hub.teleport(start.x, start.y, challenge.rotation);
    return !!spot;
  }

  /**
   * Why a challenge does not open now (a key: « Revenez la nuit », an exam whose
   * former permit is missing), null: open
   */
  closedWhy(challenge: Challenge): TextKey | null {
    const exam = challenge.exam;
    if (exam) {
      return examLocked(exam.weapon, exam.level, this.permits());
    }
    // (un pouvoir qu'on n'a pas : une ascension, les pneus à griffes ; jamais prêté)
    const missing = missingPower(challenge, this.hub.hasPower);
    if (missing) {
      return LOCKED_BY[missing] ?? "ch.locked.power";
    }
    return closedReason(challenge, this.clock.hour());
  }

  /** The exam offered at a weapon's pad: its next permit (the master's once all won) */
  examAt(weapon: (typeof WEAPONS)[number]): Challenge {
    const level = nextExam(weapon, this.permits());
    return EXAM_CHALLENGES.find(
      (c) => c.exam?.weapon === weapon && c.exam.level === level
    )!;
  }

  /**
   * The challenge started: its countdown, the kart waiting (`force`: an exam whose
   * former permit is missing, all the same: the console's)
   */
  begin(challenge: Challenge, force = false) {
    if (
      !challenge.start ||
      challenge.kind === "carnet" ||
      this.hub.racing() ||
      (!force && this.closedWhy(challenge))
    ) {
      return;
    }
    const { fair } = challenge;
    if (fair && !("run" in fair)) {
      // (un combat, une course de la kermesse : la page les lance)
      this.nearby.set(null);
      this.onFair?.(challenge);
      return;
    }
    // (an exam: the weapon as the permits already won make it)
    this.themeRun = themeRules(challenge, weaponBoost(this.permits()));
    // (a fog's course: its giver calls the fog, unless a weather is forced already)
    this.unfog();
    if (
      challenge.theme?.entry.mood === "fog" &&
      this.clock.weather() === null
    ) {
      this.clock.weather.set("fog");
      this.fogged = true;
    }
    this.result.set(null);
    this.nearby.set(null);
    this.driftSince = null;
    this.drift = challenge.drift ? new DriftScorer(challenge.drift) : null;
    this.jump = challenge.jump ? new JumpScorer(challenge.jump) : null;
    this.trial = challenge.trial ? new TrialProgress(challenge.trial) : null;
    this.recorder = challenge.trial ? new GhostRecorder() : null;
    this.ghost =
      challenge.trial && this.save().ghost
        ? decodeGhost(this.ghosts[challenge.id])
        : null;
    const gates =
      challenge.drift?.gates.length ?? challenge.trial?.gates.length ?? 0;
    // (les Feux ont leur propre décompte : le jeu ne s'arrête pas)
    const lights = !!this.themeRun?.state.hold;
    this.run.set({
      challenge,
      countdown: lights ? 0 : COUNTDOWN,
      elapsed: 0,
      value: 0,
      distance: 0,
      bearing: null,
      gate: 0,
      gates,
      chain: 0,
      bank: 0,
      attempt: challenge.tries > 0 ? 1 : 0,
      attempts: challenge.tries,
      scores: [],
      landed: 0,
      gain: null,
      tip: this.coached(challenge) ? "wait" : null,
      ghostGap: null,
      theme: this.themeRun
        ? this.themeHud(challenge, this.themeRun.state)
        : null,
    });
    // (on its start line, facing its course)
    const start = this.startOf(challenge);
    if (start) {
      void this.hub.moveWithin(start.x, start.y, challenge.rotation);
    }
    this.hub.layCoins?.(courseIdOf(challenge));
    if (!lights) {
      // (avant la pause : elle fait taire l'île)
      this.hub.countIn?.();
      this.hub.setPaused(true, true);
    }
    this.hub.challengeMusic?.(
      challenge.kind === "duel" ? DUEL_MUSIC : CHALLENGE_MUSIC
    );
    this.mark();
  }

  /** Lance un combat ou une course de la kermesse (la page du hub) */
  onFair: ((challenge: Challenge) => void) | null = null;

  /** A drift told how while it has no medal yet (the prelude's lesson: always) */
  private coached(challenge: Challenge): boolean {
    return (
      challenge.kind === "drift" &&
      (challenge.id === "drift-prelude" ||
        medalOf(challenge, this.save().best[challenge.id] ?? null) === 0)
    );
  }

  /** The island's marks of a run taken away (none shown: nothing asked of it) */
  private unmark() {
    this.hub.challengeMusic?.(null);
    this.hub.holdPlayer?.(null);
    this.hub.layCoins?.(null);
    if (this.marked) {
      this.marked = false;
      this.hub.showChallenge(null);
    }
  }

  /** What the island draws of the run: the next gate, the ghost */
  private mark(ghost: GhostPoint | null = null) {
    const run = this.run();
    this.marked = !!run;
    this.markedGhost = ghost;
    this.hub.showChallenge(
      run
        ? {
            challenge: run.challenge,
            next: run.gates > 0 && run.gate < run.gates ? run.gate : -1,
            ghost,
            theme: this.themeRun?.state ?? null,
            arrows: this.settings.value.routeArrows,
          }
        : null
    );
  }

  /** Again from its start */
  async retry() {
    const challenge = this.result()?.challenge ?? this.run()?.challenge;
    if (!challenge) {
      return;
    }
    this.result.set(null);
    this.run.set(null);
    this.hub.challengeMusic?.(null);
    this.hub.setPaused(false);
    if (await this.travel(challenge)) {
      this.begin(challenge);
    }
  }

  /** Le résultat fermé, le kart ramené au départ : « Revenir au départ » */
  async back() {
    const challenge = this.result()?.challenge;
    this.cancel();
    if (challenge) {
      await this.travel(challenge);
    }
  }

  /** Given up (the pause's « Abandonner »), or its result closed */
  cancel() {
    if (this.run()?.countdown) {
      this.hub.setPaused(false);
    }
    this.run.set(null);
    this.result.set(null);
    this.unmark();
    this.unfog();
    this.themeRun = null;
  }

  /**
   * The kart taken elsewhere during a run (a relay, the map, the console:
   * HubService.onTravel): given up as with « Abandonner » — its HUD, its course's
   * marks, its ghost, its fog, its countdown's pause. A result shown stays
   */
  leave() {
    if (!this.run()) {
      return;
    }
    if (this.run()?.countdown) {
      this.hub.setPaused(false);
    }
    this.run.set(null);
    this.unmark();
    this.unfog();
    this.themeRun = null;
    this.drift = this.jump = this.trial = null;
    this.recorder = null;
    this.ghost = null;
  }

  /** Ce que le défi en cours a déjà pris (les croix de la Chasse au trésor) */
  themeTaken(): readonly number[] {
    return this.themeRun?.state.taken ?? [];
  }

  /** The fog a run called taken away (the island's weather again) */
  private unfog() {
    if (this.fogged) {
      this.fogged = false;
      if (this.clock.weather() === "fog") {
        this.clock.weather.set(null);
      }
    }
  }

  // ---- The clock (the hub's page attaches it while the island shows) ----

  attach() {
    this.detach();
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.tick(dt);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  detach() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.nearby.set(null);
    this.run.set(null);
    this.unmark();
    this.unfog();
  }

  /** One frame: the start looked for, or the run on */
  tick(dt: number) {
    const kart = this.hub.kart();
    if (!kart || this.hub.loading() || this.hub.error()) {
      return;
    }
    if (!this.startsReady) {
      this.placeStarts();
    }
    const run = this.run();
    if (!run) {
      // (the followed challenge's arrow: every frame)
      // (au grand fond, hors de la carte : pas de flèche vers un lieu de l'île)
      const away = this.hub.racing() || !!this.hub.inDeep?.();
      const tracked = this.tracked();
      const target = tracked ? this.startOf(tracked) : null;
      this.trackedAim.set(
        target && !away
          ? {
              distance: Math.hypot(kart.x - target.x, kart.y - target.y),
              bearing: this.hub.bearingTo(target.x, target.y),
            }
          : null
      );
      // (the open boss's arena, its guide: every frame)
      const guide = this.bossGuide();
      this.bossAim.set(
        guide && !away
          ? {
              distance: Math.hypot(kart.x - guide.x, kart.y - guide.y),
              bearing: this.hub.bearingTo(guide.x, guide.y),
            }
          : null
      );
      // (a few times a second: the start the kart is on)
      if (++this.ticks % 6 === 0) {
        const near =
          away || this.result()
            ? null
            : (this.nearest(kart.x, kart.y) ?? this.padNear(kart.x, kart.y));
        if (near?.id !== this.putOff) {
          this.putOff = null;
        }
        this.nearby.set(this.putOff ? null : near);
      }
      return;
    }
    if (this.hub.racing()) {
      this.run.set(null);
      this.unmark();
      this.unfog();
      return;
    }
    if (this.frozen()) {
      return;
    }
    const challenge = run.challenge;
    if (run.countdown > 0) {
      const countdown = Math.max(0, run.countdown - dt);
      if (countdown === 0) {
        this.hub.setPaused(false);
      }
      this.run.set({ ...run, countdown });
      return;
    }
    const sample: KartSample = {
      x: kart.x,
      y: kart.y,
      drifting: kart.status === RacerStatus.drifting,
      miniTurbos: kart.miniTurbos ?? 0,
      bonus: kart.bonus ?? 1,
      airborne: !!kart.airborne,
      trick: !!kart.trick,
      now: performance.now(),
    };
    const elapsed = run.elapsed + dt;
    const gain = run.gain
      ? run.gain.left > dt
        ? { ...run.gain, left: run.gain.left - dt }
        : null
      : null;
    switch (challenge.kind) {
      case "trial":
      case "route":
      case "climb":
        this.tickTrial(
          run,
          challenge,
          elapsed,
          sample,
          kart.h ?? 0,
          kart.rotation ?? 0,
          gain
        );
        return;
      case "drift":
        this.tickDrift(run, challenge, elapsed, sample, gain);
        return;
      case "jump":
        this.tickJump(run, challenge, elapsed, dt, sample, gain);
        return;
      default:
        this.tickTheme(run, challenge, elapsed, dt, sample, kart, gain);
    }
  }

  /** Le départ le plus proche où est le kart (la kermesse en a de voisins) */
  private nearest(x: number, y: number): Challenge | null {
    let near: Challenge | null = null;
    let least = START_RADIUS;
    for (const list of [CHALLENGES, this.extras()]) {
      for (const challenge of list) {
        const start = this.startOf(challenge);
        const away = start ? Math.hypot(x - start.x, y - start.y) : Infinity;
        if (away < least) {
          least = away;
          near = challenge;
        }
      }
    }
    return near;
  }

  /** The exam of the weapon's pad the kart is on (the school's range), null: none */
  private padNear(x: number, y: number): Challenge | null {
    for (const weapon of WEAPONS) {
      const start = EXAM_CHALLENGES.find(
        (c) => c.exam?.weapon === weapon
      )?.start;
      if (start && Math.hypot(x - start.x, y - start.y) < EXAM_RADIUS) {
        return this.examAt(weapon);
      }
    }
    return null;
  }

  /** A theme's text in the player's language (its hazard, its loot as values) */
  private say(challenge: Challenge, text: ThemeText): string {
    const entry = challenge.theme?.entry;
    return this.i18n.t(text.key as TextKey, {
      hazard: entry?.hazard
        ? this.i18n.t(`th.hazard.${entry.hazard}` as TextKey)
        : "",
      loot: entry?.loot ? this.i18n.t(`th.loot.${entry.loot}` as TextKey) : "",
      ...text.params,
    });
  }

  private themeHud(challenge: Challenge, state: ThemeState): ThemeHud {
    return {
      line: state.line ? this.say(challenge, state.line) : "",
      count: state.count,
      danger: state.danger,
      ...(state.gauge === undefined
        ? {}
        : { start: { countdown: state.lights ?? null, gauge: state.gauge } }),
      ...(state.draft === undefined ? {} : { draft: state.draft }),
    };
  }

  private tickTheme(
    run: ChallengeRun,
    challenge: Challenge,
    elapsed: number,
    dt: number,
    s: KartSample,
    kart: NonNullable<ReturnType<HubService["kart"]>>,
    gain: ChallengeRun["gain"]
  ) {
    const rules = this.themeRun;
    if (!rules) {
      return;
    }
    const step = rules.step(
      {
        x: s.x,
        y: s.y,
        h: kart.h ?? 0,
        speed: Math.abs(kart.speed ?? 0),
        airborne: s.airborne,
        vz: kart.vz ?? 0,
        wallHits: kart.wallHits ?? 0,
        // (an exam: the kart's way, its drift, the object key and its aim)
        angle: kart.angle ?? 0,
        drifting: s.drifting,
        ...(challenge.exam ? this.hub.objectKey() : {}),
        ...(challenge.fair ? { throttle: this.hub.throttleHeld() } : {}),
      },
      elapsed,
      dt
    );
    if (step.hit) {
      this.hub.spinPlayer();
    }
    if (step.start) {
      this.hub.holdPlayer(null);
      this.hub.giveStart(step.start);
    }
    if (step.drafted) {
      this.hub.draftPlayer();
    }
    if (step.again && challenge.start) {
      const { x, y } = challenge.start;
      void this.hub.moveWithin(x, y, challenge.rotation);
    }
    if (rules.state.hold) {
      this.hub.holdPlayer(rules.state.gauge?.level ?? 0);
    }
    if (step.done) {
      this.finish(
        challenge,
        step.done.value,
        {
          lines: step.done.detail.map((text) => this.say(challenge, text)),
          fail: step.done.value === null ? step.done.detail[0]?.key : undefined,
        },
        step.done.learned
      );
      return;
    }
    const state = rules.state;
    const aim = state.aim;
    this.run.set({
      ...run,
      elapsed,
      value: state.points ?? 0,
      ...(aim ? this.aimAt(aim.x, aim.y) : { distance: 0, bearing: null }),
      gate: state.count?.[0] ?? 0,
      gates: state.count?.[1] ?? 0,
      gain: step.gain
        ? {
            text: this.say(challenge, step.gain),
            points: step.gain.points,
            left: GAIN_TIME,
          }
        : gain,
      theme: this.themeHud(challenge, state),
    });
    this.mark();
  }

  private aimAt(x: number, y: number) {
    const kart = this.hub.kart();
    return {
      distance: kart ? Math.hypot(kart.x - x, kart.y - y) : 0,
      bearing: this.hub.bearingTo(x, y),
    };
  }

  private tickTrial(
    run: ChallengeRun,
    challenge: Challenge,
    elapsed: number,
    s: KartSample,
    h: number,
    rotation: number,
    gain: ChallengeRun["gain"]
  ) {
    const progress = this.trial;
    if (!progress) {
      return;
    }
    this.recorder?.record(elapsed, { x: s.x, y: s.y, h, rotation });
    const step = progress.step(s.x, s.y);
    if (step === "finish") {
      this.finish(challenge, elapsed);
      return;
    }
    if (elapsed > challenge.medals[0] * TRIAL_LIMIT) {
      this.finish(challenge, null);
      return;
    }
    const ghost = this.ghost ? ghostAt(this.ghost, elapsed) : null;
    const aim = progress.aim;
    const next = {
      ...run,
      elapsed,
      ...this.aimAt(aim.x, aim.y),
      gate: progress.next,
      gain:
        step === "gate"
          ? {
              text:
                progress.gatesLeft > 0
                  ? this.i18n.t("ch.gate", {
                      n: progress.next,
                      total: run.gates,
                    })
                  : this.i18n.t("hud.ch.toFinish"),
              points: 0,
              left: GAIN_TIME,
            }
          : gain,
      ghostGap: this.ghost ? this.ghostGap(s.x, s.y, elapsed) : null,
    };
    this.run.set(next);
    this.mark(ghost);
  }

  /**
   * Ahead of the ghost or behind it (s): when the ghost was nearest the kart's place,
   * against the clock (its points near the time now only: the course may cross itself)
   */
  private ghostGap(x: number, y: number, elapsed: number): number | null {
    const points = this.ghost;
    if (!points) {
      return null;
    }
    const now = Math.round(elapsed / 0.1);
    let best = -1;
    let near = Infinity;
    for (
      let i = Math.max(0, now - 150);
      i < Math.min(points.length, now + 150);
      i++
    ) {
      const d = Math.hypot(points[i].x - x, points[i].y - y);
      if (d < near) {
        near = d;
        best = i;
      }
    }
    return best >= 0 && near < 120 ? elapsed - best * 0.1 : null;
  }

  private tickDrift(
    run: ChallengeRun,
    challenge: Challenge,
    elapsed: number,
    s: KartSample,
    gain: ChallengeRun["gain"]
  ) {
    const scorer = this.drift;
    if (!scorer) {
      return;
    }
    const step = scorer.step(s);
    this.driftSince = s.drifting ? (this.driftSince ?? s.now) : null;
    if (scorer.done || elapsed >= challenge.window) {
      const total = challenge.drift!.gates.length;
      this.finish(
        challenge,
        scorer.total(challenge.window - elapsed),
        {
          drifted: scorer.drifted,
          gates: total,
          chain: scorer.bestChain,
          done: scorer.done,
        },
        scorer.drifted > 0
      );
      return;
    }
    let line = gain;
    if (step) {
      line = {
        text: step.drifted
          ? step.chain > 1
            ? this.i18n.t("hud.ch.driftChain", {
                points: step.points,
                chain: step.chain,
              })
            : `+${step.points}`
          : this.i18n.t("hud.ch.noDrift"),
        points: step.points,
        left: GAIN_TIME,
      };
    }
    const aim = challenge.drift!.gates[scorer.next];
    this.run.set({
      ...run,
      elapsed,
      value: scorer.score,
      gate: scorer.next,
      chain: scorer.chain,
      bank: scorer.bank.length,
      ...this.aimAt(aim.x, aim.y),
      gain: line,
      tip:
        run.tip === null
          ? null
          : driftTip(
              this.driftSince === null ? null : s.now - this.driftSince,
              Math.hypot(aim.x - s.x, aim.y - s.y)
            ),
    });
    if (step) {
      this.mark();
    }
  }

  private tickJump(
    run: ChallengeRun,
    challenge: Challenge,
    elapsed: number,
    dt: number,
    s: KartSample,
    gain: ChallengeRun["gain"]
  ) {
    const scorer = this.jump;
    if (!scorer) {
      return;
    }
    // (landed: its points shown, then the next try from the run-up)
    if (run.landed > 0) {
      const landed = Math.max(0, run.landed - dt);
      if (landed > 0) {
        this.run.set({ ...run, landed, gain });
        return;
      }
      this.nextTry(run, challenge, gain);
      return;
    }
    const landing = scorer.step(s);
    if (landing) {
      const scores = [...run.scores, landing.points];
      this.run.set({
        ...run,
        elapsed,
        value: run.value + landing.points,
        scores,
        landed: LANDING_PAUSE,
        // (kept through the next try's run-up, until its landing)
        tip: jumpTip(challenge.jump!, landing),
        gain: {
          text:
            landing.points > 0
              ? landing.trick
                ? this.i18n.t("hud.ch.trick", { points: landing.points })
                : `+${landing.points}`
              : this.i18n.t("hud.ch.missed"),
          points: landing.points,
          left: LANDING_PAUSE + 0.4,
        },
      });
      return;
    }
    // (no take-off in its time: the try lost)
    if (elapsed >= challenge.window && !scorer.flying) {
      this.run.set({
        ...run,
        scores: [...run.scores, 0],
        landed: 0.01,
        gain: {
          text: this.i18n.t("ch.timeUp"),
          points: 0,
          left: GAIN_TIME,
        },
      });
      return;
    }
    this.run.set({ ...run, elapsed, gain });
  }

  private nextTry(
    run: ChallengeRun,
    challenge: Challenge,
    gain: ChallengeRun["gain"]
  ) {
    if (run.scores.length >= run.attempts) {
      this.finish(challenge, run.value, { scores: run.scores }, run.value > 0);
      return;
    }
    this.jump?.reset();
    const start = this.startOf(challenge);
    if (start) {
      void this.hub.moveWithin(start.x, start.y, challenge.rotation);
    }
    this.run.set({
      ...run,
      elapsed: 0,
      landed: 0,
      attempt: run.scores.length + 1,
      gain,
    });
  }

  /**
   * Un résultat gardé (son record, les pièces de sa médaille) : la fin d'un défi, ou
   * d'un combat et d'une course de la kermesse, qui ont leur propre écran de fin
   */
  record(challenge: Challenge, value: number | null): ChallengeOutcome {
    const save = this.save();
    const before = save.best[challenge.id] ?? null;
    // (points: none scored, no record; a medal kept from the former rules already paid)
    const record =
      value !== null &&
      (challenge.lower || value > 0) &&
      (before === null || (challenge.lower ? value < before : value > before));
    const medalBefore = Math.max(
      medalOf(challenge, before),
      save.kept[challenge.id] ?? 0
    );
    const medal = medalOf(challenge, value);
    const coins =
      medal > medalBefore ? MEDAL_COINS[medal] - MEDAL_COINS[medalBefore] : 0;
    if (record || coins > 0) {
      this.save.set({
        ...save,
        best: record ? { ...save.best, [challenge.id]: value! } : save.best,
        coins: save.coins + coins,
      });
    }
    return { medal, medalBefore, record, coins };
  }

  private finish(
    challenge: Challenge,
    value: number | null,
    detail: ChallengeDetail | null = null,
    learned = false
  ) {
    // (les pièces ramassées en route : gardées à l'arrivée seulement)
    const picked = value === null ? 0 : (this.hub.coinsTaken?.() ?? 0);
    this.earn(picked);
    const outcome = this.record(challenge, value);
    const { medal, medalBefore, record } = outcome;
    const coins = outcome.coins + picked;
    // (an exam's first bronze: its permit, said on the result)
    const exam = challenge.exam;
    if (
      exam &&
      medal >= 1 &&
      medalBefore === 0 &&
      detail &&
      "lines" in detail
    ) {
      const english = this.i18n.language() === "en";
      detail.lines.unshift(
        this.i18n.t("ex.permitWon", {
          name: english ? challenge.nameEn : challenge.name,
        })
      );
    }
    // (la revanche gagnée la première fois : les couleurs du champion)
    if (
      isRematch(challenge) &&
      medal === 3 &&
      this.style.award(championPaint(challenge.region)) &&
      detail &&
      "lines" in detail
    ) {
      detail.lines.push(this.i18n.t("th.rematch.paint"));
    }
    // (a time trial's record: its ghost kept)
    if (record && this.recorder && challenge.trial) {
      const ghost = encodeGhost(this.recorder.points);
      if (ghost) {
        this.ghosts = { ...this.ghosts, [challenge.id]: ghost };
        this.storeGhosts();
      }
    }
    this.recorder = null;
    this.unmark();
    this.unfog();
    this.themeRun = null;
    const won = Math.max(medal, medalBefore);
    this.run.set(null);
    this.result.set({
      challenge,
      value,
      medal,
      record,
      coins,
      next: won < 3 ? { medal: won + 1, goal: challenge.medals[won] } : null,
      detail,
      learned,
    });
    if (medal > medalBefore) {
      this.hub.challengeWon();
    }
  }

  /**
   * A success won elsewhere (a boss beaten the first time: boss.service.ts): its coins
   * added, its card in the pile (`eyebrow`: what it is, « Quête réussie »)
   */
  award(name: string, coins: number, eyebrow?: string) {
    const save = this.save();
    this.save.set({ ...save, coins: save.coins + coins });
    this.toast(name, coins, eyebrow);
  }

  /** Coins won elsewhere (a race's place: the scores show them): added to the purse */
  earn(coins: number) {
    if (coins > 0) {
      this.save.update((s) => ({ ...s, coins: s.coins + Math.floor(coins) }));
    }
  }

  /** Des pièces ramassées en roulant : le compteur du HUD monte, sans carte */
  pick(coins: number) {
    this.earn(coins);
    this.coinGain.set(
      addGain(this.coinGain(), this.save().coins, coins, performance.now())
    );
  }

  /** A notebook's medal won: its success in the pile, its coins counted up */
  private toast(name: string, coins: number, eyebrow?: string) {
    this.notices.push({
      kind: "success",
      eyebrow: eyebrow ?? this.i18n.t("hud.ch.successEyebrow"),
      name,
      waiting: eyebrow
        ? `${eyebrow} : ${name}`
        : this.i18n.t("hud.ch.successWaiting", { name }),
      gain: coins,
    });
    this.coinGain.set(
      addGain(this.coinGain(), this.save().coins, coins, performance.now())
    );
  }
}
