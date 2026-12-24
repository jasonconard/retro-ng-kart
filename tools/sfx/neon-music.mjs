/**
 * La musique de DJ Néon à l'écoute : ses trois morceaux (neon-score.ts), les quatre phases
 * à la suite, rejoués ici avec les timbres de neon-music.ts (sans ses filtres du combat).
 * Rien d'enregistré : tout est calculé.
 *   node tools/sfx/neon-music.mjs   ->  tools/sfx/out/dj-neon/neon-musique-{a,b,c}.mp3
 * puis `node tools/sfx/game-sounds.mjs 7` pour la page.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { NEON_TUNES, neonNotes, STEPS } from "../../src/app/engine/hub/boss/neon-score.ts";

const RATE = 44100;
const out = fileURLToPath(new URL("./out/dj-neon/", import.meta.url));
/** Le tempo de chaque phase (NEON_PHASES, dj-neon.ts) */
const BPM = [100, 112, 122, 132];
const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const triangle = (p) => 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5);
const sine = (p) => Math.sin(2 * Math.PI * p);

/** Un filtre du second degré (les formules de Web Audio), sur un bruit */
function filtered(type, frequency, n) {
  const w = (2 * Math.PI * frequency) / RATE, c = Math.cos(w), a = Math.sin(w) / 2;
  const [b0, b1, b2] = type === "highpass" ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [a, 0, -a];
  const y = new Float32Array(n);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let k = 0; k < n; k++) {
    const x = Math.random() * 2 - 1;
    const v = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a);
    x2 = x1; x1 = x; y2 = y1; y1 = v; y[k] = v;
  }
  return y;
}

function render(tune) {
  const seconds = BPM.reduce((sum, bpm) => sum + (STEPS / 4) * (60 / bpm), 0) + 1.5;
  const mix = new Float32Array(Math.ceil(seconds * RATE));
  const put = (at, long, wave) => {
    const first = Math.round(at * RATE);
    for (let k = 0; k < long * RATE && first + k < mix.length; k++) mix[first + k] += wave(k / RATE);
  };
  const hit = (t, peak, fall) => peak * (t < 0.005 ? t / 0.005 : Math.exp((0.005 - t) / fall));
  const held = (t, peak, rise, end, fall) =>
    peak * Math.min(1, t / rise) * (t > end ? Math.exp((end - t) / fall) : 1);
  const play = ({ voice, midi, velocity }, at, long) => {
    const f = hertz(midi);
    if (voice === "kick") {
      let phase = 0;
      put(at, 0.4, (t) => {
        phase += (t < 0.09 ? 118 * (44 / 118) ** (t / 0.09) : 44) / RATE;
        return hit(t, 0.6 * velocity, 0.09) * sine(phase);
      });
    } else if (voice === "hat" || voice === "clap") {
      const hat = voice === "hat";
      const noise = filtered(hat ? "highpass" : "bandpass", hat ? 6200 : 1500, Math.ceil(0.24 * RATE) + 1);
      let k = 0;
      put(at, 0.24, (t) => hit(t, (hat ? 0.05 : 0.16) * velocity, hat ? 0.022 : 0.055) * noise[k++]);
    } else if (voice === "bass") {
      put(at, long * 3.5, (t) => hit(t, 0.3 * velocity, long * 0.7) * triangle(f * t)
        + hit(t, 0.08 * velocity, long * 0.5) * sine(2 * f * t));
    } else if (voice === "chord") {
      put(at, 0.8, (t) => hit(t, 0.05 * velocity, 0.12) * triangle(f * t));
    } else if (voice === "arp") {
      put(at, 0.7, (t) => hit(t, 0.075 * velocity, 0.11) * sine(f * t)
        + hit(t, 0.012 * velocity, 0.05) * triangle(2 * f * t));
    } else if (voice === "pad") {
      put(at, long * 1.5, (t) => held(t, 0.055 * velocity, long * 0.35, long * 0.8, long * 0.12) * triangle(f * 1.0029 * t));
    } else {
      put(at, long + 0.5, (t) => held(t, 0.085 * velocity, 0.03, long * 0.7, 0.09) * triangle(f * t));
    }
  };
  let start = 0;
  for (const [phase, bpm] of BPM.entries()) {
    const quarter = 15 / bpm;
    for (let step = 0; step < STEPS; step++) {
      for (const note of neonNotes(step, phase, "show", tune)) play(note, start + step * quarter, note.length * quarter);
    }
    start += STEPS * quarter;
  }
  const peak = mix.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
  return { seconds, peak, samples: mix.map((v) => (v / peak) * 0.6) };
}

mkdirSync(out, { recursive: true });
const path = out + "registre.json";
const register = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
register["neon-musique"] = Object.entries(NEON_TUNES).map(([id, tune]) => {
  const { seconds, peak, samples } = render(tune);
  const file = `neon-musique-${id}.mp3`;
  const made = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "-",
    "-c:a", "libmp3lame", "-q:a", "4", out + file], { input: Buffer.from(samples.buffer) });
  if (made.status) throw new Error(String(made.stderr));
  console.log(file, seconds.toFixed(1), "s, crête brute", peak.toFixed(2));
  return { file, long: Math.round(seconds * 10) / 10, sources: [{ from: "synthèse", script: "tools/sfx/neon-music.mjs" }] };
});
writeFileSync(path, JSON.stringify(register, null, 1));
