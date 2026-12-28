import { PowerId } from "../../models/power";
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { PreludeFightId } from "../prelude/prelude-catalog";
import {
  CHALLENGES,
  Challenge,
  ChallengeKind,
} from "../challenges/challenge-catalog";
import type { ZoneProgress } from "../notices/notice.service";
import type { AbilityId } from "../progression/abilities";
import type { Aerie } from "./aerie";

/**
 * The island's bosses: who they are, where they unlock, what they give, and the
 * player's health points in a fight. Pure data and rules (tested in
 * boss-catalog.spec.ts); the fight itself is hub-boss.ts, the bosses' moves
 * sand-serpent.ts, wukong.ts, bourbeux.ts and azure-dragon.ts, their arenas tools/hub/boss_arenas.py (island.json's
 * "bosses").
 */

export type BossId =
  | "sand-serpent"
  | "wukong"
  | "bourbeux"
  | "kraken"
  | "dragon-azur"
  | "aigle"
  | "roi-champignon"
  | "colosse"
  | "titan-lave"
  | "capitaine"
  | "dj-neon"
  | "moissonneuse"
  | "carpe-celeste";

export interface BossInfo {
  id: BossId;
  name: string;
  /** The notebook's zone (carnet-catalog.ts) whose challenges unlock it (challenge-catalog.ts) */
  zone: CarnetRegionId;
  /** Coins given at its first defeat */
  coins: number;
  /** The success told at its first defeat (« Charmeur de serpent ») */
  success: string;
  /** The garage's accessory it gives (catalog.ts KART_GADGETS), its name; none: null */
  accessory: { id: string; name: string } | null;
  /** The kart's ability it gives (progression/abilities.ts); none: undefined */
  ability?: AbilityId;
  /** Its zone as its own texts name it (the notebook's zone may be named otherwise) */
  place: string;
  /** Its phases (the card's chip, its gauge) */
  phases: number;
  /**
   * The player's hearts against it, the same for every kart; none: by the kart
   * (`playerBossHp`)
   */
  playerHp?: number;
  /** Its introduction card's line, its chips' objects */
  tagline: string;
  boxes: string;
  /** Its card's chip on when to hit it (« quand il se pose »); none: the boxes' chip */
  weakness?: string;
  /** Its opening's notice: its eyebrow's zone, its title (none: its place, « Un boss vous attend… ») */
  notice?: { zone: string; title: string };
  /** The defeat's eyebrow (« LE SERPENT T'A EU ») */
  defeat: string;
  /** The defeat's tip */
  tip: string;
  /** What its fight's item boxes give, each with its weight */
  powers: readonly { power: PowerId; weight: number }[];
}

/**
 * A boss's arena unlocks once its zone's challenges all have a medal, bronze at least:
 * its time trial, its drift, its jump (the notebook's challenge, the discoveries and
 * the races left out)
 */
export const BOSS_CHALLENGE_KINDS: readonly ChallengeKind[] = [
  "trial",
  "drift",
  "jump",
];
/** The medal each of them needs: 1 bronze (challenge-catalog.ts medalOf) */
export const BOSS_CHALLENGE_MEDAL = 1;
/**
 * The former rule (up to v0.1.59): the arena open once this share of its zone was
 * found (places + animals). Only to keep a boss open to whom had it so: BossService's
 * save, once, at the first start under the new rule
 */
export const LEGACY_UNLOCK_SHARE = 0.8;
/**
 * La zone d'avant d'un boss qui en a changé : Wukong était celui des collines sakura
 * jusqu'à ce que la bambouseraie devienne une zone (ses 3 défis l'y réveillent
 * désormais). Seulement pour le garder ouvert à qui l'avait réveillé par les défis
 * de son ancienne zone : BossService, une fois (BOSS_RULE 3)
 */
export const FORMER_BOSS_ZONES: Readonly<
  Partial<Record<string, CarnetRegionId>>
> = {
  wukong: "sakura",
};

