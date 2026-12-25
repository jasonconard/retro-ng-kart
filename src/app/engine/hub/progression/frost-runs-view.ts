import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { litByHub } from "../hub-light";
import { chestBox, chestLid } from "../islets/islet-models";
import { jitter, lowPoly, pick, quad } from "./climb-models";
import type { FrostRun } from "./climber";
import {
  FROST_RUNS,
  FROST_TABLE,
  FROST_TABLES,
  FROST_TREASURES,
  type FrostTable,
} from "./frost-runs";

/**
 * Les langues de glace dessinées (frost-runs.ts) : un ruban de glace bleue, ses bourrelets
 * de neige, des chevrons clairs qui montent, un portique de deux perches à fanions bleus
 * en bas et en haut ; la table de givre et son coffre. Comme les parois marquées
 * (climb-view.ts) : la matière des îlots, présents dès le chargement, un modèle allégé
 * dans la scène lointaine.
 */

const ICE = ["#9fdcf2", "#b9e8f8", "#86cce8", "#a9e1f4"];
const EDGE = ["#e6f4fb", "#d5e9f5", "#f2f9fd"];
const SIDE = ["#5b9fc9", "#6db0d6", "#4f8fba"];
const CHEVRON = "#2f7fd6";
const PENNANT = "#2f7fd6";
const POST = "#6b4a30";
/** Il s'enfonce d'autant sous ses bords */
const ROOT = 34;
const CHEST_SCALE = 0.62;

interface Slice {
  /** Son milieu ; à droite de qui monte */
  at: Vec;
  rx: number;
  ry: number;
}

function slices(run: FrostRun, [ox, oy, oz]: Vec): Slice[] {
  const { points } = run;
  return points.map(([x, y, z], k) => {
    const [ax, ay] = points[Math.max(0, k - 1)];
    const [bx, by] = points[Math.min(points.length - 1, k + 1)];
    const long = Math.hypot(bx - ax, by - ay) || 1;
    // (le monde : y vers le nord)
    const dx = (bx - ax) / long;
    const dy = -(by - ay) / long;
    return { at: [x - ox, oy - y, z - oz], rx: dy, ry: -dx };
  });
}

const aside = ({ at, rx, ry }: Slice, side: number, up: number): Vec => [
  at[0] + rx * side,
  at[1] + ry * side,
  at[2] + up,
];

/** Une perche, son fanion vers l'extérieur, son éclat de glace au pied */
function pole(b: LowPolyBuilder, foot: Vec, rx: number, ry: number) {
  const [x, y, z] = foot;
  b.prism([x, y, z - 8], [x, y, z + 34], 1.3, 0.9, 5, POST);
  b.prism([x, y, z + 34], [x, y, z + 37], 1.8, 0.3, 5, "#f2f9fd");
  b.tri(
    [x, y, z + 33],
    [x, y, z + 22],
    [x + rx * 15, y + ry * 15, z + 27],
    PENNANT,
    true
  );
  b.prism([x, y, z - 6], [x + rx * 3, y + ry * 3, z + 8], 3.4, 0.4, 5, ICE[0]);
}

export function runGeometry(run: FrostRun, origin: Vec, far = false) {
  const cut = slices(run, origin);
  const { half } = run;
  const under = ({ at }: Slice) =>
    Math.min(-ROOT, (run.foot ?? Infinity) - origin[2] - at[2]);
  return lowPoly((b) => {
    for (let k = 0; k + 1 < cut.length; k++) {
      const [a, c] = [cut[k], cut[k + 1]];
      const lanes = far ? 1 : 4;
      for (let i = 0; i < lanes; i++) {
        const from = -half + (2 * half * i) / lanes;
        const to = -half + (2 * half * (i + 1)) / lanes;
        quad(
          b,
          [
            aside(a, from, 0),
            aside(a, to, 0),
            aside(c, to, 0),
            aside(c, from, 0),
          ],
          pick(ICE, k * 3 + i * 5 + jitter(k, i, 3) * 2),
          pick(ICE, k + i * 3 + 1)
        );
      }
      for (const side of [-1, 1]) {
        // (son bourrelet de neige, à peine levé ; son flanc de glace)
        const lip = side * (half + 4);
        const low = side * (half + 9);
        quad(
          b,
          [
            aside(a, side * half, 0),
            aside(a, lip, 2.2 + jitter(k, side, 5)),
            aside(c, lip, 2.2 + jitter(k + 1, side, 5)),
            aside(c, side * half, 0),
          ],
          pick(EDGE, k)
        );
        quad(
          b,
          [
            aside(a, lip, 2.2 + jitter(k, side, 5)),
            aside(a, low, under(a)),
            aside(c, low, under(c)),
            aside(c, lip, 2.2 + jitter(k + 1, side, 5)),
          ],
          pick(SIDE, k + (side > 0 ? 1 : 0)),
          pick(SIDE, k + 2)
        );
      }
      // Un chevron sur deux tronçons, la pointe vers le haut
      if (k % 2 === 0) {
        const mid = (t: number, w: number): Vec => {
          const p = aside(a, w, 0.5);
          const q = aside(c, w, 0.5);
          return [
            p[0] + (q[0] - p[0]) * t,
            p[1] + (q[1] - p[1]) * t,
            p[2] + (q[2] - p[2]) * t,
          ];
        };
        for (const side of [-1, 1]) {
          quad(
            b,
            [
              mid(0.15, side * half * 0.62),
              mid(0.42, side * half * 0.62),
              mid(0.95, 0),
              mid(0.66, 0),
            ],
            CHEVRON
          );
        }
      }
    }
    for (const end of [cut[0], cut.at(-1)!]) {
      for (const side of [-1, 1]) {
        pole(b, aside(end, side * (half + 7), 0), end.rx * side, end.ry * side);
      }
    }
  }, 11);
}

