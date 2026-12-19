import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { CarnetService, zoneProgress } from "../carnet/carnet.service";
import { ChallengeService } from "../challenges/challenge.service";
import { NoticeService } from "../notices/notice.service";
import {
  BOSSES,
  BOSSES_STORAGE_KEY,
  BOSS_UNLOCK_SHARE,
  BossId,
  bossInfo,
  bossUnlocked,
} from "./boss-catalog";

export interface BossSave {
  /** The bosses beaten (their first defeat's coins given) */
  beaten: BossId[];
  /** Each boss's best victory time (ms) */
  best?: Partial<Record<BossId, number>>;
  /** The bosses whose opening was told (their notice, once) */
  announced?: BossId[];
}

/** A victory's rewards: given the first time only (`first`), its time a record or not */
export interface BossReward {
  first: boolean;
  coins: number;
  /** Its accessory's name (none: null, Wukong's) */
  accessory: string | null;
  success: string;
  record: boolean;
}

/** A boss's opening notice: longer on screen than a discovery's (ms) */
export const BOSS_NOTICE_TIME = 6000;

/**
 * The island's bosses with this save: unlocked by the notebook (their zone found at
 * BOSS_UNLOCK_SHARE: boss-catalog.ts), beaten (kept in the browser), their reward
 * given once (coins and a success card: ChallengeService.award).
 */
@Injectable({ providedIn: "root" })
export class BossService {
  private readonly carnet = inject(CarnetService);
  private readonly challenges = inject(ChallengeService);
  private readonly notices = inject(NoticeService);
  private readonly save = signal<BossSave>(BossService.load());

  /** The bosses whose arena is open (their zone found enough) */
  readonly unlocked = computed<BossId[]>(() => {
    const save = {
      places: this.carnet.places(),
      species: this.carnet.species(),
    };
    return BOSSES.filter((boss) =>
      bossUnlocked(zoneProgress(boss.zone, save, null))
    ).map((boss) => boss.id);
  });
  readonly beaten = computed(() => this.save().beaten);
  /** The first boss open and not beaten yet: the one the island guides to */
  readonly guide = computed<BossId | null>(
    () => this.unlocked().find((id) => !this.beaten().includes(id)) ?? null
  );

  constructor() {
    // A boss opening: told once, on top of the notices' pile
    effect(() => {
      const fresh = this.unlocked().filter(
        (id) => !(this.save().announced ?? []).includes(id)
      );
      if (fresh.length > 0) {
        untracked(() => this.announce(fresh));
      }
    });
    effect(() => {
      try {
        localStorage.setItem(BOSSES_STORAGE_KEY, JSON.stringify(this.save()));
      } catch {
        // (no storage: kept as long as the page)
      }
    });
  }

  /**
   * A boss beaten in `time` ms: its rewards the first time (its coins and its success
   * card: ChallengeService.award; its accessory: the garage's « boss:<id> »), its best
   * time kept. Null: no such boss
   */
  defeated(id: string, time: number): BossReward | null {
    const boss = bossInfo(id);
    if (!boss) {
      return null;
    }
    const save = this.save();
    const first = !save.beaten.includes(boss.id);
    const best = save.best?.[boss.id];
    const record = Number.isFinite(time) && (best === undefined || time < best);
    this.save.set({
      ...save,
      beaten: first ? [...save.beaten, boss.id] : save.beaten,
      best: record ? { ...save.best, [boss.id]: time } : save.best,
    });
    if (first) {
      this.challenges.award(boss.success, boss.coins);
    }
    return {
      first,
      coins: first ? boss.coins : 0,
      accessory: boss.accessory?.name ?? null,
      success: boss.success,
      record,
    };
  }

  /** Bosses just opened: their notice (« Un boss vous attend… »), kept as told */
  private announce(ids: BossId[]) {
    for (const id of ids) {
      const boss = bossInfo(id);
      if (!boss || this.save().beaten.includes(id)) {
        continue;
      }
      this.notices.push({
        kind: "boss",
        eyebrow: `Boss · ${boss.notice?.zone ?? boss.place} ${Math.round(BOSS_UNLOCK_SHARE * 100)} %`,
        name: boss.notice?.title ?? "Un boss vous attend…",
        line: `${boss.name} · repère sur la carte`,
        waiting: `Boss : ${boss.name}`,
        time: BOSS_NOTICE_TIME,
      });
    }
    const save = this.save();
    this.save.set({
      ...save,
      announced: [...(save.announced ?? []), ...ids],
    });
  }

  private static load(): BossSave {
    try {
      const saved = JSON.parse(
        localStorage.getItem(BOSSES_STORAGE_KEY) ?? "null"
      ) as Partial<BossSave> | null;
      return {
        beaten: (saved?.beaten ?? []).filter((id): id is BossId =>
          BOSSES.some((boss) => boss.id === id)
        ),
        best: saved?.best ?? {},
        announced: (saved?.announced ?? []).filter((id): id is BossId =>
          BOSSES.some((boss) => boss.id === id)
        ),
      };
    } catch {
      return { beaten: [], best: {}, announced: [] };
    }
  }
}
