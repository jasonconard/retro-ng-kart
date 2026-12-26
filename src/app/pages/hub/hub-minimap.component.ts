import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  viewChild,
} from "@angular/core";
import type { IslandInfo } from "../../engine/hub/island";
import { HubService } from "../../engine/hub/hub.service";
import { MultiService } from "../../engine/multi/multi.service";
import { ChallengeService } from "../../engine/hub/challenges/challenge.service";
import { AloftService } from "../../engine/hub/aloft/aloft.service";
import { ArchipelService } from "../../engine/hub/archipel/archipel.service";
import { QuestService } from "../../engine/hub/quests/quest.service";
import {
  PRELUDE_PLACES,
  insidePrelude,
} from "../../engine/hub/prelude/prelude-catalog";
import { PreludeService } from "../../engine/hub/prelude/prelude.service";
import { POI_COLORS, POI_ICONS } from "./hub-map/map-icons";
import { MapPointsService } from "./hub-map/map-points.service";
import type { MapPoi, PoiKind } from "./hub-map/map-poi";
import { SEA } from "./hub-map/map-tiles";
import { MiniBackdrop } from "./hub-map/mini-backdrop";
import { MiniInterior } from "./hub-map/mini-interior";
import { miniPois } from "./hub-map/mini-pois";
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
/** Une icône (px CSS), l'écart entre deux (px de carte : elles ne se touchent pas) */
const ICON = 15;
const ICON_APART = 620;
/** Le défi suivi, le boss ouvert : jamais plus loin du milieu (part du rayon) */
const RIM = 0.8;
/** Autour d'un plan : la roche */
const INSIDE = "#151c2c";

