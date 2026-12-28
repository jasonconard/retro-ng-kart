import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { StyleRewardsService } from "../../../menu/style-rewards.service";
import { VehicleStoreService } from "../../../menu/vehicle-store.service";
import { I18nService } from "../../../shared/i18n/i18n.service";
import type { HubBossHud } from "../boss/hub-boss";
import {
  type ChallengeOutcome,
  ChallengeService,
} from "../challenges/challenge.service";
import { addHubDebug } from "../hub-debug-views";
import { HubService } from "../hub.service";
import { RAIL_RINGS } from "../kermesse/coaster-track";
import { NoticeService } from "../notices/notice.service";
import {
  FAIR_CHALLENGES,
  FAIR_STORAGE_KEY,
  FULL,
  FULL_GIFT,
  type FairSave,
  HALF_GIFT,
  STAMP_COINS,
  decodeFair,
  fairFromPrelude,
  fairOf,
  freshFair,
  giftsDue,
  rustineLines,
  stamped,
} from "./fair-catalog";
import {
  MENTOR_ID,
  PRELUDE_STORAGE_KEY,
  type PreludeSave,
  decodePrelude,
} from "./prelude-catalog";

/**
 * Le carnet de fête de la kermesse (fair-catalog.ts) : ses tampons, leurs pièces, les
 * deux cadeaux. Un tampon vient d'un défi fini (ChallengeService.result, `learned`), ou
 * d'un combat, d'une course que la page du hub lui raconte (`fought`, `raced`).
 *
 * La console : `hubDebug.fete()` dit où il en est, `hubDebug.fete("fair-race")`
 * tamponne, `hubDebug.fete("vide")` le vide.
 */
@Injectable({ providedIn: "root" })
export class FairService {
  private readonly hub = inject(HubService);
  private readonly challenges = inject(ChallengeService);
  private readonly notices = inject(NoticeService);
  private readonly i18n = inject(I18nService);
  private readonly style = inject(StyleRewardsService);
  private readonly vehicles = inject(VehicleStoreService);
  private readonly save = signal<FairSave>(FairService.load());

  readonly stamps = computed(() => this.save().stamps);
  readonly gifts = computed(() => this.save().gifts);
  readonly met = computed(() => this.save().met);
  /** Le tampon que vient de donner cette attraction (l'écran de fin le dit) */
  readonly fresh = signal<{ id: string; n: number } | null>(null);

  constructor() {
    effect(() => {
      const save = this.save();
      try {
        localStorage.setItem(FAIR_STORAGE_KEY, JSON.stringify(save));
      } catch {
        // (pas de stockage : gardé le temps de la page)
      }
    });
    effect(() => {
      const result = this.challenges.result();
      untracked(() => {
        if (!result) {
          this.fresh.set(null);
        } else if (result.learned) {
          this.stamp(result.challenge.id);
        }
      });
    });
    // Un Grand Tour fini : ses anneaux, une pièce pour chacun de plus que le record
    effect(() => {
      const done = this.hub.coasterDone();
      if (done) {
        untracked(() => this.toured(done.rings));
      }
    });
    // Tante Rustine a fini son accueil : le carnet est à toi
    let greeting = false;
    effect(() => {
      const talk = this.hub.talk();
      const speaks = !!talk?.on && talk.npc.id === MENTOR_ID;
      untracked(() => {
        if (greeting && !speaks && !this.save().met) {
          this.save.update((save) => ({ ...save, met: true }));
          this.tell("fair.book.eyebrow", this.i18n.t("fair.book.given"));
        }
        greeting = speaks;
      });
    });
    addHubDebug("fete", (id?: string) => {
      if (id === "vide") {
        this.reset();
      } else if (id && !this.stamp(id)) {
        return `déjà tamponné ou inconnu : ${FAIR_CHALLENGES.map((one) => one.id).join(", ")}`;
      }
      return `${this.stamps().length}/${FULL} : ${this.stamps().join(", ")} · cadeaux : ${this.gifts().join(", ")}`;
    });
  }

