import type { BufferGeometry } from "three";
import { chance, type Kit, model, pickOf } from "../riviera/riviera-shapes";
import { BRIDGE_PARTS, bridgeAt, type Span, type Spot } from "./foundry-layout";
import { ORE } from "./foundry-shapes";

/** Le pont de pierre noire sur la lave : son tablier, ses parapets, son arche */
export const bridgeOrigin = ({ a, b }: Span): Spot => [
  (a[0] + b[0]) / 2,
  (a[1] + b[1]) / 2,
];

export function bridgeModel(span: Span, far: boolean): BufferGeometry {
  return model(bridgeOrigin(span), far, (kit: Kit) => {
    const { a, b, half } = span;
    const parts = BRIDGE_PARTS;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const side: Spot = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
    const at = (t: number, off: number, dz = 0) => {
      const [x, y, z] = bridgeAt(t, span);
      return kit.at(x + side[0] * off, y + side[1] * off, z + dz);
    };
    const under = (t: number) => -7 - 26 * (2 * t - 1) ** 4;
    for (let k = 0; k < parts; k++) {
      const [t0, t1] = [k / parts, (k + 1) / parts];
      const cols = far ? 1 : 4;
      for (let n = 0; n < cols; n++) {
        const [o0, o1] = [
          -half + (n * half * 2) / cols,
          -half + ((n + 1) * half * 2) / cols,
        ];
        kit.quad(
          at(t0, o0, 0.1),
          at(t1, o0, 0.1),
          at(t1, o1, 0.1),
          at(t0, o1, 0.1),
          pickOf(ORE.slab, chance(k, n) * 9)
        );
      }
      if (!far) {
        // (le filet de cuivre des rues continue sur le tablier)
        kit.quad(
          at(t0, -0.8, 0.24),
          at(t1, -0.8, 0.24),
          at(t1, 0.8, 0.24),
          at(t0, 0.8, 0.24),
          ORE.copperDark
        );
      }
      for (const way of [-1, 1]) {
        const [near, out] = [way * half, way * (half + 4)];
        kit.quad(
          at(t0, out, 6),
          at(t1, out, 6),
          at(t1, out, under(t1)),
          at(t0, out, under(t0)),
          pickOf(ORE.stones, k)
        );
        kit.quad(
          at(t0, near, 0),
          at(t1, near, 0),
          at(t1, near, 6),
          at(t0, near, 6),
          ORE.stones[2]
        );
        kit.quad(
          at(t0, near, 6),
          at(t1, near, 6),
          at(t1, out, 6),
          at(t0, out, 6),
          ORE.trim
        );
        if (!far) {
          kit.quad(
            at(t0, near + way * 1.4, 6.1),
            at(t1, near + way * 1.4, 6.1),
            at(t1, near + way * 2.6, 6.1),
            at(t0, near + way * 2.6, 6.1),
            ORE.copper
          );
        }
      }
      // (le dessous, éclairé par la lave)
      kit.quad(
        at(t0, -half - 4, under(t0)),
        at(t1, -half - 4, under(t1)),
        at(t1, half + 4, under(t1)),
        at(t0, half + 4, under(t0)),
        "#7a4030"
      );
    }
    if (far) {
      return;
    }
    // (les bouts du tablier : pas de jour entre lui et la rue)
    for (const t of [0, 1]) {
      kit.quad(
        at(t, -half - 4, 0.1),
        at(t, half + 4, 0.1),
        at(t, half + 4, -12),
        at(t, -half - 4, -12),
        ORE.trimDark
      );
    }
    for (const t of [0.02, 0.98]) {
      for (const way of [-1, 1]) {
        const [x, y, z] = bridgeAt(t, span);
        const f = kit.frame(
          x + side[0] * way * (half + 2),
          y + side[1] * way * (half + 2),
          Math.atan2(b[1] - a[1], b[0] - a[0]),
          z
        );
        kit.slab(f, [-3.4, 3.4], [-3, 3], [-14, 11], ORE.trimDark, ORE.trim);
        kit.slab(f, [-3.9, 3.9], [-3.5, 3.5], [8, 9.4], ORE.copper);
        kit.b.prism(
          f(0, 0, 11),
          f(0, 0, 15),
          1.7,
          2,
          6,
          ORE.white,
          ORE.white,
          true
        );
        kit.drum(f, [0, 0], [15, 17.4], 2.6, 0.3, 6, ORE.copper);
      }
    }
  });
}
