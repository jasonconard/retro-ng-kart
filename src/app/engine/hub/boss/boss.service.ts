import { Injectable, computed, effect, inject, signal } from "@angular/core";
import { CarnetService, zoneProgress } from "../carnet/carnet.service";
import { ChallengeService } from "../challenges/challenge.service";
import { BOSSES, BossId, bossInfo, bossUnlocked } from "./boss-catalog";

export const BOSSES_STORAGE_KEY = "retro-ng-kart.bosses.v1";

export interface BossSave {
  /** The bosses beaten (their first defeat's coins given) */
  beaten: BossId[];
}

/**
 * The island's bosses with this save: unlocked by the notebook (their zone found at
 * BOSS_UNLOCK_SHARE: boss-catalog.ts), beaten (kept in the browser), their reward
 * given once (coins and a success card: ChallengeService.award).
 */
@Injectable({ providedIn: "root" })
export class BossService {
  private readonly carnet = inject(CarnetService);
  private readonly challenges = inject(ChallengeService);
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

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(BOSSES_STORAGE_KEY, JSON.stringify(this.save()));
      } catch {
        // (no storage: kept as long as the page)
      }
    });
  }

  /** A boss beaten: its reward the first time (its coins, 0 after) */
  defeated(id: string): number {
    const boss = bossInfo(id);
    if (!boss || this.save().beaten.includes(boss.id)) {
      return 0;
    }
    this.save.set({ beaten: [...this.save().beaten, boss.id] });
    this.challenges.award(boss.success, boss.coins);
    return boss.coins;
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
      };
    } catch {
      return { beaten: [] };
    }
  }
}
