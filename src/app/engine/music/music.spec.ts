import { Racer, RacerStatus } from "../models/racer";
import { AdaptiveMusicEngine } from "./adaptive-music";
import { MusicCue, MusicDirector, STILL_AFTER, drive } from "./music-director";
import { MusicState, SCALES, moodName, moodOf, pitchOf } from "./music-mood";
import { musicStateOf } from "./music-state";
import { PHRASES, signatureOf } from "./music-phrases";

const state = (over: Partial<MusicState> = {}): MusicState => ({
  speed: 0.3,
  drifting: false,
  boosting: false,
  airborne: false,
  near: 0,
  biome: "meadow",
  night: 0,
  rain: 0,
  altitude: 0,
  cave: false,
  ...over,
});

/** Un hasard qui se répète */
function seeded(seed = 1) {
  let s = seed;
  return () => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
}

/** Les phrases jouées pendant `seconds`, et quand */
function listen(director: MusicDirector, seconds: number, s: MusicState) {
  const heard: { at: number; cue: MusicCue }[] = [];
  for (let t = 0; t < seconds; t += 0.05) {
    const cue = director.step(0.05, s);
    if (cue) {
      heard.push({ at: t, cue });
    }
  }
  return heard;
}

/** Le silence avant chaque phrase : de la dernière attaque à la première suivante */
const gaps = (heard: { at: number; cue: MusicCue }[]) =>
  heard
    .slice(1)
    .map(
      (h, n) =>
        h.at -
        heard[n].at -
        Math.max(
          ...heard[n].cue.notes
            .filter((x) => x.voice !== "basse")
            .map((x) => x.at)
        )
    );

describe("La couleur musicale d'un lieu", () => {
  it("change avec le lieu, la nuit, la pluie, l'altitude", () => {
    expect(moodName(moodOf(state()))).toBe("fa lydien");
    expect(moodOf(state({ night: 1 })).scale).toBe("dorien");
    expect(moodOf(state({ rain: 0.8 })).scale).toBe("mineurMelodique");
    expect(moodOf(state({ altitude: 0.9 })).scale).toBe("suspendu");
    expect(moodOf(state({ biome: "bamboo", night: 1 })).scale).toBe("inSen");
    expect(moodOf(state({ biome: "inconnu" })).scale).toBe("lydien");
  });

  it("est plus sourde et plus rare la nuit et dans une grotte", () => {
    const day = moodOf(state());
    for (const dark of [state({ night: 1 }), state({ cave: true })]) {
      expect(moodOf(dark).brightness).toBeLessThan(day.brightness);
      expect(moodOf(dark).rest).toBeGreaterThan(day.rest);
    }
  });

  it("tient les degrés dans la gamme, au-dessus et au-dessous", () => {
    const mood = moodOf(state());
    expect(pitchOf(mood, 7) - pitchOf(mood, 0)).toBe(12);
    expect(pitchOf(mood, -1)).toBe(mood.root - 1);
  });
});

describe("Les phrases", () => {
  it("sont courtes et d'un nom chacune", () => {
    expect(new Set(PHRASES.map((p) => p.id)).size).toBe(PHRASES.length);
    for (const p of PHRASES) {
      expect(p.notes.length).toBeLessThanOrEqual(7);
      expect(
        Math.max(...p.notes.map((n) => n[1])) * (60 / p.tempo)
      ).toBeLessThan(6);
    }
  });

  it("un lieu garde sa signature", () => {
    expect(signatureOf("snow", false)).toBe(signatureOf("snow", false));
    expect(signatureOf(null, false).kind).toBe("arret");
  });
});

