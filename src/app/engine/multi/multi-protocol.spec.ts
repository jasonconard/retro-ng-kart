import {
  KART_FLAGS,
  MultiMessage,
  PROTOCOL,
  cleanName,
  decode,
  encode,
  packKart,
} from "./multi-protocol";

const LOOK = {
  driver: "loki",
  livery: "original",
  gadget: "none",
  tyres: "standard",
};

describe("online protocol", () => {
  it("round-trips every message", () => {
    const messages: MultiMessage[] = [
      {
        t: "hello",
        protocol: PROTOCOL,
        version: "0.1.21",
        name: "Test1",
        look: LOOK,
        key: "k1",
      },
      {
        t: "hello",
        protocol: PROTOCOL,
        version: "0.1.21",
        name: "Test2",
        look: LOOK,
        key: "k2",
        rejoin: "p1",
      },
      {
        t: "welcome",
        you: "p1",
        players: [
          {
            id: "h",
            name: "Test1",
            look: LOOK,
            host: true,
            presence: "island",
            color: 0,
          },
          {
            id: "p1",
            name: "Test2",
            look: LOOK,
            host: false,
            presence: "race",
            color: 3,
          },
        ],
        world: { hours: 1234.5, weather: null },
      },
      { t: "reject", reason: "full", version: "0.1.21", host: "Test1" },
      {
        t: "join",
        player: {
          id: "p2",
          name: "Test2",
          look: LOOK,
          host: false,
          presence: "away",
          color: 1,
        },
      },
      {
        t: "join",
        player: {
          id: "p3",
          name: "Test3",
          look: LOOK,
          host: false,
          presence: "island",
          color: 2,
        },
        back: true,
      },
      { t: "emote", id: "p1", e: "gg" },
      { t: "leave", id: "p2", reason: "lost" },
      { t: "kart", id: "h", s: [1000, 1, 2, 3, 90, 1.5, -10, 1] },
      { t: "presence", id: "p1", presence: "away" },
      { t: "look", id: "p1", look: LOOK },
      { t: "world", world: { hours: 3, weather: "rain" } },
      { t: "ping", at: 12 },
      { t: "pong", at: 12 },
      { t: "bye" },
      { t: "close" },
    ];
    for (const message of messages) {
      expect(decode(encode(message))).toEqual(message);
    }
  });

  it("refuses what is not one of its messages", () => {
    for (const text of [
      "",
      "{",
      "null",
      "[]",
      '{"t":"nope"}',
      '{"t":"kart","id":"h","s":[1,2,3]}',
      '{"t":"kart","id":"h","s":[1,2,3,4,5,6,7,"x"]}',
      `{"t":"hello","protocol":${PROTOCOL},"version":"x","name":"","key":"k","look":{"driver":"a","livery":"b","gadget":"c","tyres":"d"}}`,
      `{"t":"hello","protocol":${PROTOCOL},"version":"x","name":"Test1","look":{"driver":"a","livery":"b","gadget":"c","tyres":"d"}}`,
      '{"t":"emote","id":"p1","e":"insult"}',
      '{"t":"join","player":{"id":"p1","name":"Test2","look":{"driver":"a","livery":"b","gadget":"c","tyres":"d"},"host":false,"presence":"island","color":4}}',
      '{"t":"leave","id":"p1","reason":"bored"}',
      '{"t":"world","world":{"hours":-1,"weather":null}}',
      "x".repeat(9000),
    ]) {
      expect(decode(text)).toBeNull();
    }
    expect(decode(42)).toBeNull();
  });

  it("still reads an older protocol's hello, to refuse it with its reason", () => {
    const old = decode(
      '{"t":"hello","protocol":1,"version":"0.1.22","name":"Test2","look":{"driver":"a","livery":"b","gadget":"c","tyres":"d"}}'
    );
    expect(old).toMatchObject({ t: "hello", protocol: 1, version: "0.1.22" });
  });

  it("keeps the pseudos short and clean", () => {
    expect(cleanName("  Test1  ")).toBe("Test1");
    expect(cleanName("abcdefghijklmnop")).toBe("abcdefghijkl");
    expect(cleanName("Te\u0000st\n2")).toBe("Test2");
    expect([...cleanName("🏎🏎🏎🏎🏎🏎🏎🏎🏎🏎🏎🏎🏎🏎")].length).toBe(12);
    expect(cleanName(42)).toBe("");
  });

  it("packs a kart's state small", () => {
    const state = packKart(
      1234.567,
      100.123_45,
      -20.987,
      3.141_59,
      -90,
      2.345_67,
      12.6,
      KART_FLAGS.driftLeft
    );
    expect(state).toEqual([1235, 100.1, -21, 3.1, 270, 2.35, 13, 1]);
    expect(encode({ t: "kart", id: "p1", s: state }).length).toBeLessThan(64);
  });
});
