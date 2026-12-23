import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { envelope, tone } from "../../world/item-sounds";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { litByHub } from "../hub-light";
import { type Buoy, WRECK, type WaveCourse } from "./wave-course";

/**
 * La course des vagues dessinée (wave-course.ts), le temps de la course : ses bouées
 * qui flottent et penchent avec la houle, la flèche au-dessus de la prochaine, la coque
 * éventrée qu'on traverse. Créée au lancement, préparée avec le reste de la course.
 */

const COLORS = {
  red: ["#e23b35", "#b5262a"],
  yellow: ["#ffc83a", "#e09a1c"],
} as const;
const SCALE = 1.35;

function build(draw: (b: LowPolyBuilder) => void): BufferGeometry {
  const b = new LowPolyBuilder(() => 0, 7);
  b.albedo = true;
  draw(b);
  const mesh = b.mesh()!;
  (mesh.material as MeshBasicMaterial).dispose();
  return mesh.geometry;
}

/** Une bouée : son flotteur rayé, son cône, sa lampe */
function buoyShape(color: Buoy["color"]): BufferGeometry {
  const [main, dark] = COLORS[color];
  return build((b) => {
    b.prism([0, 0, -7], [0, 0, 0], 8, 13, 12, dark);
    b.prism([0, 0, 0], [0, 0, 4], 13, 12, 12, "#f7f3ea");
    b.prism([0, 0, 4], [0, 0, 8], 12, 9, 12, main);
    b.prism([0, 0, 8], [0, 0, 17], 9, 6, 12, main);
    b.prism([0, 0, 17], [0, 0, 22], 6, 4.6, 12, "#f7f3ea");
    b.prism([0, 0, 22], [0, 0, 32], 4.6, 1.6, 12, main);
    b.blob([0, 0, 34], 3, 3.4, "#fff3b0", 0, true);
  });
}

/** La flèche, à plat face au kart (u : la droite), pointée vers +u */
function arrowShape(): BufferGeometry {
  return build((b) => {
    const flat = (points: [number, number][], color: string, y: number) => {
      for (let k = 1; k + 1 < points.length; k++) {
        const at = ([u, z]: [number, number]): Vec => [u, y, z];
        b.tri(
          at(points[0]),
          at(points[k]),
          at(points[k + 1]),
          color,
          true,
          true
        );
      }
    };
    for (const [grow, color, y] of [
      // (blanche des deux côtés : la jaune la retourne)
      [2.2, "#1b1030", 0],
      [0, "#ffffff", 0.5],
      [0, "#ffffff", -0.5],
    ] as const) {
      flat(
        [
          [-15 - grow, -4.5 - grow],
          [1, -4.5 - grow],
          [1, 4.5 + grow],
          [-15 - grow, 4.5 + grow],
        ],
        color,
        y
      );
      flat(
        [
          [-grow, -12 - grow * 1.7],
          [16 + grow * 1.7, 0],
          [-grow, 12 + grow * 1.7],
        ],
        color,
        y
      );
    }
  });
}

/** La coque : ses deux flancs bordés, ses membrures qui se rejoignent au-dessus */
function wreckShape(): BufferGeometry {
  return build((b) => {
    const { half, long, thick } = WRECK;
    const woods = ["#7d5532", "#573a22", "#6b4729"];
    for (const side of [-1, 1]) {
      for (let k = 0; k < 8; k++) {
        const u0 = -long / 2 + (k * long) / 8;
        const u1 = u0 + long / 8;
        const rows = 4 + ((k * 3 + (side > 0 ? 1 : 0)) % 3);
        for (let r = 0; r < rows; r++) {
          const v = (z: number) =>
            side * (half - thick * 0.6 + 7 * Math.sin((z + 8) / 26));
          const [z0, z1] = [-9 + r * 8, -9 + (r + 1) * 8];
          const c = r === 3 ? "#8f2f2a" : woods[(k + r) % 3];
          b.tri([u0, v(z0), z0], [u1, v(z0), z0], [u1, v(z1), z1], c);
          b.tri([u0, v(z0), z0], [u1, v(z1), z1], [u0, v(z1), z1], c);
        }
      }
    }
    for (let k = 0; k < 5; k++) {
      const u = -long / 2 + 8 + (k * (long - 16)) / 4;
      for (const side of [-1, 1]) {
        const at: Vec[] = [
          [u, side * (half - 2), -8],
          [u, side * (half + 4), 26],
          [u, side * (half - 8), 50],
          [u, side * (half - 34), 66],
          ...(k === 1 || k === 3 ? [[u, 0, 71] as Vec] : []),
        ];
        for (let i = 0; i + 1 < at.length; i++) {
          b.prism(at[i], at[i + 1], 3.2 - i * 0.4, 2.8 - i * 0.4, 6, "#a07748");
        }
      }
    }
    // (la quille, tout en haut : elle a chaviré)
    b.prism(
      [-long / 2 - 10, 0, 70],
      [long / 2 + 16, 0, 74],
      4,
      3,
      7,
      "#573a22"
    );
  });
}

