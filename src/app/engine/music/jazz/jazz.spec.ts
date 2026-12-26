// @ts-expect-error: node (vitest), the types come without it
import { readFileSync } from "node:fs";
import { CARNET_REGIONS } from "../../hub/carnet/carnet-catalog";
import { Arranger, JazzNote, RANGES, rests, rubs, swung } from "./arranger";
import {
  Conductor,
  JazzBar,
  JazzState,
  LOOK_AHEAD,
  PLAYS_FOR,
  RACE_PACE,
  RESTS_FOR,
  WINKS,
  motifShift,
  turnaround,
} from "./conductor";
import { JazzPlayer, attackOf } from "./player";
import { chordOf, midiOf, nearest, transpose } from "./theory";
import {
  MOTIFS,
  MusicRegion,
  TUNES,
  TuneBar,
  ZONE_TUNES,
  beatsOf,
  motifAt,
} from "./tunes";
import { BIOME_ZONES, zoneOf } from "./zones";

const STATE: JazzState = {
  zone: "campagne",
  night: 0,
  energy: 0.6,
  race: false,
};
/** Un hasard toujours pareil : un générateur congruentiel, brassé */
function luck(seed: number): () => number {
  let a = seed * 7919 + 1;
  return () => {
    a = (a * 48_271) % 2_147_483_647;
    return a / 2_147_483_647;
  };
}
/** L'île jouée tant de secondes, image par image ; `at` change l'état en route */
function listen(
  seconds: number,
  at: (t: number) => Partial<JazzState> = () => ({}),
  seed = 5,
  conductor = new Conductor(luck(seed))
): JazzBar[] {
  const bars: JazzBar[] = [];
  for (let t = 0; t < seconds; t += 1 / 30) {
    const bar = conductor.step(t, { ...STATE, ...at(t) });
    if (bar) {
      bars.push(bar);
    }
  }
  return bars;
}
/** Le dessin d'un air : ses notes, à partir de la première */
const drawn = (midis: number[]) => midis.map((m) => m - midis[0]).join();
const sung = (list: readonly TuneBar[]) =>
  list.flatMap((bar) => bar.melody.map((n) => n.midi));
const tuned = (bar: JazzBar) =>
  bar.notes.filter(
    (n): n is JazzNote & { pitch: number } => typeof n.pitch === "number"
  );

