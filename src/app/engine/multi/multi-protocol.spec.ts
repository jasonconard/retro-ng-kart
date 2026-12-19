import {
  ERUPT_BOMBS_MAX,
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
  vehicle: "kart",
  effects: "1#3db8ff,0#ff4fa0,1#ffc83d",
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
      {
        t: "kart",
        id: "p1",
        s: [1000, 1, 2, 3, 90, 1.5, -10, 1],
        r: [7.25, -1],
      },
      {
        t: "invite",
        offer: {
          course: "soup-forest",
          name: "Forêt Potage",
          settings: { cc: 130, laps: 3, items: false, ai: true },
          left: 12_000,
          answers: { p1: "yes", p2: "no" },
        },
      },
      { t: "uninvite" },
      { t: "answer", yes: true },
      { t: "propose", course: "valhalla" },
      { t: "declined" },
      {
        t: "race",
        setup: {
          course: "soup-forest",
          settings: { cc: 80, laps: 1, items: true, ai: false },
          grid: [
            { id: "h", name: "Test1", look: LOOK, ai: false },
            { id: "a1", name: "Loki", look: LOOK, ai: true },
          ],
        },
      },
      { t: "ready" },
      { t: "go", in: 2950, at: 81_250.5 },
      { t: "readies", n: 2, of: 3 },
      { t: "time", at: 1234.5 },
      { t: "time", at: 1234.5, h: 98_765.25 },
      {
        t: "ais",
        k: [{ id: "a1", s: [5, 1, 2, 3, 4, 5, 6, 0], r: [3.5, 61_000] }],
      },
      { t: "race-end" },
      {
        t: "erupt",
        at: 41_250,
        b: [
          [812, 455],
          [790, 470],
        ],
      },
      { t: "resume", id: "p1", s: [812.25, 455.5, 271.5, 3.14], r: [9.5, -1] },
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
      `{"t":"hello","protocol":${PROTOCOL},"version":"x","name":"","key":"k","look":{"driver":"a","vehicle":"b","gadget":"c","tyres":"d"}}`,
      `{"t":"hello","protocol":${PROTOCOL},"version":"x","name":"Test1","look":{"driver":"a","vehicle":"b","gadget":"c","tyres":"d"}}`,
      '{"t":"emote","id":"p1","e":"insult"}',
      '{"t":"answer","yes":"oui"}',
      '{"t":"go"}',
      '{"t":"go","in":2950}',
      '{"t":"readies","n":3,"of":2}',
      '{"t":"readies","n":1,"of":9}',
      '{"t":"readies","n":0.5,"of":2}',
      '{"t":"time","at":"now"}',
      '{"t":"invite","offer":{"course":"x","name":"X","settings":{"cc":99,"laps":3,"items":true,"ai":true},"left":1,"answers":{}}}',
      '{"t":"invite","offer":{"course":"x","name":"X","settings":{"cc":80,"laps":30,"items":true,"ai":true},"left":1,"answers":{}}}',
      '{"t":"race","setup":{"course":"x","settings":{"cc":80,"laps":3,"items":true,"ai":true},"grid":[]}}',
      '{"t":"ais","k":[{"id":"a1","s":[1,2,3,4,5,6,7,8],"r":[1]}]}',
      '{"t":"join","player":{"id":"p1","name":"Test2","look":{"driver":"a","vehicle":"b","gadget":"c","tyres":"d"},"host":false,"presence":"island","color":4}}',
      '{"t":"leave","id":"p1","reason":"bored"}',
      '{"t":"world","world":{"hours":-1,"weather":null}}',
      '{"t":"erupt","b":[[1,2]]}',
      '{"t":"erupt","at":-5,"b":[[1,2]]}',
      '{"t":"erupt","at":5,"b":[[1,"x"]]}',
      '{"t":"erupt","at":5,"b":[[1,2,3]]}',
      `{"t":"erupt","at":5,"b":${JSON.stringify(
        Array.from({ length: ERUPT_BOMBS_MAX + 1 }, () => [1, 2])
      )}}`,
      '{"t":"resume","s":[1,2,3,4],"r":[1,-1]}',
      '{"t":"resume","id":"p1","s":[1,2,3],"r":[1,-1]}',
      '{"t":"resume","id":"p1","s":[1,2,3,"x"],"r":[1,-1]}',
      '{"t":"resume","id":"p1","s":[1,2,3,4]}',
      "x".repeat(9000),
    ]) {
      expect(decode(text)).toBeNull();
    }
    expect(decode(42)).toBeNull();
  });

  it("still reads an older protocol's hello, to refuse it with its reason", () => {
    const old = decode(
      '{"t":"hello","protocol":1,"version":"0.1.22","name":"Test2","look":{"driver":"a","vehicle":"b","gadget":"c","tyres":"d"}}'
    );
    expect(old).toMatchObject({ t: "hello", protocol: 1, version: "0.1.22" });
  });

  it("refuses another protocol's hello: an older game's (before the eruptions) gets « version »", () => {
    // (multi-session.ts: protocol or version not the same, refused, the guest
    // offered the update)
    const before = decode(
      `{"t":"hello","protocol":${PROTOCOL - 1},"version":"0.1.26","name":"Test2","look":{"driver":"a","vehicle":"b","gadget":"c","tyres":"d"}}`
    );
    expect(before).toMatchObject({ t: "hello", protocol: PROTOCOL - 1 });
    expect(PROTOCOL).toBeGreaterThanOrEqual(6);
  });

  it("keeps an eruption's message small", () => {
    const b = Array.from(
      { length: ERUPT_BOMBS_MAX },
      (_, i) => [1000 + i, 2000 + i] as [number, number]
    );
    expect(encode({ t: "erupt", at: 123_456, b }).length).toBeLessThan(256);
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