export const BOSSES: readonly BossInfo[] = [
  {
    id: "sand-serpent",
    name: "Serpent des sables",
    zone: "desert",
    coins: 250,
    success: "Charmeur de serpent",
    accessory: { id: "dune-crest", name: "Crête des dunes" },
    place: "Désert d'Ocre",
    phases: 3,
    defeat: "LE SERPENT T'A EU",
    tagline:
      "Gardien des dunes rouges. Il plonge, jaillit… et crache des rochers.",
    boxes: "missiles, rochers explosifs",
    tip: "Zone violette = il va replonger là : attends-le avec un missile, il y passe forcément.",
    // (the missile homes in on the serpent out of the sand; the rock bursts on it)
    powers: [
      { power: "missile", weight: 45 },
      { power: "tripleMissile", weight: 20 },
      { power: "rock", weight: 35 },
    ],
  },
  {
    id: "wukong",
    name: "Wukong",
    zone: "bambou",
    coins: 400,
    success: "Dompteur du roi singe",
    accessory: null,
    ability: "super-saut",
    place: "Clairière des bambous",
    phases: 4,
    playerHp: 5,
    defeat: "LE ROI SINGE T'A EU",
    tagline:
      "Le roi singe de la bambouseraie. Il vole, frappe… et se multiplie.",
    boxes: "missiles surtout, rochers explosifs",
    weakness: "quand il se pose",
    notice: { zone: "Bambouseraie", title: "Un singe divin te défie…" },
    tip: "Il ne craint les objets que posé (bambou, sol) ou juste après son coup de bâton. Phase 4 : un clone touché disparaît 10 s, vise les autres !",
    // (the missiles climb to him on his perch; a rock's blast only reaches him low,
    // after his staff's blow)
    powers: [
      { power: "missile", weight: 50 },
      { power: "tripleMissile", weight: 30 },
      { power: "rock", weight: 20 },
    ],
  },
  {
    id: "bourbeux",
    name: "Le Grand Bourbeux",
    zone: "sud",
    coins: 500,
    success: "Dompteur de gelée",
    accessory: null,
    ability: "amphibie",
    place: "Mare du Glouton",
    phases: 4,
    playerHp: 5,
    defeat: "LE GLOUTON T'A EU",
    tagline:
      "Un slime si gourmand qu'il avale tout ce qui roule. Il bondit, gonfle… et plonge.",
    boxes: "missiles, rochers explosifs",
    weakness: "bouche ouverte, ou gonflé",
    notice: { zone: "Marais", title: "Quelque chose a très faim…" },
    tip: "Il absorbe tout, sauf la bouche grande ouverte ou quand il gonfle : garde un objet pour ces moments-là. Un rocher explosif avalé compte double ! Divisé, perce les gros et fonce dans les petits avant qu'ils se recollent.",
    powers: [
      { power: "missile", weight: 50 },
      { power: "tripleMissile", weight: 15 },
      { power: "rock", weight: 35 },
    ],
  },
  {
    id: "kraken",
    name: "Le Kraken",
    zone: "basalte",
    coins: 600,
    success: "Dresseur de tentacules",
    accessory: null,
    ability: "plongee",
    place: "Au large des Marches",
    phases: 5,
    playerHp: 6,
    defeat: "LE KRAKEN T'A COULÉ",
    tagline:
      "Huit bras, un œil, et la mer pour lui tout seul. Bouées prêtées… puis plongée prêtée !",
    boxes: "missiles, rochers explosifs",
    weakness: "quand il ouvre l'œil",
    notice: { zone: "Côte de basalte", title: "Quelque chose remue au large…" },
    tip: "Seul son œil ouvert craint les coups : garde un objet pour ce moment. Un tentacule couché est une rampe : saute de là sur son œil, c'est le double ! Sous la mer, esquive sa charge, il s'assommera, et respire dans les colonnes de bulles.",
    powers: [
      { power: "missile", weight: 50 },
      { power: "tripleMissile", weight: 20 },
      { power: "rock", weight: 30 },
    ],
  },
  {
    id: "dragon-azur",
    name: "Le Dragon azur",
    zone: "gres",
    coins: 600,
    success: "Cavalier des nuages",
    accessory: null,
    ability: "planeur",
    place: "Terrasse du Dragon",
    phases: 4,
    playerHp: 5,
    defeat: "LE DRAGON T'A SOUFFLÉ",
    tagline:
      "Il dort dans la mer de nuages, au-dessus des mille piliers. Ses rails mènent jusqu'à lui… et sur son dos.",
    boxes: "fusées de fête, gong",
    weakness: "du rail en face de sa gorge dorée",
    notice: {
      zone: "Piliers de grès",
      title: "Un dragon gronde dans les nuages…",
    },
    tip: "Gauche et droite changent de rail, le saut passe les trous et la queue basse. Sa gorge ne craint que les tirs du rail d'en face. Une fusée renvoie les perles qui roulent vers toi ; le gong, chargé en gardant la touche, touche de partout et compte double !",
    // (on rails: its own crates, no item boxes; the list kept for the draw)
    powers: [{ power: "missile", weight: 1 }],
  },
  {
    id: "aigle",
    name: "L'Aigle des cimes",
    zone: "montagne",
    coins: 600,
    success: "Ami des vents",
    accessory: null,
    ability: "grimpeur",
    place: "Aire des vents",
    phases: 4,
    playerHp: 5,
    defeat: "L'AIGLE T'A EU",
    tagline:
      "Il règne sur les sommets. Il pique, lève le vent… et se retranche dans son nid.",
    boxes: "missiles surtout, rochers explosifs",
    weakness: "posé sur son perchoir",
    notice: { zone: "Montagnes", title: "Une ombre passe sur les cimes…" },
    tip: "Garde un missile pour quand il se pose. Son ombre se fige : écarte-toi. Le vent se lève : derrière un rocher ! Au nid, change de couloir dès qu'une pierre s'annonce, puis fonce-lui dedans.",
    powers: [
      { power: "missile", weight: 65 },
      { power: "tripleMissile", weight: 20 },
      { power: "rock", weight: 15 },
    ],
  },
  {
    id: "roi-champignon",
    name: "Le Roi champignon",
    zone: "nord",
    coins: 600,
    success: "Faiseur de rois",
    accessory: null,
    ability: "rapetisser",
    place: "Clairière du Roi",
    phases: 4,
    playerHp: 5,
    defeat: "LE ROI T'A EU",
    tagline:
      "Il règne sur la forêt des champignons, et il ne tient pas en place. Aucun objet ne l'atteint : vise sa couronne.",
    boxes: "boucliers et turbos",
    weakness: "retombe sur sa couronne",
    notice: {
      zone: "Forêts du nord",
      title: "La ronde des champignons s'éveille…",
    },
    tip: "Roule sur un chapeau de sa ronde, tourné vers lui : tu lui retombes sur la couronne. Trois rois ? Le vrai est le seul à avoir une ombre. Géant, ses pas font des ondes : saute. Tout petit, rattrape-le quand il trébuche.",
    powers: [
      { power: "shield", weight: 50 },
      { power: "carrot", weight: 50 },
    ],
  },
  {
    id: "colosse",
    name: "Le Colosse de givre",
    zone: "toundra",
    coins: 600,
    success: "Brise-glace",
    accessory: null,
    ability: "crampons",
    place: "Cirque des Blocs",
    phases: 4,
    playerHp: 5,
    defeat: "LE COLOSSE T'A GELÉ",
    tagline:
      "Une montagne qui marche, et qui charge sans regarder. Son armure de glace arrête tout : fais-la voler en éclats.",
    boxes: "boucliers, turbos, quelques missiles",
    weakness: "son cœur, une fois à terre",
    notice: {
      zone: "Toundra",
      title: "Une montagne s'est levée dans la toundra…",
    },
    tip: "Quand il gratte le sol, mets un rocher entre lui et toi : il s'y brise, fonce alors deux fois dans son cœur. Dans le blizzard, repère sa lueur et rallume trois feux. À la fin, tes crampons tiennent sur la glace : rattrape son cœur.",
    powers: [
      { power: "shield", weight: 40 },
      { power: "carrot", weight: 35 },
      { power: "missile", weight: 25 },
    ],
  },
  {
    id: "titan-lave",
    name: "Le Titan de lave",
    zone: "volcan",
    coins: 600,
    success: "Briseur de basalte",
    accessory: null,
    ability: "obsidienne",
    place: "Cratère du Titan",
    phases: 4,
    playerHp: 7,
    defeat: "LE TITAN T'A EU",
    tagline:
      "Il dort dans son lac de lave, au pied du volcan. Ses poings sont durs comme la roche… sauf quand la vapeur les refroidit.",
    boxes: "missiles, boucliers et turbos",
    weakness: "un poing gelé par un geyser",
    notice: {
      zone: "Volcan",
      title: "La terre gronde au pied du volcan…",
    },
    tip: "Reste sur un geyser jusqu'à ce que son cercle devienne bleu, puis file : son poing gèle, fonce dedans. La lave monte ? Grimpe sur un tertre. À la fin, prends la corniche et ne lâche rien jusqu'au bout.",
    powers: [
      { power: "missile", weight: 28 },
      { power: "rock", weight: 14 },
      { power: "shield", weight: 34 },
      { power: "carrot", weight: 24 },
    ],
  },
  {
    id: "capitaine",
    name: "Le Capitaine fantôme",
    zone: "cote",
    coins: 600,
    success: "Loup de mer",
    accessory: null,
    ability: "lanterne",
    place: "Grève aux Fantômes",
    phases: 4,
    playerHp: 8,
    defeat: "LE CAPITAINE T'A COULÉ",
    tagline:
      "Son galion s'est brisé sur la grève, mais il commande toujours. Rends-lui ses barils, puis monte à l'abordage.",
    boxes: "boucliers, turbos, quelques missiles",
    weakness: "quand il est étourdi ou coincé",
    notice: {
      zone: "Littoral",
      title: "Une lueur verte sur la grève…",
    },
    tip: "Fonce dans un baril en regardant les canons : il repart dans la coque. Deux barils des boutefeux, et la grille s'ouvre : grimpe par la rampe. Saute la chaîne de l'ancre, puis percute-le quand l'ancre est plantée. Sur le pont, va dans le couloir vert.",
    powers: [
      { power: "shield", weight: 45 },
      { power: "carrot", weight: 35 },
      { power: "missile", weight: 20 },
    ],
  },
  {
    id: "dj-neon",
    name: "DJ Néon",
    zone: "ville",
    coins: 600,
    success: "Coupure de son",
    accessory: null,
    place: "Toit Néon",
    phases: 4,
    playerHp: 4,
    defeat: "DJ NÉON T'A MIS HORS TEMPO",
    tagline:
      "Il joue si fort que toute la ville danse sans dormir. Vole-lui le rythme, puis débranche ses enceintes.",
    boxes: "boucliers, turbos, quelques missiles",
    weakness: "quand son image se brouille",
    notice: {
      zone: "Retro City",
      title: "De la musique sur les toits…",
    },
    tip: "Au temps fort, sois sur une dalle dorée, jamais sur une rouge. Assez de rythme volé, et ses prises tombent sur la piste : fonce dedans, l'une après l'autre. Son image se brouille : percute-le deux fois, et il change de morceau. Les lasers se sautent, ou se laissent passer dans l'anneau vert.",
    powers: [
      { power: "shield", weight: 45 },
      { power: "carrot", weight: 35 },
      { power: "missile", weight: 20 },
    ],
  },
  {
    id: "moissonneuse",
    name: "La Moissonneuse",
    zone: "campagne",
    coins: 600,
    success: "Dompteur de ferraille",
    accessory: null,
    place: "Clos des Rocs",
    phases: 4,
    playerHp: 6,
    defeat: "LA MOISSONNEUSE T'A FAUCHÉ",
    tagline:
      "Elle a quitté sa ferme une nuit, et le tracteur du village avec. Elle charge tout ce qui bouge, tête basse… sans regarder où elle va.",
    boxes: "boucliers, turbos, quelques missiles",
    weakness: "quand elle a calé, à l'arrière",
    notice: {
      zone: "Campagne",
      title: "Un moteur gronde derrière les champs…",
    },
    tip: "Quand elle baisse la tête, mets un roc entre elle et toi : elle fonce dedans. Trois chocs cassent ses lames ; ensuite elle cale, et tu as deux coups à placer dans son moteur, à l'arrière. Emballée, seul un roc entier l'arrête.",
    powers: [
      { power: "shield", weight: 40 },
      { power: "carrot", weight: 35 },
      { power: "missile", weight: 25 },
    ],
  },
  {
    id: "carpe-celeste",
    name: "La Carpe céleste",
    zone: "sakura",
    coins: 600,
    success: "Plus haut que la cascade",
    accessory: null,
    place: "Bassin de la Carpe",
    phases: 4,
    playerHp: 7,
    defeat: "LA CARPE T'A EMPORTÉ",
    tagline:
      "Elle nage dans le ciel, et dans la terre comme dans l'eau. On dit qu'une seule fois, elle a remonté la grande cascade.",
    boxes: "boucliers, turbos, quelques missiles",
    weakness: "ses écailles d'or, quand elle boit",
    notice: {
      zone: "Collines sakura",
      title: "Une ombre immense nage au-dessus des cerisiers…",
    },
    tip: "Son ombre te suit : dès qu'elle se fige, change de route. Quand elle a soif, longe son dos et arrache ses écailles d'or, elle en perd deux au plus avant de repartir. Pris dans une bulle ? Appuie vite sur saut. À la fin, tes griffes tiennent l'eau : monte, et passe par les trous des vagues.",
    powers: [
      { power: "shield", weight: 45 },
      { power: "carrot", weight: 38 },
      { power: "missile", weight: 17 },
    ],
  },
];

