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
import { VEHICLES } from "../../../menu/catalog";
import { PARTS_EN } from "../../../menu/catalog-en";
import { IconComponent } from "../../../menu/ui/icon.component";
import { GamepadService, PAD } from "../../../engine/services/gamepad.service";
import { PadButtonComponent } from "../../../shared/pad-key/pad-key.component";
import { heartsShown } from "../../../shared/hearts-arc/hearts-arc";
import { HeartsArcComponent } from "../../../shared/hearts-arc/hearts-arc.component";
import { fightTexts } from "../../../engine/hub/boss/boss-catalog-en";
import { BUBBLES } from "../../../engine/hub/boss/wukong";
import { FULL, fairOf } from "../../../engine/hub/prelude/fair-catalog";
import { FairService } from "../../../engine/hub/prelude/fair.service";
import {
  ITEM_BUBBLE,
  STAND_ARENAS,
  STAND_BUBBLES,
} from "../../../engine/hub/prelude/fair-stands";
import { helpItems } from "../../../shared/help/help-items";
import { SEA_BUBBLES } from "../../../engine/hub/boss/kraken";
import { EAGLE_BUBBLES } from "../../../engine/hub/boss/aigle";
import { COLOSSE_BUBBLES } from "../../../engine/hub/boss/colosse";
import { KING_BUBBLES } from "../../../engine/hub/boss/roi-champignon";
import { TITAN_BUBBLES } from "../../../engine/hub/boss/titan-lave";
import { CAPITAINE_BUBBLES } from "../../../engine/hub/boss/capitaine-lines";
import { NEON_BUBBLES } from "../../../engine/hub/boss/dj-neon-lines";
import { MOISSONNEUSE_BUBBLES } from "../../../engine/hub/boss/moissonneuse";
import { CARPE_BUBBLES } from "../../../engine/hub/boss/carpe-lines";
import { MERGE_BUBBLE, SLIME_BUBBLES } from "../../../engine/hub/boss/bourbeux";
import { DRAGON_BUBBLES } from "../../../engine/hub/boss/azure-dragon";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";
import type { HudKey } from "../../../shared/i18n/areas/hud-text";

export { HEART_BURST_TIME } from "../../../shared/hearts-arc/hearts-arc";

const NOTICES: Record<NonNullable<HubRaceHud["notice"]>, HudKey> = {
  missed: "hud.arenaNotice.missed",
  offroad: "hud.arenaNotice.offroad",
  dome: "hud.arenaNotice.dome",
  water: "hud.arenaNotice.water",
  fall: "hud.arenaNotice.fall",
};

