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
  viewChildren,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { HubRaceHud } from "../../../engine/hub/race/hub-race";
import { HubService } from "../../../engine/hub/hub.service";
import { bossInfo } from "../../../engine/hub/boss/boss-catalog";
import type { BossReward } from "../../../engine/hub/boss/boss.service";
import { StartGaugeComponent } from "../../../shared/start-gauge/start-gauge.component";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  HeartState,
  heartArc,
  heartStates,
  heartsShown,
} from "../../../engine/hub/boss/boss-hearts";

const NOTICES: Record<NonNullable<HubRaceHud["notice"]>, string> = {
  missed: "Retour dans l'arène",
  offroad: "Coincé : retour dans l'arène",
  dome: "Hors du dôme : retour dans l'arène",
  water: "À l'eau : retour dans l'arène",
  fall: "Chute : retour dans l'arène",
};

/** Each boss's phases' banners as they begin (the first: none) */
const PHASE_BANNERS: Readonly<
  Record<string, readonly { title: string; text: string }[]>
> = {
  "sand-serpent": [
    { title: "", text: "" },
    {
      title: "PHASE 2 !",
      text: "Alerte au sol plus courte · plus de rochers",
    },
    {
      title: "PHASE 3 !",
      text: "Enragé : alerte éclair · sauts en série · pluie de rochers",
    },
  ],
  wukong: [
    { title: "", text: "" },
    {
      title: "PHASE 2 !",
      text: "Bâton levé = coup en arc · 3 éclairs à la fois",
    },
    {
      title: "PHASE 3 !",
      text: "Regard féroce : braises · pics de roche · il se pose au sol",
    },
    {
      title: "PHASE 4 !",
      text: "3 Wukong, un seul vrai · rochers explosifs · plus rapides",
    },
  ],
};

/** Each boss's phases' tags on its gauge (none: « ENRAGÉ » on the last) */
const PHASE_TAGS: Readonly<Record<string, readonly string[]>> = {
  wukong: ["", "", "FÉROCE", "CLONES"],
};

/** The « Touchable » sights at most (Wukong and his two clones) */
const TARGETS = 3;

/** A lost heart's burst's time on screen (ms) */
export const HEART_BURST_TIME = 700;

/** The phase banner's time on screen (ms) */
const BANNER_TIME = 2200;

/** The fight's time as « m:ss.d » */
export function bossTime(ms: number): string {
  const tenths = Math.max(0, Math.round(ms / 100));
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  return `${minutes}:${String(seconds).padStart(2, "0")}.${tenths % 10}`;
}