/** A fight of the island: a boss's, or one of the prelude's (its range, its guardian) */
export type FightId = BossId | PreludeFightId;

/** A fight's card and rules: a boss's (BossInfo), or the prelude's own (zone "prelude") */
export interface FightInfo extends Omit<BossInfo, "id" | "zone"> {
  id: FightId;
  zone: CarnetRegionId | "prelude";
}

/**
 * The prelude's fights (prelude/: the third lesson's shooting range, the Basin
 * Guardian in its arena): not the island's bosses (BossService knows them not:
 * prelude.service.ts keeps them), their arenas in island.json's "bosses" all the same
 */
export const PRELUDE_FIGHTS: readonly FightInfo[] = [
  {
    id: "casse-boites",
    name: "Le Casse-boîtes",
    zone: "prelude",
    coins: 0,
    success: "Permis missile débutant",
    accessory: null,
    place: "Kermesse de Tante Rustine",
    phases: 1,
    playerHp: 5,
    defeat: "PERDU !",
    tagline: "Cinq piles de conserves à faire tomber, le plus vite possible.",
    boxes: "missiles et rochers",
    weakness: null,
    notice: null,
    tip: "Tourne le kart vers une pile : le missile y file tout seul. Le rocher se lance en cloche : plus tu gardes le bouton appuyé, plus il va loin.",
    powers: [{ power: "missile", weight: 1 }],
  },
  {
    id: "canon-tomates",
    name: "Le Canon à tomates",
    zone: "prelude",
    coins: 0,
    success: "Pas une tache !",
    accessory: null,
    place: "Kermesse de Tante Rustine",
    phases: 2,
    playerHp: 5,
    defeat: "EN SAUCE TOMATE !",
    tagline:
      "Arrête les tomates au bouclier, puis avec un objet tenu derrière toi.",
    boxes: "boucliers, puis étoiles et chapeaux",
    weakness: null,
    notice: null,
    tip: "Le bouclier arrête un coup, il dure dix secondes. Pour l'étoile et le chapeau, garde le bouton d'objet appuyé : ils restent derrière ton kart et prennent la tomate à ta place.",
    powers: [{ power: "shield", weight: 1 }],
  },
  {
    id: "loterie",
    name: "La Loterie des objets",
    zone: "prelude",
    coins: 0,
    success: "Touche-à-tout",
    accessory: null,
    place: "Kermesse de Tante Rustine",
    phases: 1,
    playerHp: 5,
    defeat: "TEMPS ÉCOULÉ",
    tagline: "Deux minutes, dix-neuf objets : essaies-en autant que tu peux.",
    boxes: "un objet jamais essayé à chaque fois",
    weakness: null,
    notice: null,
    tip: "N'attends pas le bon moment : utilise chaque objet tout de suite et reprends une boîte. Il en faut cinq pour gagner.",
    powers: [{ power: "missile", weight: 1 }],
  },
  {
    id: "gardien",
    name: "Gardien de la cuvette",
    zone: "prelude",
    coins: 150,
    success: "Briseur de golem",
    accessory: null,
    place: "Cuvette du Gardien",
    phases: 3,
    playerHp: 8,
    defeat: "LE GARDIEN T'A EU",
    tagline:
      "Un golem de grès, vedette de la kermesse. Il charge, frappe… et lance des rochers.",
    boxes: "missiles surtout, rochers explosifs",
    weakness: "quand il titube",
    notice: { zone: "Prélude", title: "Le Gardien de la cuvette s'éveille…" },
    tip: "Laisse-le charger, dérape de côté : il se fracasse au mur et titube. Alors objets, ou saute-lui dessus depuis un grand tremplin ! Ses poings levés : une onde arrive. Saute dès que « SAUTE ! » s'affiche.",
    powers: [
      { power: "missile", weight: 55 },
      { power: "tripleMissile", weight: 20 },
      { power: "rock", weight: 25 },
    ],
  },
];

