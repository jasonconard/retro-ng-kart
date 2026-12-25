import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { ArchipelService } from "../../../engine/hub/archipel/archipel.service";
import type { PlotSave } from "../../../engine/hub/archipel/archipel-save";
import { plotRing } from "../../../engine/hub/archipel/home-camera";
import { PLOTS, plotMiddle } from "../../../engine/hub/archipel/plot";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import { HubService } from "../../../engine/hub/hub.service";
import { loadRecords } from "../../../engine/hub/race/race-rewards";
import { IconComponent } from "../../../menu/ui/icon.component";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { lapText } from "./build-catalog";

/** Les bouées autour d'un emplacement libre, à cette distance de sa côte (px) */
const BUOYS = 28;
const BUOY_OUT = 40;
/** Une bouée, à la même échelle que la mer (px) */
const BUOY = 26;
/** La place d'une étiquette au-dessus d'une île (px d'écran) */
const TAG_ROOM = 48;

/** À soi, à acheter maintenant, ou après la précédente */
type SpotState = "own" | "next" | "locked";

interface Spot {
  at: number;
  state: SpotState;
  /** Dans l'image (px) : son tour, ses bouées, son étiquette */
  outline: string;
  buoys: { x: number; y: number; r: number; red: boolean }[];
  tag: { x: number; y: number };
}

