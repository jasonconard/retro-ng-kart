import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  viewChildren,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { GameMode } from "../../engine/models/rules";

interface MenuEntry {
  label: string;
  description: string;
  link: string[];
  soon?: boolean;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-title",
  templateUrl: "./title.component.html",
  styleUrls: ["./title.component.scss"],
  imports: [RouterLink],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class TitleComponent {
  readonly entries: MenuEntry[] = [
    {
      label: "Course",
      description: "Affronte les IA sur plusieurs tours",
      link: ["/course"],
      soon: true,
    },
    {
      label: "Défis",
      description: "Des objectifs à remplir sur chaque circuit",
      link: ["/defis"],
      soon: true,
    },
    {
      label: "Sandbox",
      description: "Roule librement dans la ville",
      link: ["/pilote", GameMode.sandbox],
    },
  ];

  private readonly buttons =
    viewChildren<ElementRef<HTMLAnchorElement>>("menuButton");

  constructor() {
    // Sandbox (the only playable mode for now) selected first
    afterNextRender(() => this.buttons().at(-1)?.nativeElement.focus());
  }

  /** Up / down arrows move between the menu entries */
  onKeydown(event: KeyboardEvent) {
    const buttons = this.buttons().map((ref) => ref.nativeElement);
    const index = buttons.indexOf(document.activeElement as HTMLAnchorElement);
    let next = -1;
    if (event.key === "ArrowDown") {
      next = (index + 1) % buttons.length;
    } else if (event.key === "ArrowUp") {
      next = (index - 1 + buttons.length) % buttons.length;
    }
    if (next >= 0) {
      event.preventDefault();
      buttons[next].focus();
    }
  }
}