/** A fight's card and rules (a boss's or the prelude's), null: none */
export function bossInfo(id: string): FightInfo | null {
  return (
    BOSSES.find((boss) => boss.id === id) ??
    PRELUDE_FIGHTS.find((fight) => fight.id === id) ??
    null
  );
}

/** One of the island's bosses (BossService's: not the prelude's fights), null: none */
export function islandBoss(id: string): BossInfo | null {
  return BOSSES.find((boss) => boss.id === id) ?? null;
}

/** The share (0..1) of a zone found: its places and its animals together */
export function zoneShare(progress: Pick<ZoneProgress, "places" | "animals">) {
  const total = progress.places.total + progress.animals.total;
  return total > 0
    ? (progress.places.found + progress.animals.found) / total
    : 0;
}

/** The former rule: the zone found at LEGACY_UNLOCK_SHARE (its places and animals) */
export function legacyBossUnlocked(
  progress: Pick<ZoneProgress, "places" | "animals">
): boolean {
  return zoneShare(progress) >= LEGACY_UNLOCK_SHARE - 1e-9;
}

/** The challenges that wake a zone's boss (BOSS_CHALLENGE_KINDS) */
export function bossChallenges(zone: CarnetRegionId): Challenge[] {
  return CHALLENGES.filter(
    (challenge) =>
      challenge.region === zone && BOSS_CHALLENGE_KINDS.includes(challenge.kind)
  );
}