describe("les morceaux", () => {
  const bars = TUNES.flatMap((tune) =>
    Object.entries(tune.parts).flatMap(([part, list]) =>
      list.map((bar, n) => ({
        name: `${tune.id} ${part}${n + 1}`,
        bar,
        beats: beatsOf(tune.feel),
      }))
    )
  );

  it("huit mesures par partie, toutes celles de la forme", () => {
    for (const tune of TUNES) {
      for (const letter of tune.form) {
        expect(tune.parts[letter], `${tune.id} ${letter}`).toHaveLength(8);
      }
    }
  });

  it("les notes ne se chevauchent pas et tiennent dans leur mesure", () => {
    for (const { name, bar, beats } of bars) {
      let end = 0;
      for (const { beat, length } of bar.melody) {
        expect(beat, name).toBeGreaterThanOrEqual(end);
        end = beat + length;
      }
      expect(end, name).toBeLessThanOrEqual(beats);
    }
  });

  it("les notes tenues sonnent sur leur accord", () => {
    for (const { name, bar, beats } of bars) {
      for (const { beat, midi, length } of bar.melody) {
        const chord =
          bar.chords[Math.floor((beat * bar.chords.length) / beats)];
        if (length >= 1.5) {
          expect(rests(chord, midi), `${name}, temps ${beat}`).toBe(true);
        }
      }
    }
  });

  it("le motif de sa région est dans chacun, et aucun autre, sur un deux-cinq", () => {
    for (const tune of TUNES) {
      const found = new Set<string>();
      for (const part of Object.values(tune.parts)) {
        for (let n = 0; n + 1 < part.length; n++) {
          const [bar, next] = [part[n], part[n + 1]];
          for (const [region, { four }] of Object.entries(MOTIFS)) {
            if (drawn(sung([bar, next])) === drawn(sung(four))) {
              found.add(region);
              expect(bar.chords[0].kind, tune.id).toBe("m7");
              expect(next.chords[0].kind, tune.id).toBe("9");
              expect((bar.chords[0].root + 5) % 12, tune.id).toBe(
                next.chords[0].root
              );
            }
          }
        }
      }
      expect([...found], tune.id).toEqual([tune.region]);
    }
  });

  it("cinq régions, un motif chacune : ni le même rythme, ni le même dessin", () => {
    const zones = (region: MusicRegion) =>
      CARNET_REGIONS.map(({ id }) => id).filter(
        (id) => ZONE_TUNES[id].region === region
      );
    expect(zones("coeur").sort()).toEqual(["campagne", "sud", "ville"]);
    expect(zones("jardins").sort()).toEqual(["bambou", "cote", "sakura"]);
    expect(zones("nord").sort()).toEqual(["montagne", "nord", "toundra"]);
    expect(zones("feu").sort()).toEqual(["basalte", "volcan"]);
    expect(zones("sables").sort()).toEqual(["desert", "gres"]);
    const motifs = Object.values(MOTIFS);
    const rhythm = (list: readonly TuneBar[]) =>
      list.map((bar) => bar.melody.map((n) => n.beat).join()).join("|");
    expect(new Set(motifs.map((m) => rhythm(m.four))).size).toBe(motifs.length);
    expect(new Set(motifs.map((m) => drawn(sung(m.four)))).size).toBe(
      motifs.length
    );
    // (en valse : les mêmes notes, en trois temps ; sinon, il le dit)
    for (const { four, three } of motifs) {
      expect(sung(three ?? four)).toEqual(sung(four));
    }
    expect(() => motifAt("sables", 0, 3)).toThrow("valse");
  });

  it("chaque soliste a l'air entier dans sa tessiture : aucun saut d'octave", () => {
    for (const tune of TUNES) {
      const midis = Object.values(tune.parts)
        .flat()
        .flatMap((bar) => bar.melody.map((n) => n.midi));
      for (const { instrument, octave } of [tune.day, tune.night, tune.reply]) {
        const [low, high] = RANGES[instrument]!;
        const name = `${tune.id}, ${instrument}`;
        expect(Math.min(...midis) + 12 * octave, name).toBeGreaterThanOrEqual(
          low
        );
        expect(Math.max(...midis) + 12 * octave, name).toBeLessThanOrEqual(
          high
        );
      }
    }
  });

  it("aucun ne ressemble à un autre : ni le rythme, ni le dessin de ses débuts", () => {
    const seen = new Map<string, string>();
    for (const tune of TUNES) {
      const start = tune.parts[tune.form[0]].slice(0, 2);
      const notes = start.flatMap((bar, n) =>
        bar.melody.map((m) => ({ at: 4 * n + m.beat, midi: m.midi }))
      );
      for (const key of [
        notes.map((n) => n.at).join(),
        notes.map((n) => n.midi - notes[0].midi).join(),
      ]) {
        expect(seen.get(key), tune.id).toBeUndefined();
        seen.set(key, tune.id);
      }
    }
    expect(new Set(TUNES.map((t) => t.name)).size).toBe(TUNES.length);
  });

  it("chaque zone a son air à elle, et chaque biome sa zone", () => {
    for (const { id } of CARNET_REGIONS) {
      expect(ZONE_TUNES[id], id).toBeDefined();
      expect(Object.values(BIOME_ZONES), id).toContain(id);
    }
    expect(new Set(TUNES.map((t) => t.id)).size).toBe(CARNET_REGIONS.length);
    const { biomes } = JSON.parse(
      readFileSync("src/assets/hub/island1/island.json", "utf8")
    ) as { biomes: { id: string }[] };
    for (const { id } of biomes) {
      expect(BIOME_ZONES[id], id).toBeDefined();
    }
    expect(zoneOf(null)).toBe("cote");
  });
});