/** Wukong's and Bourbeux's help bubbles (BUBBLES, SLIME_BUBBLES), their keys by their French text */
const BUBBLE_KEYS = new Map<string, HudKey>([
  ...Object.entries(BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.bubble.${id}` as HudKey,
  ]),
  ...Object.entries(SLIME_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.slime.${id}` as HudKey,
  ]),
  ...Object.entries(SEA_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.sea.${id}` as HudKey,
  ]),
  ...Object.entries(DRAGON_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.rail.${id}` as HudKey,
  ]),
  ...Object.entries(EAGLE_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.eagle.${id}` as HudKey,
  ]),
  ...Object.entries(KING_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.king.${id}` as HudKey,
  ]),
  ...Object.entries(COLOSSE_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.colosse.${id}` as HudKey,
  ]),
  ...Object.entries(TITAN_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.titan.${id}` as HudKey,
  ]),
  ...Object.entries(CAPITAINE_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.capitaine.${id}` as HudKey,
  ]),
  ...Object.entries(NEON_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.neon.${id}` as HudKey,
  ]),
  ...Object.entries(MOISSONNEUSE_BUBBLES).map(
    ([id, text]): [string, HudKey] => [text, `hud.boss.moisson.${id}` as HudKey]
  ),
  ...Object.entries(STAND_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.fair.${id}` as HudKey,
  ]),
  ...Object.entries(CARPE_BUBBLES).map(([id, text]): [string, HudKey] => [
    text,
    `hud.boss.carpe.${id}` as HudKey,
  ]),
]);

/** L'issue vient de s'afficher : les touches du combat ne la ferment pas (ms) */
const OUTCOME_HOLD = 450;

/** Each boss's phases' banners' texts as they begin (the first: none) */
const PHASE_BANNERS: Readonly<Record<string, readonly (HudKey | null)[]>> = {
  "sand-serpent": [null, "hud.boss.serpent.2", "hud.boss.serpent.3"],
  wukong: [null, "hud.boss.wukong.2", "hud.boss.wukong.3", "hud.boss.wukong.4"],
  bourbeux: [
    null,
    "hud.boss.bourbeux.2",
    "hud.boss.bourbeux.3",
    "hud.boss.bourbeux.4",
  ],
  kraken: [
    null,
    "hud.boss.kraken.2",
    "hud.boss.kraken.3",
    "hud.boss.kraken.4",
    "hud.boss.kraken.5",
  ],
  "dragon-azur": [
    null,
    "hud.boss.dragon.2",
    "hud.boss.dragon.3",
    "hud.boss.dragon.4",
  ],
  aigle: [null, "hud.boss.aigle.2", "hud.boss.aigle.3", "hud.boss.aigle.4"],
  "roi-champignon": [
    null,
    "hud.boss.roi.2",
    "hud.boss.roi.3",
    "hud.boss.roi.4",
  ],
  colosse: [
    null,
    "hud.boss.colosse.2",
    "hud.boss.colosse.3",
    "hud.boss.colosse.4",
  ],
  "titan-lave": [
    null,
    "hud.boss.titanP.2",
    "hud.boss.titanP.3",
    "hud.boss.titanP.4",
  ],
  capitaine: [
    null,
    "hud.boss.capitaineP.2",
    "hud.boss.capitaineP.3",
    "hud.boss.capitaineP.4",
  ],
  "dj-neon": [null, "hud.boss.neonP.2", "hud.boss.neonP.3", "hud.boss.neonP.4"],
  moissonneuse: [
    null,
    "hud.boss.moissonP.2",
    "hud.boss.moissonP.3",
    "hud.boss.moissonP.4",
  ],
  "canon-tomates": [null, "hud.boss.fair.phase2"],
  "carpe-celeste": [
    null,
    "hud.boss.carpeP.2",
    "hud.boss.carpeP.3",
    "hud.boss.carpeP.4",
  ],
};

/** Each boss's phases' tags on its gauge (none: « ENRAGÉ » on the last) */
const PHASE_TAGS: Readonly<Record<string, readonly (HudKey | null)[]>> = {
  wukong: [null, null, "hud.boss.fierce", "hud.boss.clones"],
  bourbeux: [null, null, "hud.boss.divided", "hud.boss.furious"],
  kraken: [null, null, null, "hud.boss.whirlpool", "hud.boss.abyss"],
  "dragon-azur": [null, null, null, "hud.boss.onBack"],
  aigle: [null, null, "hud.boss.storm", "hud.boss.nest"],
  "roi-champignon": [null, "hud.boss.trio", "hud.boss.giant", "hud.boss.tiny"],
  colosse: [null, "hud.boss.frost", "hud.boss.blizzard", "hud.boss.heart"],
  "titan-lave": [
    null,
    "hud.boss.titanP.tide",
    "hud.boss.titanP.embers",
    "hud.boss.titanP.flight",
  ],
  capitaine: [
    null,
    "hud.boss.capitaineP.crew",
    "hud.boss.capitaineP.anchor",
    "hud.boss.capitaineP.duel",
  ],
  "dj-neon": [
    null,
    "hud.boss.neonP.vinyls",
    "hud.boss.neonP.lasers",
    "hud.boss.neonP.finale",
  ],
  moissonneuse: [
    null,
    "hud.boss.moissonP.engine",
    "hud.boss.moissonP.wild",
    "hud.boss.moissonP.fire",
  ],
  "carpe-celeste": [
    null,
    "hud.boss.carpeP.bubbles",
    "hud.boss.carpeP.leaps",
    "hud.boss.carpeP.climb",
  ],
};

/** The « Touchable » sights at most (Wukong and his two clones) */
const TARGETS = 3;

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
/** Behind each boss's portrait on its card (assets/img/boss): its place's colour */
const PICTURE_TONES: Readonly<Record<string, string>> = {
  "sand-serpent": "#5a2f3f",
  wukong: "#1d4a35",
  bourbeux: "#123f3f",
  "dragon-azur": "#2c4f86",
  aigle: "#3a5f8c",
  "roi-champignon": "#3d2a5c",
  colosse: "#3f5f86",
  gardien: "#2b4a63",
  "casse-boites": "#2b4a63",
  "canon-tomates": "#6b2a24",
  loterie: "#4a2f6b",
  kraken: "#143a5c",
  capitaine: "#1d4450",
  "dj-neon": "#2a1f5e",
  moissonneuse: "#6b4a24",
  "carpe-celeste": "#2f6f8f",
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-boss-hud",
  templateUrl: "./boss-hud.component.html",
  styleUrls: ["./boss-hud.component.scss"],
  imports: [
    PadButtonComponent,
    StartGaugeComponent,
    IconComponent,
    NgTemplateOutlet,
    HeartsArcComponent,
    TranslatePipe,
  ],
  host: {
    "(document:keydown)": "onKey($event)",
    "[class.enraged]": "enraged() && !boss().outcome",
    "[class.covering]": "showIntro() || !!boss().outcome",
  },
})
export class BossHudComponent {
  private readonly hub = inject(HubService);
  private readonly fair = inject(FairService);
  private readonly i18n = inject(I18nService);

  readonly hud = input.required<HubRaceHud>();
  /** The victory's rewards (null: not told yet) */
  readonly reward = input<BossReward | null>(null);
  /** Its introduction card shown (before the countdown's end) */
  readonly intro = input(false);
  readonly touch = input(false);
  readonly skipIntro = output<void>();
  readonly retry = output<void>();
  readonly quit = output<void>();
  /** The icon of the ability a boss gives (the others: the buoy) */
  protected readonly ABILITY_ICONS: Partial<
    Record<string, "wind" | "mountain" | "shrink" | "snowflake" | "rocket">
  > = {
    "dragon-azur": "wind",
    aigle: "mountain",
    "roi-champignon": "shrink",
    colosse: "snowflake",
    wukong: "rocket",
  };

  private readonly targets = viewChildren<ElementRef<HTMLElement>>("target");
  private readonly tagSlot = viewChild<ElementRef<HTMLElement>>("tagSlot");
  readonly targetSlots = Array.from({ length: TARGETS }, (_, i) => i);
  private readonly bubbleSlot =
    viewChild<ElementRef<HTMLElement>>("bubbleSlot");
  /** The hearts' arc (the shared component's host: placed by the hub) */
  private readonly heartsSlot = viewChild(HeartsArcComponent, {
    read: ElementRef,
  });
  private readonly gaugeSlot = viewChild<ElementRef<HTMLElement>>("gaugeSlot");

  readonly boss = computed(() => this.hud().boss!);
  readonly info = computed(() => bossInfo(this.boss().id));
  /** Its card's and its defeat's texts in the player's language */
  readonly texts = computed(() => {
    const info = this.info();
    return info ? fightTexts(info, this.i18n.language()) : null;
  });
  /** Le véhicule qu'il donne au garage (menu/catalog.ts), if any */
  readonly vehicle = computed(() => {
    const part = VEHICLES.find(
      (one) => one.unlockKey === `boss:${this.boss().id}`
    );
    if (!part) {
      return null;
    }
    const english = this.i18n.language() === "en";
    return {
      icon: part.icon,
      name: english ? (PARTS_EN[part.id]?.name ?? part.name) : part.name,
    };
  });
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
  /** Un stand de la kermesse : ni rage ni phases, ce qu'il reste à faire */
  readonly stand = computed(() =>
    STAND_ARENAS.some((arena) => arena.id === this.boss().id)
  );
  /** Des cœurs à perdre (seul le Canon à tomates en prend, parmi les stands) */
  readonly hearts = computed(
    () => !this.stand() || this.boss().id === "canon-tomates"
  );
  /** Ce qu'il reste à faire à ce stand : piles, tomates, objets et temps */
  private readonly standLabel = computed(() => {
    const { id, hp, maxHp, left = 0 } = this.boss();
    if (id === "loterie") {
      const n = maxHp - hp;
      const t = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      return this.i18n.t(
        n > 1 ? "hud.boss.fair.tried" : "hud.boss.fair.tried1",
        {
          n,
          t,
        }
      );
    }
    const cans = id === "casse-boites";
    if (hp === 1) {
      return this.i18n.t(
        cans ? "hud.boss.fair.cansLast" : "hud.boss.fair.parryLast"
      );
    }
    return this.i18n.t(
      cans ? "hud.boss.fair.cansLeft" : "hud.boss.fair.parries",
      { n: hp }
    );
  });
  readonly enraged = computed(
    () => !this.stand() && this.phase() >= this.phases() - 1
  );
  readonly phaseLabel = computed(() => {
    if (this.stand()) {
      return this.standLabel();
    }
    const own = PHASE_TAGS[this.boss().id]?.[this.phase()];
    const tag =
      own === undefined ? (this.enraged() ? "hud.boss.enraged" : null) : own;
    const label = this.i18n.t("hud.boss.phase", {
      n: this.phase() + 1,
      total: this.phases(),
    });
    return tag ? `${label} · ${this.i18n.t(tag)}` : label;
  });
  /** The phases' notches (% of the gauge), crossed or not */
  readonly notches = computed(() =>
    this.boss().notches.map((from) => ({
      at: from * 100,
      crossed: this.bossShare() <= from * 100 + 1e-6,
    }))
  );
  /** Its help bubble over its head (placed by the hub), null: none */
  readonly bubble = computed(() => {
    const text = this.boss().outcome ? null : this.boss().bubble;
    const merge = text ? MERGE_BUBBLE.exec(text) : null;
    if (merge) {
      return this.i18n.t("hud.boss.slime.merge", { n: merge[1] });
    }
    // (la Loterie : l'objet en main, ce qu'il fait)
    if (text?.startsWith(ITEM_BUBBLE)) {
      const id = text.slice(ITEM_BUBBLE.length);
      const item = helpItems(this.i18n.language()).find((one) => one.id === id);
      return item ? `${item.name} : ${item.effect}` : null;
    }
    const key = text ? BUBBLE_KEYS.get(text) : undefined;
    return key ? this.i18n.t(key) : text;
  });
  /** Its bubble's icon and rim (the mock-up « 14 · Boss Bourbeux », 4a and 4b) */
  readonly bubbleLook = computed<{ icon: string; tone: string }>(() => {
    const text = this.boss().bubble ?? "";
    if (MERGE_BUBBLE.test(text)) {
      return { icon: "timer", tone: "red" };
    }
    if (text === SEA_BUBBLES.air) {
      return { icon: "triangle-alert", tone: "red" };
    }
    if (text === SLIME_BUBBLES.floats || text === SEA_BUBBLES.floats) {
      return { icon: "life-buoy", tone: "cyan" };
    }
    if (text === SLIME_BUBBLES.whirl || text === SEA_BUBBLES.whirl) {
      return { icon: "tornado", tone: "cyan" };
    }
    if (text === EAGLE_BUBBLES.gust || text === EAGLE_BUBBLES.side) {
      return { icon: "wind", tone: "cyan" };
    }
    return { icon: "triangle-alert", tone: "gold" };
  });
  /** The Kraken's: the ink on the screen, the way down, the air left (null: another's) */
  readonly sea = computed(() => this.boss().sea ?? null);
  /** Its card's picture (assets/img/boss/<id>.png: a PixelLab portrait, 128 px, as the
   * drivers'), from the page's own address: online the game is not at the site's root */
  readonly picture = computed(
    () => `url("assets/img/boss/${this.boss().id}.png")`
  );
  /** The colour behind the portrait: its place's */
  readonly pictureTone = computed(
    () => PICTURE_TONES[this.boss().id] ?? "#1d3344"
  );
  /** The fight's HUD shown (its hearts too): not on its card, nor its outcome */
  readonly fighting = computed(() =>
    heartsShown(this.showIntro(), this.boss().outcome)
  );
  readonly notice = computed(() => {
    const notice = this.hud().notice;
    return notice ? this.i18n.t(NOTICES[notice]) : null;
  });
  readonly radar = computed(() => this.boss().radar);
  /** The banner of the phase that just began (null: none now) */
  readonly banner = signal<{
    phase: number;
    title: string;
    text: string;
  } | null>(null);
  readonly time = computed(() => bossTime(this.boss().time));
  /** Un stand fini : son temps, ses cœurs ou ses objets (null : un boss) */
  readonly standSummary = computed(() => {
    const { id, hp, maxHp, playerHp, playerMaxHp } = this.boss();
    return this.stand()
      ? id === "loterie"
        ? this.i18n.t("fair.sum.items", { n: maxHp - hp, total: maxHp })
        : id === "canon-tomates"
          ? this.i18n.t("fair.sum.hearts", {
              time: this.time(),
              hp: playerHp,
              max: playerMaxHp,
            })
          : this.time()
      : null;
  });
  /** Le tampon du carnet de fête tout juste gagné ici */
  readonly stamp = computed(() => {
    const fresh = this.fair.fresh();
    return fresh && fairOf(this.boss().id)?.id === fresh.id
      ? this.i18n.t("fair.stamp", { n: fresh.n, total: FULL })
      : null;
  });

  private readonly pad = inject(GamepadService);
  readonly padActive = this.pad.active;
  /** L'issue affichée : le bouton tenu (le premier, le second), depuis quand */
  readonly choice = signal<0 | 1>(0);
  private outcomeAt = 0;

  constructor() {
    effect(() => {
      if (this.boss().outcome) {
        this.outcomeAt = performance.now();
        untracked(() => this.choice.set(0));
      }
    });
    // (X : l'autre bouton de la victoire, « Rejouer », comme après une course)
    const presses = this.pad.pressed$.subscribe(({ button, driving }) => {
      if (button === PAD.X && !driving && this.boss().outcome === "won") {
        this.take(1);
      }
    });
    inject(DestroyRef).onDestroy(() => presses.unsubscribe());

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
        const key = PHASE_BANNERS[this.boss().id]?.[phase] ?? null;
        this.banner.set({
          phase,
          title: this.i18n.t("hud.boss.phaseBanner", { n: phase + 1 }),
          text: key ? this.i18n.t(key) : "",
        });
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

  /** Un bouton de l'issue (0 : le premier) ; trop tôt : la fin du combat, rien */
  private take(which: 0 | 1) {
    const { outcome } = this.boss();
    if (!outcome || performance.now() - this.outcomeAt < OUTCOME_HOLD) {
      return;
    }
    if ((outcome === "won") === (which === 0)) {
      this.quit.emit();
    } else {
      this.retry.emit();
    }
  }

  /** L'issue : les flèches choisissent, Entrée prend, R rejoue (Échap : la page) */
  onKey(event: KeyboardEvent) {
    if (!this.boss().outcome || event.repeat) {
      return;
    }
    const { key } = event;
    if (key.startsWith("Arrow")) {
      this.choice.set(key === "ArrowRight" || key === "ArrowDown" ? 1 : 0);
    } else if (key === "Enter" || key === " ") {
      this.take(this.choice());
    } else if (key.toLowerCase() === "r") {
      this.take(this.boss().outcome === "won" ? 1 : 0);
    } else {
      return;
    }
    event.preventDefault();
  }
}