/**
 * L'accueil de l'archipel (design/roam-riders.pen, « 16 · Archipel », Archipel) : les
 * cinq emplacements vus du ciel, le vrai monde dessous (HubArchipel.homeView) ; ses
 * îles à construire ou à rejoindre, la prochaine à acheter. Les touches viennent de la
 * page (onKey), la manette envoie les mêmes.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-archipel-home",
  templateUrl: "./archipel-home.component.html",
  styleUrl: "./archipel-home.component.scss",
  host: { "(window:resize)": "place()" },
  imports: [IconComponent, TranslatePipe],
})
export class ArchipelHomeComponent implements OnDestroy {
  readonly archipel = inject(ArchipelService);
  readonly challenges = inject(ChallengeService);
  private readonly hub = inject(HubService);
  private readonly i18n = inject(I18nService);
  private readonly sfx = inject(MenuSfxService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly bar = viewChild.required<ElementRef<HTMLElement>>("bar");
  private readonly side = viewChild.required<ElementRef<HTMLElement>>("side");

  /** Construire cette île, y aller (son rang) */
  readonly built = output<number>();
  readonly travelled = output<number>();
  /** Chez un ami : proposer une course sur cette île */
  readonly proposed = output<number>();
  readonly closed = output<void>();

  readonly total = PLOTS.length;
  private readonly records = loadRecords();

  /** L'emplacement montré : le prochain à acheter, sinon l'île de maintenant */
  readonly picked = signal(this.archipel.next()?.at ?? this.archipel.at());
  /** Acheter, pressé une première fois : à confirmer */
  readonly asking = signal(false);

  readonly size = signal({ width: 0, height: 0 });
  /** L'image mesurée : les emplacements y sont à leur place */
  private readonly placed = signal(0);

  readonly spots = computed<Spot[]>(() => {
    const { width, height } = this.size();
    const view = this.hub.archipel?.homeView;
    if (this.placed() === 0 || !view) {
      return [];
    }
    const at = { x: 0, y: 0 };
    const seen = (point: { x: number; y: number }) => {
      view.seen(point.x, point.y, at);
      return { x: at.x * width, y: at.y * height };
    };
    const count = this.archipel.count();
    // (chez un ami : ses îles seulement, rien à acheter)
    const shown = this.archipel.host() === null ? PLOTS.length : count;
    return PLOTS.slice(0, shown).map((_, k) => {
      const shore = plotRing(k, 0, 48).map((point) => seen(point));
      const middle = plotMiddle(k);
      const own = k < count;
      const scale =
        seen({ x: middle.x + 1000, y: middle.y }).x - seen(middle).x;
      return {
        at: k,
        state: own ? "own" : k === count ? "next" : "locked",
        outline: shore
          .map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`)
          .join(" "),
        buoys: own
          ? []
          : plotRing(k, BUOY_OUT, BUOYS).map((point, n) => ({
              ...seen(point),
              r: (BUOY * scale) / 1000,
              red: n % 2 === 0,
            })),
        tag: own
          ? {
              x: seen(middle).x,
              y: Math.min(...shore.map(({ y }) => y)) - 6,
            }
          : seen(middle),
      };
    });
  });

  /** Ses îles, dans l'ordre des emplacements */
  readonly isles = computed(() =>
    this.archipel.plots().map((plot, at) => ({
      at,
      name: plot.name,
      circuit: this.circuitOf(plot, at),
      raceable: this.archipel.raceable(at),
      detail: [
        this.counted(plot.pieces.length, "piece"),
        this.counted(plot.decor.length, "decor"),
      ].join(" · "),
    }))
  );

  readonly chosen = computed(() => {
    // (l'ami en a peut-être moins que l'instant d'avant)
    const at =
      this.archipel.host() === null
        ? this.picked()
        : Math.min(this.picked(), this.archipel.count() - 1);
    const { price } = PLOTS[at];
    const isle = this.isles()[at] ?? null;
    const next = this.archipel.next();
    return {
      at,
      isle,
      /** À acheter maintenant */
      open: next?.at === at,
      price: this.amount(price),
      missing:
        next?.at === at && next.missing > 0 ? this.amount(next.missing) : null,
    };
  });

  constructor() {
    this.sfx.setOverlay(true);
    afterNextRender(() => {
      this.place();
      this.focus("[data-start]");
    });
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
  }

  /** Les emplacements dans la part de l'image que laissent la barre et la colonne */
  place() {
    const view = this.hub.archipel?.homeView;
    const { width, height } = this.host.nativeElement.getBoundingClientRect();
    if (!view || !width || !height) {
      return;
    }
    const side = this.side().nativeElement.getBoundingClientRect();
    const bar = this.bar().nativeElement.getBoundingClientRect();
    // (la colonne à droite, ou le panneau du bas)
    const below = side.left < width * 0.3;
    view.frame(
      {
        left: 0.01,
        top: (bar.bottom + TAG_ROOM) / height,
        right: below ? 0.99 : side.left / width - 0.01,
        bottom: below ? side.top / height - 0.01 : 0.98,
      },
      width / height
    );
    this.size.set({ width, height });
    this.placed.update((n) => n + 1);
  }

  pick(at: number) {
    this.picked.set(at);
    this.asking.set(false);
    this.sfx.play("move");
  }

  buy() {
    const { open, missing, at } = this.chosen();
    if (!open || missing) {
      this.sfx.play("back");
      return;
    }
    if (!this.asking()) {
      this.asking.set(true);
      this.sfx.play("confirm");
      return;
    }
    this.asking.set(false);
    if (this.archipel.buy()) {
      this.picked.set(at);
      this.hub.playCoins();
      afterNextRender(() => this.focus(".chosen .gold"), {
        injector: this.injector,
      });
    } else {
      this.sfx.play("back");
    }
  }

  /** ↑ ↓ : d'un bouton à l'autre, ← → : d'une île à l'autre, Échap : retour */
  onKey(event: KeyboardEvent) {
    const move = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === "Escape") {
      event.preventDefault();
      if (this.asking()) {
        this.asking.set(false);
      } else {
        this.closed.emit();
      }
    } else if (move) {
      event.preventDefault();
      this.step(move);
    } else if (side) {
      event.preventDefault();
      const count = this.spots().length;
      this.pick((this.picked() + side + count) % count);
    }
  }

  private step(by: number) {
    const stops = [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>(
        ".side button:not(:disabled)"
      ),
    ];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops[Math.min(stops.length - 1, Math.max(0, at + by))]?.focus();
    this.sfx.play("move");
  }

  private focus(selector: string) {
    this.host.nativeElement
      .querySelector<HTMLElement>(selector)
      ?.focus({ preventScroll: true });
  }

  /** Son circuit, son meilleur tour ; une île sans piste : à construire */
  private circuitOf(plot: PlotSave, at: number): string {
    if (plot.pieces.length === 0) {
      return this.i18n.t("arch.home.bare");
    }
    // (chez un ami : ses records à soi, sur ses îles à soi)
    const lap =
      this.archipel.host() === null
        ? this.records[PLOTS[at].id]?.lap
        : undefined;
    return lap === undefined
      ? plot.circuit
      : `${plot.circuit} · ${lapText(lap)}`;
  }

  private counted(n: number, what: "decor" | "piece"): string {
    // (« 0 pièce » en français, « 0 pieces » en anglais)
    const one = this.i18n.language() === "en" ? n === 1 : n < 2;
    return this.i18n.t(one ? `arch.home.${what}` : `arch.home.${what}s`, { n });
  }

  priceOf(at: number): string {
    return this.amount(PLOTS[at].price);
  }

  amount(n: number): string {
    return n.toLocaleString(this.i18n.language() === "en" ? "en-GB" : "fr-FR");
  }
}