describe("la théorie", () => {
  it("lit les notes et les accords", () => {
    expect(midiOf("C4")).toBe(60);
    expect(midiOf("Bb4")).toBe(70);
    expect(chordOf("Am7b5")).toEqual({ root: 9, kind: "m7b5" });
    expect(chordOf("F")).toEqual({ root: 5, kind: "6" });
    expect(() => chordOf("H7")).toThrow();
    expect(transpose(chordOf("C9"), -3).root).toBe(9);
    expect(nearest(0, 62, 48, 72)).toBe(60);
  });

  it("le deux-cinq du morceau, et le motif qui s'y pose sans grand saut", () => {
    expect(turnaround(5, false)).toEqual([chordOf("Gm7"), chordOf("C9")]);
    expect(motifShift(7)).toBe(0);
    for (let root = 0; root < 12; root++) {
      expect(Math.abs(motifShift(root))).toBeLessThanOrEqual(6);
      expect((((7 + motifShift(root)) % 12) + 12) % 12).toBe(root);
    }
  });

  it("la croche balancée, ou droite", () => {
    expect(swung(1.5, "droit")).toBe(1.5);
    expect(swung(1.5, "swing")).toBeCloseTo(1.63);
    expect(swung(2, "swing")).toBe(2);
  });
});

describe("l'orchestre", () => {
  it("la basse reste dans son registre et marche sans sauter", () => {
    for (const { id: zone } of CARNET_REGIONS) {
      const bass = listen(150, () => ({ zone })).flatMap((bar) =>
        tuned(bar).filter((n) => n.instrument === "basse")
      );
      for (let n = 1; n < bass.length; n++) {
        expect(bass[n].pitch).toBeGreaterThanOrEqual(28);
        expect(bass[n].pitch).toBeLessThanOrEqual(52);
        expect(Math.abs(bass[n].pitch - bass[n - 1].pitch)).toBeLessThanOrEqual(
          14
        );
      }
    }
  });

  it("toutes les notes tiennent dans la mesure, à une force raisonnable", () => {
    for (const { id } of CARNET_REGIONS) {
      for (const night of [0, 1]) {
        for (const bar of listen(90, () => ({ zone: id, night }))) {
          for (const note of bar.notes) {
            expect(note.at).toBeGreaterThanOrEqual(0);
            expect(note.at, id).toBeLessThan((bar.end - bar.time) / bar.beat);
            expect(note.length).toBeGreaterThan(0);
            expect(note.velocity).toBeGreaterThan(0);
            expect(note.velocity).toBeLessThan(1.3);
          }
        }
      }
    }
  });

  it("à l'arrêt il y a moins de notes qu'à fond", () => {
    const count = (energy: number) => {
      const bars = listen(100, () => ({ energy }));
      return bars.reduce((sum, bar) => sum + bar.notes.length, 0) / bars.length;
    };
    expect(count(1)).toBeGreaterThan(count(0) * 1.6);
  });

  it("à l'arrêt, la basse et le piano sans batterie : rien qui souffle", () => {
    const drums = (energy: number, zone: JazzState["zone"]) =>
      listen(60, () => ({ energy, zone })).flatMap((bar) =>
        bar.notes.filter((n) => n.instrument === "batterie")
      );
    for (const { id } of CARNET_REGIONS) {
      const { feel } = ZONE_TUNES[id];
      if (feel === "swing" || feel === "valse" || feel === "marche") {
        expect(drums(0, id), id).toEqual([]);
      }
      expect(drums(0.6, id).length, id).toBeGreaterThan(20);
      // (les maracas restent derrière les notes)
      for (const { pitch, velocity } of drums(0.6, id)) {
        if (String(pitch).startsWith("shaker")) {
          expect(velocity).toBeLessThan(0.2);
        }
      }
    }
  });

  it("la nuit, un autre soliste, et la cymbale se tait", () => {
    const heard = (night: number) =>
      new Set(
        listen(80, () => ({ zone: "ville", night, energy: 0.5 })).flatMap(
          (bar) =>
            bar.notes.map((n) =>
              n.instrument === "batterie" ? n.pitch : n.instrument
            )
        )
      );
    expect(heard(0)).toContain("ride");
    expect(heard(0)).not.toContain("sourdine");
    expect(heard(1)).toContain("sourdine");
    expect(heard(1)).not.toContain("ride");
  });

  it("rien un demi-ton sous une note tenue de l'air", () => {
    const arranger = new Arranger(luck(3));
    /** Les notes de l'accompagnement et celles de l'air qui sonnent avec elles */
    const check = (tune: (typeof TUNES)[number], night: number) => {
      const beats = beatsOf(tune.feel);
      const lead = night ? tune.night.instrument : tune.day.instrument;
      for (const list of Object.values(tune.parts)) {
        list.forEach((bar, index) => {
          const next = list[(index + 1) % 8].chords[0];
          const plan = { tune, bar, next, index, night, energy: 0.5 };
          const comp = arranger.arrange({ ...plan, lead: "theme" }).filter(
            ({ instrument, pitch, at }) =>
              instrument === tune.comp &&
              instrument !== lead &&
              // (ni la basse de la harpe, ni l'accord qui annonce la suite)
              !(instrument === "harpe" && Number(pitch) < 57) &&
              at < beats - 0.6
          );
          for (const { pitch, at } of comp) {
            const n = Math.floor(((at + 0.4) * bar.chords.length) / beats);
            const chord = bar.chords[Math.min(bar.chords.length - 1, n)];
            for (const { beat, length, midi } of bar.melody) {
              if (length >= 1 && beat <= at && beat + length > at + 0.1) {
                expect(
                  rubs(Number(pitch), midi, chord.root),
                  `${tune.id} ${index + 1}, temps ${at}`
                ).toBe(false);
              }
            }
          }
        });
      }
    };
    for (const tune of TUNES) {
      check(tune, 0);
      check(tune, 1);
    }
  });

  it("la valse à trois temps, l'écho tout bas", () => {
    for (const zone of ["toundra", "basalte"] as const) {
      for (const bar of listen(40, () => ({ zone }))) {
        expect((bar.end - bar.time) / bar.beat).toBeCloseTo(3);
      }
    }
    const [call, echo] = listen(40, () => ({ zone: "montagne" }))
      .filter((bar) => bar.phase === "jeu")
      .map((bar) => bar.notes.filter((n) => n.instrument === "trompette"));
    expect(call.map((n) => n.pitch)).toEqual(echo.map((n) => n.pitch));
    expect(echo[0].velocity).toBeLessThan(call[0].velocity * 0.7);
  });

  it("sans hasard heureux : la même graine, la même musique", () => {
    expect(listen(40)).toEqual(listen(40));
    expect(new Arranger(luck(1))).toBeDefined();
  });
});

