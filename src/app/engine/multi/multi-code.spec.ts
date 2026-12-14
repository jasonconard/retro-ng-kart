import {
  CODE_ALPHABET,
  cleanCode,
  codeFromText,
  isCode,
  joinLink,
  peerIdOf,
  randomCode,
} from "./multi-code";
import { PEER_PREFIX } from "./multi-config";

describe("party codes", () => {
  it("has no ambiguous character", () => {
    for (const char of "O0I1") {
      expect(CODE_ALPHABET).not.toContain(char);
    }
    expect(new Set(CODE_ALPHABET).size).toBe(CODE_ALPHABET.length);
  });

  it("draws 6 characters of the alphabet", () => {
    let seed = 0;
    const random = () => (seed = (seed * 9301 + 49_297) % 233_280) / 233_280;
    for (let k = 0; k < 50; k++) {
      const code = randomCode(random);
      expect(isCode(code)).toBe(true);
    }
    expect(randomCode(() => 0)).toBe("AAAAAA");
    expect(randomCode(() => 0.999_999)).toBe("999999");
  });

  it("cleans what is typed", () => {
    expect(cleanCode("b7r q4m")).toBe("B7RQ4M");
    expect(cleanCode("B7RQ4MXYZ")).toBe("B7RQ4M");
    expect(cleanCode("O0I1")).toBe("");
    expect(isCode("B7RQ4")).toBe(false);
    expect(isCode("B7RQ40")).toBe(false);
  });

  it("makes the host's id and the link", () => {
    expect(peerIdOf("B7RQ4M")).toBe(`${PEER_PREFIX}B7RQ4M`);
    expect(
      joinLink("B7RQ4M", "https://example.github.io/retro-ng-kart/#/hub")
    ).toBe("https://example.github.io/retro-ng-kart/#/rejoindre/B7RQ4M");
  });

  it("finds a code in a pasted link or text", () => {
    expect(
      codeFromText(
        " https://example.github.io/retro-ng-kart/#/rejoindre/b7rq4m "
      )
    ).toBe("B7RQ4M");
    expect(codeFromText("B7R-Q4M")).toBe("B7RQ4M");
    expect(codeFromText("https://example.com/#/rejoindre/B7RQ40")).toBeNull();
    expect(codeFromText("bonjour")).toBeNull();
  });
});
