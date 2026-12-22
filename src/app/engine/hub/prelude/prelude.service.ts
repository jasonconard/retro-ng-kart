import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { I18nService } from "../../../shared/i18n/i18n.service";
import type { BossReward } from "../boss/boss.service";
import { bossInfo } from "../boss/boss-catalog";
import { medalOf } from "../challenges/challenge-catalog";
import { ChallengeService } from "../challenges/challenge.service";
import { addHubDebug } from "../hub-debug-views";
import { HubService } from "../hub.service";
import { NoticeService } from "../notices/notice.service";
import { WeaponSchoolService } from "../school/weapon-school.service";
import {
  EXIT_REACH,
  LESSON_CHALLENGES,
  MISSILE_PERMIT,
  PRELUDE_GUARDIAN,
  PRELUDE_LESSONS,
  PRELUDE_PLACES,
  PRELUDE_RANGE,
  PRELUDE_STORAGE_KEY,
  PreludeFightId,
  PreludeLesson,
  PreludeSave,
  PreludeStep,
  decodePrelude,
  finishedPrelude,
  freshPrelude,
  insidePrelude,
  lessonOf,
  mentorLines,
  migratePrelude,
  preludeFights,
  preludeGateOpen,
  preludeStep,
} from "./prelude-catalog";

/**
 * Le prélude d'une partie (prelude-catalog.ts) : sa sauvegarde (la migration des
 * parties d'avant lui : finies, rejouables), où en est le joueur, ce que le hub en
 * fait (le départ dans la cuvette, la cuvette fermée aux téléportations, la porte du
 * tunnel, les répliques du mentor, le court plan du belvédère à la sortie), les leçons gagnées (les
 * défis du prélude : ChallengeService), les combats du stand et du Gardien gagnés
 * (la page du hub : `defeated`).
 *
 * La console : `hubDebug.prelude("drive" | "jump" | "items" | "guardian" | "tunnel"
 * | "panorama" | "done" | "new")` met le prélude à cette étape (et le kart à sa
 * place) ; `hubDebug.prelude()` dit où il en est.
 */
@Injectable({ providedIn: "root" })
export class PreludeService {
  private readonly hub = inject(HubService);
  private readonly challenges = inject(ChallengeService);
  private readonly notices = inject(NoticeService);
  private readonly i18n = inject(I18nService);
  private readonly school = inject(WeaponSchoolService);
  private readonly save = signal<PreludeSave>(PreludeService.load());

  /** Où en est le joueur */
  readonly step = computed<PreludeStep>(() => preludeStep(this.save()));
  /** Le prélude pas fini : la cuvette fermée, le départ dans la cuvette */
  readonly active = computed(() => !this.save().done);
  readonly gateOpen = computed(() => preludeGateOpen(this.save()));
  /** Les combats du prélude ouverts (leur arène marquée) */
  readonly fights = computed<PreludeFightId[]>(() =>
    preludeFights(this.save())
  );
  readonly permits = computed(() => this.save().permits);
  readonly legacy = computed(() => this.save().legacy === true);
  /** Le plan du belvédère en cours (la page cache ses panneaux) */
  readonly panorama = signal(false);

