"""
Les voix des animaux rares : trois versions par son, à choisir à l'oreille.
De vraies prises de Freesound (CC0 seulement) retravaillées, et des sons fabriqués sur
le Mac (Audio Studio, Stable Audio 3 `sm-sfx`). Aucun crédit.

    .venv/bin/python tools/sfx/rare-voices.py   (puis node tools/sfx/rare-voices.mjs)

La clé est lue dans .env.freesound et n'est envoyée qu'à freesound.org. Les brouillons
et leur registre (auteurs, liens, licences, graines) vont dans tools/sfx/out/rares/.
"""
import json
import os
import shutil
import subprocess
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "tools/sfx/out/rares"
RAW = OUT / "raw"
RATE = 44100
END = ", no music, no voice"
GHOST = "aecho=0.8:0.7:110|230:0.35|0.2"


def fs(sound, long, pitch=0, at=None, gain=1.0, delay=0.0, fx=""):
    """Une prise de Freesound : sa durée gardée (s), sa hauteur (demi-tons), son début"""
    return dict(fs=sound, long=long, pitch=pitch, at=at, gain=gain, delay=delay, fx=fx)


def mac(prompt, long, seed, fx="", pitch=0):
    """Un son fabriqué sur le Mac"""
    return dict(mac=prompt + END, long=long, seed=seed, fx=fx, pitch=pitch,
                gain=1.0, delay=0.0, at=None)


