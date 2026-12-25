import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  viewChild,
} from "@angular/core";
import {
  DEEP_CHESTS,
  DEEP_SIZE,
  shownLifts,
} from "../../../engine/hub/deep/deep-layout";
import { START_ARCH } from "../../../engine/hub/deep/city/city-course";
import { DEEP_PAGES } from "../../../engine/hub/deep/deep-lore";
import {
  deepMapImage,
  drawArrow,
  drawGate,
  drawStart,
  namedZones,
} from "../../../engine/hub/deep/deep-map";
import { roundMedal } from "../../../engine/hub/deep/deep-race";
import { DeepService } from "../../../engine/hub/deep/deep.service";
import { HubService } from "../../../engine/hub/hub.service";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";

/** Le dessin de la carte (px) */
const SIZE = 1080;

/**
 * L'onglet Carte au grand fond : son plan (les zones vues nommées, les colonnes de
 * bulles, le kart), ce qu'il reste à trouver, les pages du carnet des profondeurs
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-deep-map",
  imports: [TranslatePipe],
  template: `
    <div class="map">
      <canvas
        #canvas
        role="img"
        [attr.aria-label]="'hud.deep.map' | t"></canvas>
    </div>
    <div class="side">
      <section class="card">
        <span class="eyebrow">{{ "hud.deep.name" | t }}</span>
        <b class="place">{{ zone() }}</b>
        <p>
          {{
            "hud.deep.progress"
              | t
                : {
                    chests: deep.chests().size,
                    allChests: chests,
                    pages: deep.pages().size,
                    allPages: pages.length,
                  }
          }}
        </p>
        @if (deep.found().best; as best) {
          <p>
            {{ "hud.deep.best" | t: { time: best.toFixed(2) } }}{{ medal() }}
          </p>
        }
        <p class="note">{{ "hud.deep.wayOut" | t }}</p>
      </section>
      <section class="card">
        <span class="eyebrow">{{ "hud.deep.notebook" | t }}</span>
        @for (page of pages; track page.id) {
          <article [class.unknown]="!deep.pages().has(page.id)">
            @if (deep.pages().has(page.id)) {
              <b>{{ page.name }}</b>
              <p>{{ page.text }}</p>
            } @else {
              <b>???</b>
            }
          </article>
        }
      </section>
    </div>
  `,
  styleUrl: "./deep-map.component.scss",
})
export class DeepMapComponent {
  private readonly hub = inject(HubService);
  private readonly i18n = inject(I18nService);
  readonly deep = inject(DeepService);
  readonly pages = DEEP_PAGES;
  readonly chests = DEEP_CHESTS.length;
  readonly zone = computed(() => this.hub.hud().biome);
  readonly medal = computed(() => {
    const best = this.deep.found().best;
    const medal = best === null ? null : roundMedal(best);
    return medal ? ` · ${this.i18n.t(`hud.deep.medal.${medal}`)}` : "";
  });
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");

  constructor() {
    afterRenderEffect(() => this.draw(this.canvas().nativeElement));
  }

  private draw(canvas: HTMLCanvasElement) {
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    const ground = this.hub.deepGround();
    const at = this.hub.deepSpot();
    if (!ctx || !ground || !at) {
      return;
    }
    const zones = this.deep.zones();
    const k = SIZE / DEEP_SIZE;
    const image = deepMapImage(ground, zones.has("village"));
    if (image) {
      ctx.drawImage(image, 0, 0, SIZE, SIZE);
    }
    for (const gate of shownLifts(zones)) {
      drawGate(ctx, gate.u * k, gate.v * k, 15);
    }
    drawStart(ctx, START_ARCH.u * k, START_ARCH.v * k, 13);
    ctx.font = '800 25px "Exo 2", sans-serif';
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    const english = this.i18n.language() === "en";
    for (const zone of namedZones(zones)) {
      const name = english ? zone.nameEn : zone.name;
      const y = (zone.v + (zone.id === "village" ? 330 : -zone.r * 0.55)) * k;
      const half = ctx.measureText(name).width / 2 + 12;
      const x = Math.min(SIZE - half, Math.max(half, zone.u * k));
      ctx.lineWidth = 6;
      ctx.strokeStyle = "rgba(6, 18, 34, 0.85)";
      ctx.strokeText(name, x, y);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(name, x, y);
    }
    drawArrow(ctx, at.u * k, at.v * k, (at.rotation * Math.PI) / 180, 17);
  }
}
