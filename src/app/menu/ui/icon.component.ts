import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import {
  LucideAnchor,
  LucideArrowLeft,
  LucideArrowRight,
  LucideBrush,
  LucideCalendar,
  LucideCheck,
  LucideChevronLeft,
  LucideChevronRight,
  LucideCircleCheck,
  LucideCircleDot,
  LucideCircleOff,
  LucideCloud,
  LucideCloudRain,
  LucideCoins,
  LucideCrown,
  LucideDynamicIcon,
  LucideFlag,
  LucideFlame,
  LucideGauge,
  LucideGhost,
  LucideHand,
  LucideIcon,
  LucideInfo,
  LucideLock,
  LucideMagnet,
  LucideMap,
  LucideMoon,
  LucideMountain,
  LucidePlay,
  LucideRotate3d,
  LucideSettings,
  LucideShield,
  LucideShuffle,
  LucideSnowflake,
  LucideSparkles,
  LucideStar,
  LucideSwords,
  LucideTimer,
  LucideTrophy,
  LucideUmbrella,
  LucideUsers,
  LucideWavesHorizontal,
  LucideWind,
  LucideWrench,
  LucideZap,
} from "@lucide/angular";

/** The icons of the menus, by the names used in the catalog and templates */
const ICONS: Record<string, LucideIcon> = {
  "arrow-left": LucideArrowLeft,
  "arrow-right": LucideArrowRight,
  "chevron-right": LucideChevronRight,
  "chevron-left": LucideChevronLeft,
  flag: LucideFlag,
  map: LucideMap,
  trophy: LucideTrophy,
  swords: LucideSwords,
  lock: LucideLock,
  star: LucideStar,
  crown: LucideCrown,
  moon: LucideMoon,
  rain: LucideCloudRain,
  waves: LucideWavesHorizontal,
  snow: LucideSnowflake,
  flame: LucideFlame,
  wind: LucideWind,
  anchor: LucideAnchor,
  umbrella: LucideUmbrella,
  shield: LucideShield,
  magnet: LucideMagnet,
  cloud: LucideCloud,
  ghost: LucideGhost,
  "circle-dot": LucideCircleDot,
  "circle-off": LucideCircleOff,
  gauge: LucideGauge,
  mountain: LucideMountain,
  brush: LucideBrush,
  sparkles: LucideSparkles,
  wrench: LucideWrench,
  play: LucidePlay,
  shuffle: LucideShuffle,
  settings: LucideSettings,
  check: LucideCheck,
  "circle-check": LucideCircleCheck,
  rotate: LucideRotate3d,
  zap: LucideZap,
  coins: LucideCoins,
  timer: LucideTimer,
  calendar: LucideCalendar,
  info: LucideInfo,
  users: LucideUsers,
  hand: LucideHand,
};

/** A Lucide icon by name: `<app-icon name="flag" />`, sized by the font size. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-icon",
  imports: [LucideDynamicIcon],
  template: `
    @if (icon(); as icon) {
      <svg [lucideIcon]="icon"></svg>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      width: 1em;
      height: 1em;
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `,
})
export class IconComponent {
  readonly name = input.required<string>();

  readonly icon = computed(() => ICONS[this.name()] ?? null);
}
