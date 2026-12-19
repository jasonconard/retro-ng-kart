"""
Clics du compteur Geiger de l'Épidémie, tirés de l'essai ElevenLabs « Geiger qui s'affole » (arena-geiger-el-1).
Repère les clics isolés, en garde 4 (45 ms), puis le jeu les tire au hasard ; volume monté ensuite avec ffmpeg :
  highpass=f=150,equalizer=f=3000:t=q:w=1:g=5,acompressor=threshold=-26dB:ratio=8:attack=0.1:release=15:makeup=4,alimiter=limit=0.97:level=false
  puis volume=1dB (environ 8 dB sous la 1re version, jugée beaucoup trop forte) → src/assets/sfx/arena/geiger-1..4.mp3
Lancement : .venv/bin/python tools/sfx/extract-clicks.py source.wav dossier_sortie
"""
import sys,wave,numpy as np
w=wave.open(sys.argv[1]);x=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(float)/32768;SR=44100
e=np.abs(x);win=int(0.002*SR);env=np.convolve(e,np.ones(win)/win,'same')
thr=env.max()*0.25;ons=[];last=-1
for i in range(1,len(env)):
    if env[i]>thr and env[i-1]<=thr and (i-last)>int(0.06*SR): ons.append(i);last=i
print(len(ons),'onsets; first 15 (s):',[round(o/SR,3) for o in ons[:15]])
# isolated ones: gap before and after >= 80ms
iso=[o for k,o in enumerate(ons) if (k==0 or o-ons[k-1]>0.08*SR) and (k==len(ons)-1 or ons[k+1]-o>0.08*SR)]
iso=sorted(iso,key=lambda o:-env[o:o+400].max())[:4]
print('isolated',[round(o/SR,3) for o in iso])
for j,o in enumerate(iso):
    s=max(0,o-int(0.003*SR));seg=x[s:s+int(0.045*SR)].copy()
    n=len(seg);fade=np.ones(n);f=int(0.012*SR);fade[-f:]=np.linspace(1,0,f);seg*=fade
    seg=seg/np.abs(seg).max()*0.98
    out=np.concatenate([seg,np.zeros(300)])
    ww=wave.open(f'{sys.argv[2]}/elclick-{j+1}.wav','w');ww.setnchannels(1);ww.setsampwidth(2);ww.setframerate(SR);ww.writeframes((out*32767).astype(np.int16).tobytes())
