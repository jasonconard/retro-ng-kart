import { CarnetService } from "../../engine/hub/carnet/carnet.service";
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  inject,
  viewChild,
} from "@angular/core";
import { HubService } from "../../engine/hub/hub.service";
import { MultiService } from "../../engine/multi/multi.service";
import { ChallengeService } from "../../engine/hub/challenges/challenge.service";
import { IslandSite } from "../../engine/hub/island";
import { ProgressionService } from "../../engine/hub/progression/progression.service";
import { SCHOOL_SITE } from "../../engine/hub/school/exam-specs";
import { siteMapSpot } from "./hub-map/map-poi";
import { SettingsService } from "../../shared/services/settings.service";
import {
  HubRaceMapFrame,
  HubRaceMapKart,
  drawRaceMapArena,
  drawRaceMapFlooded,
  drawRaceMapKarts,
  drawRaceMapMarkers,
  drawRaceMapTrack,
  frameRaceMap,
  projectRaceMap,
} from "../../engine/hub/race/hub-race-map";
import {
  deepMapImage,
  drawArrow,
  drawGate,
  drawStart,
} from "../../engine/hub/deep/deep-map";
import { START_ARCH } from "../../engine/hub/deep/city/city-course";
import { DEEP_SIZE, shownLifts } from "../../engine/hub/deep/deep-layout";
import { DeepService } from "../../engine/hub/deep/deep.service";
import type { MinimapPaint } from "../../engine/arena/arena-mode";

/** The map shown around the kart: this many map px from its center to its edge */
const VIEW_RADIUS = 3200;
/** ... et au grand fond */
const DEEP_VIEW = 620;
/** Canvas size (CSS px) */
const SIZE = 168;
/** The sites' dots: the races' entrances pink, the village gold, a place green */
const SITE_DOTS: Record<IslandSite["kind"], string> = {
  race: "#ec3c78",
  arena: "#ec3c78",
  village: "#ffd640",
  place: "#9be07a",
};
/** The weapons school's dot, the open relays' (the big map's colours) */
const SCHOOL_DOT = "#e8732c";
const RELAY_DOT = "#7a6cff";

/**
 * The island's map around the kart, scrolling with it, north up or turning with the
 * kart (the setting minimapTurn: its way up), the north's « N » on the rim: the races'
 * entrances (pink, the village gold, a place green) and the kart (an arrow its way);
 * an online party's other players, a dot of their colour (on the rim when farther).
 * While a race is run on the island: that race's mini-map instead (its track, a dot
 * per kart).
 */
