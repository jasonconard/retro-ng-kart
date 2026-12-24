import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { ThemeFamily } from "./theme-courses";

/**
 * Les défis THÉMATIQUES de chaque zone (étape 2 des défis, 2026-12-22) : un ou deux
 * par zone en plus du socle, choisis selon son décor, chacun proposé par un PNJ (son
 * donneur ; un duel : le champion de la zone, un pilote).
 *
 * | Zone            | Défis thématiques                                     |
 * | --------------- | ----------------------------------------------------- |
 * | Retro City      | livraison (colis de Retro City), nuit (néons de minuit)|
 * | Campagne        | collecte (œufs échappés), précision (créneau au moulin)|
 * | Sakura          | duel (Kaede, la championne ninja)                     |
 * | Bambous         | poursuite (le voleur de lanternes), collecte (pousses)|
 * | Nord            | brouillard (la forêt dans la brume), duel (Sapinette) |
 * | Toundra         | fuite (l'avalanche), collecte (éclats d'aurore)       |
 * | Montagnes       | anneaux (anneaux des cimes), duel (Rocaille)          |
 * | Volcan          | fuite (la coulée de lave), duel (Braise)              |
 * | Basalte         | fuite (la marée montante), collecte (coquillages)     |
 * | Grès            | précision (pile sur le grès), anneaux (singes d'or)   |
 * | Désert          | poursuite (le pilleur de l'oasis), duel (Barkhane)    |
 * | Sud             | livraison (fiole du labo), brouillard (marais)        |
 * | Littoral        | duel (Capitaine Embrun), collecte (bouteilles à la mer)|
 *
 * Les textes du joueur sont en français et en anglais. Les lieux d'où partent ces
 * défis sont cherchés par tools/challenges/plan-themes.ts (`near` : le lieu du carnet
 * autour duquel chercher, sinon le premier de la zone).
 */

/** Le danger d'une fuite : avalanche (neige), coulée (lave), marée (eau) */
export type ThemeHazard = "avalanche" | "lava" | "tide";
/** L'objet d'une collecte (sa forme, sa couleur) */
export type ThemeLoot = "egg" | "shoot" | "shell" | "bottle" | "crystal";
/** Le moment d'un parcours de nuit : la nuit, ou le brouillard */
export type ThemeMood = "night" | "fog";

/**
 * Un donneur : son nom, ses répliques (en anglais : celles qui en ont ; sinon le
 * français), ses couleurs (tunique, chapeau)
 */
export interface ThemeGiver {
  name: string;
  nameEn?: string;
  lines: string[];
  linesEn?: string[];
  /** Un champion : ses répliques une fois son duel gagné (en français) */
  beaten?: string[];
  /** Tunique, tunique sombre, chapeau (un pilote : sa caisse, son casque) */
  colors: [string, string, string];
  /** Un pilote (le champion d'un duel, un kart garé) plutôt qu'un villageois */
  pilot?: boolean;
}

export interface ThemeEntry {
  family: ThemeFamily;
  name: string;
  nameEn: string;
  giver: ThemeGiver;
  /** Le lieu du carnet autour duquel le chercher (son id) */
  near?: string;
  /** Un duel : l'allure du champion (1 : l'allure de base) ; une poursuite : du fuyard */
  pace?: number;
  hazard?: ThemeHazard;
  loot?: ThemeLoot;
  mood?: ThemeMood;
  /** Une livraison : ce qu'on porte */
  cargo?: string;
  cargoEn?: string;
}

export const THEME_TABLE: Readonly<
  Partial<Record<CarnetRegionId, ThemeEntry[]>>
