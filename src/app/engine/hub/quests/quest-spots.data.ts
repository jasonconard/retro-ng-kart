// Généré par tools/quests/plan-quests.ts : ne pas modifier à la main
/* eslint-disable */

/** Où est l'objet perdu, où vit la bête de chaque quête (px de la carte) */
export const QUEST_SPOTS: Readonly<Record<string, readonly [number, number]>> = {
  "balai-fugueur": [4349, 13754],
  "pigeon-en-or": [3922, 12360],
  "gerard-le-mouton": [8118, 13854],
  "mouton-de-trop": [7950, 11263],
  "cerf-volant": [6409, 8197],
  "panda-ronfleur": [3729, 4312],
  "bonnet-de-dede": [11606, 4482],
  "moufle-gauche": [14270, 4252],
  "rocher-a-cornes": [13232, 4153],
  "salamandre-au-frais": [25169, 7750],
  "seau-de-zelie": [25640, 7744],
  "macareux-de-travers": [27922, 9266],
  "lanterne-oubliee": [25398, 20035],
  "tapis-voyageur": [14823, 13764],
  "petit-dinosaure": [15819, 11989],
  "roue-dentee": [5213, 16965],
  "pari-du-crabe": [2108, 6273],
  "bouee-en-fuite": [2406, 8937],
};

/** Où se sauve un farceur, l'une après l'autre (px de la carte) */
export const QUEST_FLIGHTS: Readonly<
  Record<string, readonly (readonly [number, number])[]>
> = {
  "balai-fugueur": [[4645, 13719], [4712, 13503]],
  "tapis-voyageur": [[14775, 13643]],
  "bouee-en-fuite": [[2336, 9047]],
};
