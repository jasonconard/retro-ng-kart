import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { HubService, SITE_RANGE } from "../hub.service";
import { CarnetService } from "../carnet/carnet.service";
import { NoticeService } from "../notices/notice.service";
import { CoinGain, addGain } from "../notices/coin-gain";
import { RacerStatus } from "../../models/racer";
import { METRES_PER_PX } from "../../../shared/speedometer/speedometer";
import {
  CHALLENGES,
  COSMETICS,
  Challenge,
  MEDAL_COINS,
  medalOf,
} from "./challenge-catalog";

export const CHALLENGES_STORAGE_KEY = "retro-ng-kart.challenges.v1";

/** A challenge's start: the kart within this distance of it (map px) */
export const START_RADIUS = 130;
/**
 * A start this close to a race's, an arena's or the village's entrance (map px) moved
 * away from it this far: Enter there is the entrance's
 */
const SITE_CLEAR = SITE_RANGE + 60;
const SITE_SHIFT = SITE_RANGE + 160;
/** The countdown before a run (s) */
const COUNTDOWN = 3;
/** A time trial given up past its bronze time this many times */
const TRIAL_LIMIT = 1.6;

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
}

export interface ChallengeRun {
  challenge: Challenge;
  /** Seconds left before the start (0: running) */
  countdown: number;
  /** Seconds run */
  elapsed: number;
  /** Drifted (s), the longest jump (m) */
  value: number;
  /** A time trial: the finish's distance (map px), its way on the screen (rad) */
  distance: number;
  bearing: number | null;
}

export interface ChallengeResult {
  challenge: Challenge;
  /** The time, the drift, the jump; null: not finished in time */
  value: number | null;
  medal: number;
  record: boolean;
  coins: number;
  /** The next medal: its goal (null: gold won) */
  next: { medal: number; goal: number } | null;
}

function emptySave(): ChallengeSave {
  return { best: {}, coins: 0, owned: [], tracked: null, paid: {} };
}

function cleanSave(saved: unknown): ChallengeSave {
  const save = emptySave();
  if (!saved || typeof saved !== "object") {
    return save;
  }
  const data = saved as Partial<ChallengeSave>;
  for (const [id, value] of Object.entries(data.best ?? {})) {
    if (CHALLENGES.some((c) => c.id === id) && Number.isFinite(value)) {
      save.best[id] = value;
    }
  }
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
  save.tracked = CHALLENGES.some((c) => c.id === data.tracked)
    ? data.tracked!
    : null;
  return save;
}

/**
 * The island's challenges (challenge-catalog.ts): their records, medals and coins
 * (kept in the browser), the cosmetics bought with them, the one followed, and the run
 * of one: its countdown (the kart waiting), its clock, its finish. The hub's page
 * attaches it while the island shows and freezes it under the pause and the map.
 */
@Injectable({ providedIn: "root" })
export class ChallengeService {
  private readonly hub = inject(HubService);
  private readonly carnet = inject(CarnetService);

  private readonly save = signal<ChallengeSave>(ChallengeService.load());
  readonly coins = computed(() => this.save().coins);
  readonly owned = computed(() => this.save().owned);
  readonly tracked = computed(
    () => CHALLENGES.find((c) => c.id === this.save().tracked) ?? null
  );
  readonly best = computed(() => this.save().best);