describe("Le directeur", () => {
  it("laisse 4 à 15 s de silence, moins quand on roule vite", () => {
    const calm = gaps(listen(new MusicDirector(seeded()), 600, state()));
    const fast = gaps(
      listen(
        new MusicDirector(seeded()),
        600,
        state({ speed: 1, drifting: true, near: 1 })
      )
    );
    const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
    // (une seconde de résonance avant que le silence ne compte)
    expect(Math.min(...fast)).toBeGreaterThan(4);
    expect(Math.max(...calm)).toBeLessThan(16.2);
    expect(mean(fast)).toBeLessThan(mean(calm) - 3);
  });

  it("met la basse seulement quand ça va vite", () => {
    const bass = (s: MusicState) =>
      listen(new MusicDirector(seeded()), 300, s).some((h) =>
        h.cue.notes.some((n) => n.voice === "basse")
      );
    expect(bass(state())).toBe(false);
    expect(bass(state({ speed: 1, boosting: true }))).toBe(true);
  });

  it("joue la signature du lieu une fois par arrêt", () => {
    const director = new MusicDirector(seeded());
    const id = signatureOf("meadow", false).id;
    const signed = (h: { cue: MusicCue }[]) =>
      h.filter((x) => x.cue.phrase === id).length;
    const stopped = listen(director, 60, state({ speed: 0 }));
    expect(signed(stopped)).toBe(1);
    const at = stopped.find((h) => h.cue.phrase === id)?.at;
    expect(at).toBeGreaterThanOrEqual(STILL_AFTER - 0.1);
    expect(at).toBeLessThan(STILL_AFTER + 6);
    listen(director, 2, state({ speed: 0.5 }));
    expect(signed(listen(director, 20, state({ speed: 0 })))).toBe(1);
  });

  it("ne pose jamais une phrase sur une autre", () => {
    for (let seed = 1; seed < 40; seed++) {
      const director = new MusicDirector(seeded(seed));
      const heard = [
        ...listen(director, 4, state()),
        ...listen(director, 40, state({ speed: 0 })).map((h) => ({
          ...h,
          at: h.at + 4,
        })),
      ];
      expect(Math.min(...gaps(heard))).toBeGreaterThan(2);
    }
  });

  it("met une note dans un grand saut, pas dans un petit", () => {
    const jump = (s: number) =>
      listen(new MusicDirector(seeded()), s, state({ airborne: true })).map(
        (h) => h.cue.phrase
      );
    expect(jump(0.4)).toEqual([]);
    expect(jump(1)).toEqual(["saut"]);
  });

  it("ne rejoue pas une phrase récente, reste dans la gamme", () => {
    const heard = listen(new MusicDirector(seeded(7)), 900, state());
    heard.forEach((h, n) =>
      expect(
        heard.slice(Math.max(0, n - 5), n).map((x) => x.cue.phrase)
      ).not.toContain(h.cue.phrase)
    );
    const mood = moodOf(state());
    for (const note of heard.flatMap((h) => h.cue.notes)) {
      expect(SCALES[mood.scale]).toContain(
        (((note.midi - mood.root) % 12) + 12) % 12
      );
      expect(note.midi).toBeGreaterThan(35);
      expect(note.midi).toBeLessThan(100);
    }
  });

  it("l'intensité vient de la conduite, bornée", () => {
    expect(drive(state({ speed: 0 }))).toBe(0);
    expect(
      drive(state({ speed: 1, drifting: true, boosting: true, near: 1 }))
    ).toBe(1);
  });
});

describe("L'état du jeu pour la musique", () => {
  const place = {
    biome: "snow",
    night: 0,
    cave: false,
    height: 350,
    weather: { rain: 0, drizzle: 1 },
  };
  const kart = (over: object = {}) =>
    ({ x: 0, y: 0, accelerationLevel: 0, bonus: 1, ...over }) as Racer;

  it("lit la conduite, le lieu et le kart le plus proche", () => {
    const s = musicStateOf(
      kart({ status: RacerStatus.drifting, airborne: true, bonus: 1.5 }),
      place,
      [kart({ x: 10 })]
    );
    expect(s).toMatchObject({
      speed: 0,
      drifting: true,
      airborne: true,
      boosting: true,
      biome: "snow",
      altitude: 0.5,
      rain: 0.6,
    });
    expect(s.near).toBeGreaterThan(0.5);
  });

  it("seul sur l'île : personne tout près", () => {
    expect(musicStateOf(kart(), place, []).near).toBe(0);
  });
});

describe("Le moteur", () => {
  it("attend que le navigateur permette le son", () => {
    const engine = new AdaptiveMusicEngine(
      () => ({ ctx: { state: "suspended" } as BaseAudioContext, out: null! }),
      seeded()
    );
    for (let n = 0; n < 200; n++) {
      engine.update(0.05, state());
    }
    // (le temps ne passe pas : pas de phrases perdues en silence)
    expect(engine.snapshot()).toBeNull();
    engine.hush();
    engine.dispose();
  });
});
