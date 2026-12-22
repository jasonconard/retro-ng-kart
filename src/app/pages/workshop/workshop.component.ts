import {
  ChangeDetectionStrategy,
  Component,
  inject,
  viewChild,
} from "@angular/core";
import { Router } from "@angular/router";
import { GameMode } from "../../engine/models/rules";
import { MenuStateService } from "../../menu/menu-state.service";
import { IconComponent } from "../../menu/ui/icon.component";
import { TranslatePipe } from "../../shared/i18n/i18n.service";
import { RrLogoComponent } from "../../shared/rr-logo/rr-logo.component";
import { GarageBoardComponent } from "./garage-board.component";

/**
 * The garage's page (Roam Riders): the first launch after the title screen, and the
 * island's garage building. Its board, a title, the key help and « En route pour l'île ».
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-workshop",
  template: `
    <div
      class="workshop"
      style="
        background-image:
          linear-gradient(180deg, rgba(8, 18, 29, 0.82), rgba(8, 18, 29, 0.94)),
          url(assets/img/roam/workshop.webp);
      ">
      <header class="top">
        <app-rr-logo
          class="logo"
          [slogan]="false" />
        <h1>{{ "garage.title" | t }}</h1>
        <button
          type="button"
          class="go"
          data-sfx="confirm"
          (click)="go()">
          {{ "garage.go" | t }}<app-icon name="play" />
        </button>
      </header>
      <app-garage-board
        #garage
        class="board"
        (confirmed)="go()" />
      <footer
        class="hints"
        aria-hidden="true">
        @for (hint of garage.hints(); track hint.label) {
          <span
            ><kbd>{{
              hint.key === "Échap" ? ("garage2.key.esc" | t) : hint.key
            }}</kbd
            >{{ hint.label }}</span
          >
        }
        @if (
          !garage.effectsOpen() &&
          garage.row() !== "custom" &&
          garage.row() !== "pilot"
        ) {
          <span><kbd>↵</kbd>{{ "garage.hint.go" | t }}</span>
        }
      </footer>
    </div>
  `,
  styles: `
    @use "../../../styles/rr" as *;
    :host {
      display: block;
      height: 100%;
    }
    .workshop {
      display: flex;
      flex-direction: column;
      gap: 16px;
      height: 100%;
      padding: calc(var(--safe-top) + 18px) max(40px, var(--safe-right))
        max(16px, var(--safe-bottom)) max(40px, var(--safe-left));
      // (the picture is set in the template, from the game's base: see the title)
      background: $rr-bg center / cover no-repeat;
      color: $rr-text;
      font-family: $rr-font;
    }
    .top {
      display: flex;
      align-items: center;
      gap: 20px;
    }
    .logo {
      font-size: 22px;
    }
    h1 {
      @include rr-display(34px);
      @include rr-gold-text;
      flex: 1;
      margin: 0;
      text-transform: uppercase;
    }
    .go {
      @include rr-button-gold;
      font-size: 18px;
      app-icon {
        width: 20px;
        height: 20px;
      }
    }
    .board {
      flex: 1;
      min-height: 0;
    }
    .hints {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 24px;
      font-size: 14px;
      color: $rr-text-2;
      span {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      kbd {
        padding: 2px 8px;
        border-radius: 6px;
        background: #f2f6fa;
        color: #0b1622;
        font-family: $rr-font;
        font-size: 12px;
        font-weight: 900;
      }
    }
    @media (max-width: 1280px) {
      .workshop {
        padding-left: max(20px, var(--safe-left));
        padding-right: max(20px, var(--safe-right));
      }
      h1 {
        font-size: 26px;
      }
    }
    @media (max-width: 760px), (max-height: 520px) {
      .workshop {
        gap: 8px;
        padding: calc(var(--safe-top) + 8px) max(10px, var(--safe-right))
          max(8px, var(--safe-bottom)) max(10px, var(--safe-left));
      }
      .logo,
      .hints {
        display: none;
      }
      h1 {
        font-size: 22px;
      }
      .go {
        min-height: 40px;
        font-size: 14px;
      }
    }
  `,
  imports: [
    GarageBoardComponent,
    RrLogoComponent,
    IconComponent,
    TranslatePipe,
  ],
  host: {
    "(document:keydown)": "onKeydown($event)",
  },
})
export class WorkshopComponent {
  private readonly router = inject(Router);
  private readonly state = inject(MenuStateService);
  private readonly board = viewChild.required(GarageBoardComponent);

  constructor() {
    // (the island's loadout)
    this.state.mode.set(GameMode.hub);
  }

  /** To the island, the player remembered */
  go() {
    this.state.rememberPlayer();
    void this.router.navigate(["/hub"]);
  }

  onKeydown(event: KeyboardEvent) {
    if (this.board().onKey(event)) {
      event.preventDefault();
    }
  }
}
