import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import { modeInfo } from "../../menu/catalog";
import { MenuScreenComponent } from "../../menu/ui/menu-screen.component";
import { IconComponent } from "../../menu/ui/icon.component";

interface Content {
  title: string;
  icon: string;
  text: string[];
  /** Back to the previous menu */
  back: (world?: string) => string[];
}

const CONTENTS: Partial<Record<GameMode, Content>> = {
  [GameMode.challenge]: {
    title: "Défis",
    icon: "trophy",
    text: [
      "Les défis arrivent bientôt :",
      "battre un chrono, ramasser des pièces, finir sans toucher un mur…",
    ],
    back: (world) => (world ? ["/defis", world] : ["/defis"]),
  },
  [GameMode.arena]: {
    title: "Arène",
    icon: "swords",
    text: [
      "Les combats en arène arrivent bientôt :",
      "ballons, objets et coups bas, le dernier debout gagne.",
    ],
    back: () => ["/circuit", GameMode.arena],
  },
};

/** Placeholder of a mode in development. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-coming-soon",
  templateUrl: "./coming-soon.component.html",
  styleUrls: ["./coming-soon.component.scss"],
  imports: [MenuScreenComponent, IconComponent],
  host: {
    "(document:keydown.escape)": "back()",
  },
})
export class ComingSoonComponent {
  private router = inject(Router);

  /** Route data */
  readonly mode = input.required<GameMode>();
  /** Route parameter (challenges) */
  readonly world = input<string>();

  readonly content = computed(() => CONTENTS[this.mode()]);
  readonly info = computed(() => modeInfo(this.mode()));

  back() {
    this.router.navigate(this.content()?.back(this.world()) ?? ["/"]);
  }

  home() {
    this.router.navigate(["/"]);
  }
}
