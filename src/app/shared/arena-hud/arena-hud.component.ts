import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import {
  ArenaHudKart,
  ArenaHudState,
  ArenaMarker,
  DestructionGain,
  metres,
  seconds,
} from "../../engine/arena/arena-hud";
import { IconComponent } from "../../menu/ui/icon.component";
import { GamepadService } from "../../engine/services/gamepad.service";
import {
  KeyCapComponent,
  PadButtonComponent,
} from "../pad-key/pad-key.component";
import { HeartsArcComponent } from "../hearts-arc/hearts-arc.component";
import { I18nService, TranslatePipe } from "../i18n/i18n.service";
import type { HudTr } from "../i18n/areas/hud-text";
import {
  ANNOUNCE_TIME,
  Announcement,
  announce,
  standing,
} from "./arena-announce";

/** The games' icons (the catalog's) */
const ICONS: Record<ArenaHudState["game"], string> = {
  battle: "heart",
  survival: "flame",
  bomb: "bomb",
  virus: "biohazard",
  zone: "target",
  flag: "flag",
  paint: "paint-roller",
  destruction: "swords",
};

/** Une zone abîmée de 0 à 1 : du blanc au jaune, puis au rouge */
export function wearColor(wear: number): string {
  if (wear <= 0) {
    return "hsl(205 30% 88%)";
  }
  const hue = Math.round(52 * (1 - Math.min(1, wear)));
  return `hsl(${hue} 95% ${Math.round(62 - 10 * wear)}%)`;
}

/** The lines of a board shown: the first 3, the player's always among them */
function podium<T extends ArenaHudKart>(rows: T[]): (T & { rank: number })[] {
  const ranked = rows.map((row, i) => ({ ...row, rank: i + 1 }));
  const shown = ranked.slice(0, 3);
  const player = ranked.find((row) => row.isPlayer);
  if (player && !shown.includes(player)) {
    shown[shown.length - 1] = player;
  }
  return shown;
}