export class WaveRaceView {
  private readonly root = new Group();
  private readonly buoys: Group[] = [];
  private readonly arrow: Mesh;
  private readonly wreck: Mesh;
  private readonly geometries: BufferGeometry[];
  private readonly material: MeshBasicMaterial;

  constructor(
    scene: Scene,
    private readonly course: WaveCourse,
    private readonly seaAt: (x: number, y: number) => number
  ) {
    this.material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.material.name = "wave-race";
    const red = buoyShape("red");
    const yellow = buoyShape("yellow");
    const arrow = arrowShape();
    const wreck = wreckShape();
    this.geometries = [red, yellow, arrow, wreck];
    for (const buoy of course.buoys) {
      const group = new Group();
      group.position.set(buoy.x, -buoy.y, 0);
      group.scale.setScalar(SCALE);
      group.add(new Mesh(buoy.color === "red" ? red : yellow, this.material));
      this.buoys.push(group);
      this.root.add(group);
    }
    this.arrow = new Mesh(arrow, this.material);
    this.wreck = new Mesh(wreck, this.material);
    this.wreck.position.set(course.wreck.x, -course.wreck.y, 0);
    this.wreck.rotation.z = Math.atan2(-course.wreck.dy, course.wreck.dx);
    this.root.add(this.arrow, this.wreck);
    scene.add(this.root);
  }

  /** `next` : la prochaine bouée du joueur ; null : sa course finie */
  render(next: Buoy | null, now: number) {
    for (const [k, group] of this.buoys.entries()) {
      const { x, y } = this.course.buoys[k];
      const h = this.seaAt(x, y);
      group.position.z = h;
      group.rotation.x = Math.atan((this.seaAt(x, y - 9) - h) / 9) * 0.8;
      group.rotation.y = -Math.atan((this.seaAt(x + 9, y) - h) / 9) * 0.8;
    }
    const { x, y } = this.course.wreck;
    this.wreck.position.z = this.seaAt(x, y) * 0.35;
    this.arrow.visible = next !== null;
    if (next) {
      const sway = 3 * Math.sin(now / 170);
      // (face au sens de la course : sa droite est (-dy, dx) sur la carte)
      const side = next.color === "red" ? 1 : -1;
      const [rx, ry] = [-next.dy * side, next.dx * side];
      this.arrow.position.set(
        next.x + rx * (9 + sway),
        -(next.y + ry * (9 + sway)),
        this.seaAt(next.x, next.y) + 68
      );
      this.arrow.rotation.z = Math.atan2(-ry, rx);
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.material.dispose();
  }
}

/** Une bouée passée : un tintement qui monte avec la jauge ; ratée : il retombe */
export function playBuoySound(
  ctx: BaseAudioContext,
  out: AudioNode,
  good: boolean,
  power: number
) {
  if (good) {
    const note = 523 * 2 ** ([0, 0, 2, 4, 7, 12][power] / 12);
    const gain = envelope(ctx, out, 0.2, 0.006, 0.5);
    tone(ctx, gain, "sine", note, note, 0.12);
    tone(ctx, gain, "sine", note * 1.5, note * 1.5, 0.3, 0.08);
    return;
  }
  const gain = envelope(ctx, out, 0.2, 0.01, 0.55);
  tone(ctx, gain, "triangle", 330, 150, 0.45);
}