  constructor() {
    effect(() => {
      const save = this.save();
      try {
        localStorage.setItem(PRELUDE_STORAGE_KEY, JSON.stringify(save));
      } catch {
        // (pas de stockage : gardé le temps de la page)
      }
    });
    // Le hub : la cuvette fermée ou non, la porte, le départ, le mentor
    effect(() => {
      const active = this.active();
      const gateOpen = this.gateOpen();
      untracked(() =>
        this.hub.setPrelude({
          confined: active,
          gateOpen,
          spawn: active ? PRELUDE_PLACES.spawn : null,
          lines: (id) => (id === "mentor" ? this.mentorLines() : null),
          exitReached: () => this.exitReached(),
          exit: PRELUDE_PLACES.belvedere,
          exitReach: EXIT_REACH,
          watchExit: active && gateOpen && !this.save().panorama,
        })
      );
    });
    // Le permis missile débutant du prélude : celui de l'école des armes (le seul qui
    // compte pour les armes : ChallengeService.permits). Gagné au stand de tir du
    // prélude, ou compté gagné pour une partie d'avant le prélude (finishedPrelude :
    // `legacy`, ses permis compris) — elle le reçoit donc aussi, comme le prélude le
    // dit. Jamais repris (WeaponSchoolService.grant ne baisse pas un permis).
    effect(() => {
      if (
        this.permits().includes(MISSILE_PERMIT) &&
        (untracked(() => this.school.grants()).missile ?? 0) < 1
      ) {
        untracked(() => this.school.grant("missile", 1));
      }
    });
    // Les leçons 1 et 2 : leurs départs cherchés comme ceux des défis
    effect(() => {
      // (toujours là : rejouables une fois le prélude fini)
      this.challenges.extras.set(LESSON_CHALLENGES);
    });
    // Les trois défis du prélude repérés de loin : une colonne de lumière au-dessus
    // de leur départ, colorée par la médaille (le stand de tir : fait ou non, dès
    // qu'il est ouvert) ; hub-challenge-starts.ts
    effect(() => {
      const best = this.challenges.best();
      const save = this.save();
      const fights = this.fights();
      const marks = LESSON_CHALLENGES.flatMap((lesson) =>
        lesson.start
          ? [
              {
                x: lesson.start.x,
                y: lesson.start.y,
                medal: medalOf(lesson, best[lesson.id] ?? null),
                beacon: true,
              },
            ]
          : []
      );
      if (save.lessons.items || fights.includes(PRELUDE_RANGE)) {
        const range = PRELUDE_PLACES.range;
        marks.push({
          x: range.x,
          y: range.y,
          medal: save.lessons.items ? 3 : 0,
          beacon: true,
        });
      }
      untracked(() => this.hub.setChallengeStarts("prelude", marks));
    });
    // Une leçon gagnée (une médaille, bronze au moins)
    effect(() => {
      const result = this.challenges.result();
      if (!result || result.medal < 1) {
        return;
      }
      const lesson = lessonOf(result.challenge.id);
      if (lesson) {
        untracked(() => this.lessonWon(lesson));
      }
    });
    addHubDebug("prelude", (step?: string) => this.debug(step));
  }

  /** Les répliques du mentor à cette étape (la langue choisie) */
  mentorLines(): string[] {
    return mentorLines(this.step()).map((key) => this.i18n.t(key));
  }

  /** Une leçon gagnée : la suivante (le mentor le dit) */
  lessonWon(lesson: PreludeLesson) {
    const save = this.save();
    if (save.lessons[lesson]) {
      return;
    }
    this.save.set({ ...save, lessons: { ...save.lessons, [lesson]: true } });
  }

  /**
   * Un combat du prélude gagné (la page du hub, à l'issue) : le stand de tir, le
   * permis missile débutant ; le Gardien, la porte du tunnel ouverte. Ce que la carte
   * de victoire dit (BossReward : la première fois, les pièces, le succès)
   */
  defeated(id: string): BossReward | null {
    const info = bossInfo(id);
    if (!info || info.zone !== "prelude") {
      return null;
    }
    const save = this.save();
    let first = false;
    if (id === PRELUDE_RANGE) {
      first = !save.lessons.items;
      this.save.set({
        ...save,
        lessons: { ...save.lessons, items: true },
        permits: save.permits.includes(MISSILE_PERMIT)
          ? save.permits
          : [...save.permits, MISSILE_PERMIT],
      });
    } else if (id === PRELUDE_GUARDIAN) {
      first = !save.guardian;
      this.save.set({ ...save, guardian: true });
      if (first) {
        this.notices.push({
          kind: "boss",
          eyebrow: "Prélude",
          name: this.i18n.t("prelude.gateOpen"),
          line: this.i18n.t("prelude.tunnel.1"),
          waiting: this.i18n.t("prelude.gateOpen"),
        });
      }
    }
    if (first && info.coins > 0) {
      this.challenges.award(info.success, info.coins);
    }
    return {
      first,
      coins: first ? info.coins : 0,
      accessory: null,
      success: info.success,
      record: false,
    };
  }

  /** La sortie du tunnel atteinte : le plan du belvédère, puis le prélude fini */
  private async exitReached() {
    if (this.save().panorama || this.panorama()) {
      return;
    }
    this.panorama.set(true);
    try {
      await this.hub.playPanorama(PRELUDE_PLACES.belvedere);
    } finally {
      this.panorama.set(false);
    }
    this.finish();
  }