/**
 * A boss fight's HUD (engine/hub/boss/hub-boss.ts), the Pencil mock-up « 9 · Boss »:
 *
 * - the introduction card before the countdown (its portrait, its zone, its chips;
 *   « Toucher pour passer »), not on a retry;
 * - the boss's gauge at the bottom in the middle (its phases' notches: the serpent's at
 *   2/3 and 1/3, Wukong's at 75 / 50 / 25 %; a white band of the recent damage, its
 *   phase's colour, the last phase « ENRAGÉ » in red with the screen's edges
 *   pulsing), a banner as a phase begins;
 * - the player's hearts in an arc over the kart, following it (placed each frame by
 *   the hub: `bossHeartsSlot`; a lost one bursts, the last one beats; the mock-up
 *   « 12 · Boss Wukong » 7a/7b), the arena's radar (its dome, the
 *   warning, the boss, the kart), the « Touchable » sight over the boss while it can
 *   be hurt (one per body: Wukong's clones too) and its help bubble over its head,
 *   a vanished clone's tag (placed each frame by the hub: `bossTargetSlots`,
 *   `bossBubbleSlot`, `bossTagSlot`; the mock-up « 12 · Boss Wukong »);
 * - the outcome: victory (its time, its hearts left, its hits; its rewards) or defeat
 *   (what was left of the boss, a tip, « Réessayer » without the card).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-boss-hud",
  templateUrl: "./boss-hud.component.html",
  styleUrls: ["./boss-hud.component.scss"],
  imports: [StartGaugeComponent, IconComponent, NgTemplateOutlet],
  host: {
    "[class.enraged]": "enraged() && !boss().outcome",
    "[class.covering]": "showIntro() || !!boss().outcome",
  },
})
export class BossHudComponent {
  private readonly hub = inject(HubService);

  readonly hud = input.required<HubRaceHud>();
  /** The victory's rewards (null: not told yet) */
  readonly reward = input<BossReward | null>(null);
  /** Its introduction card shown (before the countdown's end) */
  readonly intro = input(false);
  readonly touch = input(false);
  readonly skipIntro = output<void>();
  readonly retry = output<void>();
  readonly quit = output<void>();

  private readonly targets = viewChildren<ElementRef<HTMLElement>>("target");
  private readonly tagSlot = viewChild<ElementRef<HTMLElement>>("tagSlot");
  readonly targetSlots = Array.from({ length: TARGETS }, (_, i) => i);
  private readonly bubbleSlot =
    viewChild<ElementRef<HTMLElement>>("bubbleSlot");
  private readonly heartsSlot =
    viewChild<ElementRef<HTMLElement>>("heartsSlot");
  private readonly gaugeSlot = viewChild<ElementRef<HTMLElement>>("gaugeSlot");

  readonly boss = computed(() => this.hud().boss!);
  readonly info = computed(() => bossInfo(this.boss().id));
  /** The card: shown while counting down */
  readonly showIntro = computed(() => {
    const countdown = this.hud().countdown;
    return this.intro() && countdown !== null && countdown > 0;
  });
  /** The boss's health left (%) */
  readonly bossShare = computed(() => {
    const boss = this.boss();
    return boss.maxHp > 0 ? (100 * boss.hp) / boss.maxHp : 0;
  });
  /** What was left of it (%, rounded up: never « 0 % » on a defeat) */
  readonly leftPercent = computed(() => Math.ceil(this.bossShare()));
  readonly phase = computed(() => this.boss().phase);
  readonly phases = computed(() => this.boss().phases);
  readonly enraged = computed(() => this.phase() >= this.phases() - 1);
  readonly phaseLabel = computed(() => {
    const tag =
      PHASE_TAGS[this.boss().id]?.[this.phase()] ??
      (this.enraged() ? "ENRAGÉ" : "");
    return (
      `PHASE ${this.phase() + 1}/${this.phases()}` + (tag ? ` · ${tag}` : "")
    );
  });
  /** The phases' notches (% of the gauge), crossed or not */
  readonly notches = computed(() =>
    this.boss().notches.map((from) => ({
      at: from * 100,
      crossed: this.bossShare() <= from * 100 + 1e-6,
    }))
  );
  /** Its help bubble over its head (placed by the hub), null: none */
  readonly bubble = computed(() =>
    this.boss().outcome ? null : this.boss().bubble
  );
  /** Its card's picture (assets/img/boss/<id>.jpg) */
  readonly picture = computed(
    () => `url("/assets/img/boss/${this.boss().id}.jpg")`
  );
  /** The fight's HUD shown (its hearts too): not on its card, nor its outcome */
  readonly fighting = computed(() =>
    heartsShown(this.showIntro(), this.boss().outcome)
  );
  /** The health before the last hit, while its lost hearts burst (null: none) */
  readonly lostFrom = signal<number | null>(null);
  /** The hearts' arc's places (by their count) */
  private readonly arc = computed(() => heartArc(this.boss().playerMaxHp));
  /** The player's hearts in their arc, left to right (their state, their place) */
  readonly hearts = computed(() => {
    const boss = this.boss();
    const arc = this.arc();
    const states: HeartState[] = heartStates(
      boss.playerHp,
      boss.playerMaxHp,
      this.lostFrom() ?? boss.playerHp
    );
    return states.map((state, i) => ({ state, ...arc[i] }));
  });
  readonly notice = computed(() => {
    const notice = this.hud().notice;
    return notice ? NOTICES[notice] : null;
  });
  readonly radar = computed(() => this.boss().radar);
  /** Its clone's tag's text (placed by the hub: « CLONE · disparaît 10 s ») */
  readonly tagText = "CLONE · disparaît 10 s";
  /** The banner of the phase that just began (null: none now) */
  readonly banner = signal<{
    phase: number;
    title: string;
    text: string;
  } | null>(null);
  readonly time = computed(() => bossTime(this.boss().time));

  constructor() {
    const destroyRef = inject(DestroyRef);
    // (the hub places the sight each frame, over the serpent)
    effect(() => {
      const elements = this.targets().map((target) => target.nativeElement);
      untracked(() => (this.hub.bossTargetSlots = elements));
    });
    effect(() => {
      const element = this.tagSlot()?.nativeElement ?? null;
      untracked(() => (this.hub.bossTagSlot = element));
    });
    effect(() => {
      const element = this.bubbleSlot()?.nativeElement ?? null;
      untracked(() => (this.hub.bossBubbleSlot = element));
    });
    effect(() => {
      const element = this.heartsSlot()?.nativeElement ?? null;
      untracked(() => (this.hub.bossHeartsSlot = element));
    });
    effect(() => {
      const element = this.gaugeSlot()?.nativeElement ?? null;
      untracked(() => (this.hub.bossHeartsFloor = element));
    });
    destroyRef.onDestroy(() => {
      this.hub.bossHeartsSlot = null;
      this.hub.bossHeartsFloor = null;
      this.hub.bossTargetSlots = [];
      this.hub.bossTagSlot = null;
      this.hub.bossBubbleSlot = null;
    });
    // A hit: the hearts it took burst a moment
    let hpBefore: number | null = null;
    let burstTimer: ReturnType<typeof setTimeout> | null = null;
    effect(() => {
      const hp = this.boss().playerHp;
      untracked(() => {
        const before = hpBefore;
        hpBefore = hp;
        if (before === null || hp >= before) {
          if (before !== null && hp > before) {
            this.lostFrom.set(null);
          }
          return;
        }
        this.lostFrom.set(Math.max(before, this.lostFrom() ?? before));
        if (burstTimer) {
          clearTimeout(burstTimer);
        }
        burstTimer = setTimeout(
          () => this.lostFrom.set(null),
          HEART_BURST_TIME
        );
      });
    });
    destroyRef.onDestroy(() => {
      if (burstTimer) {
        clearTimeout(burstTimer);
      }
    });
    // A phase beginning: its banner a moment
    let shown = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    effect(() => {
      const phase = this.phase();
      untracked(() => {
        if (phase <= shown) {
          shown = phase;
          return;
        }
        shown = phase;
        const banners = PHASE_BANNERS[this.boss().id] ?? [];
        const text = banners[phase] ?? {
          title: `PHASE ${phase + 1} !`,
          text: "",
        };
        this.banner.set({ phase, ...text });
        if (timer) {
          clearTimeout(timer);
        }
        timer = setTimeout(() => this.banner.set(null), BANNER_TIME);
      });
    });
    destroyRef.onDestroy(() => {
      if (timer) {
        clearTimeout(timer);
      }
    });
  }
}
