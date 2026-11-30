import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { GameMode } from "../../engine/models/rules";

const CONTENTS: Partial<Record<GameMode, { title: string; text: string[] }>> = {
  [GameMode.race]: {
    title: "Course",
    text: [
      "Des courses en plusieurs tours contre des pilotes IA.",
      "Classement en direct, meilleur tour, cylindrées 50cc à 200cc.",
    ],
  },
  [GameMode.challenge]: {
    title: "Défis",
    text: [
      "Des objectifs à remplir sur chaque circuit :",
      "battre un chrono, ramasser des objets, finir sans toucher un mur…",
    ],
  },
};

/** Placeholder of a mode in development. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-coming-soon",
  templateUrl: "./coming-soon.component.html",
  styleUrls: ["./coming-soon.component.scss"],
  imports: [RouterLink],
})
export class ComingSoonComponent {
  /** Route data */
  readonly mode = input.required<GameMode>();

  readonly content = computed(() => CONTENTS[this.mode()]);
}