FAR = "lowpass=f=2600," + GHOST
CLEAN = "highpass=f=140,afftdn=nr=14:nf=-38"
#: Une version : une ou plusieurs couches
VOICES = {
    "mouton-nuage-leave": [
        [fs(172712, 1.3), fs(700233, 1.6, 4, gain=.25, delay=.5)],
        [fs(669872, 1.5), fs(700233, 1.6, 4, gain=.25, delay=.6)],
        [fs(710297, 1.6), fs(700233, 1.6, 4, gain=.25, delay=.7)]],
    "yeti-timide-leave": [
        [fs(684868, .8, -7)],
        [fs(417817, .9, -6)],
        [fs(442880, 1.2, -4)]],
    "macareux-pirate-leave": [
        [fs(736425, 1.4, fx=CLEAN), fs(414671, 1.0, gain=.6, delay=1.0)],
        [fs(736424, 1.4, fx=CLEAN), fs(414671, 1.0, gain=.6, delay=1.0)],
        [fs(736425, 1.8, -2, at=8, fx=CLEAN)]],
    "macareux-pirate-coin": [
        [fs(485724, .9)], [fs(485728, 1.0)], [fs(324760, 1.2)]],
    "bebe-dinosaure-call": [
        [fs(814471, 1.0)], [fs(772686, 1.3, 3)],
        [fs(164489, 1.0, -8)]],
    "bebe-dinosaure-leave": [
        [fs(814471, 1.0, -4, at=4)], [fs(772686, 1.2, 1, at=5.0)],
        [fs(684868, .8, 2)]],
    "pigeon-dore-leave": [
        [fs(649390, 1.1), fs(414671, 1.2, gain=.8, delay=.9)],
        [fs(319512, 1.1), fs(528250, 1.5, gain=.8, delay=.9)],
        [fs(689998, 1.8)]],
    "dragon-bambou-leave": [
        [fs(588244, 1.2)],
        [fs(587294, 1.5)],
        [fs(66220, .3), fs(66220, .3, 4, delay=.14), fs(66220, .3, -5, delay=.29)]],
    "cerf-spores-leave": [
        [fs(435075, 2.2, -10)], [fs(521873, 2.4)],
        [fs(331047, 1.2, 0), fs(331047, 1.2, 4, delay=.13, gain=.9),
         fs(331047, 1.2, 7, delay=.26, gain=.8), fs(331047, 1.6, 12, delay=.4, gain=.7)]],
    "ours-moussu-leave": [
        [fs(680735, 1.4, -8, fx="lowpass=f=1800")],
        [mac("huge sleepy bear long relaxed sigh and low groan falling asleep, close, quiet forest", 2.5, 61)],
        [fs(763026, 1.8, -2, fx="lowpass=f=1500")]],
    "mammouth-fantome-leave": [
        [fs(527845, 1.8, -4, fx=FAR), fs(700233, 2.8, gain=.35)],
        [fs(507467, 2.0, -4, fx=FAR), fs(700233, 2.8, gain=.35)],
        [fs(437949, 2.0, -4, fx=FAR), fs(700233, 2.8, gain=.35)]],
    "phenix-cendre-call": [
        [fs(534702, 1.6), fs(381200, 1.4, 2, gain=.6, delay=.4)],
        [fs(33943, 1.6), fs(563685, 1.4, gain=.6, delay=.4)],
        [fs(534702, 1.6), fs(556575, 1.3, gain=.6, delay=.4)]],
    "phenix-cendre-leave": [
        [fs(625657, 1.4)], [fs(90143, 1.2, -5, fx="lowpass=f=3000")],
        [mac("flames dying out with a soft falling whoosh, last embers crackling, close, dry", 2.0, 72)]],
    "dragon-cascade-leave": [
        [fs(442773, 2.0)], [fs(320330, 2.2)], [fs(316744, 1.7, -3)]],
    "singe-musicien-call": [
        [fs(448458, 3.8)], [fs(148845, 4.0)], [fs(558999, 4.0)]],
    "singe-musicien-leave": [
        [fs(148845, 2.0, at=5)], [fs(157759, 2.0)], [fs(733959, 1.8)]],
    "axolotl-lanterne-leave": [
        [fs(539819, 1.6)],
        [fs(315931, .6), fs(96125, .4, delay=.55), fs(96125, .4, 4, delay=.75), fs(96125, .4, 7, delay=.92)],
        [mac("one big water bubble swelling and plopping in a small pond, then three tiny bubble pops, close", 2.0, 81)]],
    "baleine-etoiles-leave": [
        [fs(684188, 3.4)], [fs(171945, 3.4)],
        [fs(171945, 3.4, 5, at=8, fx="aecho=0.8:0.7:240|420:0.4|0.25")]],
    "bernard-kart-leave": [
        [fs(489767, .7)], [fs(734615, .8)], [fs(562407, .8, -3)]],
    "tortue-ile-call": [
        [fs(849186, 1.6, -9)],
        [fs(171945, 1.3, -4)],
        [mac("giant calm creature waking up, single short deep questioning hum, warm, close", 2.0, 12)]],
    "tortue-ile-leave": [
        [fs(434978, 2.2, -3)], [fs(378262, 2.0, -4)], [fs(67882, 2.4)]],
    "perroquet-fantome-call": [
        [fs(445119, 1.4, fx=GHOST)], [fs(844355, .6, fx=CLEAN + "," + GHOST)],
        [mac("parrot imitating a small car engine revving up, funny vrooom squawk, close, dry", 2.0, 101, fx=GHOST)]],
    "perroquet-fantome-leave": [
        [fs(841979, 1.8, fx=CLEAN + "," + GHOST)], [fs(61510, 1.9, fx=CLEAN + "," + GHOST)],
        [fs(437964, 1.9, fx=CLEAN + "," + GHOST)]],
}