> = {
  ville: [
    {
      family: "delivery",
      // (2026-12-22, étape 3 : « du port » partait de Retro City, à 3,1 km de Neon
      // Harbour ; le tracé reste, le défi est celui de la ville)
      name: "Colis fragile de Retro City",
      nameEn: "Fragile parcel from Retro City",
      near: "neon-harbour",
      cargo: "des néons en verre",
      cargoEn: "glass neon tubes",
      giver: {
        name: "Lucette la coursière",
        nameEn: "Lucette the courier",
        lines: [
          "Ces néons en verre doivent arriver entiers à la Visite Urbaine. Pas un choc, hein !",
          "Trois chocs et c'est la casse… Roule en douceur !",
        ],
        linesEn: [
          "These glass neons must reach Visite Urbaine in one piece. Not one bump!",
          "Three bumps and they break… Drive gently!",
        ],
        colors: ["#e0517a", "#b83c60", "#2b2b3a"],
      },
    },
    {
      family: "night",
      name: "Néons de minuit",
      nameEn: "Midnight neons",
      mood: "night",
      near: "toit-neon",
      giver: {
        name: "Nox le noctambule",
        nameEn: "Nox the night owl",
        lines: [
          "Mes lanternes ne s'allument que la nuit. Reviens entre 20 h et 6 h !",
          "La ville la nuit, c'est autre chose. Suis les lanternes !",
        ],
        linesEn: [
          "My lanterns only light up at night. Come back between 8 pm and 6 am!",
          "The city at night is something else. Follow the lanterns!",
        ],
        colors: ["#3a3a7a", "#2a2a5c", "#7ad7ff"],
      },
    },
  ],
  campagne: [
    {
      family: "collect",
      name: "Les œufs échappés",
      nameEn: "The runaway eggs",
      loot: "egg",
      near: "fermes",
      giver: {
        name: "Fermière Paulette",
        nameEn: "Farmer Paulette",
        lines: [
          "Mes poules ont pondu partout ! Ramène-moi les œufs, vite !",
          "Il en manque encore, j'en suis sûre…",
        ],
        linesEn: [
          "My hens laid eggs everywhere! Bring them back, quick!",
          "Some are still missing, I'm sure of it…",
        ],
        colors: ["#7fae4a", "#5f8a35", "#d9b24a"],
      },
    },
    {
      family: "precision",
      name: "Créneau au moulin",
      nameEn: "Parking at the mill",
      near: "moulins",
      giver: {
        name: "Meunier Gaston",
        nameEn: "Miller Gaston",
        lines: [
          "Gare-toi pile sur les cibles, comme un vrai pilote !",
          "Freine tôt, arrête-toi au centre : c'est tout un art.",
        ],
        linesEn: [
          "Park right on the targets, like a real driver!",
          "Brake early, stop in the middle: it's an art.",
        ],
        colors: ["#efe6d0", "#cfc4a8", "#8a6a3a"],
      },
    },
  ],
  sakura: [
    {
      family: "duel",
      name: "Duel contre Kaede",
      nameEn: "Duel against Kaede",
      pace: 1,
      near: "dojo",
      giver: {
        name: "Kaede, championne des collines",
        nameEn: "Kaede, champion of the hills",
        lines: [
          "Tu veux m'affronter ? Suis-moi si tu peux !",
          "Personne ne bat Kaede sur ses collines.",
        ],
        linesEn: [
          "You want to race me? Keep up if you can!",
          "Nobody beats Kaede on her hills.",
        ],
        beaten: [
          "Battue sur mes propres collines… Joli pilotage !",
          "Reviens quand tu veux : je m'entraîne chaque matin.",
        ],
        colors: ["#e86a9a", "#b84a78", "#2a2a3a"],
        pilot: true,
      },
    },
  ],
  bambou: [
    {
      family: "chase",
      name: "Le voleur de lanternes",
      nameEn: "The lantern thief",
      pace: 1,
      near: "bambou-fontaine",
      giver: {
        name: "Moine Bao",
        nameEn: "Monk Bao",
        lines: [
          "Un voleur a pris la lanterne du temple ! Rattrape-le !",
          "Il file sur son kart… tu peux encore l'avoir !",
        ],
        linesEn: [
          "A thief took the temple's lantern! Catch him!",
          "He's speeding off in his kart… you can still get him!",
        ],
        colors: ["#e0902a", "#b8701e", "#6a4a2a"],
      },
    },
    {
      family: "collect",
      name: "Pousses de bambou",
      nameEn: "Bamboo shoots",
      loot: "shoot",
      near: "bambou-allee",
      giver: {
        name: "Mère Lin",
        nameEn: "Mother Lin",
        lines: [
          "Les jeunes pousses sont prêtes ! Ramasse-les toutes.",
          "Une bonne soupe de pousses, ça se mérite.",
        ],
        linesEn: [
          "The young shoots are ready! Pick them all.",
          "A good shoot soup must be earned.",
        ],
        colors: ["#4a8a5a", "#3a6a46", "#c9a23a"],
      },
    },
  ],
  nord: [
    {
      family: "night",
      name: "La forêt dans la brume",
      nameEn: "The forest in the mist",
      mood: "fog",
      near: "foret-potage",
      giver: {
        name: "Ermite Brunon",
        nameEn: "Brunon the hermit",
        lines: [
          "Je fais venir la brume… Suis mes lanternes, sans te perdre !",
          "Dans le brouillard, les lanternes sont tes seules amies.",
        ],
        linesEn: [
          "I'll call the mist… Follow my lanterns, don't get lost!",
          "In the fog, the lanterns are your only friends.",
        ],
        colors: ["#5a6a4a", "#46543a", "#8a7a5a"],
      },
    },
    {
      family: "duel",
      name: "Duel contre Sapinette",
      nameEn: "Duel against Sapinette",
      pace: 1,
      near: "chateau-ruine",
      giver: {
        name: "Sapinette, as des grands pins",
        lines: [
          "Un duel entre les arbres ? Attention, eux ne freinent pas !",
          "Ici, je connais chaque racine par son petit nom.",
        ],
        beaten: [
          "Tu m'as fait mordre la mousse. Bravo !",
          "Une revanche ? Les arbres ont pris les paris.",
        ],
        colors: ["#2f7a4a", "#22593a", "#e8dcc0"],
        pilot: true,
      },
    },
  ],
  toundra: [
    {
      family: "escape",
      name: "L'avalanche",
      nameEn: "The avalanche",
      hazard: "avalanche",
      near: "toundra-cercle",
      giver: {
        name: "Guetteuse Sigrid",
        nameEn: "Sigrid the lookout",
        lines: [
          "La neige gronde là-haut… Si l'avalanche part, file jusqu'au refuge !",
          "Ne te retourne pas : roule !",
        ],
        linesEn: [
          "The snow rumbles up there… If it slides, race to the shelter!",
          "Don't look back: drive!",
        ],
        colors: ["#4a7ab8", "#3a5e8e", "#e8e8f0"],
      },
    },
    {
      family: "collect",
      name: "Éclats d'aurore",
      nameEn: "Aurora shards",
      loot: "crystal",
      near: "toundra-camp",
      giver: {
        name: "Olaf le conteur",
        nameEn: "Olaf the storyteller",
        lines: [
          "Cette nuit, l'aurore a semé ses éclats dans la neige. Ramasse-les !",
          "On dit qu'ils brillent encore au matin…",
        ],
        linesEn: [
          "Last night the aurora scattered its shards in the snow. Pick them up!",
          "They say they still glow in the morning…",
        ],
        colors: ["#b84a3a", "#8e3a2e", "#e8e8f0"],
      },
    },
  ],
  montagne: [
    {
      family: "rings",
      name: "Anneaux des cimes",
      nameEn: "Summit rings",
      near: "patinoire",
      giver: {
        name: "Guide Alpin",
        nameEn: "Alpine guide",
        lines: [
          "Là-haut, on vole ! Un anneau au-dessus de chaque tremplin.",
          "Garde de la vitesse entre deux tremplins.",
        ],
        linesEn: [
          "Up here, we fly! A ring over every ramp.",
          "Keep your speed between two ramps.",
        ],
        colors: ["#c94a2a", "#9e3a22", "#3a5a2a"],
      },
    },
    {
      family: "duel",
      name: "Duel contre Rocaille",
      nameEn: "Duel against Rocaille",
      pace: 1.03,
      near: "frost-peak",
      giver: {
        name: "Rocaille, champion des cimes",
        nameEn: "Rocaille, champion of the peaks",
        lines: [
          "La montagne, c'est mon terrain. Prêt à perdre ?",
          "Je connais chaque virage par cœur.",
        ],
        linesEn: [
          "The mountain is my ground. Ready to lose?",
          "I know every turn by heart.",
        ],
        beaten: [
          "Bon. La montagne a deux champions, alors.",
          "Tu connais mes virages par cœur, maintenant. Vexant.",
        ],
        colors: ["#6a7a8a", "#4a5a6a", "#e0c030"],
        pilot: true,
      },
    },
  ],
  volcan: [
    {
      family: "escape",
      name: "La coulée",
      nameEn: "The lava flow",
      hazard: "lava",
      near: "jungle-volcanique",
      giver: {
        name: "Volcanologue Ambre",
        nameEn: "Amber the volcanologist",
        lines: [
          "Le volcan crache une coulée ! Fonce avant qu'elle te rattrape !",
          "La lave avance plus vite qu'on croit…",
        ],
        linesEn: [
          "The volcano spits a lava flow! Race before it catches you!",
          "Lava moves faster than you'd think…",
        ],
        colors: ["#d0a040", "#a8802e", "#6a3a2a"],
      },
    },
    {
      family: "duel",
      name: "Duel contre Braise",
      nameEn: "Duel against Braise",
      pace: 1.01,
      near: "observatoire-volcan",
      giver: {
        name: "Braise, as du volcan",
        lines: [
          "Un duel ? Parfait, j'ai déjà le moteur chaud. Tout est chaud, ici.",
          "Si ça sent le brûlé, c'est moi qui passe devant !",
        ],
        beaten: [
          "Là, tu m'as laissé en cendres. Chapeau !",
          "Une revanche ? Le moteur est encore chaud. Évidemment.",
        ],
        colors: ["#e8622a", "#b0431a", "#2a2024"],
        pilot: true,
      },
    },
  ],
  basalte: [
    {
      family: "escape",
      name: "La marée montante",
      nameEn: "The rising tide",
      hazard: "tide",
      near: "basalte-marches",
      giver: {
        name: "Pêcheur Yvon",
        nameEn: "Yvon the fisherman",
        lines: [
          "La marée monte au galop ici ! Remonte avant d'être noyé !",
          "La mer n'attend personne.",
        ],
        linesEn: [
          "The tide rushes in here! Get up before you drown!",
          "The sea waits for no one.",
        ],
        colors: ["#e8c030", "#c0a028", "#2a3a5a"],
      },
    },
    {
      family: "collect",
      name: "Coquillages de la lande",
      nameEn: "Moorland shells",
      loot: "shell",
      near: "basalte-lande",
      giver: {
        name: "Petite Maëlle",
        nameEn: "Little Maëlle",
        lines: [
          "J'ai semé mes coquillages partout… Tu m'aides ?",
          "Les plus beaux sont près des falaises !",
        ],
        linesEn: [
          "I dropped my shells everywhere… Will you help?",
          "The prettiest are near the cliffs!",
        ],
        colors: ["#6ab0d0", "#4a8eae", "#e8d0a0"],
      },
    },
  ],
  gres: [
    {
      family: "precision",
      name: "Pile sur le grès",
      nameEn: "Right on the sandstone",
      near: "gres-belvedere",
      giver: {
        name: "Maître Wen",
        nameEn: "Master Wen",
        lines: [
          "Un pilote se juge à ses freins. Arrête-toi au centre des cibles.",
          "Doucement… Encore… Là !",
        ],
        linesEn: [
          "A driver is judged by their brakes. Stop in the middle of the targets.",
          "Gently… A bit more… There!",
        ],
        colors: ["#b05a3a", "#8a462e", "#e0c080"],
      },
    },
    {
      family: "rings",
      name: "Anneaux des singes d'or",
      nameEn: "Golden monkey rings",
      near: "gres-corniche",
      giver: {
        name: "Singe Doré",
        nameEn: "Golden Monkey",
        lines: [
          "Hou hou ! Saute comme nous, passe dans les anneaux !",
          "Hou ! Plus vite, plus haut !",
        ],
        linesEn: [
          "Ooh ooh! Jump like us, fly through the rings!",
          "Ooh! Faster, higher!",
        ],
        colors: ["#e0a030", "#b88024", "#e0a030"],
      },
    },
  ],
  desert: [
    {
      family: "chase",
      name: "Le pilleur de l'oasis",
      nameEn: "The oasis raider",
      pace: 1.04,
      near: "oasis",
      giver: {
        name: "Gardienne Samira",
        nameEn: "Samira the keeper",
        lines: [
          "Un pilleur a volé l'eau de l'oasis ! Rattrape son kart !",
          "Il ne tiendra pas longtemps dans le sable…",
        ],
        linesEn: [
          "A raider stole the oasis water! Catch his kart!",
          "He won't last long in the sand…",
        ],
        colors: ["#e8d8b0", "#c8b890", "#3a6ab0"],
      },
    },
    {
      family: "duel",
      name: "Duel contre Barkhane",
      nameEn: "Duel against Barkhane",
      pace: 0.96,
      near: "ruines",
      giver: {
        name: "Barkhane, as des dunes",
        lines: [
          "Un duel ? Le perdant vide le sable des deux karts !",
          "Ici, même le vent me suit de loin.",
        ],
        beaten: [
          "J'ai vidé le sable des deux karts, comme promis. Il y en avait beaucoup.",
          "Même le vent demande ton autographe.",
        ],
        colors: ["#d99a3a", "#a8742a", "#2f6f8a"],
        pilot: true,
      },
    },
  ],
  sud: [
    {
      family: "delivery",
      name: "La fiole du labo",
      nameEn: "The lab flask",
      near: "labo-toxique",
      cargo: "une fiole toxique",
      cargoEn: "a toxic flask",
      giver: {
        name: "Docteur Fiel",
        nameEn: "Doctor Fiel",
        lines: [
          "Cette fiole est très instable. Évite les chocs, je t'en supplie !",
          "Trois chocs et… boum. Je préfère ne pas y penser.",
        ],
        linesEn: [
          "This flask is very unstable. Avoid bumps, please!",
          "Three bumps and… boom. I'd rather not think about it.",
        ],
        colors: ["#e8e8e8", "#c8c8c8", "#6ad03a"],
      },
    },
    {
      family: "night",
      name: "Le marais dans la brume",
      nameEn: "The swamp in the mist",
      mood: "fog",
      near: "marais",
      giver: {
        name: "Vieille Gadouille",
        nameEn: "Old Gadouille",
        lines: [
          "La brume du marais se lève… Suis les lanternes, ou tu t'envaseras !",
          "Les feux follets montrent le chemin. Enfin, les miens.",
        ],
        linesEn: [
          "The swamp mist is rising… Follow the lanterns or get stuck!",
          "The will-o'-the-wisps show the way. Well, mine do.",
        ],
        colors: ["#6a5a7a", "#544662", "#5a7a3a"],
      },
    },
  ],
  cote: [
    {
      family: "duel",
      name: "Duel contre Capitaine Embrun",
      nameEn: "Duel against Captain Embrun",
      pace: 1.02,
      near: "repaire-forbans",
      giver: {
        name: "Capitaine Embrun",
        nameEn: "Captain Embrun",
        lines: [
          "Un duel, moussaillon ? Le premier au bout du chemin !",
          "Mon kart file comme un trois-mâts !",
        ],
        linesEn: [
          "A duel, deckhand? First to the end of the road!",
          "My kart sails like a tall ship!",
        ],
        beaten: [
          "Battu à plate couture, moussaillon ! Enfin… moussaillon, plus maintenant.",
          "Je te dois un duel. La mer aussi veut sa revanche !",
        ],
        colors: ["#2a3a6a", "#1e2a4e", "#c03030"],
        pilot: true,
      },
    },
    {
      family: "collect",
      name: "Bouteilles à la mer",
      nameEn: "Messages in bottles",
      loot: "bottle",
      near: "villages-pecheurs",
      giver: {
        name: "Facteur Marin",
        nameEn: "Sea postman",
        lines: [
          "La mer a rejeté des bouteilles sur la plage. Ramasse-les, il y a du courrier !",
          "Chaque bouteille a son message…",
        ],
        linesEn: [
          "The sea washed bottles up on the beach. Pick them up, there's mail!",
          "Every bottle has its message…",
        ],
        colors: ["#3a6ab0", "#2e5490", "#e8c030"],
      },
    },
  ],
};
