"""Où boucler un morceau reçu tout fait (Suno) : les passages qui se ressemblent.

    .venv/bin/python tools/music/loop-find.py <morceau> [tempo]

Affiche le volume, la part des graves (à accorder sur Planetary Waltz, environ 39 % : voir
--graves de loop-song.py), puis les raccords b → a, les meilleurs par longueur de boucle.
« notes » : la ressemblance des hauteurs exactes, douze temps autour ; 0,5 au moins (le
joueur a entendu un saut à 0,24). À donner ensuite à loop-song.py : a, puis b.
"""

import subprocess
import sys

import numpy as np

RATE, HOP, SIZE = 22_050, 256, 2048


def read(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(RATE),
                          "-f", "f32le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32)


def beats(sound, tempo):
    """L'heure de chaque temps (s), suivie d'attaque en attaque"""
    views = np.lib.stride_tricks.sliding_window_view(sound, SIZE)[::HOP]
    loud = np.log1p(20 * np.abs(np.fft.rfft(views * np.hanning(SIZE), axis=1)))
    rise = np.r_[0, np.maximum(0, np.diff(loud, axis=0)).mean(1)]
    fps = RATE / HOP
    smooth = np.hanning(int(fps * 0.6))
    rise = np.maximum(0, rise - np.convolve(rise, smooth / smooth.sum(), "same"))
    rise /= rise.std()
    turn, best = 60 / tempo * fps, rise.copy()
    came = np.full(len(rise), -1)
    for t in range(int(turn * 1.5), len(rise)):
        low, high = int(t - turn * 1.2), int(t - turn * 0.8)
        cost = best[low:high] - 120 * np.log((t - np.arange(low, high)) / turn) ** 2
        best[t] += cost.max()
        came[t] = low + int(cost.argmax())
    start = int(len(rise) - turn * 4)
    t, found = start + int(best[start:].argmax()), []
    while t >= 0:
        found.append(t)
        t = came[t]
    # (la fenêtre d'analyse : l'attaque est vue un peu avant son heure)
    return np.array(found[::-1]) / fps


def pitches(sound, times):
    """Chaque temps : la force de ses 73 demi-tons, sans ce que tout le morceau a en commun"""
    tones = np.fft.rfftfreq(8192, 1 / RATE)
    edges = 55 * 2 ** (np.arange(-0.5, 73) / 12)
    rows = []
    for at in times:
        cut = sound[int((at + 0.05) * RATE):][:int(0.38 * RATE)]
        power = np.abs(np.fft.rfft(cut * np.hanning(len(cut)), 8192))
        rows.append([power[(tones >= a) & (tones < b)].max(initial=0) for a, b in zip(edges, edges[1:])])
    rows = np.log1p(5 * np.array(rows))
    rows -= rows.mean(0)
    rows -= rows.mean(1, keepdims=True)
    return rows / np.linalg.norm(rows, axis=1, keepdims=True)


def main():
    sound = read(sys.argv[1])
    tempo = float(sys.argv[2]) if len(sys.argv) > 2 else 150.0
    said = subprocess.run(["ffmpeg", "-hide_banner", "-i", sys.argv[1], "-af", "ebur128", "-f", "null", "-"],
                          capture_output=True, text=True).stderr
    loud = said.split("Integrated loudness")[1].split("I:")[1].split("LUFS")[0].strip()
    cuts = [sound[i:i + 4096] * np.hanning(4096) for i in range(0, len(sound) - 4096, 8192)]
    power = (np.abs(np.fft.rfft(cuts, axis=1)) ** 2).sum(0)
    low = power[np.fft.rfftfreq(4096, 1 / RATE) < 200].sum() / power.sum()
    print(f"{len(sound) / RATE:.1f} s, {loud} LUFS, graves {100 * low:.0f} %")

    times = beats(sound, tempo)
    times = times[times + 0.5 < len(sound) / RATE]
    gaps = np.diff(times)
    print(f"{len(times)} temps, {60 / gaps.mean():.1f} bpm (écart {1000 * gaps.std():.0f} ms)")
    same, found = pitches(sound, times), []
    for gap in range(int(tempo * 0.75), len(times) - 24, 4):
        alike = (same[:-gap] * same[gap:]).sum(1)
        # (loop-song.py compare six secondes de chaque côté)
        for a in range(16, len(alike) - 15):
            found.append((alike[a - 6:a + 6].mean(), alike[a - 6:a].mean(), alike[a:a + 6].mean(),
                          times[a], times[a + gap]))
    found.sort(reverse=True)
    for least, most in ((45, 60), (60, 75), (75, 90), (90, 110), (110, 200)):
        kept = []
        for one in found:
            if least <= one[4] - one[3] < most and all(abs(one[3] - k[3]) > 3 for k in kept):
                kept.append(one)
                print(f"boucle {one[4] - one[3]:4.0f} s | notes {one[0]:.2f} (avant {one[1]:.2f}, "
                      f"après {one[2]:.2f}) | a {one[3]:.2f}  b {one[4]:.2f}")
                if len(kept) == 3:
                    break


if __name__ == "__main__":
    main()