def decode(path, fx=""):
    chain = ["-af", fx] if fx else []
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), *chain, "-ac", "1", "-ar",
                          str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def level(x, hop=441):
    n = max(1, len(x) // hop)
    x = np.pad(x, (0, max(0, n * hop - len(x))))[: n * hop]
    return np.sqrt((x.reshape(n, hop) ** 2).mean(1) + 1e-12)


def cut(x, long, at):
    """Le plus beau passage de `long` s : il part d'une attaque, sans silence avant"""
    want = int(long * RATE)
    if at is not None:
        x = x[int(at * RATE):]
    e = level(x)
    top = e.max()
    if at is not None or len(x) <= want * 1.15:
        first = int(np.argmax(e > top * .06))
    else:
        frames = want // 441
        power = np.concatenate([[0], np.cumsum(e ** 2)])
        quiet = np.array([e[max(0, k - 8):k].mean() if k else 0 for k in range(len(e))])
        starts = [k for k in range(len(e)) if e[k] > top * .12 and quiet[k] < e[k] * .5]
        starts = starts or list(range(0, max(1, len(e) - frames), 5))
        first = max(starts, key=lambda k: power[min(len(e), k + frames)] - power[k])
    begin = max(0, first * 441 - 220)
    return x[begin: begin + want].copy()


def fade(x, out):
    n = min(len(x), 130)
    x[:n] *= np.linspace(0, 1, n)
    m = min(len(x), int(out * RATE))
    x[len(x) - m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    return x


def layer(one, path):
    x = decode(path)
    if one["pitch"]:
        # (la bande plus lente ou plus rapide : la bête plus grosse ou plus petite)
        k = 2 ** (one["pitch"] / 12)
        x = np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)
    x = fade(cut(x, one["long"], one["at"]), min(.35, one["long"] * .3))
    x /= np.sqrt((x ** 2).mean()) + 1e-9
    if one["fx"]:
        tmp = RAW / f"tmp-{os.getpid()}-{id(one)}.f32"
        x = np.pad(x * .1, (0, int(.7 * RATE)))
        tmp.write_bytes(x.astype(np.float32).tobytes())
        raw = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1",
                              "-i", str(tmp), "-af", one["fx"], "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"],
                             capture_output=True, check=True).stdout
        tmp.unlink()
        x = np.frombuffer(raw, np.float32).astype(np.float64) * 10
    return np.pad(x * one["gain"], (int(one["delay"] * RATE), 0))


def render(name, k, layers, files):
    parts = [layer(one, files[key(one)]) for one in layers]
    x = np.zeros(max(map(len, parts)))
    for p in parts:
        x[: len(p)] += p
    # (tous au même niveau à l'oreille : la moyenne de ce qui s'entend, sans les graves)
    spectrum = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / RATE)
    heard = level(np.fft.irfft(spectrum * (f / np.hypot(f, 250)), len(x)))
    loud = np.sqrt((heard[heard > heard.max() * .1] ** 2).mean())
    x *= 10 ** (-20 / 20) / loud
    # (une crête seule arrondie, jamais écrêtée)
    x = np.where(np.abs(x) > .5, np.sign(x) * (.5 + .35 * np.tanh((np.abs(x) - .5) / .35)), x)
    keep = np.nonzero(level(x) > .002)[0]
    x = fade(x[: (keep[-1] + 1) * 441], .08)
    file = OUT / f"{name}-{'abc'[k]}.mp3"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
                    "-c:a", "libmp3lame", "-q:a", "3", str(file)],
                   input=x.astype(np.float32).tobytes(), check=True)
    return dict(file=file.name, long=round(len(x) / RATE, 2), peak=round(float(np.abs(x).max()), 2))


def key(one):
    return one["fs"] if "fs" in one else (one["mac"], one["seed"])


