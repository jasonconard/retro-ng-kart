import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { CarnetService, legacyZoneProgress } from "../carnet/carnet.service";
import { CARNET_REGIONS } from "../carnet/carnet-catalog";
import { islandState, zoneState } from "../progression/zone-progress";
import { ChallengeService } from "../challenges/challenge.service";
import { NoticeService } from "../notices/notice.service";
import { I18nService } from "../../../shared/i18n/i18n.service";
import { ABILITIES, AbilityId, flightEarned } from "../progression/abilities";
import { pilotOf } from "../../race/pilot-locks";
import { AbilityService } from "../progression/ability.service";
import { fightTexts } from "./boss-catalog-en";
import {
  BOSSES,
  BOSSES_STORAGE_KEY,
  BossId,
  FORMER_BOSS_ZONES,
  bossChallengeProgress,
  islandBoss,
  bossUnlocked,
  legacyBossUnlocked,
} from "./boss-catalog";

export interface BossSave {
  /** The bosses beaten (their first defeat's coins given) */
  beaten: BossId[];
  /** Each boss's best victory time (ms) */
  best?: Partial<Record<BossId, number>>;
  /** The bosses whose opening was told (their notice, once) */
  announced?: BossId[];
  /**
   * The bosses kept open from the former rule (their zone found at 80 %, up to
   * v0.1.59), told once at the first start under the challenges' rule
   */
  kept?: BossId[];
  /**
   * The unlocking rule the save knows: 2 the challenges', 3 the same once Wukong's
   * zone became the bamboo grove (none: the former one)
   */
  rule?: number;
}

/**
 * The unlocking rule now: the zone's 3 challenges in bronze (boss-catalog.ts), Wukong
 * in the bamboo grove's zone (3; 2: still the sakura hills')
 */
export const BOSS_RULE = 3;

/** A victory's rewards: given the first time only (`first`), its time a record or not */
export interface BossReward {
  first: boolean;
  coins: number;
  /** Its accessory's name (none: null, Wukong's) */
  accessory: string | null;
  success: string;
  /** The kart's ability it gives (Bourbeux's), if any */
  ability?: string;
  /** Le pilote qu'il donne au garage (le Capitaine), if any */
  pilot?: { id: string; name: string };
  record: boolean;
}

/** A boss's opening notice: longer on screen than a discovery's (ms) */
export const BOSS_NOTICE_TIME = 6000;

/**
 * The island's bosses with this save: unlocked by their zone's challenges (its time
 * trial, its drift, its jump in bronze at least: boss-catalog.ts bossUnlocked), or
 * kept open from the former rule (their zone found at 80 %: `kept`, set once), or
 * beaten (kept in the browser); their reward given once (coins and a success card:
 * ChallengeService.award).
 */
@Injectable({ providedIn: "root" })
export class BossService {
  private readonly carnet = inject(CarnetService);
  private readonly challenges = inject(ChallengeService);
  private readonly notices = inject(NoticeService);
  private readonly i18n = inject(I18nService);
  private readonly abilities = inject(AbilityService);
  private readonly save = signal<BossSave>(BossService.load());

  /** Each boss's challenges with a medal (bronze at least) / in all (« 2/3 ») */
  readonly progress = computed(() => {
    const medals = this.challenges.medals();
    return Object.fromEntries(
      BOSSES.map((boss) => [boss.id, bossChallengeProgress(boss.zone, medals)])
    ) as Record<BossId, { done: number; total: number }>;
  });
  /** The bosses whose arena is open (their challenges done, kept, or beaten) */
  readonly unlocked = computed<BossId[]>(() => {
    const medals = this.challenges.medals();
    const save = this.save();
    return BOSSES.filter(
      (boss) =>
        bossUnlocked(boss.zone, medals) ||
        (save.kept ?? []).includes(boss.id) ||
        save.beaten.includes(boss.id)
    ).map((boss) => boss.id);
  });
  readonly beaten = computed(() => this.save().beaten);
  /** Each boss's best victory time (ms) */
  readonly best = computed(() => this.save().best ?? {});
  /** The first boss open and not beaten yet: the one the island guides to */
  readonly guide = computed<BossId | null>(
    () => this.unlocked().find((id) => !this.beaten().includes(id)) ?? null
  );