describe("le chef", () => {
  it("commence par le leitmotiv, presque seul", () => {
    const [first, second, third] = listen(20);
    expect([first.phase, second.phase, third.phase]).toEqual([
      "entree",
      "entree",
      "jeu",
    ]);
    const lead = tuned(first).filter((n) => n.instrument !== "basse");
    const steps = lead.map((n) => n.pitch - lead[0].pitch);
    expect(steps).toEqual([0, 3, 7, 10, 9, 7]);
    expect(first.notes.some((n) => n.instrument === "batterie")).toBe(false);
  });

  it("chaque zone entre par le motif de sa région", () => {
    for (const { id: zone } of CARNET_REGIONS) {
      const { day, region, feel } = ZONE_TUNES[zone];
      const lead = listen(12, () => ({ zone }))
        .slice(0, 2)
        .flatMap(tuned)
        .filter((n) => n.instrument === day.instrument)
        .map((n) => n.pitch);
      const motif = motifAt(region, 0, beatsOf(feel));
      const [first] = sung(motif);
      const steps = sung(motif).map((m) => m - first);
      // (à la deuxième mesure, le piano et la harpe posent aussi leurs accords)
      let next = 0;
      for (const pitch of lead) {
        if (pitch - lead[0] === steps[next]) {
          next++;
        }
      }
      expect(next, zone).toBe(steps.length);
    }
  });

  it("loin du Cœur, un morceau sur trois finit sur le leitmotiv, tout bas", () => {
    const endings = (zone: JazzState["zone"], seed: number) =>
      listen(280, () => ({ zone }), seed).filter((bar) => bar.phase === "fin");
    const cites = (zone: JazzState["zone"], seed: number) => {
      const { reply } = ZONE_TUNES[zone];
      const notes = endings(zone, seed)
        .slice(0, 2)
        .flatMap(tuned)
        .filter((n) => n.instrument === reply.instrument);
      return drawn(notes.map((n) => n.pitch)) === drawn(sung(MOTIFS.coeur.four))
        ? notes
        : null;
    };
    const seeds = Array.from({ length: 24 }, (_, n) => n + 1);
    // (le soliste qui répond n'y pose pas d'accords : ses notes sont tout l'air)
    const heard = seeds.map((seed) => cites("desert", seed)).filter(Boolean);
    expect(heard.length / seeds.length).toBeGreaterThan(WINKS / 3);
    expect(heard.length / seeds.length).toBeLessThan(WINKS * 2);
    for (const note of heard[0]!) {
      expect(note.velocity).toBeLessThan(0.7);
    }
    expect(seeds.slice(0, 8).some((seed) => cites("campagne", seed))).toBe(
      false
    );
  });

  it("les mesures se suivent sans trou ni chevauchement", () => {
    const bars = listen(120, (t) => ({
      zone: t < 40 ? "campagne" : t < 80 ? "toundra" : "cote",
      energy: t % 20 < 10 ? 0.2 : 0.9,
    }));
    for (let n = 1; n < bars.length; n++) {
      expect(bars[n].time).toBeCloseTo(bars[n - 1].end, 5);
    }
  });

  it("une zone nouvelle passe par un pont de deux mesures, le tempo glisse", () => {
    const bars = listen(60, (t) => ({ zone: t < 25 ? "campagne" : "sakura" }));
    const from = bars.findIndex((bar) => bar.phase === "pont");
    expect(bars[from].time).toBeGreaterThan(25);
    expect(bars[from].time).toBeLessThan(
      25 + 3.5 + 2 * 4 * bars[from - 1].beat + 1
    );
    expect(bars.slice(from, from + 3).map((b) => b.phase)).toEqual([
      "pont",
      "pont",
      "jeu",
    ]);
    expect(bars[from + 2].tune).toBe("petales");
    for (let n = 1; n < bars.length; n++) {
      const change = bars[n - 1].beat / bars[n].beat;
      expect(change).toBeGreaterThan(0.87);
      expect(change).toBeLessThan(1.13);
    }
  });

  it("longer une frontière ne fait pas danser l'orchestre", () => {
    const bars = listen(60, (t) => ({
      zone: Math.floor(t / 2) % 2 ? "campagne" : "ville",
    }));
    expect(new Set(bars.map((bar) => bar.tune)).size).toBe(1);
  });

  it("finit sa grille, se tait un moment, puis revient", () => {
    const bars = listen(420);
    const last = bars.findIndex(
      (bar, n) => n > 0 && bars[n + 1] && bars[n + 1].time - bar.time > 10
    );
    const end = bars[last].time + 4 * bars[last].beat;
    expect(end).toBeGreaterThan(PLAYS_FOR);
    expect(end).toBeLessThan(PLAYS_FOR + 90);
    const rest = bars[last + 1].time - end;
    expect(rest).toBeGreaterThanOrEqual(RESTS_FOR[0] - 0.1);
    expect(rest).toBeLessThanOrEqual(RESTS_FOR[1] + 0.1);
    expect(bars[last + 1].phase).toBe("entree");
  });

  it("une course : plus vite, et sans attendre la fin d'un silence", () => {
    const conductor = new Conductor(luck(5));
    const race = listen(40, (t) => ({ race: t > 0.5 }), 5, conductor);
    expect(race[0].time).toBeLessThan(1);
    for (const { id: zone } of CARNET_REGIONS) {
      const last = listen(40, () => ({ zone, race: true })).at(-1)!;
      expect(60 / last.beat, zone).toBeCloseTo(
        ZONE_TUNES[zone].bpm * RACE_PACE,
        0
      );
      // (jouable : jamais plus de huit notes du soliste par seconde)
      const { day } = ZONE_TUNES[zone];
      const lead = last.notes.filter((n) => n.instrument === day.instrument);
      expect(lead.length / (last.end - last.time), zone).toBeLessThan(
        day.instrument === "piano" || day.instrument === "harpe" ? 25 : 8
      );
    }
  });

  it("une victoire : le leitmotiv à trois voix, un accord, puis un vrai silence", () => {
    const conductor = new Conductor(luck(5));
    listen(30, undefined, 5, conductor);
    const bars = conductor.win(30.1, { ...STATE, race: true });
    expect(bars.map((b) => b.phase)).toEqual(["fete", "fete", "fete"]);
    expect(bars[0].time).toBe(30.1);
    const brass = bars[0].notes.filter((n) => n.instrument === "trompette");
    expect(brass).toHaveLength(6);
    // (partout sur l'île : la victoire a le leitmotiv du jeu, jamais le motif du coin)
    for (const { id: zone } of CARNET_REGIONS) {
      const won = new Conductor(luck(5)).win(1, { ...STATE, zone });
      const horn = won
        .slice(0, 2)
        .flatMap(tuned)
        .filter((n) => n.instrument === "trompette")
        .map((n) => n.pitch);
      expect(drawn(horn), zone).toContain(drawn(sung(MOTIFS.coeur.four)));
    }
    const end = bars[2].time + 4 * bars[2].beat;
    // (l'écran du résultat fait taire l'île : le silence n'en est pas raccourci)
    conductor.hush();
    for (let t = 30; t < end + RESTS_FOR[0] - 0.5; t += 0.1) {
      // (la course encore là quelques images : elle ne relance pas l'orchestre)
      expect(conductor.step(t, { ...STATE, race: t < 32 })).toBeNull();
    }
    // (une autre course, elle, n'attend pas)
    expect(conductor.step(end + 20, { ...STATE, race: true })).not.toBeNull();
  });

  it("une défaite : un silence, puis l'entrée", () => {
    const conductor = new Conductor(luck(5));
    listen(30, undefined, 5, conductor);
    conductor.rest(30);
    expect(conductor.step(30 + RESTS_FOR[0] - 0.5, STATE)).toBeNull();
    expect(conductor.step(30 + RESTS_FOR[1], STATE)!.phase).toBe("entree");
  });

  it("coupée net (une pause), elle reprend au début d'une partie", () => {
    const conductor = new Conductor(luck(5));
    listen(30, undefined, 5, conductor);
    conductor.hush();
    const bar = [30, 31, 32, 33, 34]
      .map((t) => conductor.step(t, STATE))
      .find(Boolean)!;
    expect(bar.time).toBeGreaterThan(30 + LOOK_AHEAD);
    expect(bar.phase).toBe("jeu");
    expect(conductor.snapshot(34)!.bar).toBeLessThanOrEqual(3);
  });

  it("un onglet endormi : elle reprend maintenant, sans rattraper", () => {
    const conductor = new Conductor(luck(5));
    listen(20, undefined, 5, conductor);
    const bar = conductor.step(500, STATE)!;
    expect(bar.time).toBeGreaterThanOrEqual(500);
    expect(bar.time).toBeLessThan(500.2);
  });
});

