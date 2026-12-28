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
import { KeyCapComponent } from "../../shared/pad-key/pad-key.component";
import { RrLogoComponent } from "../../shared/rr-logo/rr-logo.component";
import { GarageBoardComponent } from "./garage-board.component";

/**
 * The garage's page (Roam Riders): the first launch after the title screen, and the
 * island's garage building. Its board, a title, the key help and « En route pour l'île ».
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-workshop",
  template: `<div class="workshop">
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
        <span><app-key-cap [key]="hint.key" />{{ hint.label }}</span>
      }
      <span><app-key-cap key="↵" />{{ "garage.go" | t }}</span>
    </footer>
  </div>`,
  styles: `
    @use "../../../styles/rr" as *;
    :host {
      display: block;
      height: 100%;
    }
    .workshop {
      display: flex;
      flex-direction: column;
      height: 100%;
      background: $rr-bg;
      color: $rr-text;
      font-family: $rr-font;
    }
    .top {
      display: flex;
      flex: none;
      align-items: center;
      gap: 20px;
      box-sizing: border-box;
      height: calc(96px + var(--safe-top));
      padding: var(--safe-top) max(56px, var(--safe-right)) 0
        max(56px, var(--safe-left));
      border-bottom: 2px solid $rr-gold;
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
      gap: 8px 32px;
      padding: 12px max(56px, var(--safe-right)) max(16px, var(--safe-bottom))
        max(56px, var(--safe-left));
      color: $rr-text-2;
      font-size: 16px;
      font-weight: 600;
      span {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
    }
    @media (max-width: 1720px) {
      .top {
        height: calc(72px + var(--safe-top));
        padding-right: max(20px, var(--safe-right));
        padding-left: max(20px, var(--safe-left));
      }
      h1 {
        font-size: 26px;
      }
      .hints {
        padding-right: max(20px, var(--safe-right));
        padding-left: max(20px, var(--safe-left));
        font-size: 15px;
      }
    }
    @media (max-width: 760px), (max-height: 520px) {
      .workshop {
        box-sizing: border-box;
        padding-bottom: var(--safe-bottom);
      }
      .top {
        height: calc(48px + var(--safe-top));
        padding-right: max(12px, var(--safe-right));
        padding-left: max(12px, var(--safe-left));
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
    KeyCapComponent,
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
