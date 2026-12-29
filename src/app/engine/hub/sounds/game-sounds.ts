/**
 * Les bruitages de l'île : de vraies prises (Freesound, CC0) choisies à l'oreille par le
 * joueur (tools/sfx/game-sounds.py, game-sounds-keep.json ; leurs sources :
 * tools/sfx/sfx-catalog.json). Le volume de chacun, au plus fort (le moteur du kart : 0,38).
 * Un son demandé mais pas encore choisi (`null`) reste muet : ses appels sont déjà en place.
 */
export const GAME_SOUNDS = {
  // Rouler (en boucle, selon ce que les roues touchent : ground-sounds.ts)
  "sol-bois": 0.32,
  "sol-suspendu": 0.32,
  "sol-metal": 0.24,
  "sol-gravier": 0.2,
  "sol-paves": 0.2,
  "sol-herbe": 0.16,
  "sol-sable": 0.2,
  "sol-neige": 0.22,
  "sol-glace": 0.22,
  // Le kart
  "kart-mur": 0.5,
  "kart-frotte": 0.3,
  "kart-karts": 0.5,
  "kart-atterrit": 0.45,
  // (le plus fréquent : discret)
  "kart-saut": 0.22,
  "kart-mini-turbo": 0.4,
  "kart-plaque": 0.5,
  "kart-figure": 0.45,
  "kart-anneau": 0.35,
  "kart-plouf": 0.6,
  "kart-aimant": 0.35,
  "kart-bouee-gonfle": 0.4,
  "kart-bouee-degonfle": 0.35,
  "kart-cale": 0.5,
  // La course
  "course-depart": 0.55,
  "course-dernier-tour": 0.5,
  "course-victoire": 0.6,
  "course-defaite": 0.5,
  "course-public": 0.35,
  "course-piece": 0.4,
  "course-porte": 0.4,
  "course-coeur": 0.5,
  "course-ko": 0.55,
  // Les lieux (place-sounds.ts : moins fort en s'éloignant)
  "lieu-moulin-eau": 0.4,
  "lieu-moulin-vent": 0.3,
  "lieu-forge": 0.35,
  "lieu-dirigeable": 0.35,
  "lieu-vapeur": 0.3,
  "lieu-feu": 0.25,
  "lieu-bateau": 0.3,
  "lieu-klaxon": 0.45,
  "lieu-voiture": 0.3,
  "lieu-usine": 0.3,
  "lieu-robot": 0.3,
  "lieu-wagonnet": 0.25,
  "lieu-porte": 0.45,
  "lieu-ascenseur": 0.45,
  "lieu-teleporteur": 0.4,
  "lieu-champignon": 0.45,
  // Lava Works
  "lava-fonte": 0.3,
  "lava-alarme": 0.4,
  "lava-tapis": 0.28,
  // (à peine : le joueur trouvait le village trop bruyant)
  "amb-village": 0.1,
  "amb-labo": 0.22,
  "amb-gala": 0.2,
  "amb-restaurant": 0.22,
  // Le grand fond (deep/deep-sounds.ts)
  "fond-ambiance": 0.2,
  "fond-fosse": 0.24,
  "fond-bulles": 0.24,
  "fond-plonge": 0.5,
  "fond-sort": 0.45,
  "fond-choc": 0.4,
  "fond-coffre": 0.45,
  // Le planeur (tools/sfx/planeur-dragon.py)
  "kart-voile": 0.26,
  "kart-voile-replie": 0.18,
  "kart-courant": 0.2,
  // Le Dragon azur (tools/sfx/planeur-dragon.py)
  "dragon-rugit": 0.42,
  "dragon-blesse": 0.34,
  "dragon-meurt": 0.44,
  "dragon-charge": 0.24,
  "dragon-foudre": 0.36,
  "dragon-queue": 0.32,
  "dragon-rail": 0.3,
  "dragon-perle": 0.28,
  "dragon-renvoi": 0.36,
  "dragon-ecaille": 0.24,
  "dragon-gong": 0.4,
  "dragon-fusee": 0.28,
  "dragon-eclat": 0.28,
  "dragon-prise": 0.26,
  "dragon-nuage": 0.18,
  // Les pneus à griffes (progression/climber.ts)
  "sol-griffes": 0.2,
  "kart-griffes": 0.32,
  // L'Aigle des cimes (boss/aigle.ts)
  "aigle-cri": 0.45,
  "aigle-ailes": 0.35,
  "aigle-ombre": 0.38,
  "aigle-pique": 0.4,
  "aigle-serres": 0.5,
  "aigle-pose": 0.42,
  "aigle-rafale": 0.45,
  "aigle-souffle": 0.38,
  "aigle-blesse": 0.45,
  "aigle-meurt": 0.5,
  "aigle-pierres": 0.4,
  // Le Kraken (boss/kraken-sounds.ts, chargés pour son combat)
  "kraken-cri": 0.5,
  "kraken-mal": 0.3,
  "kraken-claque": 0.45,
  "kraken-encre": 0.38,
  "kraken-vague": 0.42,
  "kraken-tourbillon": 0.38,
  "kraken-gerbe": 0.28,
  // Le Roi champignon (boss/roi-sounds.ts, chargés pour son combat)
  "roi-grogne": 0.42,
  "roi-bond": 0.26,
  "roi-retombe": 0.42,
  "roi-touche": 0.42,
  "roi-grandit": 0.34,
  "roi-pas": 0.5,
  "roi-trebuche": 0.38,
  "roi-fuite": 0.24,
  "roi-chapeaux": 0.32,
  "roi-rebond": 0.36,
  "roi-spores": 0.26,
  "roi-disparait": 0.3,
  "roi-faux": 0.38,
  // Rapetisser (progression/shrink.ts)
  "kart-rapetisse": 0.28,
  "kart-regrandit": 0.28,
  // Le Colosse de givre (boss/colosse-sounds.ts, chargés pour son combat)
  "colosse-grogne": 0.42,
  "colosse-rugit": 0.46,
  "colosse-pas": 0.34,
  "colosse-leve": 0.32,
  "colosse-lance": 0.3,
  "colosse-eclat": 0.32,
  "colosse-glisse": 0.32,
  "colosse-poings": 0.46,
  "colosse-verglas": 0.24,
  "colosse-vise": 0.36,
  "colosse-charge": 0.4,
  "colosse-ecroule": 0.48,
  "colosse-coeur": 0.42,
  "colosse-rebati": 0.34,
  "colosse-blizzard": 0.22,
  "colosse-feu": 0.36,
  "colosse-meurt": 0.46,
  "colosse-rocher": 0.22,
  // Les pneus à crampons (progression/studs.ts)
  "kart-crampons": 0.22,
  // Le Titan de lave (boss/titan-sounds.ts, chargés pour son combat)
  "titan-rugit": 0.5,
  "titan-leve": 0.26,
  "titan-poing": 0.5,
  "titan-fissure": 0.34,
  "titan-vapeur": 0.36,
  "titan-brise": 0.44,
  "titan-maree": 0.36,
  "titan-braise": 0.2,
  "titan-dalle": 0.34,
  "titan-brule": 0.36,
  "titan-corniche": 0.44,
  "titan-meurt": 0.5,
  // Les roues d'obsidienne (progression/obsidian.ts)
  "kart-lave": 0.3,
  "kart-lave-fin": 0.26,
  // Le Capitaine fantôme (boss/capitaine-sounds.ts, chargés pour son combat)
  "capitaine-ordre": 0.34,
  "capitaine-canon": 0.4,
  "capitaine-boulet": 0.24,
  "capitaine-baril": 0.3,
  "capitaine-pousse": 0.42,
  "capitaine-coque": 0.48,
  "capitaine-explose": 0.36,
  "capitaine-marin": 0.24,
  "capitaine-os": 0.32,
  "capitaine-lame": 0.24,
  "capitaine-meche": 0.3,
  "capitaine-tombe": 0.44,
  "capitaine-grille": 0.36,
  "capitaine-souffle": 0.42,
  "capitaine-rire": 0.4,
  "capitaine-bond": 0.32,
  "capitaine-atterrit": 0.42,
  "capitaine-tourne": 0.36,
  "capitaine-lance": 0.4,
  "capitaine-plante": 0.44,
  "capitaine-tire": 0.34,
  "capitaine-sabre": 0.36,
  "capitaine-charge": 0.38,
  "capitaine-pont": 0.42,
  "capitaine-roule": 0.26,
  "capitaine-touche": 0.42,
  "capitaine-meurt": 0.44,
  // La lanterne spectrale (progression/lantern.ts)
  "kart-lanterne": 0.24,
  // DJ Néon (boss/dj-neon-sounds.ts, chargés pour son combat ; sa musique : neon-music.ts)
  "neon-dalles": 0.16,
  "neon-claque": 0.3,
  "neon-dore": 0.36,
  "neon-rate": 0.2,
  "neon-prises": 0.36,
  "neon-arrache": 0.44,
  "neon-rebranche": 0.34,
  "neon-brouille": 0.4,
  "neon-touche": 0.42,
  "neon-saute": 0.28,
  "neon-scratch": 0.36,
  "neon-vinyle": 0.28,
  "neon-vise": 0.24,
  "neon-laser": 0.26,
  "neon-meurt": 0.44,
  // La Moissonneuse (boss/moissonneuse-sounds.ts, chargés pour son combat)
  "moissonneuse-beugle": 0.42,
  "moissonneuse-moteur": 0.26,
  "moissonneuse-vise": 0.36,
  "moissonneuse-charge": 0.4,
  "moissonneuse-freine": 0.3,
  "moissonneuse-ecorne": 0.3,
  "moissonneuse-choc": 0.48,
  "moissonneuse-lame": 0.34,
  "moissonneuse-cale": 0.4,
  "moissonneuse-capot": 0.3,
  "moissonneuse-touche": 0.42,
  "moissonneuse-redemarre": 0.34,
  "moissonneuse-hisse": 0.28,
  "moissonneuse-lance": 0.3,
  "moissonneuse-botte": 0.26,
  "moissonneuse-roule": 0.3,
  "moissonneuse-flamme": 0.3,
  "moissonneuse-roc": 0.24,
  "moissonneuse-meurt": 0.46,
  // La Carpe céleste (boss/carpe-sounds.ts, chargés pour son combat)
  "carpe-ombre": 0.3,
  "carpe-plonge": 0.4,
  "carpe-surgit": 0.4,
  "carpe-chant": 0.34,
  "carpe-boit": 0.24,
  "carpe-ecaille": 0.36,
  "carpe-souffle": 0.32,
  "carpe-prison": 0.36,
  "carpe-creve": 0.3,
  "carpe-queue": 0.4,
  "carpe-cascade": 0.44,
  "carpe-vague": 0.24,
  "carpe-descend": 0.34,
  "carpe-sommet": 0.4,
  "carpe-meurt": 0.44,
  // Les lieux de l'île (site-sounds.ts), chargés quand le kart en approche
  "grenouilles-lame": 0.3,
  "grenouilles-tambour": 0.4,
  "grenouilles-rate": 0.4,
  "grenouilles-chant": 0.3,
  "foire-quilles": 0.45,
  "foire-anneau": 0.4,
  "foire-monte": 0.45,
  "foire-roue": 0.22,
  "toriis-cloche": 0.55,
  "toriis-gong": 0.45,
  "toriis-vent": 0.2,
  "perche-cloche": 0.55,
  "perche-perdu": 0.35,
  "perche-toboggan": 0.28,
  "perche-hibou": 0.5,
  "noire-bout": 0.2,
  "noire-jet": 0.38,
  "noire-corne": 0.3,
  "cratere-saut": 0.3,
  "cratere-double": 0.3,
  "cratere-pose": 0.28,
  "cratere-charge": 0.36,
  "cratere-lance": 0.48,
  "cratere-diner": 0.45,
  "cratere-soupe": 0.45,
  "cratere-passage": 0.42,
  "cratere-eclat": 0.34,
  "cratere-dore": 0.4,
  "cratere-casse": 0.2,
  "cratere-lieu": 0.18,
} satisfies Record<string, number | null>;

export type GameSoundId = keyof typeof GAME_SOUNDS;

/** Un bruitage à jouer : sa part de volume (1 : le sien), sa vitesse */
export interface GameShot {
  id: GameSoundId;
  volume?: number;
  rate?: number;
}

/** Son fichier et son volume, null : pas encore choisi */
export function gameSound(
  id: GameSoundId
): { url: string; volume: number } | null {
  const volume: number | null = GAME_SOUNDS[id];
  return volume === null ? null : { url: `assets/sfx/jeu/${id}.mp3`, volume };
}

/**
 * Ceux du kart et de la course, chargés dès l'arrivée sur l'île (aucun retard) ; ou ceux
 * d'une famille, au début de son combat (« dragon »)
 */
export function readySounds(family?: string): string[] {
  return (Object.keys(GAME_SOUNDS) as GameSoundId[]).flatMap((id) => {
    const wanted = family
      ? id.startsWith(family + "-")
      : /^(sol|kart|course)-|^lieu-champignon|^fond-(plonge|sort)/.test(id);
    const sound = wanted ? gameSound(id) : null;
    return sound ? [sound.url] : [];
  });
}