  /** L'avancement de l'île (%) : ses zones et l'école, le même partout à l'écran */
  readonly islandPercent = computed(() => {
    const save = {
      medals: this.challenges.medals(),
      places: this.carnet.places(),
      species: this.carnet.species(),
      beaten: this.beaten(),
    };
    return islandState(
      [...CARNET_REGIONS.map((region) => region.id), "ecole" as const].map(
        (id) => zoneState(id, save)
      )
    ).percent;
  });

  constructor() {
    this.keepFormerBosses();
    // Un boss battu avant que sa capacité n'existe la donne aussi (Wukong : le super
    // saut), puis le vol, quand plus rien ne manque. Une fois l'île là : pas dans la page
    // d'accueil
    effect(() => {
      const beaten = this.beaten();
      const owned = new Set(this.abilities.owned());
      const due = BOSSES.flatMap(({ id, ability }) =>
        ability && beaten.includes(id) && !owned.has(ability) ? [ability] : []
      );
      if (
        flightEarned(
          owned,
          BOSSES.map(({ id }) => id),
          beaten
        ) &&
        !owned.has("vol")
      ) {
        due.push("vol");
      }
      untracked(() => due.forEach((id) => this.winAbility(id)));
    });
    // A boss's challenge won in bronze, the boss still asleep: how many are left
    let before: Record<string, number> | null = null;
    effect(() => {
      const progress = this.progress();
      const done = Object.fromEntries(
        Object.entries(progress).map(([id, count]) => [id, count.done])
      );
      const last = before;
      before = done;
      if (last) {
        untracked(() => this.remind(progress, last));
      }
    });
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
    const boss = islandBoss(id);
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
    const pilot = pilotOf(boss.id);
    if (boss.ability) {
      this.winAbility(boss.ability);
    }
    return {
      first,
      coins: first ? boss.coins : 0,
      accessory: boss.accessory?.name ?? null,
      success: boss.success,
      ...(pilot ? { pilot } : {}),
      ...(boss.ability ? { ability: this.abilityText(boss.ability).name } : {}),
      record,
    };
  }

  private abilityText(id: AbilityId): { name: string; text: string } {
    const ability = ABILITIES.find((one) => one.id === id);
    const english = this.i18n.language() === "en";
    return {
      name: (english ? ability?.nameEn : ability?.name) ?? "",
      text: (english ? ability?.textEn : ability?.text) ?? "",
    };
  }