/** A zone's boss challenges with their medal (bronze at least) / in all (« 2/3 ») */
export function bossChallengeProgress(
  zone: CarnetRegionId,
  medals: Readonly<Record<string, number>>
): { done: number; total: number } {
  const challenges = bossChallenges(zone);
  return {
    done: challenges.filter(
      (challenge) => (medals[challenge.id] ?? 0) >= BOSS_CHALLENGE_MEDAL
    ).length,
    total: challenges.length,
  };
}

/**
 * The boss of that zone unlocked by its challenges (its arena on the island, its
 * marker on the map): all of them with a medal, bronze at least; a zone without
 * any: never. (A boss kept from the former rule or beaten: BossService.unlocked)
 */
export function bossUnlocked(
  zone: CarnetRegionId,
  medals: Readonly<Record<string, number>>
): boolean {
  const { done, total } = bossChallengeProgress(zone, medals);
  return total > 0 && done === total;
}

/**
 * An object from the boss's own boxes (`random`: 0..1; `table`: the fight's own now,
 * the prelude's range's, else its card's)
 */
export function drawBossPower(
  boss: Pick<FightInfo, "powers">,
  random: () => number = Math.random,
  table: readonly { power: PowerId; weight: number }[] | null = null
): PowerId {
  const powers = table && table.length > 0 ? table : boss.powers;
  const total = powers.reduce((sum, entry) => sum + entry.weight, 0);
  let pick = random() * total;
  for (const entry of powers) {
    pick -= entry.weight;
    if (pick < 0) {
      return entry.power;
    }
  }
  return powers.at(-1)!.power;
}

