"""La boucle d'un morceau reçu tout fait (Suno) : l'intro une fois, puis de `b` à `a`.

    .venv/bin/python tools/music/loop-song.py <morceau> <sortie.m4a> <a> <b> [--essai <extrait.m4a>] [--graves -4]
        [--tempo 153] [--cale] [--reprise]

`a`, `b` (s) : deux premiers temps qui se ressemblent ; leur calage est affiné ici, attaque
sur attaque. Le passage est écrit dans le fichier : la fin résonne sous la reprise. `--graves` : les basses
(sous 150 Hz) baissées d'autant (dB), pour accorder les morceaux entre eux. `--tempo` :
celui que dit loop-find.py, s'il s'éloigne de 150. `--cale` : `a` et `b`
déjà calés à la main, pris tels quels (un rythme swingué trompe le calage). `--reprise` : un morceau sans passages
qui se ressemblent, rejoué après son dernier accord ; `a` et `b` pris tels quels (à caler
soi-même sur le temps), la fin résonne plus longtemps. Affiche
la boucle à recopier dans src/app/engine/music/library/music-catalog.ts.
"""

import subprocess
import sys

import numpy as np

RATE = 48_000
LOUDNESS = -16.0
# la reprise entre juste avant son attaque ; l'ancienne s'éteint dessous (s)
LEAD, TAIL, OVER = 0.03, 0.6, 0.2
# --reprise : le dernier accord résonne jusque-là
AGAIN_TAIL = 1.5
TEMPO = 150


def read(path, bass=0.0):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-af", f"bass=g={bass}:f=150:w=0.7", "-ac", "2", "-ar", str(RATE),
                          "-f", "f32le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2)


def write(path, sound, gain):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2",
                    "-i", "-", "-af", f"volume={gain}dB,alimiter=limit=0.95:level=0",
                    "-ar", "44100", "-c:a", "aac", "-b:a", "160k", path],
                   input=sound.astype(np.float32).tobytes(), check=True)


def attacks(sound):
    """Les attaques par bandes de fréquence, une ligne toutes les 4 ms ; et leur heure (s)"""
    size, step = 2048, RATE // 250
    mono = sound.mean(1)
    views = np.lib.stride_tricks.sliding_window_view(mono, size)[::step]
    tones = np.abs(np.fft.rfft(views * np.hanning(size), axis=1))
    pitch = np.fft.rfftfreq(size, 1 / RATE)
    edges = [40, 120, 200, 300, 420, 600, 850, 1200, 1700, 2400, 3400, 4800, 7000, 10000]
    loud = np.log1p(30 * np.stack([tones[:, (pitch >= low) & (pitch < high)].mean(1)
                                   for low, high in zip(edges, edges[1:])], 1))
    rises = np.maximum(0, loud[4:] - loud[:-4])
    return rises, (np.arange(len(rises)) + 2) / 250 + size / 2 / RATE


def around(rises, times, at):
    first = int(np.searchsorted(times, at - 6))
    cut = rises[first:first + 3000]
    cut = cut - cut.mean(0)
    return cut / np.linalg.norm(cut)


def beat(rises, times, at, tempo):
    """Le retard du vrai temps sur `at` (s), et le tempo, d'après cinq secondes autour"""
    near = abs(times - at) < 5
    loud, when = rises[near].sum(1), times[near] - at
    turns = {bpm: (loud * np.exp(2j * np.pi * when * bpm / 60)).sum()
             for bpm in np.arange(tempo - 2, tempo + 2, 0.1)}
    bpm = max(turns, key=lambda one: abs(turns[one]))
    return np.angle(turns[bpm]) / (2 * np.pi) * 60 / bpm, bpm


def fitted(sound, a, b, tempo):
    """`a` et `b` calés l'un sur l'autre, puis sur le temps"""
    # 1. la reprise calée sur la fin : douze secondes d'attaques, bande par bande
    rises, times = attacks(sound)
    end_side = around(rises, times, b)
    shifts = np.arange(-0.1, 0.101, 0.004)
    match = [float((around(rises, times, a + s) * end_side).sum()) for s in shifts]
    a += float(shifts[int(np.argmax(match))])
    # 2. les deux ensemble, juste avant le vrai temps
    late, bpm = beat(rises, times, b, tempo)
    a, b = a + late - 0.01, b + late - 0.01
    print(f"ressemblance {max(match):.2f}, décalage {shifts[int(np.argmax(match))] * 1000:.0f} ms, "
          f"temps {late * 1000:.0f} ms, {bpm:.1f} bpm")
    return a, b


def main():
    song, out, a, b = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
    bass = float(sys.argv[sys.argv.index("--graves") + 1]) if "--graves" in sys.argv else 0.0
    tempo = float(sys.argv[sys.argv.index("--tempo") + 1]) if "--tempo" in sys.argv else TEMPO
    again = "--reprise" in sys.argv
    long = AGAIN_TAIL if again else TAIL
    sound = read(song, bass)
    if not again and "--cale" not in sys.argv:
        a, b = fitted(sound, a, b, tempo)
    # 3. le passage
    lead, tail = int(LEAD * RATE), int(long * RATE)
    ia, ib = int(a * RATE), int(b * RATE)
    old, new = sound[ib - lead:ib + tail], sound[ia - lead:ia + tail]
    came = np.clip(np.arange(lead + tail) / lead, 0, 1)[:, None]
    gone = np.where(np.arange(lead + tail) < lead, 1,
                    np.cos(np.clip((np.arange(lead + tail) - lead) / tail, 0, 1) * np.pi / 2) ** 2)[:, None]
    whole = np.concatenate([sound[:ib - lead], old * gone * (1 - 0.4 * came)
                            + new * np.sin(came * np.pi / 2), sound[ia + tail:ia + tail + int(OVER * RATE)]])
    said = subprocess.run(["ffmpeg", "-hide_banner", "-i", song, "-af", f"bass=g={bass}:f=150:w=0.7,ebur128", "-f", "null", "-"],
                          capture_output=True, text=True).stderr
    gain = LOUDNESS - float(said.split("Integrated loudness")[1].split("I:")[1].split("LUFS")[0])
    write(out, whole, gain)
    start, end = a + long, b + long
    print(f"{out.split('/')[-1]} : boucle {start:.3f} {end:.3f} ({end - start:.1f} s), fichier {len(whole) / RATE:.1f} s")
    if "--essai" in sys.argv:
        # douze secondes avant le raccord, seize après
        play = np.concatenate([whole[ib - 12 * RATE:int(end * RATE)],
                               sound[int(start * RATE):int(start * RATE) + 16 * RATE]]).copy()
        edge = RATE // 4
        play[:edge] *= np.linspace(0, 1, edge)[:, None]
        play[-4 * edge:] *= np.linspace(1, 0, 4 * edge)[:, None]
        write(sys.argv[sys.argv.index("--essai") + 1], play, gain)


if __name__ == "__main__":
    main()