/** La table de givre : un bloc de glace à facettes, son dessus enneigé et plat */
export function tableGeometry(
  far = false,
  { r, top, foot }: FrostTable = FROST_TABLE
): BufferGeometry {
  const tall = top - foot;
  const sides = far ? 8 : 13;
  const rows = far ? 2 : 4;
  const spot = (i: number, j: number): Vec => {
    const s = i % sides;
    const a = (s / sides) * Math.PI * 2;
    const t = j / rows;
    const out = j === rows ? r : r + 9 * (1 - t) + 3.5 * jitter(s, j, 7);
    return [Math.cos(a) * out, Math.sin(a) * out, -tall - 14 + (tall + 14) * t];
  };
  return lowPoly((b) => {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < sides; i++) {
        quad(
          b,
          [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)],
          pick(j === rows - 1 ? ICE : SIDE, i * 3 + j),
          pick(j === 0 ? SIDE : ICE, i + j * 5)
        );
      }
    }
    for (let i = 0; i < sides; i++) {
      b.tri(spot(i, rows), spot(i + 1, rows), [0, 0, 0], pick(EDGE, i));
    }
    // (des aiguilles au fond, derrière le coffre : elles se voient du sentier)
    for (const [a, long, wide] of [
      [2.05, 46, 7],
      [2.45, 30, 5.5],
      [1.65, 26, 5],
      [2.9, 18, 4],
    ]) {
      const x = Math.cos(a) * (r - 4);
      const y = Math.sin(a) * (r - 4);
      b.prism(
        [x, y, -6],
        [x * 1.14, y * 1.14, long],
        wide,
        0.4,
        5,
        pick(ICE, long)
      );
    }
  }, 13);
}

interface Shown {
  x: number;
  y: number;
  reach: number;
  near: Group;
  far: Mesh;
}

export class FrostRunsView {
  private readonly rock: MeshBasicMaterial;
  private readonly shown: Shown[] = [];
  private readonly lids: { id: string; lid: Mesh }[] = [];
  private readonly geometries: BufferGeometry[] = [];

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly found: (id: string) => boolean
  ) {
    this.rock = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.rock.name = "islets";
    for (const run of FROST_RUNS) {
      const [x, y, z] = run.points[run.points.length >> 1];
      const wide = Math.max(
        ...run.points.map((p) => Math.hypot(p[0] - x, p[1] - y))
      );
      const origin: Vec = [x, y, z];
      const put = this.put(
        scene,
        farScene,
        "frost-" + run.id,
        origin,
        runGeometry(run, origin),
        runGeometry(run, origin, true)
      );
      this.shown.push({ x, y, reach: wide + 30, ...put });
    }
    const [table] = FROST_TABLES.map((one) => {
      const put = this.put(
        scene,
        farScene,
        "frost-table",
        [one.x, one.y, one.top],
        tableGeometry(false, one),
        tableGeometry(true, one)
      );
      this.shown.push({ x: one.x, y: one.y, reach: one.r + 20, ...put });
      return put;
    });
    const { x, y, top } = FROST_TABLE;
    const box = this.keep(chestBox());
    const cover = this.keep(chestLid());
    for (const one of FROST_TREASURES) {
      const chest = new Group();
      chest.position.set(one.x - x, y - one.y, one.z - top);
      // (il s'ouvre vers la langue)
      chest.rotation.z = ((one.way - 90) * Math.PI) / 180 + Math.PI;
      chest.scale.setScalar(CHEST_SCALE);
      const lid = new Mesh(cover, this.rock);
      lid.position.set(6.5, 0, 8);
      chest.add(new Mesh(box, this.rock), lid);
      table.near.add(chest);
      this.lids.push({ id: one.id, lid });
    }
  }

  private put(
    scene: Scene,
    farScene: Scene,
    name: string,
    [x, y, z]: Vec,
    close: BufferGeometry,
    away: BufferGeometry
  ) {
    const near = new Group();
    near.add(new Mesh(this.keep(close), this.rock));
    const far = new Mesh(this.keep(away), this.rock);
    for (const one of [near, far]) {
      one.name = name;
      one.position.set(x, -y, z);
    }
    scene.add(near);
    farScene.add(far);
    return { near, far };
  }

  render(dt: number, cameraX: number, cameraY: number) {
    for (const { x, y, reach, near, far } of this.shown) {
      near.visible = Math.hypot(cameraX - x, cameraY - y) < this.reach - reach;
      far.visible = !near.visible;
    }
    for (const { id, lid } of this.lids) {
      const open = this.found(id) ? 1.9 : 0;
      lid.rotation.y += (open - lid.rotation.y) * (1 - Math.exp(-dt * 5));
    }
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  dispose() {
    for (const { near, far } of this.shown) {
      near.removeFromParent();
      far.removeFromParent();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.rock.dispose();
  }
}