// ---- The player's health points in a boss fight: hearts ----

/** The fewest and the most hearts a kart gets */
export const PLAYER_MIN_HP = 3;
export const PLAYER_MAX_HP = 7;
/** One heart more per this much weight past the lightest (the driver's with the parts: 1..7) */
export const HP_PER_WEIGHT = 2;
/** The accessories that take the blows better: a heart each (garage: catalog.ts) */
export const DEFENCE_GADGETS: Readonly<Record<string, number>> = {
  "pare-choc": 1,
  bumper: 1,
  anchor: 1,
  // (the Sand Serpent's own reward)
  "dune-crest": 1,
};
/** The talents that take the blows better (catalog.ts TALENTS: « Cœur de viking ») */
export const TOUGH_TALENTS: Readonly<Record<string, number>> = {
  loki: 1,
  "rex-rumble": 1,
};
/** What a hit takes: a rock's (1 heart), a heavy one (the serpent's body: 2) */
export const HIT_DAMAGE = 1;
export const HEAVY_DAMAGE = 2;

/**
 * The player's hearts: PLAYER_MIN_HP + floor((weight - 1) / HP_PER_WEIGHT) + the
 * accessory's (DEFENCE_GADGETS) + the driver's talent (TOUGH_TALENTS), kept between
 * PLAYER_MIN_HP and PLAYER_MAX_HP. A light kart (weight 1) with nothing: 3; weight 7,
 * the pare-choc and Loki's talent: 3 + 3 + 1 + 1 = 8, kept at 7.
 */
