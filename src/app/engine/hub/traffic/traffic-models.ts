import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LinearSRGBColorSpace,
  Mesh,
} from "three";
import type { Material } from "three";
import { LowPolyBuilder } from "../../world/lowpoly";
import { LAMP } from "../hub-light";
import { propModel } from "../hub-props";
import { HUB_PROP_SCALE } from "../island";
import { CITY } from "../props/city-shops";

/**
 * Les modèles des véhicules qui roulent (traffic-sim.ts VEHICLES) : ceux des voitures
 * garées de la ville (props/city-shops.ts) et le bus à impériale de la Visite Urbaine,
 * l'avant vers +x, à l'échelle de l'île. Une couleur marquée se décide à chaque image
 * dans le shader (hub-props.tsl.ts `traffic`) : la peinture (la teinte de chacun), les
 * phares, les feux arrière (les freins), les vitres du bus, l'enseigne du taxi. La
 * marque : le vert + 4 × MARK, le bleu + 4 pour la peinture.
 */

/** Un maillage (un dessin) chacun : la berline et le taxi ont le même */
export type TrafficShape = "hatch" | "sedan" | "van" | "bus";
export const TRAFFIC_SHAPES: readonly TrafficShape[] = [
  "hatch",
  "sedan",
  "van",
  "bus",
];

export const MARK = { head: 1, tail: 2, window: 3, sign: 4 } as const;
export const MARK_STEP = 4;
/** Le bus (12 m) ramené à l'échelle de l'île : son modèle de parade est plus long */
export const BUS_SCALE = 0.8;
/** (unités du modèle) L'enseigne du taxi : au-dessus, rien d'autre sur une berline */
export const SIGN_Z = 3.45;

/** L'ombre sous la caisse : sombre, opaque, un peu plus large qu'elle */
const UNDER = "#23252b";
const HEAD = "#fff3c8";
const TAIL = "#a3262a";
const SIGN = "#ffe9a0";

const SOURCES: Record<TrafficShape, [string, number, string | null]> = {
  hatch: ["homeprop", CITY.homes.carRed, "#cf3f34"],
  sedan: ["homeprop", CITY.homes.carBlue, "#3f7fc4"],
  van: ["homeprop", CITY.homes.van, "#e07a2c"],
  bus: ["tourplace", 8, null],
};

/** Le modèle d'une forme (position, color), en px ; null : son modèle manque */
export function trafficModel(shape: TrafficShape): BufferGeometry | null {
  const [type, hue, paint] = SOURCES[shape];
  const source = propModel(type, false, hue);
  if (!source) {
    return null;
  }
  const positions: number[] = [];
  const colors: number[] = [];
  const position = source.getAttribute("position");
  const color = source.getAttribute("color");
  for (let i = 0; i + 2 < position.count; i += 3) {
    // (les caisses posées derrière la camionnette garée : laissées au trottoir)
    if (
      shape === "van" &&
      [i, i + 1, i + 2].some((k) => position.getX(k) < -6.9)
    ) {
      continue;
    }
    for (let k = i; k < i + 3; k++) {
      positions.push(position.getX(k), position.getY(k), position.getZ(k));
      let [r, g, b] = [color.getX(k), color.getY(k), color.getZ(k)];
      let mark = 0;
      if (r > LAMP - 0.5) {
        r = (r - LAMP) % 2;
        mark = MARK.window;
      } else if (r > 1.5) {
        r -= 2;
        mark = position.getX(k) > 0 ? MARK.head : MARK.tail;
      }
      mark ||= shadeOf(HEAD, r, g, b) ? MARK.head : 0;
      mark ||= shadeOf(TAIL, r, g, b) ? MARK.tail : 0;
      const shade = paint ? shadeOf(paint, r, g, b) : 0;
      if (shade) {
        [r, g, b] = [shade, shade, shade + MARK_STEP];
      }
      colors.push(r, g + MARK_STEP * mark, b);
    }
  }
  source.dispose();
  const scale = HUB_PROP_SCALE * (shape === "bus" ? BUS_SCALE : 1);
  extras(shape, (points, tone, mark) => {
    const c = new Color().setStyle(tone, LinearSRGBColorSpace);
    for (const p of points) {
      positions.push(...p);
      colors.push(c.r, c.g + MARK_STEP * mark, c.b);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(
      new Float32Array(positions).map((v) => v * scale),
      3
    )
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colors), 3)
  );
  return geometry;
}

type Point = [number, number, number];

/** Ce qui manque aux modèles garés : l'ombre dessous, les feux arrière, l'enseigne */
function extras(
  shape: TrafficShape,
  add: (points: Point[], color: string, mark: number) => void
) {
  const quad = (
    [a, b, c, d]: [Point, Point, Point, Point],
    color: string,
    mark = 0
  ) => add([a, b, c, a, c, d], color, mark);
  const [hx, hy] = {
    hatch: [5, 2.4],
    sedan: [5, 2.4],
    van: [6.6, 2.8],
    bus: [16, 4.8],
  }[shape];
  const z = 0.32;
  quad(
    [
      [-hx, -hy, z],
      [hx, -hy, z],
      [hx, hy, z],
      [-hx, hy, z],
    ],
    UNDER
  );
  if (shape === "van") {
    for (const y of [-1.8, 1.8]) {
      quad(
        [
          [-6.25, y - 0.4, 1.5],
          [-6.25, y + 0.4, 1.5],
          [-6.25, y + 0.4, 2.4],
          [-6.25, y - 0.4, 2.4],
        ],
        TAIL,
        MARK.tail
      );
    }
  }
  if (shape === "sedan") {
    // (l'enseigne : rentrée dans la cabine d'une berline, sortie sur un taxi)
    const b = new LowPolyBuilder(() => 0, 5);
    b.albedo = true;
    b.box([-0.8, 0, SIGN_Z + 0.05], 1, 2, 0.75, 0, SIGN);
    const box = b.mesh() as Mesh<BufferGeometry, Material>;
    const p = box.geometry.getAttribute("position");
    const points: Point[] = [];
    for (let i = 0; i < p.count; i++) {
      points.push([p.getX(i), p.getY(i), p.getZ(i)]);
    }
    add(points, SIGN, MARK.sign);
    box.geometry.dispose();
    box.material.dispose();
  }
}

/** La nuance (≈ 1 : LowPolyBuilder la varie d'une face à l'autre) d'une teinte ; 0 : une autre */
function shadeOf(style: string, r: number, g: number, b: number): number {
  const c = new Color().setStyle(style, LinearSRGBColorSpace);
  // (le bleu, le plus faible : le seul jamais plafonné à 1)
  const shade = b / c.b;
  const same =
    Math.abs(shade - 1) < 0.05 &&
    Math.abs(g - Math.min(1, c.g * shade)) < 0.012 &&
    Math.abs(r - Math.min(1, c.r * shade)) < 0.012;
  return same ? shade : 0;
}
