import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import {
  LucideArrowLeft,
  LucideCamera,
  LucideCheck,
  LucideCircleX,
  LucideClipboardPaste,
  LucideCopy,
  LucideDynamicIcon,
  LucideHousePlus,
  LucideIcon,
  LucideInfo,
  LucideLink,
  LucideLoaderCircle,
  LucideLogIn,
  LucideLogOut,
  LucideMapPin,
  LucidePlay,
  LucidePower,
  LucideRadioTower,
  LucideRefreshCw,
  LucideScanLine,
  LucideShare2,
  LucideShieldCheck,
  LucideSmartphone,
  LucideSun,
  LucideUnlink,
  LucideUserPlus,
  LucideUsers,
  LucideUsersRound,
  LucideWifi,
  LucideX,
} from "@lucide/angular";

/** The online screens' icons (apart from the menus' set: only loaded with the island) */
const ICONS: Record<string, LucideIcon> = {
  "arrow-left": LucideArrowLeft,
  camera: LucideCamera,
  check: LucideCheck,
  "circle-x": LucideCircleX,
  paste: LucideClipboardPaste,
  copy: LucideCopy,
  info: LucideInfo,
  link: LucideLink,
  loader: LucideLoaderCircle,
  "log-in": LucideLogIn,
  "log-out": LucideLogOut,
  "map-pin": LucideMapPin,
  play: LucidePlay,
  power: LucidePower,
  radio: LucideRadioTower,
  refresh: LucideRefreshCw,
  share: LucideShare2,
  phone: LucideSmartphone,
  sun: LucideSun,
  unlink: LucideUnlink,
  "user-plus": LucideUserPlus,
  users: LucideUsers,
  "users-round": LucideUsersRound,
  x: LucideX,
  "house-plus": LucideHousePlus,
  scan: LucideScanLine,
  shield: LucideShieldCheck,
  wifi: LucideWifi,
};

/** An icon of the online screens: `<app-multi-icon name="copy" />`, sized by the font */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-multi-icon",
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
export class MultiIconComponent {
  readonly name = input.required<string>();
  readonly icon = computed(() => ICONS[this.name()] ?? null);
}