  /** The ability kept for good, its hint told once */
  private winAbility(id: AbilityId) {
    if (this.abilities.set.owned.has(id)) {
      return;
    }
    this.abilities.grant(id);
    const { name, text } = this.abilityText(id);
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.boss.ability.notice"),
      name,
      line: text,
      waiting: name,
      time: BOSS_NOTICE_TIME,
    });
  }

  /** Bosses just opened: their notice (« Un boss vous attend… »), kept as told */
  private announce(ids: BossId[]) {
    for (const id of ids) {
      const boss = islandBoss(id);
      if (!boss || this.save().beaten.includes(id)) {
        continue;
      }
      const count = this.progress()[id];
      const t = this.i18n.t.bind(this.i18n);
      const zone = boss.notice?.zone ?? boss.place;
      this.notices.push({
        kind: "boss",
        eyebrow:
          count.total > 0 && count.done === count.total
            ? t("hud.boss.notice.eyebrowDone", { zone, ...count })
            : t("hud.boss.notice.eyebrow", { zone }),
        name:
          fightTexts(boss, this.i18n.language()).noticeTitle ??
          t("hud.boss.notice.waits"),
        line: t("hud.boss.notice.line", { name: boss.name }),
        waiting: t("hud.boss.notice.waiting", { name: boss.name }),
        time: BOSS_NOTICE_TIME,
      });
    }
    const save = this.save();
    this.save.set({
      ...save,
      announced: [...(save.announced ?? []), ...ids],
    });
  }

  /**
   * The first start under the challenges' rule: the bosses open by the former one
   * (their zone found at 80 %), announced or beaten stay open (`kept`), once. And the
   * first start since a boss changed zones (FORMER_BOSS_ZONES: Wukong, from the sakura
   * hills to the bamboo grove; rule 3): woken by its former zone's challenges,
   * announced or beaten, it stays open, once
   */
  private keepFormerBosses() {
    const save = this.save();
    const rule = save.rule ?? 0;
    if (rule >= BOSS_RULE) {
      return;
    }
    const announced = save.announced ?? [];
    let kept: BossId[] = save.kept ?? [];
    if (rule < 2) {
      const carnet = {
        places: this.carnet.places(),
        species: this.carnet.species(),
      };
      kept = BOSSES.filter(
        (boss) =>
          legacyBossUnlocked(legacyZoneProgress(boss.zone, carnet)) ||
          announced.includes(boss.id) ||
          save.beaten.includes(boss.id)
      ).map((boss) => boss.id);
    }
    const medals = this.challenges.medals();
    const moved = BOSSES.filter((boss) => {
      const former = FORMER_BOSS_ZONES[boss.id];
      return (
        former !== undefined &&
        (bossUnlocked(former, medals) ||
          announced.includes(boss.id) ||
          save.beaten.includes(boss.id))
      );
    }).map((boss) => boss.id);
    kept = [...kept, ...moved.filter((id) => !kept.includes(id))];
    this.save.set({ ...save, kept, rule: BOSS_RULE });
  }

  /**
   * A boss's challenge just won in bronze, the boss still asleep: its notice (« Boss
   * endormi · défis 2/3 », « Réussis les 3 défis en bronze », « Désert d'Ocre · pour
   * réveiller le boss »)
   */
  private remind(
    progress: Record<BossId, { done: number; total: number }>,
    before: Record<string, number>
  ) {
    const open = this.unlocked();
    for (const boss of BOSSES) {
      const { done, total } = progress[boss.id];
      if (
        done <= (before[boss.id] ?? 0) ||
        done >= total ||
        open.includes(boss.id)
      ) {
        continue;
      }
      const t = this.i18n.t.bind(this.i18n);
      this.notices.push({
        kind: "hint",
        eyebrow: t("hud.boss.asleep.eyebrow", { done, total }),
        name: t("hud.boss.asleep.name", { total }),
        line: t("hud.boss.asleep.line", {
          zone: boss.notice?.zone ?? boss.place,
        }),
        waiting: t("hud.boss.asleep.waiting", { done, total }),
      });
    }
  }

  // ---- The save (Options › Données) ----

  snapshot(): BossSave {
    return structuredClone(this.save());
  }

  import(saved: unknown) {
    this.save.set(BossService.clean(saved));
    // (a file of a former rule: its bosses kept open as at a start)
    this.keepFormerBosses();
  }

  /** All erased: no boss beaten, none kept open (the rule of now) */
  reset() {
    this.save.set({
      beaten: [],
      best: {},
      announced: [],
      kept: [],
      rule: BOSS_RULE,
    });
  }

  private static load(): BossSave {
    try {
      return BossService.clean(
        JSON.parse(localStorage.getItem(BOSSES_STORAGE_KEY) ?? "null")
      );
    } catch {
      return { beaten: [], best: {}, announced: [] };
    }
  }

  /** A save read (the browser's, a file's): its known bosses only */
  private static clean(raw: unknown): BossSave {
    try {
      const saved = (
        raw && typeof raw === "object" ? raw : null
      ) as Partial<BossSave> | null;
      return {
        beaten: (saved?.beaten ?? []).filter((id): id is BossId =>
          BOSSES.some((boss) => boss.id === id)
        ),
        best: saved?.best && typeof saved.best === "object" ? saved.best : {},
        announced: (saved?.announced ?? []).filter((id): id is BossId =>
          BOSSES.some((boss) => boss.id === id)
        ),
        kept: (saved?.kept ?? []).filter((id): id is BossId =>
          BOSSES.some((boss) => boss.id === id)
        ),
        rule: saved?.rule,
      };
    } catch {
      return { beaten: [], best: {}, announced: [] };
    }
  }
}
