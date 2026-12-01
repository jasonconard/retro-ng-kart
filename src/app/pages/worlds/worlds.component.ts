import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from "@angular/core";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import { WORLDS, WorldInfo, modeInfo } from "../../menu/catalog";
import { MenuStateService } from "../../menu/menu-state.service";
import { ProgressService } from "../../menu/progress.service";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { IconComponent } from "../../menu/ui/icon.component";

/** Stars to win in a world: 3 per challenge (the boss included) */
export const STARS_PER_WORLD = 27;

/** Challenge mode, step 1: the world. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-worlds",
  templateUrl: "./worlds.component.html",
  styleUrls: ["./worlds.component.scss"],
  imports: [MenuScreenComponent, IconComponent],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class WorldsComponent {
  private router = inject(Router);
  private state = inject(MenuStateService);
  readonly progress = inject(ProgressService);

  readonly info = modeInfo(GameMode.challenge);
  readonly worlds = WORLDS;
  readonly totalStars = WORLDS.length * STARS_PER_WORLD;
  readonly starsPerWorld = STARS_PER_WORLD;
  readonly world = computed(
    () => WORLDS.find((world) => world.id === this.state.worldId()) ?? WORLDS[0]
  );
  readonly keys = [
    { key: "← →", label: "Choisir" },
    { key: "↵", label: "Valider" },
    { key: "Échap", label: "Retour" },
  ];

  constructor() {
    this.state.mode.set(GameMode.challenge);
  }

  select(world: WorldInfo) {
    this.state.worldId.set(world.id);
  }

  /** Its circuit exists and the previous boss is beaten */
  isOpen(world: WorldInfo): boolean {
    return !!world.circuitId && this.progress.isWorldOpen(world);
  }

  confirm() {
    if (this.isOpen(this.world())) {
      this.router.navigate(["/defis", this.world().id]);
    }
  }

  back() {
    this.router.navigate(["/"]);
  }

  /** The previous world unlocks this one */
  unlockText(world: WorldInfo): string {
    if (!world.circuitId) {
      return "";
    }
    const previous = WORLDS[WORLDS.indexOf(world) - 1];
    return previous ? `Bats ${previous.boss.name.replace("Duel : ", "")}` : "";
  }

  onKeydown(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) {
      event.preventDefault();
      const next = WORLDS[WORLDS.indexOf(this.world()) + step];
      if (next) {
        this.select(next);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.confirm();
    } else if (event.key === "Escape") {
      this.back();
    }
  }
}
