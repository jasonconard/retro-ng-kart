import {
  type InteriorPlan,
  Plan,
} from "../../../engine/hub/interiors/interior-plan";

/**
 * Le plan d'un lieu couvert sur la minimap (interior-plan.ts) : ses murs, son sol, son
 * vide, dessinés une fois par étage, par petits bouts (jamais une image de jeu perdue).
 */

const COLORS: Record<Plan, readonly [number, number, number]> = {
  [Plan.rock]: [21, 28, 44],
  [Plan.floor]: [196, 178, 142],
  [Plan.road]: [170, 178, 192],
  [Plan.water]: [58, 142, 214],
  [Plan.drop]: [58, 66, 92],
  [Plan.ledge]: [116, 104, 92],
  [Plan.thing]: [132, 92, 62],
};
const EDGE = [250, 244, 226] as const;
/** Les points d'un plan, en travers : tant au plus */
const MOST = 440;
/** Le temps donné au dessin par image (ms) */
const SLICE = 2.5;
/** Les plans gardés */
const KEPT = 6;

/** Où l'on roule : le bord avec le reste se voit */
const open = (plan: Plan) =>
  plan === Plan.floor || plan === Plan.road || plan === Plan.water;

export class PlanSheet {
  readonly canvas = document.createElement("canvas");
  /** Px de carte par point */
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
  private row = 0;
  private readonly cells: Uint8Array;

  constructor(readonly plan: InteriorPlan) {
    const [x0, y0, x1, y1] = plan.box;
    // (le rond fait 336 points au plus : deux points de plan par point suffisent)
    this.cell = Math.max(
      plan.grain ?? 0,
      (plan.view * 2) / 300,
      Math.max(x1 - x0, y1 - y0) / MOST
    );
    this.cols = Math.ceil((x1 - x0) / this.cell);
    this.rows = Math.ceil((y1 - y0) / this.cell);
    this.cells = new Uint8Array(this.cols * this.rows);
    this.canvas.width = this.cols;
    this.canvas.height = this.rows;
  }

  /** Un bout de plus ; vrai : il est fini */
  build(until: number): boolean {
    if (this.row > this.rows) {
      return true;
    }
    const [x0, y0] = this.plan.box;
    while (this.row < this.rows) {
      const y = y0 + (this.row + 0.5) * this.cell;
      for (let i = 0; i < this.cols; i++) {
        this.cells[this.row * this.cols + i] = this.plan.at(
          x0 + (i + 0.5) * this.cell,
          y
        );
      }
      this.row++;
      if (performance.now() > until) {
        return false;
      }
    }
    this.row++;
    this.paint();
    return true;
  }

  private paint() {
    const { cols, rows, cells } = this;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    const image = ctx.createImageData(cols, rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const plan = cells[k] as Plan;
        const shut =
          open(plan) &&
          ((i > 0 && !open(cells[k - 1])) ||
            (i + 1 < cols && !open(cells[k + 1])) ||
            (j > 0 && !open(cells[k - cols])) ||
            (j + 1 < rows && !open(cells[k + cols])));
        const [r, g, b] = shut ? EDGE : COLORS[plan];
        image.data[k * 4] = r;
        image.data[k * 4 + 1] = g;
        image.data[k * 4 + 2] = b;
        image.data[k * 4 + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
}

export class MiniInterior {
  private readonly sheets = new Map<string, PlanSheet>();

  /** Pose le plan, le kart (px de carte) au point (0, 0) ; `w` : le canevas */
  draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    plan: InteriorPlan,
    x: number,
    y: number,
    turn: number
  ) {
    let sheet = this.sheets.get(plan.key);
    if (sheet) {
      this.sheets.delete(plan.key);
    } else {
      sheet = new PlanSheet(plan);
    }
    this.sheets.set(plan.key, sheet);
    for (const key of this.sheets.keys()) {
      if (this.sheets.size <= KEPT) {
        break;
      }
      this.sheets.delete(key);
    }
    const scale = w / (plan.view * 2);
    if (sheet.build(performance.now() + SLICE)) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(
        sheet.canvas,
        (plan.box[0] - x) * scale,
        (plan.box[1] - y) * scale,
        sheet.cols * sheet.cell * scale,
        sheet.rows * sheet.cell * scale
      );
    }
    for (const mark of plan.marks) {
      // (une sortie hors de vue : au bord, on sait toujours par où sortir)
      let mx = (mark.x - x) * scale;
      let my = (mark.y - y) * scale;
      const away = Math.hypot(mx, my);
      const rim = w * 0.4;
      if (away > rim) {
        if (mark.kind === "climb") {
          continue;
        }
        mx *= rim / away;
        my *= rim / away;
      }
      drawMark(ctx, mx, my, w * 0.045, mark.kind, turn);
    }
  }
}

/** Une sortie : une porte verte ; une paroi à grimper : un chevron or vers le haut */
function drawMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  kind: "exit" | "climb",
  turn: number
) {
  ctx.save();
  ctx.translate(x, y);
  // (droite, quel que soit le sens de la carte)
  ctx.rotate(-turn);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = kind === "exit" ? "#2ba567" : "#ffc83d";
  ctx.fill();
  ctx.lineWidth = r * 0.28;
  ctx.strokeStyle = "#140c1e";
  ctx.stroke();
  ctx.lineWidth = r * 0.3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (kind === "exit") {
    ctx.strokeStyle = "#ffffff";
    ctx.moveTo(-r * 0.42, r * 0.5);
    ctx.lineTo(-r * 0.42, -r * 0.5);
    ctx.lineTo(r * 0.42, -r * 0.5);
    ctx.lineTo(r * 0.42, r * 0.5);
  } else {
    for (const up of [-0.32, 0.18]) {
      ctx.moveTo(-r * 0.45, r * (up + 0.3));
      ctx.lineTo(0, r * (up - 0.1));
      ctx.lineTo(r * 0.45, r * (up + 0.3));
    }
  }
  ctx.stroke();
  ctx.restore();
}