export function playerBossHp(kart: {
  weight: number;
  gadget?: string | null;
  driver?: string | null;
}): number {
  const weight = Number.isFinite(kart.weight) ? Math.max(1, kart.weight) : 1;
  const hp =
    PLAYER_MIN_HP +
    Math.floor((weight - 1) / HP_PER_WEIGHT) +
    (DEFENCE_GADGETS[kart.gadget ?? ""] ?? 0) +
    (TOUGH_TALENTS[kart.driver ?? ""] ?? 0);
  return Math.min(PLAYER_MAX_HP, Math.max(PLAYER_MIN_HP, hp));
}

// ---- The bosses beaten (kept in the browser: boss.service.ts) ----

export const BOSSES_STORAGE_KEY = "retro-ng-kart.bosses.v1";

/** That boss beaten in this browser (the garage's reward: catalog.ts « boss:<id> ») */
export function bossBeaten(id: string): boolean {
  try {
    const saved = JSON.parse(
      localStorage.getItem(BOSSES_STORAGE_KEY) ?? "null"
    ) as { beaten?: unknown } | null;
    return Array.isArray(saved?.beaten) && saved.beaten.includes(id);
  } catch {
    return false;
  }
}

// ---- Its arena (island.json's "bosses", tools/hub/boss_arenas.py) ----

/** A high bamboo Wukong lands on: where, its top's height over the ground (px) */
export interface BossPerch {
  x: number;
  y: number;
  h: number;
}

/** A puddle Bourbeux dives into and comes out of */
export interface BossPuddle {
  x: number;
  y: number;
  r: number;
}

/** A boss's arena as island.json has it */
export interface BossArena {
  id: string;
  name: string;
  zone: string;
  /** Its floor's middle and radius (map px) */
  x: number;
  y: number;
  radius: number;
  /** The kart's way at the start (degrees, the karts') */
  direction: number;
  /** Wukong's: the high bamboos he lands on (none: wukong.ts makes some) */
  perches?: BossPerch[];
  /**
   * Le Kraken : l'anneau où son combat s'appelle, loin de l'arène (le bout de son
   * ponton, kraken-cove.ts), sa hauteur, son rayon ; sans : le milieu de l'arène
   */
  door?: { x: number; y: number; h: number; r: number };
  /** Bourbeux's: his puddles (none: bourbeux.ts makes some) */
  puddles?: BossPuddle[];
  /** The eagle's: its levelled floor's height (px on the map: aerie.ts) */
  floor?: number;
  /** What stands in it, made by the hub (aerie.ts); none: made by aigle.ts */
  aerie?: Aerie;
}

/** The arenas read from island.json (none: an older island) */
export function decodeBossArenas(raw: unknown): BossArena[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .filter(
      (entry): entry is BossArena =>
        !!entry &&
        typeof entry.id === "string" &&
        !!bossInfo(entry.id) &&
        [entry.x, entry.y, entry.radius].every(Number.isFinite) &&
        entry.radius > 40
    )
    .map((arena) => {
      const perches = decodePerches(arena.perches);
      const puddles = decodePuddles(arena.puddles);
      return {
        ...arena,
        perches: perches.length > 0 ? perches : undefined,
        puddles: puddles.length > 0 ? puddles : undefined,
      };
    });
}

/** The perches read (each with a finite place and a height over the ground) */
function decodePerches(raw: unknown): BossPerch[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .filter(
      (perch): perch is BossPerch =>
        !!perch &&
        [perch.x, perch.y, perch.h].every(
          (value) => typeof value === "number" && Number.isFinite(value)
        ) &&
        perch.h > 0
    )
    .map(({ x, y, h }) => ({ x, y, h }));
}

/** The puddles read (each with a finite place and a radius) */
function decodePuddles(raw: unknown): BossPuddle[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .filter(
      (puddle): puddle is BossPuddle =>
        !!puddle &&
        [puddle.x, puddle.y, puddle.r].every(Number.isFinite) &&
        puddle.r > 0
    )
    .map(({ x, y, r }) => ({ x, y, r }));
}
