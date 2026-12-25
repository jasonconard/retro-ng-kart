import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from "@angular/core";
import { DIFFICULTIES } from "../../../menu/catalog";
import { MenuStateService } from "../../../menu/menu-state.service";
import { settingsLine } from "../hub-race-call/hub-race-call.component";
import { LAPS as PLOT_LAPS } from "../../../engine/hub/archipel/archipel-save";
import { isPlot } from "../../../engine/hub/archipel/plot";
import { INVITE_WINDOW } from "../../../engine/multi/multi-race";
import { MultiService } from "../../../engine/multi/multi.service";
import { RaceSettings } from "../../../engine/multi/multi-protocol";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";

/** The countdown's refresh (ms) */
const EVERY = 250;
/** The laps offered */
const LAPS = [1, 3, 5];

/**
 * The host's lobby (MP06), over the frozen island while its friends answer the
 * invitation: the race's settings for everybody (cylinder class, laps, objects, the
 * AIs to fill the grid or none), the starting grid (the players, their answers, the
 * AIs the host's console runs), the start's countdown (at once when everybody
 * answered). « Partir maintenant » (Enter), « Annuler la course » (Escape).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-race-lobby",
  templateUrl: "./hub-race-lobby.component.html",
  styleUrl: "./hub-race-lobby.component.scss",
  imports: [TranslatePipe],
})
export class HubRaceLobbyComponent {
  readonly multi = inject(MultiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(MenuStateService);
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly now = signal(performance.now());
  readonly classes = DIFFICULTIES;
  /** (sur une île construite : ceux que son créateur peut choisir) */
  readonly laps = computed<readonly number[]>(() =>
    isPlot(this.multi.lobby()?.course ?? "") ? PLOT_LAPS : LAPS
  );

  readonly lobby = this.multi.lobby;
  /** An arena's game (its settings chosen in the arena's menu): their line */
  readonly arena = computed(() => {
    const settings = this.lobby()?.settings;
    return settings?.arena ? settingsLine(settings, this.i18n) : null;
  });
  readonly left = computed(() => {
    const lobby = this.lobby();
    return lobby
      ? Math.max(0, Math.ceil((lobby.deadline - this.now()) / 1000))
      : 0;
  });
  readonly share = computed(() => {
    const lobby = this.lobby();
    return lobby
      ? Math.min(1, Math.max(0, (lobby.deadline - this.now()) / INVITE_WINDOW))
      : 0;
  });
  /** The players who may come (not those staying on the island) */
  readonly coming = computed(
    () => this.lobby()?.rows.filter((row) => row.status !== "no").length ?? 1
  );
  /** The AIs filling the grid (at most: those who answer late stay on the island) */
  readonly ais = computed(() => {
    const lobby = this.lobby();
    return lobby?.settings.ai ? Math.max(0, lobby.places - this.coming()) : 0;
  });

  constructor() {
    const timer = window.setInterval(
      () => this.now.set(performance.now()),
      EVERY
    );
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    afterNextRender(() =>
      this.element.nativeElement.querySelector<HTMLElement>(".go")?.focus()
    );
  }

  /** A setting changed: for everybody (the invitation sent again) */
  set<K extends keyof RaceSettings>(key: K, value: RaceSettings[K]) {
    const lobby = this.lobby();
    if (lobby && lobby.settings[key] !== value) {
      this.multi.setLobbySettings({ ...lobby.settings, [key]: value });
    }
    // (the class chosen kept for the next race, as alone)
    const kept = key === "cc" && this.classes.find((c) => c.value === value);
    if (kept) {
      this.state.difficultyId.set(kept.id);
    }
  }

  /** What a player's line says under its name */
  sub(status: string): string {
    const key = (
      {
        host: "online.lobby.subHost",
        yes: "online.lobby.subYes",
        no: "online.lobby.subNo",
        wait: "online.lobby.subWait",
      } as const
    )[status as "host" | "yes" | "no" | "wait"];
    return key ? this.i18n.t(key) : "";
  }

  onKey(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      this.multi.cancelLobby();
    } else if (
      event.key === "Enter" &&
      !(event.target instanceof HTMLButtonElement)
    ) {
      event.preventDefault();
      this.multi.startNow();
    }
  }
}
