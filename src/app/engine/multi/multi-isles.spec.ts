import {
  ISLES_MAX,
  ISLE_CHUNK,
  ISLE_CHUNKS_MAX,
  IsleInbox,
  IsleOutbox,
  IsleText,
} from "./multi-isles";
import { IsleMessage, decode, encode } from "./multi-protocol";

/** Un texte long, plein de guillemets : le pire pour un message */
const long = (seed: string, chunks: number) =>
  `${seed}"`.repeat(ISLE_CHUNK * chunks).slice(0, ISLE_CHUNK * chunks - 7);

/** Ce que l'invité reçoit de ces morceaux, passés par le réseau */
const read = (inbox: IsleInbox, messages: readonly IsleMessage[]) =>
  messages
    .map((message) => inbox.take(decode(encode(message)) as IsleMessage))
    .filter((isle): isle is IsleText => isle !== null);

describe("les îles de l'hôte, envoyées par morceaux", () => {
  it("arrivent entières, dans l'ordre, quelques morceaux à la fois", () => {
    const outbox = new IsleOutbox();
    const inbox = new IsleInbox();
    const texts = [long("a", 5), "b", long("c", 3)];
    outbox.lay(texts);
    outbox.welcome("p1");
    const got: IsleText[] = [];
    let rounds = 0;
    for (;;) {
      const messages = outbox.take("p1");
      if (messages.length === 0) {
        break;
      }
      expect(messages.length).toBeLessThanOrEqual(6);
      got.push(...read(inbox, messages));
      rounds++;
    }
    expect(rounds).toBe(2);
    expect(got).toEqual(texts.map((text, at) => ({ at, of: 3, text })));
  });

  it("ne repartent que si elles ont changé, pour chacun", () => {
    const outbox = new IsleOutbox();
    outbox.lay(["a", "b"]);
    outbox.welcome("p1");
    expect(outbox.flush("p1").map(({ c }) => c)).toEqual(["a", "b"]);
    expect(outbox.flush("p1")).toEqual([]);
    outbox.lay(["a", "b2", "c"]);
    outbox.welcome("p2");
    expect(outbox.flush("p1").map(({ at, of, c }) => [at, of, c])).toEqual([
      [1, 3, "b2"],
      [2, 3, "c"],
    ]);
    expect(outbox.flush("p2")).toHaveLength(3);
    // (revenu après une coupure : tout ; parti : plus rien)
    outbox.welcome("p1");
    expect(outbox.flush("p1")).toHaveLength(3);
    outbox.keep(["p2"]);
    expect(outbox.knows("p1")).toBe(false);
    expect(outbox.flush("p1")).toEqual([]);
  });

  it("changées en route, repartent du début telles qu'elles sont", () => {
    const outbox = new IsleOutbox();
    const inbox = new IsleInbox();
    outbox.lay([long("a", 4)]);
    outbox.welcome("p1");
    expect(read(inbox, outbox.take("p1", 2))).toEqual([]);
    const text = long("z", 3);
    outbox.lay([text]);
    expect(read(inbox, outbox.flush("p1"))).toEqual([{ at: 0, of: 1, text }]);
  });

  it("trop grande ou trop nombreuses : on s'arrête avant", () => {
    const outbox = new IsleOutbox();
    outbox.welcome("p1");
    outbox.lay(["a", long("b", ISLE_CHUNKS_MAX + 2), "c"]);
    expect(outbox.flush("p1").map(({ of, c }) => [of, c])).toEqual([[1, "a"]]);
    outbox.lay(Array.from({ length: 9 }, (_, k) => `${k}`));
    outbox.welcome("p1");
    expect(outbox.flush("p1")).toHaveLength(ISLES_MAX);
  });

  it("un morceau manque : rien, puis l'envoi suivant passe", () => {
    const outbox = new IsleOutbox();
    const inbox = new IsleInbox();
    outbox.lay([long("a", 3)]);
    outbox.welcome("p1");
    const [first, , last] = outbox.flush("p1");
    expect(read(inbox, [first, last, last])).toEqual([]);
    outbox.welcome("p1");
    expect(read(inbox, outbox.flush("p1"))).toHaveLength(1);
  });

  it("un message qui ne ressemble à rien est ignoré", () => {
    const good = { t: "isle", at: 0, of: 1, v: 1, i: 0, n: 1, c: "x" };
    expect(decode(JSON.stringify(good))).toEqual(good);
    for (const bad of [
      { at: 5 },
      { at: -1 },
      { at: 1 },
      { at: 0.5 },
      { of: 6 },
      { v: "1" },
      { i: 1 },
      { n: ISLE_CHUNKS_MAX + 1 },
      { n: 0 },
      { c: 3 },
      { c: "x".repeat(ISLE_CHUNK + 1) },
    ]) {
      expect(decode(JSON.stringify({ ...good, ...bad }))).toBeNull();
    }
  });
});
