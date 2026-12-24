import { DEEP_GATES } from "./deep-layout";
import { deepLoops, deepNewsSound } from "./deep-sounds";

describe("les sons du grand fond", () => {
  it("l'eau en haut, la fosse en bas, les bulles près d'une remontée", () => {
    expect([...deepLoops(1760, 1500, -100).keys()]).toEqual(["fond-ambiance"]);
    const below = deepLoops(2100, 2520, -500);
    expect(below.get("fond-fosse")!.volume).toBeGreaterThan(
      below.get("fond-ambiance")!.volume
    );
    for (const gate of DEEP_GATES) {
      expect(deepLoops(gate.u, gate.v, -100).has("fond-bulles")).toBe(true);
    }
  });

  it("un bruit pour entrer, sortir et un coffre ; rien si la Ronde est perdue", () => {
    const sound = (news: unknown) => deepNewsSound(news as never)?.id ?? null;
    expect(sound({ kind: "enter" })).toBe("fond-plonge");
    expect(sound({ kind: "exit" })).toBe("fond-sort");
    expect(sound({ kind: "chest" })).toBe("fond-coffre");
    expect(sound({ kind: "round", event: "lost" })).toBeNull();
  });
});
