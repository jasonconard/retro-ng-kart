import { Injectable, computed, inject, signal } from "@angular/core";
import { CUPS, VEHICLES } from "../../../menu/catalog";
import { addHubDebug } from "../hub-debug-views";
import { CupProgressService } from "../../../menu/cup-progress.service";
import { paintOfCup } from "../../../menu/paints";
import { StyleRewardsService } from "../../../menu/style-rewards.service";
import { VehicleStoreService } from "../../../menu/vehicle-store.service";
import type { Standing } from "../../models/raceResult";
import {
  ME,
  CupRow,
  CupRun,
  cleanCup,
  cupCoins,
  cupOver,
  cupRivals,
  cupRows,
  newCup,
  scoreRace,
} from "./cup-run";
import {
  CUSTOM_CUP,
  CupDraft,
  MIN_RACES,
  cleanCustom,
  customCoins,
} from "./custom-cup";
import { CustomCupService } from "./custom-cup.service";

const STORAGE_KEY = "retro-ng-kart.cup-run.v1";
/** La cylindrée des résultats d'essai (hubDebug.coupes) */
const DEBUG_CC = "essai";
/** Un trophée jusqu'à cette place */
const PODIUM = 3;

/** Ce que montre le classement, entre deux courses ou à la fin */
export interface CupBoard {
  rows: CupRow[];
  done: number;
  total: number;
  /** Finie : la place du joueur, ses pièces, sa meilleure place battue */
  final: CupFinal | null;
}

export interface CupFinal {
  place: number;
  coins: number;
  record: boolean;
  /** Un trophée de plus au musée, ou d'un plus beau métal */
  trophy: boolean;
  /** La peinture gagnée à l'instant (menu/paints.ts) */
  paint: string | null;
  /** Une coupe composée : ni trophée ni peinture */
  custom?: boolean;
}

/**
 * La coupe en cours (cup-run.ts) : commencée chez son commissaire, comptée à chaque
 * arrivée, gardée dans le navigateur. Quittée, elle attend à sa prochaine course.
 */
@Injectable({ providedIn: "root" })
export class CupService {
  private readonly progress = inject(CupProgressService);
  private readonly style = inject(StyleRewardsService);
  private readonly vehicles = inject(VehicleStoreService);
  private readonly customs = inject(CustomCupService);
  private readonly saved = signal<CupRun | null>(CupService.load());

  /** La coupe commencée et pas finie */
  readonly run = this.saved.asReadonly();
  /** La course courue maintenant est l'une des siennes */
  readonly racing = signal(false);
  /** Son classement, après une arrivée (null : pas encore) */
  readonly board = signal<CupBoard | null>(null);
  /** Le circuit de la prochaine course */
  readonly next = computed(() => {
    const run = this.run();
    return run ? (run.races[run.done] ?? null) : null;
  });

  constructor() {
    this.grant();
    addHubDebug("coupes", (place?: number | string) => this.debug(place));
  }

  /**
   * `hubDebug.coupes()` : l'or partout ; `coupes(2)`, `coupes(3)` : l'argent, le bronze ;
   * `coupes("rien")` : comme avant. Rangé à part : les vrais résultats ne bougent pas
   */
  debug(place: number | string = 1): string {
    const wanted = Number(place);
    if (place !== "rien" && ![1, 2, 3].includes(wanted)) {
      return "coupes() : l'or partout ; coupes(2) l'argent, coupes(3) le bronze, coupes(\"rien\") : comme avant";
    }
    this.progress.forget(DEBUG_CC);
    if (place !== "rien") {
      for (const { id } of CUPS) {
        const result = { place: wanted, points: 0, driverId: "", at: 0 };
        this.progress.record(id, DEBUG_CC, result);
      }
    }
    // (les peintures suivent : retirées si leur coupe n'est pas vraiment gagnée)
    const lost = new Set(
      CUPS.filter(({ id }) => this.progress.bestPlace(id) !== 1).map(
        ({ id }) => paintOfCup(id)?.id
      )
    );
    this.style.import(this.style.won().filter((id) => !lost.has(id)));
    // (la fusée aussi : vehicle-shop.service.ts la redonne si l'or est partout)
    if (lost.size > 0) {
      const prizes = VEHICLES.filter(({ feat }) => feat?.cups);
      this.vehicles.import(
        this.vehicles
          .snapshot()
          .filter((id) => !prizes.some((prize) => prize.id === id))
      );
    }
    this.grant();
    return CUPS.map(
      ({ id, name }) => `${name} : ${this.progress.bestPlace(id) || "—"}`
    ).join(", ");
  }

