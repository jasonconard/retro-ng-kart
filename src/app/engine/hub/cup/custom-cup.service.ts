import { Injectable, computed, inject, signal } from "@angular/core";
import { I18nService } from "../../../shared/i18n/i18n.service";
import {
  CUP_SETTINGS,
  CUP_SLOTS,
  CupDraft,
  CupSettings,
  CustomCup,
  MAX_RACES,
  MIN_RACES,
  cleanCustom,
  cleanName,
  cupKey,
  drawName,
  drawRaces,
  isCupTrack,
  moveRace,
} from "./custom-cup";

const STORAGE_KEY = "retro-ng-kart.custom-cups.v1";

/** La dernière coupe courue : ce qu'affiche le tableau de l'organisateur */
export interface CupNews {
  name: string;
  races: string[];
  /** Sa place à l'arrivée (0 : pas encore finie) */
  place: number;
}

interface Saved {
  slots: (CustomCup | null)[];
  at: number;
  last: CupNews | null;
}

const put = <T>(list: readonly T[], at: number, one: T): T[] =>
  list.map((old, k) => (k === at ? one : old));

const sameDraft = (a: CupDraft, b: CupDraft) =>
  a.name === b.name && cupKey(a) === cupKey(b);

/**
 * Les coupes composées : cinq places gardées dans le navigateur. Ce que l'on change est
 * un brouillon, un par place, jusqu'à « Enregistrer » (courir la coupe l'enregistre).
 */
@Injectable({ providedIn: "root" })
export class CustomCupService {
  private readonly i18n = inject(I18nService);
  private readonly saved = signal<Saved>(CustomCupService.load());
  private readonly drafts = signal<readonly (CupDraft | null)[]>(
    CustomCupService.none()
  );

  /** La place que l'on compose */
  readonly at = computed(() => this.saved().at);
  readonly last = computed(() => this.saved().last);

  /** Ce que montrent les cinq places, brouillons compris (null : libre) */
  readonly slots = computed<(CustomCup | null)[]>(() =>
    this.saved().slots.map((cup, k) => {
      const draft = this.drafts()[k];
      if (!draft) {
        return cup;
      }
      const same = !!cup && cupKey(cup) === cupKey(draft);
      return { ...draft, best: same ? cup.best : 0 };
    })
  );
  readonly count = computed(
    () => this.saved().slots.filter((cup) => cup !== null).length
  );
  /** Celle que l'on compose (open() d'abord) */
  readonly cup = computed(() => this.slots()[this.at()]);
  /** Changée depuis « Enregistrer » */
  readonly dirty = computed(() => {
    const { slots, at } = this.saved();
    const draft = this.drafts()[at];
    const cup = slots[at];
    return !!draft && draft.races.length > 0 && !(cup && sameDraft(cup, draft));
  });
  readonly full = computed(() => (this.cup()?.races.length ?? 0) >= MAX_RACES);
  readonly ready = computed(() => (this.cup()?.races.length ?? 0) >= MIN_RACES);

  /** L'écran s'ouvre : la dernière place vue, une coupe neuve si elle est libre */
  open(at = this.at()) {
    if (!(at in this.saved().slots)) {
      return;
    }
    if (at !== this.at()) {
      this.keep({ at });
    }
    if (!this.cup()) {
      this.draft({
        id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
        name: this.newName(),
        races: [],
        settings: { ...CUP_SETTINGS },
      });
    }
  }

  add(id: string): boolean {
    if (this.full() || !isCupTrack(id)) {
      return false;
    }
    return this.edit(({ races }) => ({ races: [...races, id] }));
  }

  remove(at: number) {
    this.edit(({ races }) => ({ races: races.filter((_, k) => k !== at) }));
  }

  move(from: number, to: number) {
    this.edit(({ races }) => ({ races: moveRace(races, from, to) }));
  }

  set(change: Partial<CupSettings>) {
    this.edit(({ settings }) => ({ settings: { ...settings, ...change } }));
  }

  /** (vide : le nom d'avant) */
  rename(name: string) {
    const clean = cleanName(name);
    if (clean) {
      this.edit(() => ({ name: clean }));
    }
  }

