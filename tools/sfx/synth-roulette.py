"""
Roulette d'objets façon pachinko (série 7) : petites notes aiguës d'une gamme pentatonique,
très rapides puis qui ralentissent sur 1,1 s (la roulette du jeu), deux notes de fin.
Lancement : .venv/bin/python tools/sfx/synth-roulette.py sortie.wav
(puis ffmpeg -i sortie.wav -c:a libmp3lame -q:a 2 tools/sfx/out/objets/item-roulette-7.mp3)
"""
import sys, wave, numpy as np
SR=44100
def blip(f,dur,amp):
    t=np.arange(int(SR*dur))/SR
    env=np.exp(-t*38)*np.minimum(1,t*800)
    w=np.sin(2*np.pi*f*t)+0.35*np.sign(np.sin(2*np.pi*f*t))*0.5+0.2*np.sin(2*np.pi*2*f*t)
    return amp*w*env
def make(out, scale, total=1.1, first=0.032, last=0.15, seed=1):
    rng=np.random.default_rng(seed)
    buf=np.zeros(int(SR*(total+0.6)))
    t=0.0; i=0
    while t<total-0.05:
        k=t/total
        gap=first+(last-first)*k**2.2
        f=scale[(i*3+rng.integers(0,2))%len(scale)]
        b=blip(f,0.09,0.32)
        s=int(t*SR); buf[s:s+len(b)]+=b[:len(buf)-s]
        t+=gap; i+=1
    s=int(total*SR)
    for j,(f,dl) in enumerate([(scale[-3],0),(scale[-1],0.07)]):
        tt=np.arange(int(SR*0.45))/SR
        d=0.4*np.exp(-tt*7)*(np.sin(2*np.pi*f*tt)+0.3*np.sin(2*np.pi*2.01*f*tt)+0.15*np.sin(2*np.pi*3*f*tt))
        o=s+int(dl*SR); buf[o:o+len(d)]+=d[:len(buf)-o]
    buf=buf/np.max(np.abs(buf))*0.8
    with wave.open(out,'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((buf*32767).astype(np.int16).tobytes())
pent=[1046.5,1174.7,1318.5,1568.0,1760.0,2093.0,2349.3,2637.0]
make(sys.argv[1], pent)
