import { describe, expect, it } from "vitest";
import { packGlow } from "./hub-buffers";

/** Un canal relu comme le shader (la racine sur 10 bits, au carré) */
const channel = (word: number, c: number) =>
  (((word >>> (c * 10)) & 1023) / 1023) ** 2;

const linear = (c: number) =>
  c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

describe("la carte des lueurs en tampon", () => {
  it("les cases d'abord : la colonne et la ligne de leur place", () => {
    const words = packGlow([0, 5, 9], 4, null);
    expect(words).toHaveLength(4);
    expect([...words]).toEqual([0, 1 | (1 << 16), 1 | (2 << 16), 0]);
  });

  it("puis les texels, à moins d'un demi-niveau sRGB de l'image", () => {
    const data = Uint8Array.from({ length: 256 * 4 }, (_, k) => k >> 2);
    const words = packGlow([0, 1], 2, { data, width: 16, height: 16 });
    for (let v = 0; v < 256; v++) {
      const step =
        (linear((v + 1) / 255) - linear(Math.max(0, v - 1) / 255)) / 2;
      for (let c = 0; c < 3; c++) {
        const off = Math.abs(channel(words[2 + v], c) - linear(v / 255));
        expect(off, `${v}`).toBeLessThan(step / 2);
      }
    }
  });
});