def freesound(ids):
    """Les prises : leur fiche (CC0 vérifié), leur écoute en haute qualité"""
    env = (ROOT / ".env.freesound").read_text().split("FREESOUND_API_KEY=", 1)[1]
    head = {"Authorization": "Token " + env.splitlines()[0].strip().strip("\"'")}
    cache = RAW / "freesound.json"
    known = json.loads(cache.read_text()) if cache.exists() else {}
    new = [i for i in ids if str(i) not in known]
    for i in range(0, len(new), 40):
        query = urllib.parse.urlencode({
            "query": "", "page_size": 40, "fields": "id,name,username,license,url,previews",
            "filter": "id:(" + " OR ".join(map(str, new[i:i + 40])) + ")"})
        request = urllib.request.Request("https://freesound.org/apiv2/search/text/?" + query, headers=head)
        for s in json.load(urllib.request.urlopen(request, timeout=30))["results"]:
            known[str(s["id"])] = s
    cache.write_text(json.dumps(known, ensure_ascii=False, indent=1))
    for i in ids:
        assert "publicdomain/zero" in known[str(i)]["license"], (i, known[str(i)]["license"])

    def take(i):
        file = RAW / f"{i}.mp3"
        if not file.exists():
            with urllib.request.urlopen(known[str(i)]["previews"]["preview-hq-mp3"], timeout=60) as r:
                file.write_bytes(r.read())
        return i, file

    with ThreadPoolExecutor(4) as pool:
        return dict(pool.map(take, ids)), known


def studio(ones):
    """Les sons du Mac, un seul modèle chargé"""
    files = {}
    todo = []
    for one in ones:
        file = RAW / f"mac-{one['seed']}.wav"
        note = file.with_suffix(".json")
        files[key(one)] = file
        if not file.exists() or json.loads(note.read_text())["prompt"] != one["mac"]:
            todo.append((one, file, note))
    if not todo:
        return files
    server = subprocess.Popen(["uvx", "--offline", "--python", "3.11", "audio-studio-mcp==1.3.1"],
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
                              env={**os.environ, "AUDIO_STUDIO_SA3_MODEL": "sm-sfx"})

    def send(message):
        server.stdin.write(json.dumps({"jsonrpc": "2.0", **message}) + "\n")
        server.stdin.flush()

    def ask(number, method, params):
        send({"id": number, "method": method, "params": params})
        for line in server.stdout:
            answer = json.loads(line)
            if answer.get("id") == number:
                return answer["result"]
        raise RuntimeError("Audio Studio s'est arrêté")

    try:
        ask(1, "initialize", {"protocolVersion": "2024-11-05", "capabilities": {},
                              "clientInfo": {"name": "rare-voices", "version": "1"}})
        send({"method": "notifications/initialized"})
        for n, (one, file, note) in enumerate(todo):
            answer = ask(n + 2, "tools/call", {"name": "generate_audio", "arguments": {
                "audio_type": "sfx", "prompt": one["mac"], "duration_seconds": one["long"], "seed": one["seed"]}})
            made = json.loads(answer["content"][0]["text"])
            shutil.copy(made["candidates"][0]["path"], file)
            note.write_text(json.dumps({"prompt": one["mac"], "seed": one["seed"], "model": made["model"]}))
    finally:
        server.terminate()
    return files


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    every = [one for versions in VOICES.values() for layers in versions for one in layers]
    files, cards = freesound(sorted({one["fs"] for one in every if "fs" in one}))
    files.update(studio([one for one in every if "mac" in one]))
    register = {}

    def make(job):
        name, k, layers = job
        done = render(name, k, layers, files)
        done["sources"] = [
            dict(from_="Freesound", id=one["fs"], title=cards[str(one["fs"])]["name"],
                 author=cards[str(one["fs"])]["username"], url=f"https://freesound.org/s/{one['fs']}/",
                 licence="CC0", taken=str(date.today()))
            if "fs" in one else
            dict(from_="Audio Studio 1.3.1, Stable Audio 3 sm-sfx", prompt=one["mac"], seed=one["seed"],
                 licence="Stability AI Community License", taken=str(date.today()))
            for one in layers]
        return name, k, done

    jobs = [(n, k, layers) for n, versions in VOICES.items() for k, layers in enumerate(versions)]
    with ThreadPoolExecutor(4) as pool:
        for name, k, done in pool.map(make, jobs):
            register.setdefault(name, []).append(done)
            print(done["file"], done["long"], "s, crête", done["peak"])
    (OUT / "registre.json").write_text(json.dumps(register, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
