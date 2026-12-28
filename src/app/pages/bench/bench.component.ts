import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { deviceInfo, detectProfile } from "../../engine/hub/hub-profile";
import {
  Advised,
  DeviceKind,
  adviseProfile,
} from "../../engine/render/bench-advice";
import { BenchResult, benchDevice } from "../../engine/render/device-bench";
import { MenuStateService } from "../../menu/menu-state.service";
import { IconComponent } from "../../menu/ui/icon.component";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { I18nService, TranslatePipe } from "../../shared/i18n/i18n.service";
import {
  RENDER_PRESETS,
  SettingsService,
} from "../../shared/services/settings.service";

const PROFILES: readonly Advised[] = [
  "eco",
  "auto",
  "balanced",
  "quality",
  "ultra",
];

const ORIGINS: Record<string, string | undefined> = {
  parametres: "/parametres",
  ile: "/hub",
};

/**
 * Le test de performances : l'appareil mesuré en moins de deux secondes, le profil
 * conseillé montré ; rien ne change tant que le joueur n'a pas validé. Au premier
 * lancement, avant le garage ; puis depuis les paramètres (`?de=parametres`) ou les
 * options de l'île (`?de=ile`).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-bench",
  templateUrl: "./bench.component.html",
  styleUrls: ["./bench.component.scss"],
  imports: [IconComponent, MenuScreenComponent, TranslatePipe],
  host: { "(document:keydown)": "onKeydown($event)" },
})
export class BenchComponent {
  private readonly router = inject(Router);
  private readonly settings = inject(SettingsService);
  private readonly state = inject(MenuStateService);
  private readonly i18n = inject(I18nService);
  /** L'écran d'où vient le joueur, où il revient (aucun au premier lancement) */
  private readonly origin =
    ORIGINS[inject(ActivatedRoute).snapshot.queryParamMap.get("de") ?? ""];

  readonly profiles = PROFILES.map((id) => ({
    id,
    name: `bench.${id}` as const,
    sub: `bench.${id}Sub` as const,
  }));
  readonly device = detectProfile(deviceInfo()) as DeviceKind;
  readonly running = signal(true);
  readonly result = signal<BenchResult | null>(null);
  readonly advised = signal<Advised>("auto");
  readonly chosen = signal<Advised>("auto");

  readonly headline = computed(() =>
    this.result()
      ? this.i18n.t("bench.advice", {
          name: this.i18n.t(`bench.${this.advised()}`),
        })
      : this.i18n.t("bench.unknown")
  );
  readonly measured = computed(() => {
    const result = this.result();
    return result
      ? this.i18n.t("bench.measured", {
          device: this.i18n.t(`bench.${this.device}`),
          ms: result.frame.toFixed(1),
        })
      : "";
  });

  constructor() {
    void this.test();
  }

  async test() {
    this.running.set(true);
    const result = await benchDevice();
    this.result.set(result);
    const advised = adviseProfile(this.device, result?.frame ?? null);
    this.advised.set(advised);
    this.chosen.set(advised);
    this.running.set(false);
  }

  validate() {
    if (this.running()) {
      return;
    }
    const profile = this.chosen();
    this.settings.update({
      ...RENDER_PRESETS[profile],
      renderProfile: profile,
    });
    this.leave();
  }

  /** Sans valider : les réglages restent comme ils étaient */
  back() {
    void this.router.navigate([this.origin ?? "/"]);
  }

  onKeydown(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[
      event.key
    ];
    if (event.key === "Escape") {
      this.back();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) {
        this.validate();
      }
    } else if (step && !this.running()) {
      event.preventDefault();
      const at = PROFILES.indexOf(this.chosen()) + step;
      this.chosen.set(PROFILES[Math.max(0, Math.min(PROFILES.length - 1, at))]);
    }
  }

  private leave() {
    const next = this.state.known() ? "/hub" : "/atelier";
    void this.router.navigate([this.origin ?? next]);
  }
}