  /** « Au hasard » : autant de courses qu'avant (quatre au moins), un nom si elle est neuve */
  shuffle(fits?: (id: string) => boolean) {
    const fresh = !this.saved().slots[this.at()];
    this.edit(({ name, races }) => ({
      races: drawRaces(Math.max(4, races.length), Math.random, fits),
      name: fresh ? this.newName() : name,
    }));
  }

  /** La coupe composée gardée à sa place ; sa meilleure place reste si rien n'a changé */
  save(): CustomCup | null {
    const cup = this.cup();
    if (!cup || cup.races.length === 0) {
      return null;
    }
    this.keep({ slots: put(this.saved().slots, this.at(), cup) });
    this.drafts.update((drafts) => put(drafts, this.at(), null));
    return cup;
  }

  /** Une place vidée (et une coupe neuve, si c'est celle que l'on compose) */
  erase(at: number) {
    this.keep({ slots: put(this.saved().slots, at, null) });
    this.drafts.update((drafts) => put(drafts, at, null));
    if (at === this.at()) {
      this.open();
    }
  }

  /** Une coupe part : au tableau de l'organisateur */
  started({ name, races }: CupDraft) {
    this.keep({ last: { name, races: [...races], place: 0 } });
  }

  /** Une coupe finie ; vrai : sa meilleure place, avec ces circuits et ces réglages */
  finished(cup: CupDraft, place: number): boolean {
    const { slots } = this.saved();
    const at = slots.findIndex(
      (one) => one?.id === cup.id && cupKey(one) === cupKey(cup)
    );
    const before = slots[at]?.best ?? 0;
    const better = at >= 0 && (before === 0 || place < before);
    this.keep({
      last: { name: cup.name, races: [...cup.races], place },
      ...(better && { slots: put(slots, at, { ...slots[at]!, best: place }) }),
    });
    return better;
  }

  // ---- La sauvegarde (Options › Données) ----

  snapshot(): Saved {
    return this.saved();
  }

  import(data: unknown) {
    this.drafts.set(CustomCupService.none());
    this.keep(CustomCupService.clean(data));
  }

  reset() {
    this.import(null);
  }

  private newName(): string {
    const taken = new Set(this.slots().map((cup) => cup?.name));
    const language = this.i18n.language() === "en" ? "en" : "fr";
    let name = drawName(language);
    for (let k = 0; k < 20 && taken.has(name); k++) {
      name = drawName(language);
    }
    return name;
  }

  private edit(change: (cup: CupDraft) => Partial<CupDraft>): boolean {
    const cup = this.cup();
    if (!cup) {
      return false;
    }
    const { id, name, races, settings } = cup;
    this.draft({ id, name, races, settings, ...change(cup) });
    return true;
  }

  private draft(cup: CupDraft) {
    this.drafts.update((drafts) => put(drafts, this.at(), cup));
  }

  private keep(change: Partial<Saved>) {
    this.saved.update((saved) => ({ ...saved, ...change }));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.saved()));
    } catch {
      // (navigation privée : gardées le temps de la page)
    }
  }

  private static none(): null[] {
    return Array.from({ length: CUP_SLOTS }, () => null);
  }

  private static clean(data: unknown): Saved {
    const saved = (data && typeof data === "object" ? data : {}) as Saved;
    const slots = Array.isArray(saved.slots) ? saved.slots : [];
    const last = saved.last as CupNews | null | undefined;
    const name = cleanName(last?.name);
    const races = Array.isArray(last?.races)
      ? last.races.filter(isCupTrack).slice(0, MAX_RACES)
      : [];
    return {
      slots: CustomCupService.none().map((_, k) => cleanCustom(slots[k])),
      at:
        Number.isInteger(saved.at) && saved.at >= 0 && saved.at < CUP_SLOTS
          ? saved.at
          : 0,
      last:
        name && races.length > 0
          ? {
              name,
              races,
              place: Number.isInteger(last?.place) ? last!.place : 0,
            }
          : null,
    };
  }

  private static load(): Saved {
    try {
      return CustomCupService.clean(
        JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null")
      );
    } catch {
      return CustomCupService.clean(null);
    }
  }
}
