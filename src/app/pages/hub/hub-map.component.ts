import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { HubService } from "../../engine/hub/hub.service";

const SITE_COLORS = { race: "#ec3c78", arena: "#45c8ff", village: "#ffd640" };
/** How long the "can't go there" message stays (ms) */
const REFUSED_TIME = 1600;

/**
 * The whole island's map (M): the races, the arenas, the village with their names, the
 * kart. A click (a tap) on the map takes the kart there, unless it is water.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-map",
  template: `
    <div
      class="panel"
      (click)="$event.stopPropagation()">
      <header>
        <span class="eyebrow">Carte</span>
        <b>{{ focus()?.name ?? hub.islandInfo()?.name }}</b>
        <span class="hint"
          >Clique sur un endroit pour y aller · M ou Échap pour
          {{ focus() ? "revenir au carnet" : "fermer" }}</span
        >
      </header>
      <canvas
        #canvas
        (click)="go($event)"
        (pointermove)="hover($event)"
        (pointerleave)="cursor.set(null)"></canvas>
      @if (message(); as text) {
        <div class="message">{{ text }}</div>
      }
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: 60;
      display: grid;
      place-items: center;
      background: rgba(10, 6, 20, 0.55);
    }
    .panel {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border-radius: 14px;
      background: rgba(20, 14, 34, 0.92);
      border: 2px solid rgba(255, 255, 255, 0.25);
      box-shadow: 0 8px 0 rgba(10, 6, 20, 0.5);
    }
    header {
      display: flex;
      align-items: baseline;
      gap: 12px;
      color: #fff;
    }
    .eyebrow {
      color: #ff5fa8;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
    }
    .hint {
      margin-left: auto;
      font-size: 12px;
      opacity: 0.7;
    }
    canvas {
      display: block;
      width: min(90vw, calc((84vh - 60px) * 1.4));
      aspect-ratio: 1.4;
      border-radius: 8px;
      cursor: crosshair;
      touch-action: none;
    }
    .message {
      position: absolute;
      left: 50%;
      bottom: 28px;
      transform: translateX(-50%);
      padding: 8px 14px;
      border-radius: 8px;
      background: rgba(10, 6, 20, 0.85);
      color: #fff;
      font-size: 14px;
      pointer-events: none;
    }
  `,
})
export class HubMapComponent implements OnDestroy {
  readonly hub = inject(HubService);
  /** A place to show (the notebook's « Voir sur la carte »): marked, named */
  readonly focus = input<{ x: number; y: number; name: string } | null>(null);
  /** The map is to close (the kart taken somewhere, or nothing) */
  readonly closed = output<void>();
  readonly message = signal<string | null>(null);
  readonly cursor = signal<[number, number] | null>(null);
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");
  private image: HTMLImageElement | null = null;
  private frame = 0;
  private messageTimer: ReturnType<typeof setTimeout> | null = null;
  private busy = false;

  constructor() {
    afterNextRender(() => {
      const canvas = this.canvas().nativeElement;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      this.frame = requestAnimationFrame(this.draw);
    });
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
    if (this.messageTimer) {
      clearTimeout(this.messageTimer);
    }
  }

  /** A point of the canvas (CSS px from its corner) as map px */
  private toMap(event: MouseEvent): [number, number] | null {
    const info = this.hub.islandInfo();
    if (!info) {
      return null;
    }
    const rect = this.canvas().nativeElement.getBoundingClientRect();
    const width = (info.cols - 1) * info.cell;
    const height = (info.rows - 1) * info.cell;
    return [
      ((event.clientX - rect.left) / rect.width) * width,
      ((event.clientY - rect.top) / rect.height) * height,
    ];
  }

  hover(event: PointerEvent) {
    this.cursor.set(this.toMap(event));
  }

  async go(event: MouseEvent) {
    const point = this.toMap(event);
    if (!point || this.busy) {
      return;
    }
    this.busy = true;
    const spot = await this.hub.teleport(point[0], point[1]);
    this.busy = false;
    if (spot) {
      this.closed.emit();
      return;
    }
    this.message.set("Impossible d'aller là : de l'eau");
    if (this.messageTimer) {
      clearTimeout(this.messageTimer);
    }
    this.messageTimer = setTimeout(() => this.message.set(null), REFUSED_TIME);
  }

  private readonly draw = () => {
    this.frame = requestAnimationFrame(this.draw);
    const info = this.hub.islandInfo();
    const at = this.hub.position();
    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext("2d");
    if (!info || !at || !ctx) {
      return;
    }
    if (!this.image) {
      this.image = new Image();
      this.image.src = this.hub.islandAsset(info.minimap);
    }
    const w = canvas.width;
    const h = canvas.height;
    const scale = w / ((info.cols - 1) * info.cell);
    ctx.fillStyle = "#2a5f99";
    ctx.fillRect(0, 0, w, h);
    if (this.image.complete && this.image.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.image, 0, 0, w, h);
    }
    const unit = w / 900;
    // The sites: a dot, their name
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.font = `bold ${Math.round(11 * unit)}px sans-serif`;
    for (const site of info.sites) {
      const sx = site.x * scale;
      const sy = site.y * scale;
      ctx.beginPath();
      ctx.arc(sx, sy, 6 * unit, 0, Math.PI * 2);
      ctx.fillStyle = SITE_COLORS[site.kind];
      ctx.fill();
      ctx.lineWidth = 2 * unit;
      ctx.strokeStyle = "#140c1e";
      ctx.stroke();
      ctx.lineWidth = 3 * unit;
      ctx.strokeStyle = "rgba(20, 12, 30, 0.85)";
      ctx.strokeText(site.name, sx, sy - 8 * unit);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(site.name, sx, sy - 8 * unit);
    }
    // The notebook's place: a pulsing ring, its name
    const focus = this.focus();
    if (focus) {
      const fx = focus.x * scale;
      const fy = focus.y * scale;
      const pulse = 1 + 0.25 * Math.sin(performance.now() / 180);
      ctx.beginPath();
      ctx.arc(fx, fy, 16 * unit * pulse, 0, Math.PI * 2);
      ctx.lineWidth = 4 * unit;
      ctx.strokeStyle = "#ffc83d";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx, fy, 7 * unit, 0, Math.PI * 2);
      ctx.fillStyle = "#ff4fa0";
      ctx.fill();
      ctx.lineWidth = 2.5 * unit;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      ctx.font = `bold ${Math.round(15 * unit)}px sans-serif`;
      ctx.lineWidth = 4 * unit;
      ctx.strokeStyle = "rgba(20, 12, 30, 0.9)";
      ctx.strokeText(focus.name, fx, fy - 22 * unit);
      ctx.fillStyle = "#ffc83d";
      ctx.fillText(focus.name, fx, fy - 22 * unit);
    }
    // Where the pointer is
    const cursor = this.cursor();
    if (cursor) {
      const cx = cursor[0] * scale;
      const cy = cursor[1] * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, 9 * unit, 0, Math.PI * 2);
      ctx.lineWidth = 2 * unit;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    }
    // The kart: an arrow its way (rotation 0: south, 90: east)
    const angle = (at.rotation * Math.PI) / 180;
    const dx = Math.sin(angle);
    const dy = Math.cos(angle);
    const kx = at.x * scale;
    const ky = at.y * scale;
    const r = 9 * unit;
    ctx.beginPath();
    ctx.moveTo(kx + dx * r * 1.4, ky + dy * r * 1.4);
    ctx.lineTo(kx - dx * r + dy * r * 0.8, ky - dy * r - dx * r * 0.8);
    ctx.lineTo(kx - dx * r * 0.4, ky - dy * r * 0.4);
    ctx.lineTo(kx - dx * r - dy * r * 0.8, ky - dy * r + dx * r * 0.8);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 2 * unit;
    ctx.strokeStyle = "#ff4fa0";
    ctx.stroke();
  };
}