  /** The challenge whose start the kart is on (none running) */
  readonly nearby = signal<Challenge | null>(null);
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
    for (const challenge of CHALLENGES) {
      medals[challenge.id] =
        challenge.kind === "carnet"
          ? medalOf(challenge, counts[challenge.region]?.found ?? 0)
          : medalOf(challenge, best[challenge.id] ?? null);
    }
    return medals;
  });
  /** Gold, silver, bronze medals won */
  readonly medalCounts = computed(() => {
    const counts = [0, 0, 0, 0];
    for (const medal of Object.values(this.medals())) {
      counts[medal]++;
    }
    return { gold: counts[3], silver: counts[2], bronze: counts[1] };
  });
  /** Challenges with a medal / in all */
  readonly done = computed(
    () => Object.values(this.medals()).filter((m) => m > 0).length
  );
  readonly total = CHALLENGES.length;
  /**
   * The island's progress (%): the notebook's places and animals found and the
   * challenges' medals (three each)
   */
  readonly islandPercent = computed(() => {
    const medals = Object.values(this.medals()).reduce((a, b) => a + b, 0);
    const found = this.carnet.placesFound() + this.carnet.speciesFound();
    const all =
      this.carnet.placesTotal + this.carnet.speciesTotal + 3 * this.total;
    return Math.min(100, Math.round((100 * (found + medals)) / all));
  });

  /** The starts where the kart really goes (moved off the entrances, taken there) */
  private readonly starts = new Map<string, { x: number; y: number }>();
  private startsReady = false;
  private frame = 0;
  private last = 0;
  private ticks = 0;
  private air: { x: number; y: number } | null = null;
  /** The notebook's medals already there at the start: paid without a toast */
  private primed = false;

  constructor() {
    effect(() => {
      localStorage.setItem(CHALLENGES_STORAGE_KEY, JSON.stringify(this.save()));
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

  import(saved: unknown) {
    this.save.set(cleanSave(saved));
  }

  reset() {
    this.save.set(emptySave());
    this.run.set(null);
    this.result.set(null);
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

  /** The garage's effects' extra colours (the cosmetics bought) */
  readonly extraColors = computed(() =>
    COSMETICS.filter((c) => this.save().owned.includes(c.id)).map(
      (c) => c.color
    )
  );

  /** Where a challenge starts on this island (null: the notebook's) */
  startOf(challenge: Challenge): { x: number; y: number } | null {
    return this.starts.get(challenge.id) ?? challenge.start;
  }

  /** The starts moved off the entrances, once the island is known */
  private placeStarts() {
    const sites = this.hub.islandInfo()?.sites;
    if (!sites) {
      return;
    }
    for (const challenge of CHALLENGES) {
      const start = challenge.start;
      if (!start) {
        continue;
      }
      const site = sites.find(
        (s) =>
          s.kind !== "place" &&
          Math.hypot(s.x - start.x, s.y - start.y) < SITE_CLEAR
      );
      if (site) {
        const dx = start.x - site.x;
        const dy = start.y - site.y;
        const length = Math.hypot(dx, dy) || 1;
        this.starts.set(challenge.id, {
          x: site.x + ((dx || length) / length) * SITE_SHIFT,
          y: site.y + (dy / length) * SITE_SHIFT,
        });
      }
    }
    this.startsReady = true;
  }

  // ---- A run ----

  /** The kart taken to a challenge's start: true when there */
  async travel(challenge: Challenge): Promise<boolean> {
    const start = this.startOf(challenge);
    if (!start || this.hub.racing()) {
      return false;
    }
    this.run.set(null);
    const spot = await this.hub.teleport(start.x, start.y);
    if (spot) {
      this.starts.set(challenge.id, { x: spot.x, y: spot.y });
    }
    return !!spot;
  }

  /** The challenge started: its countdown, the kart waiting */
  begin(challenge: Challenge) {
    if (!challenge.start || challenge.kind === "carnet" || this.hub.racing()) {
      return;
    }
    this.result.set(null);
    this.nearby.set(null);
    this.air = null;
    this.run.set({
      challenge,
      countdown: COUNTDOWN,
      elapsed: 0,
      value: 0,
      distance: this.finishDistance(challenge),
      bearing: null,
    });
    this.hub.setPaused(true, true);
  }

  /** Again from its start */
  async retry() {
    const challenge = this.result()?.challenge ?? this.run()?.challenge;
    if (!challenge) {
      return;
    }
    this.result.set(null);
    this.run.set(null);
    this.hub.setPaused(false);
    if (await this.travel(challenge)) {
      this.begin(challenge);
    }
  }

  /** Given up (the pause's « Abandonner »), or its result closed */
  cancel() {
    if (this.run()?.countdown) {
      this.hub.setPaused(false);
    }
    this.run.set(null);
    this.result.set(null);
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
      const tracked = this.tracked();
      const target = tracked ? this.startOf(tracked) : null;
      this.trackedAim.set(
        target && !this.hub.racing()
          ? {
              distance: Math.hypot(kart.x - target.x, kart.y - target.y),
              bearing: this.hub.bearingTo(target.x, target.y),
            }
          : null
      );
      // (the open boss's arena, its guide: every frame)
      const guide = this.bossGuide();
      this.bossAim.set(
        guide && !this.hub.racing()
          ? {
              distance: Math.hypot(kart.x - guide.x, kart.y - guide.y),
              bearing: this.hub.bearingTo(guide.x, guide.y),
            }
          : null
      );
      // (a few times a second: the start the kart is on)
      if (++this.ticks % 6 === 0) {
        this.nearby.set(
          this.hub.racing() || this.result()
            ? null
            : (CHALLENGES.find((c) => {
                const start = this.startOf(c);
                return (
                  !!start &&
                  Math.hypot(kart.x - start.x, kart.y - start.y) < START_RADIUS
                );
              }) ?? null)
        );
      }
      return;
    }
    if (this.hub.racing()) {
      this.run.set(null);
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
    const elapsed = run.elapsed + dt;
    let value = run.value;
    switch (challenge.kind) {
      case "trial": {
        const distance = this.finishDistance(challenge);
        if (distance <= challenge.finishRadius) {
          this.finish(challenge, elapsed);
          return;
        }
        if (elapsed > challenge.medals[0] * TRIAL_LIMIT) {
          this.finish(challenge, null);
          return;
        }
        this.run.set({
          ...run,
          elapsed,
          distance,
          bearing: this.hub.bearingTo(challenge.finish!.x, challenge.finish!.y),
        });
        return;
      }
      case "drift":
        if (kart.status === RacerStatus.drifting) {
          value += dt;
        }
        break;
      case "jump":
        if (kart.airborne && !this.air) {
          this.air = { x: kart.x, y: kart.y };
        } else if (!kart.airborne && this.air) {
          const metres =
            Math.hypot(kart.x - this.air.x, kart.y - this.air.y) *
            METRES_PER_PX;
          value = Math.max(value, Math.round(metres * 10) / 10);
          this.air = null;
        }
        break;
    }
    if (elapsed >= challenge.window) {
      this.finish(challenge, value);
      return;
    }
    this.run.set({ ...run, elapsed, value });
  }

  private finishDistance(challenge: Challenge): number {
    const kart = this.hub.kart();
    const finish = challenge.finish;
    return kart && finish
      ? Math.hypot(kart.x - finish.x, kart.y - finish.y)
      : 0;
  }

  private finish(challenge: Challenge, value: number | null) {
    const save = this.save();
    const before = save.best[challenge.id] ?? null;
    const record =
      value !== null &&
      (before === null || (challenge.lower ? value < before : value > before));
    const medalBefore = medalOf(challenge, before);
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
    const won = Math.max(medal, medalBefore);
    this.run.set(null);
    this.result.set({
      challenge,
      value,
      medal,
      record,
      coins,
      next: won < 3 ? { medal: won + 1, goal: challenge.medals[won] } : null,
    });
  }

  /**
   * A success won elsewhere (a boss beaten the first time: boss.service.ts): its coins
   * added, its card in the pile
   */
  award(name: string, coins: number) {
    const save = this.save();
    this.save.set({ ...save, coins: save.coins + coins });
    this.toast(name, coins);
  }

  /** Coins won elsewhere (a race's place: the scores show them): added to the purse */
  earn(coins: number) {
    if (coins > 0) {
      this.save.update((s) => ({ ...s, coins: s.coins + Math.floor(coins) }));
    }
  }

  /** A notebook's medal won: its success in the pile, its coins counted up */
  private toast(name: string, coins: number) {
    this.notices.push({
      kind: "success",
      eyebrow: "Succès débloqué",
      name,
      waiting: `Succès : ${name}`,
      gain: coins,
    });
    this.coinGain.set(
      addGain(this.coinGain(), this.save().coins, coins, performance.now())
    );
  }
}
