import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { ReplayAnimationDirective } from "../directives/replay-animation.directive";
import {
  START_GOOD_FROM,
  START_STALL_FROM,
  START_TURBO_FROM,
  StartHud,
  StartResult,
  startZone,
} from "../../engine/race/start-gauge";
import { TranslatePipe } from "../i18n/i18n.service";
import type { HudKey } from "../i18n/areas/hud-text";

/**
 * The label shown at GO (start-gauge.ts START_LABELS), in the player's language (a
 * plain start: none shown)
 */
const LABELS: Record<StartResult, HudKey> = {
  normal: "hud.start.good",
  good: "hud.start.good",
  turbo: "hud.start.turbo",
  stall: "hud.start.stall",
};

/** The gauge's zones, left to right: their class, where they start and end (0..1) */
const ZONES = [
  { zone: "grey", from: 0, to: START_GOOD_FROM },
  { zone: "yellow", from: START_GOOD_FROM, to: START_TURBO_FROM },
  { zone: "green", from: START_TURBO_FROM, to: START_STALL_FROM },
  { zone: "red", from: START_STALL_FROM, to: 1 },
] as const;

/** The results' icons (24×24, stroked): a flame, a thumb up, a crossed circle */
const ICONS = {
  turbo:
    "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4.1 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z",
  good: "M7 10v12M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 8a2 2 0 0 1-1.9 1.4H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9z",
  stall: "M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M15 9l-6 6M9 9l6 6",
} as const;

/**
 * The start of a race (design/roam-riders.pen, « 6 · Jauge de départ »): the
 * countdown's 3, 2, 1, « GO ! », the start gauge just under it, centred above the
 * kart, its zones dimmed but the cursor's; after GO the result's label in its place
 * (start-gauge.ts). The races' and the island's races' HUD.
 */
@Component({
  selector: "app-start-gauge",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReplayAnimationDirective, TranslatePipe],
  templateUrl: "./start-gauge.component.html",
  styleUrl: "./start-gauge.component.scss",
})
export class StartGaugeComponent {
  /** 3, 2, 1, 0 (« GO ! »), null: none */
  readonly countdown = input<number | null>(null);
  readonly gauge = input<StartHud | null>(null);

  readonly zones = ZONES;
  readonly icons = ICONS;
  readonly labels = LABELS;
  /** The zone under the cursor (lit, the others dimmed) */
  readonly zone = computed(() => {
    const level = this.gauge()?.level;
    return level == null ? null : startZone(level);
  });
  readonly shown = computed(
    () => this.countdown() !== null || this.gauge() !== null
  );
}