describe("les instruments", () => {
  const cards = JSON.parse(
    readFileSync("src/assets/music/instruments.json", "utf8")
  ) as Record<
    string,
    { gain: number; notes: [number | string, number, number][] }
  >;

  it("chaque instrument des morceaux a ses notes, assez serrées", () => {
    const used = new Set(
      TUNES.flatMap((tune) => [
        tune.day.instrument,
        tune.night.instrument,
        tune.reply.instrument,
        tune.comp,
      ])
    );
    for (const name of [...used, "basse", "vibraphone"]) {
      const keys = cards[name].notes.map(([key]) => key as number);
      for (let n = 1; n < keys.length; n++) {
        expect(keys[n] - keys[n - 1], name).toBeGreaterThan(0);
        expect(keys[n] - keys[n - 1], name).toBeLessThan(13);
      }
    }
  });

  it("chaque coup de batterie joué existe", () => {
    const hits = new Set(
      [
        ...listen(200, () => ({ energy: 1 })),
        ...CARNET_REGIONS.flatMap(({ id: zone }) =>
          listen(60, () => ({ zone, energy: 1 }))
        ),
      ].flatMap((bar) =>
        bar.notes.filter((n) => n.instrument === "batterie").map((n) => n.pitch)
      )
    );
    const known = cards["batterie"].notes.map(([key]) => key);
    for (const hit of [...hits, "crash"]) {
      expect(known).toContain(hit);
    }
  });

  it("un son qui n'est pas venu est redemandé un peu plus tard", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // (un moteur de son factice : ses nœuds acceptent tout et ne font rien)
    const node = (): unknown =>
      new Proxy(() => {}, {
        get: (_, key) => (key === "then" ? undefined : node()),
        set: () => true,
        apply: () => node(),
      });
    const clock = { now: 0 };
    const ctx = {
      createGain: node,
      createBiquadFilter: node,
      createStereoPanner: node,
      createDelay: node,
      createChannelMerger: node,
      get currentTime() {
        return clock.now;
      },
      sampleRate: 44_100,
      decodeAudioData: async () => ({
        sampleRate: 44_100,
        getChannelData: () => new Float32Array(10),
      }),
    } as unknown as BaseAudioContext;
    let network = false;
    const fetchFile = vi.fn(async (url: string) => {
      if (!network) {
        throw new Error("hors ligne");
      }
      return new Response(url.endsWith(".json") ? JSON.stringify(cards) : "");
    });
    const player = new JazzPlayer(ctx, node() as AudioNode, fetchFile);
    const settle = () => new Promise((done) => setTimeout(done, 5));
    expect(player.ready()).toBe(false);
    await settle();
    network = true;
    const asked = fetchFile.mock.calls.length;
    clock.now = 5;
    expect(player.ready()).toBe(false);
    expect(fetchFile.mock.calls.length).toBe(asked);
    clock.now = 20;
    expect(player.ready()).toBe(false);
    await settle();
    expect(player.ready()).toBe(true);
    warn.mockRestore();
  });

  it("l'attaque se retrouve, même si le décodeur a décalé le son", () => {
    const rate = 44_100;
    for (const late of [-0.03, 0, 0.025]) {
      const data = new Float32Array(rate);
      const at = Math.round((0.5 + late) * rate);
      for (let n = at; n < at + 9000; n++) {
        data[n] = Math.sin((n - at) / 12) * 0.5;
      }
      expect(attackOf(data, rate, 0.5, 0.2)).toBeCloseTo(0.5 + late, 2);
    }
  });
});