  /** Les peintures des coupes gagnées, celles d'avant comprises ; la nouvelle de `cup` */
  grant(cup?: string): string | null {
    let fresh: string | null = null;
    for (const { id } of CUPS) {
      const paint = paintOfCup(id);
      if (
        paint &&
        this.progress.bestPlace(id) === 1 &&
        this.style.award(paint.id) &&
        id === cup
      ) {
        fresh = paint.id;
      }
    }
    return fresh;
  }

  /** Une coupe neuve ; celle en cours est oubliée */
  start(cup: string, cc: string): boolean {
    const races = CUPS.find((one) => one.id === cup)?.races.filter(
      (race) => typeof race === "string"
    );
    if (!races?.length) {
      return false;
    }
    this.keep(newCup(cup, cc, races));
    return true;
  }

  /** La coupe composée ; celle en cours est oubliée */
  startCustom({ id, name, races, settings }: CupDraft): boolean {
    if (races.length < MIN_RACES) {
      return false;
    }
    const custom = { id, name, races, settings };
    this.keep({ ...newCup(CUSTOM_CUP, settings.cc, races), custom });
    this.customs.started(custom);
    return true;
  }

  /** Les adversaires de la coupe (null : pas encore tirés) */
  rivals(): string[] | null {
    const run = this.run();
    return run && cupRivals(run);
  }

  /** L'arrivée d'une de ses courses : les points comptés une fois. Finie : ses pièces */
  score(standings: readonly Standing[], now = Date.now()): number {
    const before = this.run();
    if (!before || !this.racing() || this.board()) {
      return 0;
    }
    const run = scoreRace(before, standings);
    const rows = cupRows(run);
    const mine = rows.find((row) => row.id === ME);
    const board = { rows, done: run.done, total: run.races.length };
    if (!cupOver(run) || !mine) {
      this.keep(run);
      this.board.set({ ...board, final: null });
      return 0;
    }
    const { custom } = run;
    if (custom) {
      const place = mine.position;
      const coins = customCoins(place, run.races.length, custom.settings);
      const record = this.customs.finished(custom, place);
      const final = { place, coins, record, trophy: false, paint: null };
      this.board.set({ ...board, final: { ...final, custom: true } });
      this.keep(null);
      return coins;
    }
    const coins = cupCoins(mine.position);
    const best = this.progress.bestPlace(run.cup) || PODIUM + 1;
    const record = this.progress.record(run.cup, run.cc, {
      place: mine.position,
      points: mine.points,
      driverId: mine.driverId,
      at: now,
    });
    this.board.set({
      ...board,
      final: {
        place: mine.position,
        coins,
        record,
        trophy: mine.position < Math.min(best, PODIUM + 1),
        paint: this.grant(run.cup),
      },
    });
    this.keep(null);
    return coins;
  }

  /** Plus en course : la coupe attend, s'il en reste */
  leave() {
    this.racing.set(false);
    this.board.set(null);
  }

  // ---- La sauvegarde (Options › Données) ----

  snapshot(): CupRun | null {
    return this.run();
  }

  import(data: unknown) {
    this.leave();
    this.keep(CupService.clean(data));
  }

  reset() {
    this.import(null);
  }

  private keep(run: CupRun | null) {
    this.saved.set(run);
    try {
      if (run) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(run));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // (navigation privée : gardée le temps de la page)
    }
  }

  /** (une coupe composée, ses courses changées par une version d'après : abandonnée) */
  private static clean(data: unknown): CupRun | null {
    const run = cleanCup(data);
    if (run?.cup !== CUSTOM_CUP) {
      return run;
    }
    const custom = cleanCustom(run.custom);
    return custom && custom.races.join() === run.races.join()
      ? { ...run, cc: custom.settings.cc, custom }
      : null;
  }

  private static load(): CupRun | null {
    try {
      return CupService.clean(
        JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null")
      );
    } catch {
      return null;
    }
  }
}