/**
 * The island's map around the kart, scrolling with it, north up or turning with the
 * kart (the setting minimapTurn: its way up), the north's « N » on the rim. The pause's
 * painted map and its rules (hub-map/): the same tiles, borders and icons, the kinds its
 * legend hides hidden here too, the secrets once found; the challenge followed always
 * shown (on the rim when farther). Under a roof: the plan of the floor the kart is on
 * (engine/hub/interiors/), its ways out and its climbs. An online party's other
 * players, a dot of their colour (on the rim when farther).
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
  private hub = inject(HubService);
  private multi = inject(MultiService);
  private readonly challenges = inject(ChallengeService);
  private readonly points = inject(MapPointsService);
  private readonly prelude = inject(PreludeService);
  private readonly aloft = inject(AloftService);
  private readonly archipel = inject(ArchipelService);
  private readonly quests = inject(QuestService);
  private settings = inject(SettingsService).settings;
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");
  private backdrop: MiniBackdrop | null = null;
  private readonly interior = new MiniInterior();
  /** Les icônes à montrer : choisies quand les points changent, pas à chaque image */
  private readonly icons = computed(() => {
    const veiled = this.prelude.active();
    return miniPois(
      veiled
        ? this.points.pois().filter((poi) => insidePrelude(poi.x, poi.y))
        : this.points.pois(),
      this.points.hidden(),
      this.points.trackedId(),
      ICON_APART
    );
  });
  private readonly sprites = new Map<PoiKind, HTMLCanvasElement>();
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
    // (un filtre de la légende, un trésor du ciel, la fin du prélude : le fond refait)
    effect(() => {
      this.points.hidden();
      this.aloft.chests();
      this.prelude.active();
      this.archipel.sketches();
      this.backdrop?.touch();
    });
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
    this.backdrop?.dispose();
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
    const w = canvas.width;
    const c = w / 2;
    const plan = this.hub.interior();
    const radius = plan?.view ?? VIEW_RADIUS;
    const scale = w / (radius * 2);
    const heading = (at.rotation * Math.PI) / 180;
    // (turning with the kart: the map turned about the kart, its way up — the
    // rotation 0 is south, so heading − π)
    const turn = this.settings().minimapTurn === "kart" ? heading - Math.PI : 0;
    ctx.fillStyle = plan ? INSIDE : SEA;
    ctx.fillRect(0, 0, w, w);
    ctx.save();
    if (turn) {
      ctx.translate(c, c);
      ctx.rotate(turn);
      ctx.translate(-c, -c);
    }
    const toCanvas = (x: number, y: number): [number, number] => [
      (x - at.x + radius) * scale,
      (y - at.y + radius) * scale,
    ];
    ctx.save();
    ctx.translate(c, c);
    if (plan) {
      this.interior.draw(ctx, w, plan, at.x, at.y, turn);
    } else {
      this.drawBackdrop(ctx, info, at.x, at.y, scale, w);
    }
    ctx.restore();
    if (!plan) {
      for (const poi of this.icons()) {
        this.drawPoi(ctx, w, poi, ...toCanvas(poi.x, poi.y), turn);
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
    // La petite quête en cours : un rond doré et son « ! » (hors de vue : au bord)
    const quest = plan ? null : this.quests.target();
    if (quest) {
      let [qx, qy] = toCanvas(quest.x, quest.y);
      const away = Math.hypot(qx - c, qy - c);
      if (away > c * RIM) {
        qx = c + ((qx - c) * c * RIM) / away;
        qy = c + ((qy - c) * c * RIM) / away;
      }
      this.drawQuestSign(ctx, w, qx, qy, turn);
    }
    // The open boss's arena: a red sign with a pulsing wave (out of sight: on the rim)
    const boss = plan ? null : this.challenges.bossGuide();
    if (boss) {
      let [bx, by] = toCanvas(boss.x, boss.y);
      const far = Math.hypot(bx - c, by - c);
      if (far > c * RIM) {
        bx = c + ((bx - c) * c * RIM) / far;
        by = c + ((by - c) * c * RIM) / far;
      }
      this.drawBossSign(ctx, w, bx, by, turn);
    }
    ctx.restore();
    this.drawNorth(ctx, w, turn);
    if (plan && plan.storey[1] > 1) {
      this.drawStorey(ctx, w, plan.storey);
    }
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

  /** La carte peinte de la pause, sous le kart (au point (0, 0) du canevas) */
  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    info: IslandInfo,
    x: number,
    y: number,
    scale: number,
    w: number
  ) {
    if (!this.backdrop) {
      this.backdrop = new MiniBackdrop(
        VIEW_RADIUS * Math.SQRT2,
        scale,
        w / SIZE
      );
      if (info.mapTiles) {
        void this.backdrop.load(info.mapTiles, (path) =>
          this.hub.islandAsset(path)
        );
      }
    }
    const hidden = this.points.hidden();
    this.backdrop.draw(ctx, x, y, {
      passages: !hidden.has("deep"),
      sky: !hidden.has("sky"),
      awake: (treasure) => this.aloft.chests().has(treasure),
      plots: info.id === "island1" ? this.archipel.sketches() : [],
      veil: this.prelude.active() ? PRELUDE_PLACES.box : null,
    });
  }

  /** Une icône de la grande carte ; le défi suivi reste au bord, cerclé d'or */
  private drawPoi(
    ctx: CanvasRenderingContext2D,
    w: number,
    poi: MapPoi,
    x: number,
    y: number,
    turn: number
  ) {
    const c = w / 2;
    const tracked = poi.id === this.points.trackedId();
    const size = (ICON * w) / SIZE;
    const far = Math.hypot(x - c, y - c);
    if (far > c + size && !tracked) {
      return;
    }
    if (tracked && far > c * RIM) {
      x = c + ((x - c) * c * RIM) / far;
      y = c + ((y - c) * c * RIM) / far;
    }
    ctx.save();
    ctx.translate(x, y);
    // (droite, quel que soit le sens de la carte)
    ctx.rotate(-turn);
    if (tracked) {
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.66, 0, Math.PI * 2);
      ctx.fillStyle = "#ffc83d";
      ctx.fill();
    }
    ctx.drawImage(this.sprite(poi.kind), -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  /** L'icône d'un genre, dessinée une fois */
  private sprite(kind: PoiKind): HTMLCanvasElement {
    let sprite = this.sprites.get(kind);
    if (!sprite) {
      sprite = document.createElement("canvas");
      sprite.width = sprite.height = 48;
      const pen = sprite.getContext("2d");
      if (pen) {
        pen.beginPath();
        pen.arc(24, 24, 21.5, 0, Math.PI * 2);
        pen.fillStyle = POI_COLORS[kind];
        pen.fill();
        pen.lineWidth = 5;
        pen.strokeStyle = "#140c1e";
        pen.stroke();
        pen.translate(10.8, 10.8);
        pen.scale(1.1, 1.1);
        pen.lineWidth = 2.6;
        pen.lineCap = "round";
        pen.lineJoin = "round";
        pen.stroke(new Path2D(POI_ICONS[kind]));
      }
      this.sprites.set(kind, sprite);
    }
    return sprite;
  }

  /** L'étage où l'on est, en bas du rond : « 2/3 » */
  private drawStorey(
    ctx: CanvasRenderingContext2D,
    w: number,
    [storey, count]: readonly [number, number]
  ) {
    const size = w * 0.085;
    const y = w * 0.9;
    ctx.beginPath();
    ctx.roundRect(
      w / 2 - size * 1.35,
      y - size * 0.75,
      size * 2.7,
      size * 1.5,
      size
    );
    ctx.fillStyle = "rgba(8, 18, 29, 0.86)";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${Math.round(size)}px "Exo 2", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${storey}/${count}`, w / 2, y + size * 0.05);
  }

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

  /** Le but de la petite quête : un rond doré, son « ! » */
  private drawQuestSign(
    ctx: CanvasRenderingContext2D,
    w: number,
    x: number,
    y: number,
    turn: number
  ) {
    const unit = w / 88;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-turn);
    ctx.beginPath();
    ctx.arc(0, 0, 5.5 * unit, 0, Math.PI * 2);
    ctx.fillStyle = "#ffcf3a";
    ctx.fill();
    ctx.lineWidth = 1.3 * unit;
    ctx.strokeStyle = "#140c1e";
    ctx.stroke();
    ctx.fillStyle = "#140c1e";
    ctx.fillRect(-0.9 * unit, -3.4 * unit, 1.8 * unit, 4 * unit);
    ctx.fillRect(-0.9 * unit, 1.6 * unit, 1.8 * unit, 1.8 * unit);
    ctx.restore();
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
      const ways = (course.ways ?? []).map(({ from, to, line: way }) =>
        way.points.slice(from, to + 1)
      );
      const frame = frameRaceMap([...line, ...ways.flat()], canvas.width);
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
          course.over,
          ways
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