  /** Le prélude fini : la grande île ouverte, la carte dévoilée */
  finish() {
    const save = this.save();
    if (save.done && save.panorama) {
      return;
    }
    this.save.set({
      ...save,
      done: true,
      panorama: true,
      guardian: true,
      lessons: { drive: true, jump: true, items: true },
    });
    this.notices.push({
      kind: "boss",
      eyebrow: this.i18n.t("prelude.belvedere"),
      name: this.i18n.t("prelude.adventure"),
      line: this.i18n.t("prelude.adventureSub"),
      waiting: this.i18n.t("prelude.adventure"),
      time: 6000,
    });
  }

  // ---- La sauvegarde (Options › Données) ----

  snapshot(): PreludeSave {
    return structuredClone(this.save());
  }

  /**
   * Le prélude d'un fichier de sauvegarde ; un fichier sans lui (d'avant le prélude)
   * vient d'un joueur qui a déjà joué : fini, rejouable (comme migratePrelude). Pas
   * fini : le kart ramené dans la cuvette (s'il roule sur l'île)
   */
  import(raw: unknown) {
    this.save.set(decodePrelude(raw) ?? finishedPrelude(true));
    this.toBasin();
  }

  /** Toute la progression effacée : une partie neuve, le kart dans la cuvette */
  reset() {
    this.save.set(freshPrelude());
    this.toBasin();
  }

  /** Le prélude pas fini et le kart hors de la cuvette : ramené à son départ */
  private toBasin() {
    const kart = this.hub.kart();
    if (this.active() && kart && !insidePrelude(kart.x, kart.y)) {
      const spawn = PRELUDE_PLACES.spawn;
      void this.hub.teleport(spawn.x, spawn.y, spawn.direction, true);
    }
  }

  /** La console : le prélude à cette étape, le kart à sa place */
  private async debug(step?: string): Promise<string> {
    const places = PRELUDE_PLACES;
    if (!step) {
      return `prélude : ${this.step()}${this.legacy() ? " (partie d'avant)" : ""} · étapes : new, drive, jump, items, guardian, tunnel, panorama, done`;
    }
    const lessons = (done: number) =>
      Object.fromEntries(
        PRELUDE_LESSONS.map((lesson, k) => [lesson, k < done])
      ) as Record<PreludeLesson, boolean>;
    const at = (x: number, y: number, rotation?: number): Promise<unknown> =>
      this.hub.teleport(x, y, rotation, true);
    switch (step) {
      case "new":
      case "drive":
        this.save.set(freshPrelude());
        await at(places.spawn.x, places.spawn.y, places.spawn.direction);
        break;
      case "jump":
        this.save.set({ ...freshPrelude(), lessons: lessons(1) });
        await at(places.mentor.x + 40, places.mentor.y + 40);
        break;
      case "items":
        this.save.set({ ...freshPrelude(), lessons: lessons(2) });
        await at(places.range.x - places.range.radius - 80, places.range.y, 90);
        break;
      case "guardian":
        this.save.set({
          ...freshPrelude(),
          lessons: lessons(3),
          permits: [MISSILE_PERMIT],
        });
        await at(
          places.guardian.x,
          places.guardian.y + places.guardian.radius + 80,
          180
        );
        break;
      case "tunnel":
        this.save.set({
          ...freshPrelude(),
          lessons: lessons(3),
          guardian: true,
          permits: [MISSILE_PERMIT],
        });
        await at(places.gate.x, places.gate.y + 120, 180);
        break;
      case "panorama":
        this.save.set({
          ...freshPrelude(),
          lessons: lessons(3),
          guardian: true,
          permits: [MISSILE_PERMIT],
        });
        await at(
          places.belvedere.x,
          places.belvedere.y + 20,
          places.exit.direction
        );
        break;
      case "done":
        this.save.set(finishedPrelude());
        break;
      default:
        return `étape inconnue : ${step}`;
    }
    return `prélude : ${this.step()}`;
  }

  private static load(): PreludeSave {
    try {
      const [save, fresh] = migratePrelude((key) => localStorage.getItem(key));
      if (fresh) {
        localStorage.setItem(PRELUDE_STORAGE_KEY, JSON.stringify(save));
      }
      return save;
    } catch {
      return freshPrelude();
    }
  }
}