  /** Ce que dit Tante Rustine (la langue choisie), d'une seule bulle */
  lines(): string[] {
    const lines = rustineLines(this.save()).map((key) => this.i18n.t(key));
    return this.met() ? lines : [lines.join(" ")];
  }

  /** Un stand d'objets ou le Gardien gagné ; null : pas une attraction */
  fought(
    boss: Pick<HubBossHud, "id" | "time" | "playerHp" | "hp" | "maxHp">
  ): ChallengeOutcome | null {
    const challenge = fairOf(boss.id);
    const unit = challenge?.fair?.unit;
    if (!challenge) {
      return null;
    }
    const value =
      unit === "hearts"
        ? boss.playerHp
        : unit === "items"
          ? boss.maxHp - boss.hp
          : Math.round(boss.time / 100) / 10;
    const outcome = this.challenges.record(challenge, value);
    this.stamp(challenge.id);
    return outcome;
  }

  /** La Course des Voisins finie à cette place */
  raced(course: string, place: number) {
    const challenge = fairOf(course);
    if (challenge) {
      this.challenges.record(challenge, place);
      this.stamp(challenge.id);
    }
  }

  private toured(rings: number) {
    const name = this.i18n.t("fair.tour.done", {
      n: rings,
      total: RAIL_RINGS.length,
    });
    const more = rings - this.save().rings;
    if (more > 0) {
      this.save.update((save) => ({ ...save, rings }));
      this.challenges.award(name, more, this.i18n.t("fair.tour.eyebrow"));
      return;
    }
    this.notices.push({
      kind: "success",
      eyebrow: this.i18n.t("fair.tour.eyebrow"),
      name,
      waiting: name,
    });
  }

  /** Un tampon : ses pièces, puis le cadeau s'il en ouvre un. Faux : il y était */
  private stamp(id: string): boolean {
    const next = stamped(this.save(), id);
    if (!next) {
      return false;
    }
    this.save.set(next);
    const n = next.stamps.length;
    this.fresh.set({ id, n });
    const { name, nameEn } = FAIR_CHALLENGES.find((one) => one.id === id)!;
    this.challenges.award(
      this.i18n.language() === "en" ? nameEn : name,
      STAMP_COINS,
      this.i18n.t("fair.stamp", { n, total: FULL })
    );
    for (const gift of giftsDue(next)) {
      this.give(gift);
    }
    return true;
  }

  private give(gift: string) {
    this.save.update((save) => ({ ...save, gifts: [...save.gifts, gift] }));
    if (gift === HALF_GIFT) {
      this.vehicles.grant(gift);
      this.tell("fair.gift.half", this.i18n.t("fair.gift.key"));
    } else if (gift === FULL_GIFT) {
      this.style.award(gift);
      this.tell("fair.gift.full", this.i18n.t("fair.gift.paint"));
      this.hub.fairFireworks();
    }
  }

  private tell(
    eyebrow: "fair.book.eyebrow" | "fair.gift.half" | "fair.gift.full",
    name: string
  ) {
    const label = this.i18n.t(eyebrow);
    this.notices.push({
      kind: "success",
      eyebrow: label,
      name,
      waiting: `${label} : ${name}`,
    });
  }

  // ---- La sauvegarde (Options › Données) ----

  snapshot(): FairSave {
    return structuredClone(this.save());
  }

  /** Le carnet d'un fichier ; un fichier d'avant lui : celui de son prélude */
  import(raw: unknown, prelude: PreludeSave) {
    this.save.set(decodeFair(raw) ?? fairFromPrelude(prelude));
  }

  reset() {
    this.save.set(freshFair());
    this.fresh.set(null);
  }

  private static load(): FairSave {
    try {
      const read = (key: string): unknown =>
        JSON.parse(localStorage.getItem(key) ?? "null");
      return (
        decodeFair(read(FAIR_STORAGE_KEY)) ??
        fairFromPrelude(decodePrelude(read(PRELUDE_STORAGE_KEY)))
      );
    } catch {
      return freshFair();
    }
  }
}
