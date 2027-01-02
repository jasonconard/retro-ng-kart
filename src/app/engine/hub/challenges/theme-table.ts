import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { ThemeFamily } from "./theme-courses";

/**
 * Les défis THÉMATIQUES de chaque zone (étape 2 des défis, 2026-12-22 ; un champion
 * par zone depuis le 2026-12-26) : en plus du socle, choisis selon son décor, chacun
 * proposé par un PNJ (son donneur ; un duel : le champion de la zone, un pilote).
 *
 * | Zone            | Défis thématiques                                     |
 * | --------------- | ----------------------------------------------------- |
 * | Retro City      | livraison, nuit (néons de minuit), duel (Ampère)      |
 * | Campagne        | collecte (œufs), précision (moulin), duel (Anselme)   |
 * | Sakura          | duel (Kaede, la championne ninja)                     |
 * | Bambous         | poursuite, collecte (pousses), duel (Maître Shun)     |
 * | Nord            | brouillard (la forêt dans la brume), duel (Sapinette) |
 * | Toundra         | fuite (l'avalanche), collecte (éclats), duel (Ylva)   |
 * | Montagnes       | anneaux (anneaux des cimes), duel (Rocaille)          |
 * | Volcan          | fuite (la coulée de lave), duel (Braise)              |
 * | Basalte         | fuite (la marée), collecte, duel (Corentin)           |
 * | Grès            | précision, anneaux (singes d'or), duel (Mei-Lin)      |
 * | Désert          | poursuite (le pilleur de l'oasis), duel (Barkhane)    |
 * | Sud             | livraison, brouillard (marais), duel (Rosalie Boulon) |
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
  /** Un champion : ses répliques une fois son duel gagné */
  beaten?: string[];
  beatenEn?: string[];
  /** Ce qu'il dit une fois sa revanche gagnée aussi (rematch.ts) */
  crowned?: string;
  crownedEn?: string;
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
      name: "Colis fragile de Retro City",
      nameEn: "Fragile parcel from Retro City",
      near: "retro-city",
      cargo: "des néons en verre",
      cargoEn: "glass neon tubes",
      giver: {
        name: "Lucette la coursière",
        nameEn: "Lucette the courier",
        lines: [
          "Ces néons en verre doivent arriver entiers au nid de montgolfières. Pas un choc, hein !",
          "Trois chocs et c'est la casse… Roule en douceur !",
        ],
        linesEn: [
          "These glass neons must reach the balloon nest in one piece. Not one bump!",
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
      near: "retro-city",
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
    {
      family: "duel",
      name: "Duel contre Ampère",
      nameEn: "Duel against Ampère",
      pace: 1,
      near: "retro-city",
      giver: {
        name: "Ampère, prince des carrefours",
        nameEn: "Ampère, prince of the crossroads",
        lines: [
          "Ici, les feux passent au vert dès qu'ils me voient arriver.",
          "Je connais tous les raccourcis. Même ceux qui rallongent.",
        ],
        linesEn: [
          "Around here, the lights turn green as soon as they see me coming.",
          "I know every shortcut. Even the ones that take longer.",
        ],
        beaten: [
          "Coupure de courant… Tu m'as mis dans le noir !",
          "Je recharge mes batteries, et on en reparle.",
        ],
        beatenEn: [
          "Power cut… You left me in the dark!",
          "I'll recharge my batteries, then we'll talk.",
        ],
        crowned: "Tu es au courant, maintenant : ce carrefour est à toi.",
        crownedEn: "You're in charge now: this crossroads is yours.",
        colors: ["#2f6fd0", "#22509a", "#ffd23a"],
        pilot: true,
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
    {
      family: "duel",
      name: "Duel contre Anselme",
      nameEn: "Duel against Anselme",
      pace: 0.98,
      near: "tours-guet",
      giver: {
        name: "Anselme, terreur des chemins creux",
        nameEn: "Anselme, terror of the country lanes",
        lines: [
          "J'ai appris à conduire sur un tracteur. Depuis, tout me paraît rapide.",
          "On part au chant du coq. Il est en retard, alors vas-y !",
        ],
        linesEn: [
          "I learned to drive on a tractor. Everything has felt fast ever since.",
          "We start when the rooster crows. He's late, so off you go!",
        ],
        beaten: [
          "Même mes poules t'ont applaudi. Les traîtresses !",
          "Le tracteur, lui, ne m'a jamais fait ça.",
        ],
        beatenEn: [
          "Even my hens clapped for you. Traitors!",
          "My tractor never did that to me.",
        ],
        crowned: "Le coq a chanté ton nom ce matin. À trois heures, hélas.",
        crownedEn:
          "The rooster crowed your name this morning. At three, sadly.",
        colors: ["#b5522f", "#8c3d22", "#e8d27a"],
        pilot: true,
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
        beatenEn: [
          "Beaten on my own hills… Nice driving!",
          "Come back any time: I train every morning.",
        ],
        crowned: "Deux fois… Garde mes couleurs, elles te vont mieux qu'à moi.",
        crownedEn: "Twice… Keep my colours, they suit you better.",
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
          "Ce singe a volé la lanterne du temple ! Regarde-le : il fait la roue avec !",
          "Je lui ai couru après. Trois mètres. À mon âge, c'est un marathon.",
        ],
        linesEn: [
          "That monkey stole the temple lantern! Look at him: he's doing cartwheels with it!",
          "I ran after him. Three metres. At my age, that's a marathon.",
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
          "Je me suis baissée pour une pousse, et mon dos est resté en bas. Ramasse les autres, tu veux ?",
          "Une bonne soupe de pousses, ça se mérite.",
        ],
        linesEn: [
          "I bent down for one shoot, and my back stayed there. Pick the others for me, would you?",
          "A good shoot soup must be earned.",
        ],
        colors: ["#4a8a5a", "#3a6a46", "#c9a23a"],
      },
    },
    {
      family: "duel",
      name: "Duel contre Maître Shun",
      nameEn: "Duel against Master Shun",
      pace: 1,
      near: "bambou-oratoire",
      giver: {
        name: "Maître Shun, sage très pressé",
        nameEn: "Master Shun, a sage in a hurry",
        lines: [
          "La patience est une vertu. Ce n'est pas la mienne.",
          "Le bambou plie, mais ne rompt pas. Moi, je double.",
        ],
        linesEn: [
          "Patience is a virtue. It isn't mine.",
          "Bamboo bends but never breaks. I just overtake.",
        ],
        beaten: [
          "L'élève dépasse le maître. Par l'extérieur, en plus !",
          "Je vais méditer là-dessus. Dix secondes, pas plus.",
        ],
        beatenEn: [
          "The pupil overtakes the master. On the outside, too!",
          "I shall meditate on this. Ten seconds, no more.",
        ],
        crowned:
          "J'ai trouvé la paix intérieure. Elle est derrière toi, loin derrière.",
        crownedEn: "I found inner peace. It's behind you, far behind.",
        colors: ["#4f9a4a", "#38723a", "#e0b050"],
        pilot: true,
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
        beatenEn: [
          "You made me bite the moss. Well done!",
          "A rematch? The trees are taking bets.",
        ],
        crowned: "Deux défaites ? Les arbres murmurent déjà ton nom.",
        crownedEn: "Two defeats? The trees are already whispering your name.",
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
          "La neige gronde là-haut… Si l'avalanche part, file jusqu'à Frost Peak !",
          "Ne te retourne pas : roule !",
        ],
        linesEn: [
          "The snow rumbles up there… If it slides, race to Frost Peak!",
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
    {
      family: "duel",
      name: "Duel contre Ylva",
      nameEn: "Duel against Ylva",
      pace: 1,
      near: "toundra-combe",
      giver: {
        name: "Ylva, flèche des glaces",
        nameEn: "Ylva, arrow of the ice",
        lines: [
          "Ici, on ne freine pas : on finit par s'arrêter.",
          "Mes pneus sont gelés, mes doigts aussi. Tout est normal.",
        ],
        linesEn: [
          "We don't brake up here: we stop eventually.",
          "My tyres are frozen, so are my fingers. All is well.",
        ],
        beaten: [
          "Tu m'as laissée de glace !",
          "Belle course. Je rentre dégeler mon casque.",
        ],
        beatenEn: [
          "You left me out in the cold!",
          "Nice race. I'm off to thaw my helmet.",
        ],
        crowned: "On m'appelait la flèche. Maintenant, on m'appelle la cible.",
        crownedEn: "They called me the arrow. Now they call me the target.",
        colors: ["#8fc4e8", "#5f94bc", "#f4f8fc"],
        pilot: true,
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
        beatenEn: [
          "Fine. The mountain has two champions, then.",
          "You know my bends by heart now. How annoying.",
        ],
        crowned:
          "La montagne n'a plus qu'un champion. Je vais prendre un chapeau plus petit.",
        crownedEn:
          "The mountain has one champion left. I'll get a smaller hat.",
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
          "Le volcan crache une coulée ! Fonce à la Cabane du Guetteur avant qu'elle te rattrape !",
          "La lave avance plus vite qu'on croit…",
        ],
        linesEn: [
          "The volcano spits a lava flow! Race to the Lookout's Hut before it catches you!",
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
      near: "forges",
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
        beatenEn: [
          "You left me in ashes. Hats off!",
          "A rematch? The engine is still hot. Obviously.",
        ],
        crowned: "Même ma fumée part avec toi.",
        crownedEn: "Even my smoke is leaving with you.",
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
          "La marée monte au galop ici ! Remonte sur la lande avant d'être noyé !",
          "La mer n'attend personne.",
        ],
        linesEn: [
          "The tide rushes in here! Get up to the moor before you drown!",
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
    {
      family: "duel",
      name: "Duel contre Corentin",
      nameEn: "Duel against Corentin",
      pace: 1,
      near: "basalte-cabane",
      giver: {
        name: "Corentin, loup des orgues",
        nameEn: "Corentin, wolf of the columns",
        lines: [
          "Ces colonnes de pierre ? Je les prends comme un slalom.",
          "Le vent me dit que tu vas perdre. Il se trompe rarement.",
        ],
        linesEn: [
          "These stone columns? I treat them as a slalom.",
          "The wind tells me you will lose. It is rarely wrong.",
        ],
        beaten: [
          "Le vent s'est trompé. Je vais lui dire deux mots.",
          "Une vague pareille, je ne l'avais pas vue venir.",
        ],
        beatenEn: [
          "The wind was wrong. I'll be having a word with it.",
          "I didn't see a wave like that coming.",
        ],
        crowned:
          "Le vent souffle ton nom entre les colonnes. La nuit, c'est agaçant.",
        crownedEn:
          "The wind blows your name between the columns. At night, it's annoying.",
        colors: ["#46586e", "#2f3d4f", "#f0a030"],
        pilot: true,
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
    {
      family: "duel",
      name: "Duel contre Mei-Lin",
      nameEn: "Duel against Mei-Lin",
      pace: 1,
      near: "gres-source",
      giver: {
        name: "Mei-Lin, funambule des piliers",
        nameEn: "Mei-Lin, tightrope walker of the pillars",
        lines: [
          "Regarde la route, pas le vide. Le vide, lui, te regarde déjà.",
          "Un virage raté ici, c'est une longue réflexion.",
        ],
        linesEn: [
          "Watch the road, not the drop. The drop is already watching you.",
          "Miss a bend here and you'll have a long time to think.",
        ],
        beaten: [
          "J'en tombe des nues. Heureusement, je connais le chemin.",
          "Quel équilibre ! Et moi qui comptais sur le vertige…",
        ],
        beatenEn: [
          "I'm falling from the clouds. Luckily, I know the way.",
          "What balance! And I was counting on your vertigo…",
        ],
        crowned:
          "Tu danses mieux que moi sur le fil. Je vais prendre un tabouret.",
        crownedEn: "You dance on the wire better than I do. I'll take a stool.",
        colors: ["#d0603a", "#a2452a", "#ffe08a"],
        pilot: true,
      },
    },
  ],
  desert: [
    {
      family: "chase",
      name: "Le pilleur de l'oasis",
      nameEn: "The oasis raider",
      pace: 1,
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
        beatenEn: [
          "I emptied the sand out of both karts, as promised. There was a lot.",
          "Even the wind wants your autograph.",
        ],
        crowned:
          "Le désert a beaucoup de sable et un seul champion. Ce n'est plus moi.",
        crownedEn:
          "The desert has a lot of sand and one champion. It isn't me any more.",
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
          "Cette fiole est très instable. Livre-la aux Voitures plantées, sans un choc, je t'en supplie !",
          "Trois chocs et… boum. Je préfère ne pas y penser.",
        ],
        linesEn: [
          "This flask is very unstable. Take it to the Planted Cars, without a bump, please!",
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
    {
      family: "duel",
      name: "Duel contre Rosalie Boulon",
      nameEn: "Duel against Rosalie Bolt",
      pace: 1.02,
      near: "usine-robots",
      giver: {
        name: "Rosalie Boulon, reine du Sud",
        nameEn: "Rosalie Bolt, queen of the South",
        lines: [
          "Un robot a calculé tes chances. Il en rit encore.",
          "J'ai démonté mon frein ce matin. Il me ralentissait.",
        ],
        linesEn: [
          "A robot worked out your chances. It's still laughing.",
          "I took my brake off this morning. It was slowing me down.",
        ],
        beaten: [
          "Le robot refait ses calculs. Il fume un peu.",
          "Je vais peut-être remonter ce frein, finalement.",
        ],
        beatenEn: [
          "The robot is redoing its sums. It's smoking a little.",
          "Maybe I'll put that brake back on after all.",
        ],
        crowned: "J'ai remonté le frein. Le robot a applaudi, c'est vexant.",
        crownedEn: "I put the brake back on. The robot clapped. How rude.",
        colors: ["#8a5ac0", "#653f92", "#9ad84a"],
        pilot: true,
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
          "Un duel, moussaillon ? Un grand tour, et le premier rentré !",
          "Mon kart file comme un trois-mâts !",
        ],
        linesEn: [
          "A duel, deckhand? One big lap, and first one home!",
          "My kart sails like a tall ship!",
        ],
        beaten: [
          "Battu à plate couture, moussaillon ! Enfin… moussaillon, plus maintenant.",
          "Je te dois un duel. La mer aussi veut sa revanche !",
        ],
        beatenEn: [
          "Soundly beaten, sailor! Well… not just a sailor any more.",
          "I owe you a duel. The sea wants a rematch too!",
        ],
        crowned:
          "Hissez le drapeau blanc ! Non, le petit. Il me reste un peu d'orgueil.",
        crownedEn:
          "Raise the white flag! No, the small one. I still have some pride.",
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
