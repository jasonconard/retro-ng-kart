#!/bin/sh
# Retouches locales (ffmpeg, sans crédit ElevenLabs) des sons générés.
# Lancement depuis la racine : sh tools/sfx/edit-sounds.sh
set -e
cd "$(dirname "$0")/out"

# Boucle propre à partir de morceaux d'un fichier : $1 source, $2 sortie, $3 morceaux (filtre atrim),
# $4 durée du fondu enchaîné au raccord. Le niveau est lissé (dynaudnorm) pour une boucle régulière.
loop_from() {
  src=$1 out=$2 parts=$3 xf=$4
  ffmpeg -y -v error -i "$src" -filter_complex "$parts,dynaudnorm=f=75:g=7:p=0.7,asplit[a][b];\
[a]atrim=start=$xf,asetpts=PTS-STARTPTS[tail];[b]atrim=end=$xf,asetpts=PTS-STARTPTS[head];\
[tail][head]acrossfade=d=$xf:c1=tri:c2=tri" -c:a libmp3lame -q:a 2 "$out"
}

# Arc-en-ciel : la boucle de la série 2 sans son silence (0,8 s → 3,55 s).
# Fichier généré en boucle : sa fin (3,55 → 6 s) enchaîne avec son début (0 → 0,8 s).
loop_from objets/item-rainbow-2.mp3 objets/item-rainbow-5.mp3 \
  "[0]asplit[x][y];[x]atrim=3.55:6,asetpts=PTS-STARTPTS[p1];[y]atrim=0:0.8,asetpts=PTS-STARTPTS[p2];[p1][p2]concat=n=2:v=0:a=1" 0.4

# Trois étoiles : la fin de la boucle de la série 2 (1,9 → 3 s, puis 0 → 0,6 s), sans le début trop fort.
loop_from objets/item-tripleStar-2.mp3 objets/item-tripleStar-4.mp3 \
  "[0]asplit[x][y];[x]atrim=1.9:3,asetpts=PTS-STARTPTS[p1];[y]atrim=0:0.6,asetpts=PTS-STARTPTS[p2];[p1][p2]concat=n=2:v=0:a=1" 0.3

# Craquement de bois : fusion du craquement de la série 1 et des branches de la série 3.
ffmpeg -y -v error -i nature/nat-craquement-bois.mp3 -i nature/nat-craquement-bois-2.mp3 \
  -filter_complex "[0][1]amix=inputs=2:weights=1 1.8:normalize=0,alimiter=limit=0.7" \
  -c:a libmp3lame -q:a 2 nature/nat-craquement-bois-3.mp3

# Roulette, tic-tac de roue plus aigu (série 6) : la série 5 montée d'un peu plus d'une quarte, même durée.
ffmpeg -y -v error -i objets/item-roulette-2.mp3 \
  -af "asetrate=44100*1.35,aresample=44100,atempo=0.7407,highpass=f=300" -c:a libmp3lame -q:a 2 objets/item-roulette-4.mp3

# Ramassage de boîte (série 7) : l'éclat (item-pickup-5) et le carillon (item-pickup-3), superposés, puis l'un après l'autre.
ffmpeg -y -v error -i objets/item-pickup-5.mp3 -i objets/item-pickup-3.mp3 \
  -filter_complex "[1]volume=0.85[c];[0][c]amix=inputs=2:normalize=0,alimiter=limit=0.8" -c:a libmp3lame -q:a 2 objets/item-pickup-6.mp3
ffmpeg -y -v error -i objets/item-pickup-5.mp3 -i objets/item-pickup-3.mp3 \
  -filter_complex "[0]atrim=0:0.15,afade=t=out:st=0.08:d=0.07,asetpts=PTS-STARTPTS[b];[1]adelay=50|50,volume=0.9[c];[b][c]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.8" \
  -c:a libmp3lame -q:a 2 objets/item-pickup-7.mp3

echo "Retouches faites."