/** The Peinture's paint on the mini-map: drawn again at most this often (ms) */
const PAINT_EVERY = 250;
/** A cell's colour: blank, the blues', the reds' (RGBA) */
const PAINT_RGB: readonly (readonly number[])[] = [
  [0, 0, 0, 0],
  [46, 111, 224, 220],
  [217, 52, 69, 220],
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-minimap",
  template: `<canvas #canvas></canvas>`,
  styles: `
    :host {
      display: block;
      width: ${SIZE}px;
      height: ${SIZE}px;
      border: 3px solid rgba(255, 255, 255, 0.55);
      border-radius: 50%;
      overflow: hidden;
      background: #2a5f99;
      box-shadow: 0 4px 0 rgba(10, 6, 20, 0.45);
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class HubMinimapComponent implements OnDestroy {
  private readonly carnet = inject(CarnetService);
  private hub = inject(HubService);
  private multi = inject(MultiService);
  private readonly challenges = inject(ChallengeService);
  private readonly progression = inject(ProgressionService);
  private settings = inject(SettingsService).settings;
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");
  private image: HTMLImageElement | null = null;
  private readonly deep = inject(DeepService);
  /** La carte du grand fond, dessinée une fois (encore, le village trouvé) */
  private deepImage: { image: HTMLCanvasElement; village: boolean } | null =
    null;
  private frame = 0;
  /** The race's track drawn once (its circuit's id), the karts' dots reused */
  private raceTrack: {
    id: string;
    image: HTMLCanvasElement;
    frame: HubRaceMapFrame;
  } | null = null;
  private readonly raceKarts: HubRaceMapKart[] = [];
  /** The drivers' heads (their id), each loaded once */
  private readonly heads = new Map<string, HTMLImageElement>();
  /**
   * The Peinture's paint (its grid's cells, a pixel each), drawn again when painted,
   * at most every PAINT_EVERY ms
   */
  private paint: {
    canvas: HTMLCanvasElement;
    image: ImageData;
    version: number;
    at: number;
  } | null = null;

  constructor() {
    afterNextRender(() => {
      const canvas = this.canvas().nativeElement;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = SIZE * ratio;
      canvas.height = SIZE * ratio;
      this.frame = requestAnimationFrame(this.draw);
    });
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
  }

  private readonly draw = () => {
    this.frame = requestAnimationFrame(this.draw);
    const info = this.hub.islandInfo();
    const at = this.hub.position(true);
    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext("2d");
    if (!info || !at || !ctx) {
      return;
    }
    const race = this.hub.raceMap();
    if (race) {
      this.drawRace(ctx, canvas, race);
      return;
    }
    this.raceTrack = null;
    const deep = this.hub.deepSpot();
    if (deep) {
      this.drawDeep(ctx, canvas.width, deep);
      return;
    }
    if (!this.image) {
      this.image = new Image();
      this.image.src = this.hub.islandAsset(info.minimap);
    }
    const w = canvas.width;
    const c = w / 2;
    const scale = w / (VIEW_RADIUS * 2);
    const heading = (at.rotation * Math.PI) / 180;
    // (turning with the kart: the map turned about the kart, its way up — the
    // rotation 0 is south, so heading − π)
    const turn = this.settings().minimapTurn === "kart" ? heading - Math.PI : 0;
    ctx.fillStyle = "#2a5f99";
    ctx.fillRect(0, 0, w, w);
    ctx.save();
    if (turn) {
      ctx.translate(c, c);
      ctx.rotate(turn);
      ctx.translate(-c, -c);
    }
    // (turned: the square drawn wider, its corners never bare)
    const reach = turn ? VIEW_RADIUS * Math.SQRT2 : VIEW_RADIUS;
    const pad = (reach - VIEW_RADIUS) * scale;
    if (this.image.complete && this.image.naturalWidth > 0) {
      const s = info.minimapScale;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        this.image,
        (at.x - reach) / s,
        (at.y - reach) / s,
        (reach * 2) / s,
        (reach * 2) / s,
        -pad,
        -pad,
        w + pad * 2,
        w + pad * 2
      );
    }
    const toCanvas = (x: number, y: number): [number, number] => [
      (x - at.x + VIEW_RADIUS) * scale,
      (y - at.y + VIEW_RADIUS) * scale,
    ];
    const dot = (x: number, y: number, color: string) => {
      const [sx, sy] = toCanvas(x, y);
      if (Math.hypot(sx - c, sy - c) > c + 10) {
        return;
      }
      ctx.beginPath();
      ctx.arc(sx, sy, w * 0.035, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = w * 0.012;
      ctx.strokeStyle = "#140c1e";
      ctx.stroke();
    };
    const found = this.carnet.places();
    for (const site of info.sites) {
      if (site.secret && !(site.secret in found)) {
        continue;
      }
      const spot = siteMapSpot(info, site);
      dot(spot.x, spot.y, SITE_DOTS[site.kind]);
    }
    // (the weapons school's range, the zones' relays open)
    dot(SCHOOL_SITE.x, SCHOOL_SITE.y, SCHOOL_DOT);
    for (const zone of this.progression.openRelays()) {
      const relay = this.progression.relayOf(zone);
      if (relay) {
        dot(relay.x, relay.y, RELAY_DOT);
      }
    }
    // An online party's players: their colour's dot (farther: on the rim, smaller)
    if (this.multi.active()) {
      for (const spot of this.multi.spots()) {
        let [sx, sy] = toCanvas(spot.x, spot.y);
        const dx = sx - c;
        const dy = sy - c;
        const far = Math.hypot(dx, dy) > c * 0.86;
        if (far) {
          const k = (c * 0.86) / Math.hypot(dx, dy);
          sx = c + dx * k;
          sy = c + dy * k;
        }
        ctx.beginPath();
        ctx.arc(sx, sy, w * (far ? 0.035 : 0.05), 0, Math.PI * 2);
        ctx.fillStyle = spot.color;
        ctx.fill();
        ctx.lineWidth = w * 0.014;
        ctx.strokeStyle = "#140c1e";
        ctx.stroke();
      }
    }
    // The open boss's arena: a red sign with a pulsing wave (out of sight: on the rim)
    const boss = this.challenges.bossGuide();
    if (boss) {
      let [bx, by] = toCanvas(boss.x, boss.y);
      const far = Math.hypot(bx - c, by - c);
      if (far > c * 0.8) {
        bx = c + ((bx - c) * c * 0.8) / far;
        by = c + ((by - c) * c * 0.8) / far;
      }
      this.drawBossSign(ctx, w, bx, by, turn);
    }
    ctx.restore();
    this.drawNorth(ctx, w, turn);
    // The kart: an arrow its way (rotation 0: south, 90: east; turned: up)
    const angle = turn ? Math.PI : heading;
    const dx = Math.sin(angle);
    const dy = Math.cos(angle);
    const r = w * 0.06;
    ctx.beginPath();
    ctx.moveTo(c + dx * r * 1.4, c + dy * r * 1.4);
    ctx.lineTo(c - dx * r + dy * r * 0.8, c - dy * r - dx * r * 0.8);
    ctx.lineTo(c - dx * r * 0.4, c - dy * r * 0.4);
    ctx.lineTo(c - dx * r - dy * r * 0.8, c - dy * r + dx * r * 0.8);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = w * 0.014;
    ctx.strokeStyle = "#ff4fa0";
    ctx.stroke();
  };

  /** Le grand fond : sa carte autour du kart, ses colonnes de bulles */
  private drawDeep(
    ctx: CanvasRenderingContext2D,
    w: number,
    at: { u: number; v: number; rotation: number }
  ) {
    const village = this.deep.zones().has("village");
    if (this.deepImage?.village !== village) {
      const ground = this.hub.deepGround();
      const image = ground ? deepMapImage(ground, village) : null;
      this.deepImage = image ? { image, village } : null;
    }
    const c = w / 2;
    const scale = w / (DEEP_VIEW * 2);
    const heading = (at.rotation * Math.PI) / 180;
    const turn = this.settings().minimapTurn === "kart" ? heading - Math.PI : 0;
    ctx.fillStyle = "#1e2c42";
    ctx.fillRect(0, 0, w, w);
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(turn);
    if (this.deepImage) {
      const size = DEEP_SIZE * scale;
      ctx.drawImage(
        this.deepImage.image,
        -at.u * scale,
        -at.v * scale,
        size,
        size
      );
    }
    drawStart(
      ctx,
      (START_ARCH.u - at.u) * scale,
      (START_ARCH.v - at.v) * scale,
      w * 0.04
    );
    for (const gate of shownLifts(this.deep.zones())) {
      // (hors de vue : sur le bord, plus petite)
      const x = (gate.u - at.u) * scale;
      const y = (gate.v - at.v) * scale;
      const d = Math.hypot(x, y);
      const far = d > c * 0.84;
      const k = far ? (c * 0.84) / d : 1;
      drawGate(ctx, x * k, y * k, w * (far ? 0.03 : 0.05));
    }
    ctx.restore();
    this.drawNorth(ctx, w, turn);
    drawArrow(ctx, c, c, turn ? Math.PI : heading, w * 0.06);
  }

  /** The north: an « N » in a dark round on the rim, where the north is */
  /** A boss's sign at (x, y): its wave, its red rounded square, a skull */
  private drawBossSign(
    ctx: CanvasRenderingContext2D,
    w: number,
    x: number,
    y: number,
    turn: number
  ) {
    const pulse = (performance.now() / 1400) % 1;
    const unit = w / 88;
    ctx.save();
    ctx.translate(x, y);
    // (upright whatever the map's turn)
    ctx.rotate(-turn);
    ctx.beginPath();
    ctx.arc(0, 0, (8 + 10 * pulse) * unit, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 79, 94, ${0.2 * (1 - pulse)})`;
    ctx.fill();
    ctx.lineWidth = 1.5 * unit;
    ctx.strokeStyle = `rgba(255, 79, 94, ${1 - pulse})`;
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-7 * unit, -7 * unit, 14 * unit, 14 * unit, 7 * unit);
    ctx.fillStyle = "#ff4f5e";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    // (a little skull)
    ctx.beginPath();
    ctx.arc(0, -0.8 * unit, 3.3 * unit, 0, Math.PI * 2);
    ctx.rect(-2 * unit, 1 * unit, 4 * unit, 2.6 * unit);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.fillStyle = "#ff4f5e";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 1.3 * unit, -0.8 * unit, 0.9 * unit, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawNorth(ctx: CanvasRenderingContext2D, w: number, turn: number) {
    const c = w / 2;
    const r = w * 0.052;
    // (against the edge, under the gold ring)
    const rim = c - r - w * 0.008;
    // (north, (0, −1) on the map, turned as the map is)
    const x = c + Math.sin(turn) * rim;
    const y = c - Math.cos(turn) * rim;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#08121d";
    ctx.fill();
    ctx.lineWidth = w * 0.01;
    ctx.strokeStyle = "#ffc83d";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${Math.round(r * 1.25)}px "Exo 2", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("N", x, y + r * 0.06);
  }

  /** The Peinture's paint over the arena's floor (its grid's cells as pixels) */
  private drawPaint(
    ctx: CanvasRenderingContext2D,
    frame: HubRaceMapFrame,
    grid: MinimapPaint
  ) {
    const { size } = grid;
    let paint = this.paint;
    if (paint?.canvas.width !== size) {
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const image = new ImageData(size, size);
      paint = this.paint = { canvas, image, version: -1, at: -Infinity };
    }
    const now = performance.now();
    if (paint.version !== grid.version && now - paint.at >= PAINT_EVERY) {
      paint.version = grid.version;
      paint.at = now;
      const data = paint.image.data;
      const owner = grid.owner;
      // index loop on purpose: entries() would allocate per cell, every redraw
      // eslint-disable-next-line unicorn/no-for-loop
      for (let i = 0; i < owner.length; i++) {
        const color = PAINT_RGB[owner[i]];
        const k = i * 4;
        data[k] = color[0];
        data[k + 1] = color[1];
        data[k + 2] = color[2];
        data[k + 3] = color[3];
      }
      paint.canvas.getContext("2d")?.putImageData(paint.image, 0, 0);
    }
    const [x0, y0] = projectRaceMap(frame, grid.x0, grid.y0);
    const side = size * grid.cell * frame.scale;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(paint.canvas, x0, y0, side, side);
  }

  /** A race on the island: its track (drawn once), its karts where they are */
  private drawRace(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    race: NonNullable<ReturnType<HubService["raceMap"]>>
  ) {
    const { course } = race;
    // (a battle: the karts knocked out have left the arena)
    const racers = race.racers.filter((racer) => racer.outAt < 0);
    let track = this.raceTrack;
    if (track?.id !== course.id || track.image.width !== canvas.width) {
      // (as it is seen: up the gorge's wall on its face, not in its sheet)
      const line = course.mapLine ?? course.racingLine.points;
      const frame = frameRaceMap(line, canvas.width);
      const image = document.createElement("canvas");
      image.width = canvas.width;
      image.height = canvas.width;
      const background = image.getContext("2d");
      if (background && race.arena) {
        // (an arena's battle: its floor under the dome, its boxes' places)
        drawRaceMapArena(background, frame, line, race.arena.itemSpots);
      } else if (background) {
        drawRaceMapTrack(
          background,
          frame,
          line,
          course.checkpoints.at(-1) ?? null,
          course.over
        );
      }
      track = this.raceTrack = { id: course.id, image, frame };
    }
    ctx.drawImage(track.image, 0, 0);
    const paint = race.game?.minimapPaint?.() ?? null;
    if (paint) {
      this.drawPaint(ctx, track.frame, paint);
    }
    // (Lava Works' low lane under the rising lava: red while it is covered)
    const flooded = race.arena ? null : this.hub.raceFlooded();
    if (flooded) {
      drawRaceMapFlooded(
        ctx,
        track.frame,
        course.mapLine ?? course.racingLine.points,
        flooded[0],
        flooded[1]
      );
    }
    const karts = this.raceKarts;
    karts.length = racers.length;
    racers.forEach((racer, i) => {
      const kart = (karts[i] ??= {
        x: 0,
        y: 0,
        color: null,
        head: null,
        player: false,
      });
      const id = racer.driver.id;
      let head = this.heads.get(id);
      if (!head) {
        head = new Image();
        head.src = `assets/players/${id}/head.png`;
        this.heads.set(id, head);
      }
      kart.head = head;
      const seen = this.hub.raceSeen(racer);
      kart.x = seen.x;
      kart.y = seen.y;
      // (an arena's game: a team's colour, the bomb's holder, the contaminated)
      kart.color =
        race.game?.minimapColor?.(racer) ?? (racer.driver.mainColor || null);
      kart.player = racer === race.racers[0];
    });
    const game = race.game;
    if (game?.minimapMarkers) {
      const now = performance.now();
      drawRaceMapMarkers(ctx, track.frame, game.minimapMarkers(now), now);
    }
    drawRaceMapKarts(ctx, track.frame, karts);
  }
}
