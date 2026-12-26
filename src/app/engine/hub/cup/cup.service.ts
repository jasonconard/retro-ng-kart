import { Injectable, computed, inject, signal } from "@angular/core";
import { CUPS } from "../../../menu/catalog";
import { CupProgressService } from "../../../menu/cup-progress.service";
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

const STORAGE_KEY = "retro-ng-kart.cup-run.v1";

/** Ce que montre le classement, entre deux courses ou à la fin */
export interface CupBoard {
  rows: CupRow[];
  done: number;
  total: number;
  /** Finie : la place du joueur, ses pièces, sa meilleure place battue */
  final: { place: number; coins: number; record: boolean } | null;
}

/**
 * La coupe en cours (cup-run.ts) : commencée chez son commissaire, comptée à chaque
 * arrivée, gardée dans le navigateur. Quittée, elle attend à sa prochaine course.
 */
@Injectable({ providedIn: "root" })
export class CupService {
  private readonly progress = inject(CupProgressService);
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
    const coins = cupCoins(mine.position);
    const record = this.progress.record(run.cup, run.cc, {
      place: mine.position,
      points: mine.points,
      driverId: mine.driverId,
      at: now,
    });
    this.board.set({
      ...board,
      final: { place: mine.position, coins, record },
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
    this.keep(cleanCup(data));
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

  private static load(): CupRun | null {
    try {
      return cleanCup(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
    } catch {
      return null;
    }
  }
}
