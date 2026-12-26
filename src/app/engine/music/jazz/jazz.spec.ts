// @ts-expect-error: node (vitest), the types come without it
import { readFileSync } from "node:fs";
import { CARNET_REGIONS } from "../../hub/carnet/carnet-catalog";
import { Arranger, JazzNote, rests, swung } from "./arranger";
import {
  Conductor,
  JazzBar,
  JazzState,
  LOOK_AHEAD,
  PLAYS_FOR,
  RACE_PACE,
  RESTS_FOR,
  motifShift,
  turnaround,
} from "./conductor";
import { attackOf } from "./player";
import { chordOf, midiOf, nearest, transpose } from "./theory";
import { LEITMOTIV, TUNES, ZONE_TUNES } from "./tunes";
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
const tuned = (bar: JazzBar) =>
  bar.notes.filter(
    (n): n is JazzNote & { pitch: number } => typeof n.pitch === "number"
  );

describe("les morceaux", () => {
  const bars = TUNES.flatMap((tune) =>
    Object.entries(tune.parts).flatMap(([part, list]) =>
      list.map((bar, n) => ({ name: `${tune.id} ${part}${n + 1}`, bar }))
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
    for (const { name, bar } of bars) {
      let end = 0;
      for (const { beat, length } of bar.melody) {
        expect(beat, name).toBeGreaterThanOrEqual(end);
        end = beat + length;
      }
      expect(end, name).toBeLessThanOrEqual(4);
    }
  });

  it("les notes tenues sonnent sur leur accord", () => {
    for (const { name, bar } of bars) {
      for (const { beat, midi, length } of bar.melody) {
        const chord = bar.chords[Math.floor((beat * bar.chords.length) / 4)];
        if (length >= 1.5) {
          expect(rests(chord, midi), `${name}, temps ${beat}`).toBe(true);
        }
      }
    }
  });

  it("le leitmotiv est dans chacun des trois", () => {
    const motif = LEITMOTIV[0].melody.map((n) => n.midi);
    for (const tune of TUNES) {
      expect(
        Object.values(tune.parts).some((part) =>
          part.some(
            (bar) => bar.melody.map((n) => n.midi).join() === motif.join()
          )
        ),
        tune.id
      ).toBe(true);
    }
  });

  it("chaque zone a le sien, trois à elles, et chaque biome sa zone", () => {
    for (const { id } of CARNET_REGIONS) {
      expect(ZONE_TUNES[id], id).toBeDefined();
      expect(Object.values(BIOME_ZONES), id).toContain(id);
    }
    expect(Object.values(ZONE_TUNES).filter((z) => !z.lent)).toHaveLength(3);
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

  it("le deux-cinq du morceau, et le leitmotiv qui s'y pose sans grand saut", () => {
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
    for (const zone of ["ville", "campagne", "volcan", "cote"] as const) {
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
            expect(note.at).toBeLessThan(4.2);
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
    expect(drums(0, "campagne")).toEqual([]);
    expect(drums(0.6, "campagne").length).toBeGreaterThan(20);
    // (les maracas de sakura restent derrière les notes)
    for (const { pitch, velocity } of drums(0.6, "sakura")) {
      if (String(pitch).startsWith("shaker")) {
        expect(velocity).toBeLessThan(0.2);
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

  it("les mesures se suivent sans trou ni chevauchement", () => {
    const bars = listen(120, (t) => ({
      zone: t < 40 ? "campagne" : t < 80 ? "sakura" : "ville",
      energy: t % 20 < 10 ? 0.2 : 0.9,
    }));
    for (let n = 1; n < bars.length; n++) {
      expect(bars[n].time).toBeCloseTo(
        bars[n - 1].time + 4 * bars[n - 1].beat,
        5
      );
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
    const tempo = 60 / race.at(-1)!.beat;
    expect(tempo).toBeCloseTo(ZONE_TUNES.campagne.tune.bpm * RACE_PACE, 0);
  });

  it("une victoire : le leitmotiv à trois voix, un accord, puis un vrai silence", () => {
    const conductor = new Conductor(luck(5));
    listen(30, undefined, 5, conductor);
    const bars = conductor.win(30.1, { ...STATE, race: true });
    expect(bars.map((b) => b.phase)).toEqual(["fete", "fete", "fete"]);
    expect(bars[0].time).toBe(30.1);
    const brass = bars[0].notes.filter((n) => n.instrument === "trompette");
    expect(brass).toHaveLength(6);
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
      Object.values(ZONE_TUNES).flatMap(({ tune }) => [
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
        ...listen(60, () => ({ zone: "sakura" })),
      ].flatMap((bar) =>
        bar.notes.filter((n) => n.instrument === "batterie").map((n) => n.pitch)
      )
    );
    const known = cards["batterie"].notes.map(([key]) => key);
    for (const hit of [...hits, "crash"]) {
      expect(known).toContain(hit);
    }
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
