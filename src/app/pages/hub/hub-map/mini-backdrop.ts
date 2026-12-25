import { type MapPen, drawPassages, drawSky } from "./map-secrets";
import type { PlotSketch } from "../../../engine/hub/archipel/archipel.service";
import { drawPlot } from "./map-plots";
import { MapTiles, SEA } from "./map-tiles";
import { type MapIndex, ZoneLines } from "./map-zones";

/**
 * Le fond de la minimap : la carte peinte de la pause (ses carrés, les frontières des
 * zones, les passages, les îles du ciel) dessinée une fois sur une feuille plus grande
 * que le rond ; à chaque image, un seul morceau de cette feuille est posé. Elle est
 * refaite quand le kart approche de son bord, ou qu'un carré arrive.
 */

/** Le kart peut s'éloigner d'autant du milieu de la feuille (px de carte) */
const ROAM = 1500;
/** Les frontières et les ventilateurs comme sur la carte entière */
const ZOOM = 1;

export interface BackdropRules {
  passages: boolean;
  sky: boolean;
  /** Ce trésor du ciel est trouvé (son ventilateur tourne) */
  awake(treasure: string): boolean;
  /** Les îles construites à soi ; aucune sur les autres cartes */
  plots: readonly PlotSketch[];
  /** Pendant le prélude : seul ce cadre se voit */
  veil: readonly number[] | null;
}

export class MiniBackdrop {
  private readonly sheet = document.createElement("canvas");
  private tiles: MapTiles | null = null;
  private lines: ZoneLines | null = null;
  private at = { x: Number.NaN, y: Number.NaN };
  private stale = true;
  private gone = false;

  constructor(
    /** La demi-largeur montrée, coins compris (px de carte) */
    private readonly reach: number,
    /** Px du canevas par px de carte */
    private readonly scale: number,
    /** Px du canevas par px CSS */
    private readonly ratio: number
  ) {
    this.sheet.width = this.sheet.height = Math.ceil(
      2 * (reach + ROAM) * scale
    );
  }

  /** `url` : un fichier de l'île ; `path` : l'index des carrés */
  async load(path: string, url: (path: string) => string) {
    try {
      const response = await fetch(url(path));
      const index = (await response.json()) as MapIndex;
      if (this.gone) {
        return;
      }
      const folder = path.slice(0, path.lastIndexOf("/") + 1);
      this.tiles = new MapTiles(
        index.size,
        index.levels,
        (tile) => url(folder + tile),
        () => this.touch()
      );
      this.lines = new ZoneLines(index);
      this.touch();
    } catch {
      // (hors ligne : la mer, les icônes)
    }
  }

  /** À redessiner (un filtre changé, un lieu trouvé) */
  touch() {
    this.stale = true;
  }

  dispose() {
    this.gone = true;
    this.tiles?.dispose();
  }

  /** Pose le fond, le kart (px de carte) au point (0, 0) du canevas */
  draw(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rules: BackdropRules
  ) {
    const far = Math.max(Math.abs(x - this.at.x), Math.abs(y - this.at.y));
    if (this.stale || !(far <= ROAM)) {
      this.at = { x, y };
      this.stale = false;
      this.paint(rules);
    }
    const half = this.reach + ROAM;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(
      this.sheet,
      (this.at.x - half - x) * this.scale,
      (this.at.y - half - y) * this.scale
    );
  }

  private paint(rules: BackdropRules) {
    const { sheet, scale } = this;
    const ctx = sheet.getContext("2d");
    if (!ctx) {
      return;
    }
    const half = this.reach + ROAM;
    const pen: MapPen = {
      ctx,
      scale,
      ratio: this.ratio,
      zoom: ZOOM,
      at: (x, y) => [
        (x - this.at.x + half) * scale,
        (y - this.at.y + half) * scale,
      ],
    };
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    this.tiles?.draw(pen, sheet.width, sheet.height);
    this.lines?.draw(pen);
    if (rules.passages) {
      drawPassages(pen);
    }
    if (rules.sky) {
      drawSky(pen, rules.awake);
    }
    for (const plot of rules.plots) {
      drawPlot(pen, plot);
    }
    if (rules.veil) {
      const [x0, y0, x1, y1] = rules.veil;
      const [sx, sy] = pen.at(x0, y0);
      ctx.fillStyle = "rgba(12, 20, 38, 0.86)";
      ctx.beginPath();
      ctx.rect(0, 0, sheet.width, sheet.height);
      ctx.rect(sx, sy, (x1 - x0) * scale, (y1 - y0) * scale);
      ctx.fill("evenodd");
    }
  }
}