/**
 * An arena's HUD (the Pencil mock-up « 13 · Arènes », its « Règles · HUD des arènes »):
 * top centre one pill, the game's icon and its timer, and under it one announcement
 * at a time; on the left under the object, what makes you win (hearts, karts in play,
 * the bomb's board, the zone's scores, a chaser's alert); the screen's edges pulsing
 * when you are the target, a big countdown; the marks over the karts and the places
 * (their layer: placed every frame by the game, `marks`); in a Bataille the player's
 * hearts in an arc over its kart (placed every frame by the hub, `heartsArc`; its
 * hearts stay in the left column too, as the mock-up's rules want). The object, the view, the
 * pause and the minimap are the page's.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-arena-hud",
  templateUrl: "./arena-hud.component.html",
  styleUrls: ["./arena-hud.component.scss"],
  imports: [
    IconComponent,
    HeartsArcComponent,
    KeyCapComponent,
    PadButtonComponent,
    TranslatePipe,
  ],
  host: {
    "[class]": "'game-' + (state()?.game ?? 'none')",
    "[class.items]": "items()",
    "[class.touch]": "touch()",
    "[class.target]": "edges() !== null",
  },
})
export class ArenaHudComponent {
  private readonly i18n = inject(I18nService);
  /** Une manette en main : ses boutons montrés */
  readonly pad = inject(GamepadService).active;
  /** The announcements' texts in the player's language */
  private readonly tr: HudTr = (key, params) => this.i18n.t(key, params);

  readonly state = input<ArenaHudState | null>(null);
  /** Seconds left (null: no time limit) */
  readonly timeLeft = input<number | null>(null);
  /** The marks in the arena, their labels (placed on the screen by the game) */
  readonly markers = input<ArenaMarker[]>([]);
  /** The game has objects: the column under the object's box */
  readonly items = input(false);
  /** A touch screen (no keys shown) */
  readonly touch = input(false);

  /** Destruction : le joueur hors course termine la manche */
  readonly roundEnded = output<void>();
  /** ... il suit un autre kart : le précédent (-1), le suivant (1) */
  readonly watchOther = output<-1 | 1>();

  readonly marks = viewChild<ElementRef<HTMLElement>>("marks");
  /** A Bataille's hearts' arc (the shared component's host), null: none */
  readonly heartsArc = viewChild(HeartsArcComponent, { read: ElementRef });

  /** The announcement shown (3 s), null: none */
  private readonly news = signal<Announcement | null>(null);
  private last: ArenaHudState | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  readonly icon = computed(() => ICONS[this.state()?.game ?? "battle"]);
  readonly time = computed(() => {
    const left = this.timeLeft();
    if (left === null) {
      return null;
    }
    const s = Math.max(0, left);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  });
  /** Under the timer: the news, else the game's lasting state */
  readonly line = computed(() => {
    const state = this.state();
    return (
      this.news() ?? (state ? standing(state, this.time(), this.tr) : null)
    );
  });
  readonly lines = computed(() => {
    const line = this.line();
    return line ? [line] : [];
  });
  readonly big = computed(() => this.news()?.big ?? null);

  /** The player targeted: the screen's edges in the game's colour */
  readonly edges = computed<"red" | "green" | null>(() => {
    const state = this.state();
    if (state?.game === "bomb" && state.holder?.isPlayer) {
      return "red";
    }
    if (state?.game === "virus" && state.infected) {
      return "green";
    }
    if (state?.game === "destruction" && state.outside) {
      return "red";
    }
    return null;
  });

  readonly battle = computed(() => {
    const state = this.state();
    return state?.game === "battle" ? state : null;
  });
  readonly survival = computed(() => {
    const state = this.state();
    return state?.game === "survival" ? state : null;
  });
  readonly bomb = computed(() => {
    const state = this.state();
    return state?.game === "bomb" ? state : null;
  });
  readonly virus = computed(() => {
    const state = this.state();
    return state?.game === "virus" ? state : null;
  });
  readonly zone = computed(() => {
    const state = this.state();
    return state?.game === "zone" ? state : null;
  });
  readonly flag = computed(() => {
    const state = this.state();
    return state?.game === "flag" ? state : null;
  });
  readonly paint = computed(() => {
    const state = this.state();
    return state?.game === "paint" ? state : null;
  });

  readonly wreck = computed(() => {
    const state = this.state();
    return state?.game === "destruction" ? state : null;
  });
  /** Destruction : chaque zone du kart, sa couleur (blanche, puis jusqu'au rouge) */
  readonly panels = computed(() => {
    const wreck = this.wreck();
    if (!wreck) {
      return null;
    }
    const { front, back, left, right } = wreck.wear;
    return {
      front: wearColor(front),
      back: wearColor(back),
      left: wearColor(left),
      right: wearColor(right),
      engine: wearColor(Math.max(wreck.heat, front * 0.6)),
      heat: Math.round(wreck.heat * 100),
    };
  });
  readonly wreckBoard = computed(() => {
    const wreck = this.wreck();
    return wreck ? podium(wreck.scores) : [];
  });
  readonly wreckTime = computed(() => {
    const left = this.wreck()?.timeLeft;
    return left
      ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
      : null;
  });

  /** The bomb: who has it, its fuse left (share), its seconds */
  readonly fuse = computed(() => {
    const bomb = this.bomb();
    if (!bomb?.holder) {
      return null;
    }
    return {
      holder: bomb.holder,
      share: bomb.fuse ? bomb.fuseLeft / bomb.fuse : 0,
      seconds: seconds(bomb.fuseLeft),
    };
  });
  readonly bombBoard = computed(() => {
    const bomb = this.bomb();
    return bomb ? podium(bomb.times) : [];
  });
  readonly zoneBoard = computed(() => {
    const zone = this.zone();
    return zone
      ? podium(zone.scores).map((row) => ({
          ...row,
          dots: Array.from({ length: zone.target }, (_, i) => i < row.points),
        }))
      : [];
  });
  readonly zoneDistance = computed(() => {
    const distance = this.zone()?.distance;
    return distance === null || distance === undefined
      ? null
      : metres(distance);
  });
  /** The epidemic: one bar a kart, the healthy first */
  readonly bars = computed(() => {
    const virus = this.virus();
    return virus
      ? Array.from({ length: virus.total }, (_, i) => i >= virus.healthy)
      : [];
  });

  constructor() {
    effect(() => {
      const state = this.state();
      untracked(() => this.observe(state));
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.timer) {
        clearTimeout(this.timer);
      }
    });
  }

  /** A kart's portrait */
  head(kart: ArenaHudKart): string {
    return `assets/players/${kart.driverId}/head.png`;
  }

  /** A kart's short name on a board (« Toi », « Rex ») */
  short(kart: ArenaHudKart): string {
    return kart.isPlayer
      ? this.i18n.t("hud.arena.you")
      : kart.name.split(" ")[0];
  }

  markIcon(mark: ArenaMarker): string {
    switch (mark.kind) {
      case "zone":
        return "target";
      case "virus":
        return "biohazard";
      case "base":
        return "house";
      case "heat":
        return "flame";
      default:
        return mark.kind;
    }
  }

  /**
   * A mark's label (« Ta base · 12 m »: its base's words in the player's language;
   * flag.ts writes them in French)
   */
  markLabel(mark: ArenaMarker): string {
    if (mark.kind !== "base") {
      return mark.label;
    }
    const [, distance] = mark.label.split(" · ");
    const base = this.i18n.t("hud.arena.yourBase");
    return distance ? `${base} · ${distance}` : base;
  }

  /** The distance of a base's mark (« 12 m ») */
  markDistance(mark: ArenaMarker): string {
    return mark.label.split(" · ")[1] ?? "";
  }

  gainKey(kind: DestructionGain["kind"]) {
    return `hud.arena.gain.${kind}` as const;
  }

  ms(ms: number): string {
    return `${seconds(ms)} s`;
  }

  /** What has just happened: announced 3 s (the same news not again) */
  private observe(state: ArenaHudState | null) {
    const prev = this.last;
    this.last = state;
    if (!state) {
      this.news.set(null);
      return;
    }
    const news = announce(prev, state, this.tr);
    if (!news || news.id === this.news()?.id) {
      return;
    }
    this.news.set(news);
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      this.news.set(null);
    }, ANNOUNCE_TIME);
  }
}
