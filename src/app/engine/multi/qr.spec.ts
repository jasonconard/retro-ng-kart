import { encodeQr, qrCapacity, qrPath, reedSolomon } from "./qr";
import { QR_VECTORS } from "./testing/qr-vectors";

function rows(text: string, mask?: number): string[] {
  const code = encodeQr(text, mask);
  const result: string[] = [];
  for (let y = 0; y < code.size; y++) {
    let row = "";
    for (let x = 0; x < code.size; x++) {
      row += code.modules[y * code.size + x];
    }
    result.push(row);
  }
  return result;
}

describe("QR code encoder", () => {
  it("computes the Reed-Solomon codewords of the standard's example (HELLO WORLD, 1-M)", () => {
    const data = [
      32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17,
    ];
    expect([...reedSolomon(data, 10)]).toEqual([
      196, 35, 39, 119, 235, 215, 231, 226, 93, 23,
    ]);
  });

  it("holds as many bytes as the standard's table at level M", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(qrCapacity)).toEqual([
      14, 26, 42, 62, 84, 106, 122, 152, 180, 213,
    ]);
  });

  for (const vector of QR_VECTORS) {
    it(`draws the reference's modules: "${vector.text.slice(0, 24)}…" (version ${vector.version}, mask ${vector.chosen})`, () => {
      const code = encodeQr(vector.text, vector.chosen);
      expect(code.version).toBe(vector.version);
      expect(rows(vector.text, vector.chosen)).toEqual(vector.rows);
    });
  }

  it("chooses the same mask as the reference", () => {
    for (const vector of QR_VECTORS.filter((v) => v.mask === null)) {
      expect(encodeQr(vector.text).mask).toBe(vector.chosen);
    }
  });

  it("refuses a text too long, draws the code as a path", () => {
    expect(() => encodeQr("x".repeat(300))).toThrow();
    const code = encodeQr("Test1");
    const path = qrPath(code, 2);
    expect(path.startsWith("M2 2h1v1h-1z")).toBe(true);
    expect(path.split("M").length - 1).toBe(
      code.modules.reduce((sum, value) => sum + value, 0)
    );
  });
});
