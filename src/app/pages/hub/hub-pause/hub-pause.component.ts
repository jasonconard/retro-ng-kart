import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  input,
  model,
  output,
  viewChild,
} from "@angular/core";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { MultiService } from "../../../engine/multi/multi.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { RrLogoComponent } from "../../../shared/rr-logo/rr-logo.component";
import { TextKey, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { GarageBoardComponent } from "../../workshop/garage-board.component";
import { HubMapComponent } from "../hub-map/hub-map.component";
import { HubMapService } from "../hub-map/hub-map.service";
import { HubCarnetComponent } from "../hub-carnet/hub-carnet.component";
import { CarnetMapTarget } from "../hub-carnet/carnet-page.component";
import { HubMultiComponent } from "../hub-multi/hub-multi.component";
import { OptionsPanelComponent } from "./options-panel.component";
import { ChallengesPanelComponent } from "./challenges-panel.component";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";

export type PauseTabId =
  "map" | "challenges" | "carnet" | "garage" | "online" | "options";

export const PAUSE_TABS: { id: PauseTabId; icon: string; label: TextKey }[] = [
  { id: "map", icon: "map", label: "pause.tab.map" },
  { id: "challenges", icon: "target", label: "pause.tab.challenges" },
  { id: "carnet", icon: "book-open", label: "pause.tab.carnet" },
  { id: "garage", icon: "wrench", label: "pause.tab.garage" },
  { id: "online", icon: "users", label: "pause.tab.online" },
  { id: "options", icon: "settings", label: "pause.tab.options" },
];

/**
 * The island's pause (Roam Riders): its tabs (Carte, Défis, Carnet, Garage, En ligne,
 * Options) under a bar with the logo and « Reprendre ». The map, the notebook and the
 * online screen are the island's own, shown inside their tab. Keys from the hub's page
 * (onKey): Tab / Shift+Tab (RB / LB) change the tab, Escape resumes (a tab's own
 * screen first: a notebook page, an aimed point, the effects).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-pause",
  templateUrl: "./hub-pause.component.html",
  styleUrls: ["./hub-pause.component.scss"],
  imports: [
    IconComponent,
    RrLogoComponent,
    TranslatePipe,
    GarageBoardComponent,
    HubMapComponent,
    HubCarnetComponent,
    HubMultiComponent,
    OptionsPanelComponent,
    ChallengesPanelComponent,
  ],
  host: { role: "dialog", "aria-modal": "true", "aria-label": "Pause" },
})
export class HubPauseComponent implements OnDestroy {
  private readonly sfx = inject(MenuSfxService);
  private readonly maps = inject(HubMapService);
  readonly carnet = inject(CarnetService);
  readonly multi = inject(MultiService);

  readonly tab = model<PauseTabId>("map");
  /** Where the kart waits ("Île n°1 · Prairie · 09:00") */
  readonly place = input("");
  /** A party code to join (a shared link) */
  readonly joinCode = input<string | null>(null);
  readonly resumed = output<void>();
  readonly quit = output<void>();

  readonly tabs = PAUSE_TABS;
  private readonly mapView = viewChild(HubMapComponent);
  private readonly carnetView = viewChild(HubCarnetComponent);
  private readonly multiView = viewChild(HubMultiComponent);
  private readonly garage = viewChild(GarageBoardComponent);
  private readonly options = viewChild(OptionsPanelComponent);
  private readonly challengesView = viewChild(ChallengesPanelComponent);
  readonly challenges = inject(ChallengeService);

  /** The online tab's badge: the party's size */
  readonly partySize = computed(() =>
    this.multi.active() ? this.multi.players().length + 1 : 0
  );

  constructor() {
    this.sfx.setOverlay(true);
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
    this.maps.clearFocus();
  }

  select(id: PauseTabId) {
    if (id !== this.tab()) {
      this.tab.set(id);
      this.sfx.play("move");
    }
  }

  /** The next / previous tab (Tab, Shift+Tab, RB, LB) */
  cycle(step: number) {
    const index = this.tabs.findIndex((t) => t.id === this.tab());
    this.select(
      this.tabs[(index + step + this.tabs.length) % this.tabs.length].id
    );
  }

  resume() {
    this.resumed.emit();
  }

  /** The map closed from inside: taken somewhere or not, back to the game */
  mapClosed() {
    this.resume();
  }

  /** « Voir sur la carte » from the notebook: the Carte tab on that place */
  showOnMap(target: CarnetMapTarget) {
    this.maps.focusOn(target.x, target.y, undefined, target.name);
    this.tab.set("map");
  }

  onKey(event: KeyboardEvent) {
    if (event.key === "Tab") {
      event.preventDefault();
      this.cycle(event.shiftKey ? -1 : 1);
      return;
    }
    switch (this.tab()) {
      case "map":
        this.mapView()?.onKey(event);
        return;
      case "carnet":
        this.carnetView()?.onKey(event);
        return;
      case "online":
        this.multiView()?.onKey(event);
        return;
      case "garage":
        if (!this.garage()?.onKey(event) && event.key === "Escape") {
          this.resume();
        }
        return;
      case "challenges":
        if (!this.challengesView()?.onKey(event) && event.key === "Escape") {
          this.resume();
        }
        return;
      case "options":
        if (!this.options()?.onKey(event) && event.key === "Escape") {
          this.resume();
        }
        return;
      default:
        if (event.key === "Escape" || event.key === "Enter") {
          event.preventDefault();
          this.resume();
        } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          this.cycle(event.key === "ArrowRight" ? 1 : -1);
        }
    }
  }
}
