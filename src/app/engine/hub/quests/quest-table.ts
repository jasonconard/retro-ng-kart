import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { Compass } from "../village/zone-folk";

/**
 * LES PETITES QUÊTES des habitants (le joueur, 2026-12-26) : une phrase, une balade, une
 * récompense. Deux ou trois par zone, proposées l'une après l'autre par le même
 * habitant, sans temps imposé ni punition. Quatre sortes :
 *
 * - `find` : retrouver un objet perdu (ou un mouton), le rapporter ; un farceur se sauve
 *   d'abord une fois ou deux ;
 * - `carry` : porter un colis à quelqu'un, qui donne la récompense ;
 * - `spot` : voir une bête de près, revenir le dire (trois bêtes rares, à leur heure) ;
 * - `visit` : aller voir un lieu, revenir raconter ;
 * - `catch` : attraper ce qui flotte (meteorite/soup.ts) ou ce qui fuit
 *   (airport/suitcase.ts), le rapporter.
 *
 * Ce qu'on transporte se voit et fait des siennes, et une réplique tombe à mi-chemin (le
 * joueur : « y ajouter du gag ça peut être drôle »).
 *
 * Les places (objets, bêtes, fuites) sont cherchées par tools/quests/plan-quests.ts et écrites
 * dans quest-spots.data.ts ; quest-table.spec.ts les contrôle sur les données de l'île.
 */
export type QuestKind = "find" | "carry" | "spot" | "visit" | "catch";

/** Ce qui se retrouve ou se porte (son modèle : quest-models.ts, sa route : quest-ride.ts) */
export type QuestThing =
  | "broom"
  | "sheep"
  | "kite"
  | "hat"
  | "mitten"
  | "bucket"
  | "anvil"
  | "lantern"
  | "carpet"
  | "gear"
  | "buoy"
  // (les colis)
  | "sandwich"
  | "cheese"
  | "teapot"
  | "soup"
  | "pot"
  | "flask"
  | "cloud";

/** Un texte : en français, en anglais */
export type Said = readonly [fr: string, en: string];

export interface Quest {
  /** Gardé dans la sauvegarde : ne change plus */
  id: string;
  kind: QuestKind;
  /** (hors du carnet des zones, APART : la peinture ne les demande pas) */
  zone: CarnetRegionId | "ciel" | "cratere" | "aeroport" | "ballons" | "bayou";
  /** L'habitant qui la propose (son id de personnage : hub-talk.ts) */
  giver: string;
  name: Said;
  /** Sa demande */
  ask: Said;
  /** Le joueur revenu trop tôt : un indice */
  wait: Said;
  /** À la fin : son merci (un colis : les mots de qui le reçoit) */
  thanks: Said;
  /** Une réplique en route, une fois à mi-chemin (la pastille de la quête) */
  aside: Said;
  /** Il se sauve à l'approche, autant de fois que de répliques (quest-spots.data.ts) */
  flees?: readonly Said[];
  /** Des prises en l'air : une réplique à chacune, la dernière à part (`aside`) */
  catches?: readonly Said[];
  /** En pièces (20 à 80) */
  reward: number;
  /** L'objet perdu, ou le colis */
  thing?: QuestThing;
  /** Un colis : à qui (son id de personnage) */
  to?: string;
  /** Une bête : son espèce au carnet */
  species?: string;
  /** Un lieu à voir ; un objet, une bête : le lieu autour duquel chercher */
  place?: string;
  /** Le côté annoncé dans ses répliques, vu de l'habitant (contrôlé) */
  toward?: Compass;
}

/** Les pièces de chaque sorte ; une bête rare : le plus */
const COINS = { find: 40, carry: 50, spot: 40, visit: 40, rare: 80 };

export const SULKER_QUEST = "ballon-boudeur";
export const DENTURE_QUEST = "dentier-fugueur";

export const QUESTS: readonly Quest[] = [
  // ---- Retro City : Basile du balai ----
  {
    id: "balai-fugueur",
    kind: "find",
    zone: "ville",
    giver: "indice-ville",
    name: ["Le balai fugueur", "The runaway broom"],
    ask: [
      "Mon balai de secours a filé vers Visite Urbaine. Il n'aime pas le lundi. Tu me le ramènes ?",
      "My spare broom ran off towards Visite Urbaine. It hates Mondays. Will you bring it back?",
    ],
    wait: [
      "Pas de balai ? Cherche près de Visite Urbaine : il adore les vitrines.",
      "No broom? Look near Visite Urbaine: it loves shop windows.",
    ],
    thanks: [
      "Mon balai ! Il est essoufflé, et il sent le caramel. Je ne poserai aucune question.",
      "My broom! Out of breath, and smelling of caramel. I won't ask any questions.",
    ],
    aside: [
      "Il balaie la route derrière toi. C'est plus fort que lui.",
      "It's sweeping the road behind you. It can't help itself.",
    ],
    flees: [
      [
        "Raté ! Il a filé. Qui lui a donné des jambes ?",
        "Missed! Off it goes. Who gave it legs?",
      ],
      [
        "Encore raté ! Il ricane. Un balai, ça ricane ?",
        "Missed again! It's sniggering. Do brooms snigger?",
      ],
    ],
    reward: COINS.find,
    thing: "broom",
    place: "visite-urbaine",
  },
  {
    id: "sandwich-gigi",
    kind: "carry",
    zone: "ville",
    giver: "indice-ville",
    name: ["Le sandwich de Gigi", "Gigi's sandwich"],
    ask: [
      "Gigi Jante a oublié son sandwich. Il était encore tiède hier. Tu le portes à Neon Harbour ?",
      "Gigi Jante forgot this sandwich. It was still warm yesterday. Take it to Neon Harbour?",
    ],
    wait: [
      "Le sandwich attend à Neon Harbour. Gigi aussi. Ne mange rien en route !",
      "The sandwich is due in Neon Harbour. So is Gigi. No snacking on the way!",
    ],
    thanks: [
      "Mon sandwich ! Cornichons, moutarde, confiture… Oui, c'est bien le mien.",
      "My sandwich! Pickles, mustard, jam… Yes, that's mine all right.",
    ],
    aside: [
      "Le sandwich a bougé tout seul. Sûrement les cornichons.",
      "The sandwich moved on its own. Must be the pickles.",
    ],
    reward: COINS.carry,
    thing: "sandwich",
    to: "garage-neon-harbour",
  },
  {
    id: "pigeon-en-or",
    kind: "spot",
    zone: "ville",
    giver: "indice-ville",
    name: ["Le pigeon en or", "The golden pigeon"],
    ask: [
      "Personne ne me croit pour le pigeon doré. Va le voir en plein jour, au pas, et sois mon témoin !",
      "Nobody believes me about the golden pigeon. See it by day, drive slowly, and be my witness!",
    ],
    wait: [
      "Il sort en plein jour, au milieu des gris. Si tu vas trop vite, il s'envole.",
      "It comes out in daylight, among the grey ones. Go too fast and it flies off.",
    ],
    thanks: [
      "Ha ! Il existe ! Je vais le dire à tout le monde. Ils vont tous me demander ton nom.",
      "Ha! It's real! I'm telling everyone. They'll all want to know your name.",
    ],
    aside: [
      "Un pigeon gris te suit. Il veut passer à la télé, lui aussi.",
      "A grey pigeon is following you. It wants to be famous too.",
    ],
    reward: COINS.rare,
    species: "pigeon-dore",
  },
  // ---- Campagne : Colin des moutons ----
  {
    id: "gerard-le-mouton",
    kind: "find",
    zone: "campagne",
    giver: "indice-campagne",
    name: ["Gérard a filé", "Gérard has bolted"],
    ask: [
      "Il me manque Gérard, un mouton très têtu. Il boude vers la Guinguette du Lac. Tu vas le chercher ?",
      "I'm missing Gérard, a very stubborn sheep. He's sulking near the lake café. Will you fetch him?",
    ],
    wait: [
      "Gérard boude encore ? Approche-toi doucement : quand il est vexé, il gonfle.",
      "Gérard still sulking? Go up to him gently: he swells up when he's offended.",
    ],
    thanks: [
      "Gérard ! Encore gonflé d'orgueil. Tiens-le bien, je retire le bouchon… Oups.",
      "Gérard! Puffed up with pride again. Hold him while I pull the plug… Oops.",
    ],
    aside: [
      "Gérard trouve que tu roules trop vite. Et trop lentement.",
      "Gérard says you drive too fast. And too slowly.",
    ],
    reward: COINS.find,
    thing: "sheep",
    place: "guinguette-lac",
  },
  {
    id: "fromage-de-colin",
    kind: "carry",
    zone: "campagne",
    giver: "indice-campagne",
    name: ["Un fromage très mûr", "A very ripe cheese"],
    ask: [
      "Ce fromage est pour Clémence, au village. Roule fenêtres ouvertes. Tu n'en as pas ? Parfait.",
      "This cheese is for Clémence, in the village. Drive with the windows open. No windows? Perfect.",
    ],
    wait: [
      "Clémence attend son fromage au village. Elle le sentira venir.",
      "Clémence is waiting for her cheese in the village. She'll smell it coming.",
    ],
    thanks: [
      "Le fromage de Colin ! Pose-le loin du moteur. Et loin de moi.",
      "Colin's cheese! Put it far from the engine. And far from me.",
    ],
    aside: [
      "Une mouche est montée à bord. Elle est vite redescendue.",
      "A fly came aboard. It left in a hurry.",
    ],
    reward: COINS.carry,
    thing: "cheese",
    to: "village-mechanic",
  },
  {
    id: "mouton-de-trop",
    kind: "spot",
    zone: "campagne",
    giver: "indice-campagne",
    name: ["Un mouton de trop", "One sheep too many"],
    ask: [
      "Par temps gris, je compte un mouton de trop, au-dessus des autres. Va le voir de près, en journée !",
      "On grey days I count one sheep too many, above the others. Go and see it up close, by day!",
    ],
    wait: [
      "Il lui faut un ciel gris et la lumière du jour. Lève les yeux au-dessus du troupeau.",
      "It needs a grey sky and daylight. Look up, above the flock.",
    ],
    thanks: [
      "Un mouton nuage ! Je n'ai donc pas besoin de lunettes. Dommage, elles étaient belles.",
      "A cloud sheep! So I don't need glasses. A pity, they were lovely.",
    ],
    aside: [
      "Tu recomptes les moutons ? Ne t'endors pas au volant !",
      "Counting the sheep again? Don't doze off at the wheel!",
    ],
    reward: COINS.rare,
    species: "mouton-nuage",
  },
  // ---- Collines sakura : Hana Râteau ----
  {
    id: "mille-portes",
    kind: "visit",
    zone: "sakura",
    giver: "quete-sakura",
    name: ["Mille, vraiment ?", "A thousand, really?"],
    ask: [
      "On dit qu'il y a mille toriis dans l'Allée, tout au nord. Je n'y crois pas. Va voir !",
      "They say there are a thousand torii gates in the far north. I don't buy it. Go and see!",
    ],
    wait: [
      "L'Allée des Mille Toriis est tout au nord. Compte bien, je vérifierai.",
      "The Thousand Torii Alley is far to the north. Count carefully, I'll check.",
    ],
    thanks: [
      "Tu as perdu le compte ? Moi aussi, chaque fois. Disons mille.",
      "You lost count? So do I, every time. Let's say a thousand.",
    ],
    aside: [
      "997, 998… oh, un papillon ! Zut. Un, deux, trois…",
      "997, 998… ooh, a butterfly! Drat. One, two, three…",
    ],
    reward: COINS.visit + 10,
    place: "mille-toriis",
    toward: "nord",
  },
  {
    id: "cerf-volant",
    kind: "find",
    zone: "sakura",
    giver: "quete-sakura",
    name: ["Le cerf-volant curieux", "The curious kite"],
    ask: [
      "Mon cerf-volant est parti vers le Temple sakura. Il voulait voir du pays. Tu me le rapportes ?",
      "My kite left for the sakura temple. It wanted to see the world. Will you bring it back?",
    ],
    wait: [
      "Il est tombé près du Temple sakura. Il fait semblant d'être un pétale.",
      "It came down near the sakura temple. It's pretending to be a petal.",
    ],
    thanks: [
      "Le voilà ! Il a une égratignure et beaucoup d'histoires.",
      "Here it is! One scratch and a great many stories.",
    ],
    aside: [
      "Il te montre le chemin. Il ne le connaît pas.",
      "It's showing you the way. It doesn't know the way.",
    ],
    reward: COINS.find,
    thing: "kite",
    place: "temple-sakura",
  },
  // ---- Bambouseraie : Ping du bosquet ----
  {
    id: "panda-ronfleur",
    kind: "spot",
    zone: "bambou",
    giver: "indice-bambou",
    name: ["Est-ce qu'il ronfle ?", "Does it snore?"],
    ask: [
      "Un panda roux fait la sieste par ici. Trouve-le et dis-moi s'il ronfle. C'est pour la science.",
      "A red panda is napping around here. Find it and tell me if it snores. It's for science.",
    ],
    wait: [
      "Regarde au pied des bambous. Roux, rond, et très occupé à ne rien faire.",
      "Look at the foot of the bamboo. Red, round, and very busy doing nothing.",
    ],
    thanks: [
      "Il ronfle ? Je le savais ! La science avance.",
      "It snores? I knew it! Science marches on.",
    ],
    aside: [
      "Rrrr… Ce n'est pas le panda, c'est ton moteur. Je crois.",
      "Zzzz… That's not the panda, that's your engine. I think.",
    ],
    reward: COINS.spot,
    species: "panda-roux",
  },
  {
    id: "the-du-moine",
    kind: "carry",
    zone: "bambou",
    giver: "indice-bambou",
    name: ["Le thé de Moine Bao", "Monk Bao's tea"],
    ask: [
      "Ce thé est pour Moine Bao, à la Fontaine des Moines. Il se boit chaud. Donc vite. Donc toi.",
      "This tea is for Monk Bao, at the Monks' Fountain. Best served hot. So fast. So you.",
    ],
    wait: [
      "Moine Bao est à la Fontaine des Moines, au sud. Le thé refroidit, sa patience aussi.",
      "Monk Bao is at the Monks' Fountain, to the south. The tea is cooling, and so is his patience.",
    ],
    thanks: [
      "Du thé encore chaud ! La sagesse arrive donc parfois en kart.",
      "Tea, still hot! So wisdom does sometimes come by kart.",
    ],
    aside: [
      "La théière siffle. Un air connu, mais faux.",
      "The teapot is whistling. A well-known tune, out of tune.",
    ],
    reward: COINS.carry,
    thing: "teapot",
    to: "chase-bambou",
    toward: "sud",
  },
  // ---- Le Nord : Dédé Copeau ----
  {
    id: "bonnet-de-dede",
    kind: "find",
    zone: "nord",
    giver: "indice-nord",
    name: ["Le bonnet de Dédé", "Dédé's hat"],
    ask: [
      "Un corbeau a volé mon bonnet et l'a lâché vers Valhalla. Mes oreilles te remercient d'avance.",
      "A crow stole my hat and dropped it near Valhalla. My ears thank you in advance.",
    ],
    wait: [
      "Le bonnet est du côté de Valhalla. Rouge, avec un pompon. Le corbeau a du goût.",
      "The hat is somewhere near Valhalla. Red, with a bobble. That crow has taste.",
    ],
    thanks: [
      "Mon bonnet ! Il y a un nid dedans. Bon. Je vais attendre les œufs.",
      "My hat! There's a nest in it. Right. I'll wait for the eggs.",
    ],
    aside: [
      "Le bonnet a dit « cui-cui ». Les bonnets ne font pas ça.",
      "The hat went “tweet”. Hats don't do that.",
    ],
    reward: COINS.find,
    thing: "hat",
    place: "valhalla",
  },
  {
    id: "hulotte",
    kind: "visit",
    zone: "nord",
    giver: "indice-nord",
    name: ["Qui hulule ?", "Who's hooting?"],
    ask: [
      "Quelqu'un hulule au Château de la Hulotte. Va voir si c'est un fantôme. Moi, j'ai… du bois à couper.",
      "Someone's hooting at the Owl's Castle. See if it's a ghost. Me, I've got… wood to chop.",
    ],
    wait: [
      "Le Château de la Hulotte est au sud-est. Si tu cours en revenant, je comprendrai.",
      "The Owl's Castle is to the south-east. If you come back running, I'll understand.",
    ],
    thanks: [
      "Une chouette ? Juste une chouette ? Je n'ai jamais eu peur, tu sais.",
      "An owl? Just an owl? I was never scared, you know.",
    ],
    aside: [
      "Hou-hou ! … C'était le vent. On dira que c'était le vent.",
      "Hoo-hoo! … That was the wind. Let's say it was the wind.",
    ],
    reward: COINS.visit,
    place: "chateau-ruine",
    toward: "sud-est",
  },
  // ---- Toundra : Nanouk Moufle ----
  {
    id: "moufle-gauche",
    kind: "find",
    zone: "toundra",
    giver: "indice-toundra",
    name: ["La moufle gauche", "The left mitten"],
    ask: [
      "J'ai perdu ma moufle gauche au Cercle des Aurores. La droite s'ennuie. Tu peux la retrouver ?",
      "I lost my left mitten at the Aurora Circle. The right one is bored. Can you find it?",
    ],
    wait: [
      "Cherche au Cercle des Aurores. Elle est rouge, et sans doute très froide.",
      "Search the Aurora Circle. It's red, and probably very cold.",
    ],
    thanks: [
      "Les voilà réunies ! Regarde : elles se tiennent par la main.",
      "Together again! Look: they're holding hands.",
    ],
    aside: [
      "La moufle fait coucou à tout le monde. Bien élevée, elle.",
      "The mitten waves at everyone. Such good manners.",
    ],
    reward: COINS.find,
    thing: "mitten",
    place: "toundra-cercle",
  },
  {
    id: "rocher-a-cornes",
    kind: "spot",
    zone: "toundra",
    giver: "indice-toundra",
    name: ["Le rocher à cornes", "The rock with horns"],
    ask: [
      "J'ai vu un rocher marcher. Avec des cornes. Va vérifier : c'était peut-être un bœuf musqué.",
      "I saw a rock walking. With horns. Go and check: it may have been a musk ox.",
    ],
    wait: [
      "Gros, brun, poilu, dans la neige. Si ça broute, ce n'est pas un rocher.",
      "Big, brown, hairy, in the snow. If it's grazing, it isn't a rock.",
    ],
    thanks: [
      "Un bœuf musqué ! Et moi qui avais présenté mes excuses à un rocher.",
      "A musk ox! And there I was, apologising to a rock.",
    ],
    aside: [
      "Un rocher vient d'éternuer. Ce n'était pas un rocher.",
      "A rock just sneezed. It wasn't a rock.",
    ],
    reward: COINS.spot,
    species: "boeuf-musque",
  },
  // ---- Montagnes : Edmée du refuge ----
  {
    id: "soupe-de-rocaille",
    kind: "carry",
    zone: "montagne",
    giver: "indice-montagne",
    name: ["La soupe de Rocaille", "Rocaille's soup"],
    ask: [
      "Rocaille oublie de manger avant ses duels. Porte-lui cette soupe à Frost Peak. Ne renverse rien !",
      "Rocaille forgets to eat before a duel. Take this soup to Frost Peak. Don't spill any!",
    ],
    wait: [
      "Rocaille est à Frost Peak, au sud. La soupe, elle, est dans ton coffre. Enfin, j'espère.",
      "Rocaille is at Frost Peak, to the south. The soup is in your boot. I hope.",
    ],
    thanks: [
      "La soupe d'Edmée ! Avec ça, je gagne deux secondes au tour.",
      "Edmée's soup! That's worth two seconds a lap.",
    ],
    aside: [
      "Il reste de la soupe. Un peu. La route a bien mangé.",
      "There's some soup left. A little. The road ate well.",
    ],
    reward: COINS.carry,
    thing: "soup",
    to: "duel-montagne",
    toward: "sud",
  },
  {
    id: "ce-qui-cloche",
    kind: "visit",
    zone: "montagne",
    giver: "indice-montagne",
    name: ["Ce qui cloche", "What the bell"],
    ask: [
      "La cloche de l'Ermitage des Nuées ne sonne plus. Va voir, et reviens me dire ce qui cloche.",
      "The bell at the Hermitage of Clouds has gone quiet. Go and see if it rings a bell.",
    ],
    wait: [
      "L'Ermitage des Nuées est à l'est, sur les hauteurs. Tends l'oreille.",
      "The Hermitage of Clouds is to the east, on the heights. Keep an ear out.",
    ],
    thanks: [
      "Un oiseau dormait dedans ? Alors c'est lui qui décide de l'heure, maintenant.",
      "A bird was asleep in it? Then the bird decides the time from now on.",
    ],
    aside: [
      "Ding ! Dong ! … Ah non, c'est ton pot d'échappement.",
      "Ding! Dong! … Oh no, that's your exhaust pipe.",
    ],
    reward: COINS.visit,
    place: "ermitage-nuees",
    toward: "est",
  },
  // ---- Volcan : Zélie Cendrée ----
  {
    id: "salamandre-au-frais",
    kind: "spot",
    zone: "volcan",
    giver: "indice-volcan",
    name: ["La sieste au chaud", "A hot nap"],
    ask: [
      "Une salamandre fait la sieste près de la lave. Trouve-la, et dis-moi si elle transpire.",
      "A salamander naps by the lava. Find it, and tell me if it sweats.",
    ],
    wait: [
      "Cherche près de la lave. Pas dedans. Je préfère préciser.",
      "Look near the lava. Not in it. I'd rather be clear.",
    ],
    thanks: [
      "Pas une goutte ? Quelle classe.",
      "Not a drop? Now that's style.",
    ],
    aside: [
      "Pas une goutte, la salamandre. Toi, par contre…",
      "The salamander, not a drop. You, on the other hand…",
    ],
    reward: COINS.spot,
    species: "salamandre",
  },
  {
    id: "seau-de-zelie",
    kind: "find",
    zone: "volcan",
    giver: "indice-volcan",
    name: ["Le dernier seau", "The last bucket"],
    ask: [
      "Mon seau d'eau a roulé vers la vallée des forges. C'était le dernier. Vite, ça chauffe !",
      "My water bucket rolled down to the forge valley. It was the last one. Quick, it's heating up!",
    ],
    wait: [
      "Le seau est du côté de la vallée des forges. Il doit bouillir d'impatience.",
      "The bucket is down by the forge valley. It must be boiling with impatience.",
    ],
    thanks: [
      "Mon seau ! Vide, bien sûr. Mais vide et fidèle.",
      "My bucket! Empty, of course. Empty but loyal.",
    ],
    aside: [
      "Le seau fuit. Il fuit même très bien.",
      "The bucket leaks. It's really good at it.",
    ],
    reward: COINS.find,
    thing: "bucket",
    place: "lava-works",
  },
  // ---- La Vallée des forges : Marteline Ducreuset (forges/forge-folk.ts) ----
  {
    id: "enclume-trop-lourde",
    kind: "carry",
    zone: "volcan",
    giver: "forgeronne",
    name: ["L'enclume trop lourde", "The heavy anvil"],
    ask: [
      "Zélie, au sud, en a assez de ce qui roule. Elle a commandé une enclume. Doucement sur les bosses !",
      "Zélie, to the south, is sick of things that roll. She ordered an anvil. Easy on the bumps!",
    ],
    wait: [
      "Zélie est au sud. L'enclume aussi, bientôt. Ton kart, on verra.",
      "Zélie is to the south. So is the anvil, soon. Your kart, we'll see.",
    ],
    thanks: [
      "Enfin un objet qui reste où on le pose ! Tiens, il s'enfonce. Il reste, mais plus bas.",
      "At last, something that stays put! Oh, it's sinking. It stays put, only lower.",
    ],
    aside: [
      "Ding. Ton kart regarde le ciel. Il demande pourquoi.",
      "Ding. Your kart stares at the sky. It's asking why.",
    ],
    reward: COINS.carry,
    thing: "anvil",
    to: "indice-volcan",
    toward: "sud",
  },
  // ---- Côte de basalte : Loïc Casier ----
  {
    id: "casier-pour-yvon",
    kind: "carry",
    zone: "basalte",
    giver: "indice-basalte",
    name: ["Un casier pour Yvon", "A pot for Yvon"],
    ask: [
      "Yvon attend ce casier aux Marches du Géant. Il y a un crabe dedans. Le crabe est au courant.",
      "Yvon wants this lobster pot at the Giant's Steps. There's a crab in it. The crab knows.",
    ],
    wait: [
      "Yvon est au sud, aux Marches du Géant. Le crabe connaît la route.",
      "Yvon is south, at the Giant's Steps. The crab knows the way.",
    ],
    thanks: [
      "Mon casier ! Et un crabe… qui me salue ? Loïc l'a encore trop bien élevé.",
      "My pot! And a crab… waving at me? Loïc has raised it too well again.",
    ],
    aside: [
      "Le crabe met son clignotant à droite. Il va à gauche.",
      "The crab is signalling right. It's going left.",
    ],
    reward: COINS.carry,
    thing: "pot",
    to: "escape-basalte",
    toward: "sud",
  },
  {
    id: "macareux-de-travers",
    kind: "spot",
    zone: "basalte",
    giver: "indice-basalte",
    name: ["Un regard de travers", "A sideways look"],
    ask: [
      "Va voir si les macareux sont sur la lande. S'ils te regardent de travers, c'est bon signe.",
      "Go and see if the puffins are on the heath. If they look at you sideways, that's a good sign.",
    ],
    wait: [
      "Ils sont sur la lande, au sud. Petits, noirs et blancs, le nez peint.",
      "They're on the heath, to the south. Small, black and white, painted beak.",
    ],
    thanks: [
      "De travers ? Parfait. Ils vont bien.",
      "Sideways? Perfect. They're fine.",
    ],
    aside: [
      "L'un d'eux t'a regardé bien en face. Aïe. Mauvais signe.",
      "One of them looked you straight in the eye. Ouch. Bad sign.",
    ],
    reward: COINS.spot,
    species: "macareux",
    toward: "sud",
  },
  // ---- Piliers de grès : Mei des ponts ----
  {
    id: "pont-qui-penche",
    kind: "visit",
    zone: "gres",
    giver: "indice-gres",
    name: ["Le pont qui penche", "The leaning bridge"],
    ask: [
      "De la Faille du Tigre, on voit tous mes ponts. Va voir lequel penche. De près, je n'ose pas.",
      "You can see all my bridges from the Tiger's Rift. See which one leans. I daren't, up close.",
    ],
    wait: [
      "La Faille du Tigre est à l'ouest. Ferme un œil, ça aide à voir droit.",
      "The Tiger's Rift is to the west. Close one eye, it helps you see straight.",
    ],
    thanks: [
      "Aucun ne penche ? C'est donc moi. Je m'en doutais.",
      "None of them leans? Then it's me. I suspected as much.",
    ],
    aside: [
      "Tout penche, par ici. Ou alors c'est ta tête.",
      "Everything leans around here. Or it's your head.",
    ],
    reward: COINS.visit,
    place: "gres-faille",
    toward: "ouest",
  },
  {
    id: "lanterne-oubliee",
    kind: "find",
    zone: "gres",
    giver: "indice-gres",
    name: ["La lanterne oubliée", "The forgotten lantern"],
    ask: [
      "J'ai oublié ma lanterne au Belvédère. Le soir, je compte les marches avec les genoux. Aide-moi !",
      "I left my lantern at the Belvedere. At night I count the steps with my knees. Help!",
    ],
    wait: [
      "Au Belvédère des Mille Piliers, à l'ouest. Elle doit briller toute seule.",
      "At the Thousand Pillars Belvedere, to the west. It must be glowing all alone.",
    ],
    thanks: [
      "Ma lanterne ! Mes genoux te disent merci. Les deux.",
      "My lantern! My knees say thank you. Both of them.",
    ],
    aside: [
      "La lanterne éclaire surtout les moustiques. Ils adorent.",
      "The lantern mostly lights up mosquitoes. They love it.",
    ],
    reward: COINS.find,
    thing: "lantern",
    place: "gres-belvedere",
    toward: "ouest",
  },
  // ---- Désert : Nour des caravanes ----
  {
    id: "gourde-de-sacha",
    kind: "carry",
    zone: "desert",
    giver: "indice-desert",
    name: ["Une gourde pour Sacha", "A flask for Sacha"],
    ask: [
      "Au Relais du Mirage, Sacha vend de tout, sauf de l'eau. Tu lui portes cette gourde ?",
      "Sacha sells everything at the Mirage outpost, except water. Will you deliver this flask?",
    ],
    wait: [
      "Le Relais du Mirage est loin au sud. S'il disparaît, attends un peu, il revient.",
      "The Mirage outpost is far to the south. If it vanishes, wait a bit, it comes back.",
    ],
    thanks: [
      "De l'eau ! De la vraie ! D'habitude, ici, on ne me livre que des mirages.",
      "Water! Real water! All I ever get delivered out here is mirages.",
    ],
    aside: [
      "La gourde a disparu ! Ah non, la revoilà. Le désert, quoi.",
      "The flask is gone! Oh no, here it is. Deserts, eh?",
    ],
    reward: COINS.carry + 10,
    thing: "flask",
    to: "garage-mirage",
    toward: "sud",
  },
  {
    id: "tapis-voyageur",
    kind: "find",
    zone: "desert",
    giver: "indice-desert",
    name: ["Le tapis voyageur", "The travelling carpet"],
    ask: [
      "Mon tapis est parti vers les Ruines. Non, il ne vole pas. Enfin… jusqu'à hier, il ne volait pas.",
      "My carpet took off for the Ruins. No, it doesn't fly. Well… until yesterday it didn't.",
    ],
    wait: [
      "Regarde près des Ruines du désert. Rouge, roulé, l'air innocent.",
      "Look near the desert Ruins. Red, rolled up, looking innocent.",
    ],
    thanks: [
      "Mon tapis ! Je vais l'attacher. Regarde-le : il fait semblant de dormir.",
      "My carpet! I'm tying it down. Look at it: pretending to be asleep.",
    ],
    aside: [
      "Il ne vole pas. Il saute, et il oublie de retomber.",
      "It isn't flying. It jumped, and forgot to come down.",
    ],
    flees: [
      [
        "Il a glissé plus loin. Sur un courant d'air, dit-il.",
        "It slid away. Just a draught, it says.",
      ],
    ],
    reward: COINS.find,
    thing: "carpet",
    place: "ruines",
  },
  {
    id: "petit-dinosaure",
    kind: "spot",
    zone: "desert",
    giver: "indice-desert",
    name: ["Bonne nuit, petit dino", "Good night, little dino"],
    ask: [
      "La nuit, sous les étoiles, un bébé dinosaure cherche sa mère. Va voir s'il va bien. Doucement !",
      "On starry nights a baby dinosaur looks for its mother. See if it's all right. Gently!",
    ],
    wait: [
      "Il sort les nuits étoilées, au nord d'ici. Roule au pas : il a peur des moteurs.",
      "It comes out on starry nights, north of here. Drive slowly: it's afraid of engines.",
    ],
    thanks: [
      "Il t'a suivi un peu ? C'est qu'il t'aime bien. Ou que tu sens la fougère.",
      "It followed you a little? Then it likes you. Or you smell of fern.",
    ],
    aside: [
      "Des petits pas derrière toi ? Ne te retourne pas : il joue.",
      "Tiny steps behind you? Don't look back: he's playing.",
    ],
    reward: COINS.rare,
    species: "bebe-dinosaure",
    toward: "nord",
  },
  // ---- Le Sud : Firmin Ressort ----
  {
    id: "roue-dentee",
    kind: "find",
    zone: "sud",
    giver: "quete-sud",
    name: ["Un robot tourne en rond", "A robot going in circles"],
    ask: [
      "Un robot a perdu sa roue dentée vers la Base Tharsis. Depuis, il tourne en rond. Tu la retrouves ?",
      "A robot lost its cogwheel near Tharsis Base. It's been going in circles since. Can you find it?",
    ],
    wait: [
      "Cherche la roue vers la Base Tharsis. Le robot, lui, repasse toutes les douze secondes.",
      "Look for the cog near Tharsis Base. The robot comes by every twelve seconds.",
    ],
    thanks: [
      "Il avance droit ! Droit dans le mur, mais droit. Quel progrès !",
      "It's going straight! Straight into the wall, but straight. What progress!",
    ],
    aside: [
      "La roue veut te doubler. Elle n'a même pas le permis.",
      "The cogwheel wants to overtake. It has no licence.",
    ],
    reward: COINS.find,
    thing: "gear",
    place: "base-tharsis",
  },
  {
    id: "bonjour-aux-etoiles",
    kind: "visit",
    zone: "sud",
    giver: "quete-sud",
    name: ["Bonjour aux étoiles", "Hello to the stars"],
    ask: [
      "La Grande Oreille écoute les étoiles. Va lui dire bonjour, et reviens me dire si elle répond.",
      "The Great Ear listens to the stars. Say hello for me, and tell me if it answers.",
    ],
    wait: [
      "La Grande Oreille, tu ne peux pas la rater. Elle, elle t'entend déjà.",
      "The Great Ear is hard to miss. It can already hear you.",
    ],
    thanks: [
      "Pas de réponse ? C'est normal. Les étoiles sont loin, et très polies.",
      "No answer? That's normal. The stars are far away, and very polite.",
    ],
    aside: [
      "Bip ! Une réponse ? Non : ta ceinture n'est pas attachée.",
      "Beep! An answer? No: your seat belt isn't fastened.",
    ],
    reward: COINS.visit,
    place: "grande-oreille",
  },
  // ---- Littoral : Mousse Bigorneau ----
  {
    id: "pari-du-crabe",
    kind: "spot",
    zone: "cote",
    giver: "indice-cote",
    name: ["Le pari du crabe", "The crab bet"],
    ask: [
      "Trouve un crabe sur la plage. J'ai parié qu'il marchait de travers.",
      "Find a crab on the beach. I bet it walks sideways.",
    ],
    wait: [
      "Regarde le sable, au bord de l'eau. Il te verra avant toi. Il a de bons yeux.",
      "Look at the sand, by the water. It will see you first. It has good eyes.",
    ],
    thanks: [
      "De travers ? Gagné ! Contre qui ? Contre moi. J'ai aussi perdu.",
      "Sideways? I won! Against whom? Myself. I also lost.",
    ],
    aside: [
      "Un crabe t'a doublé. Par le côté, forcément.",
      "A crab overtook you. Sideways, of course.",
    ],
    reward: COINS.spot,
    species: "crabe",
  },
  {
    id: "bouee-en-fuite",
    kind: "find",
    zone: "cote",
    giver: "indice-cote",
    name: ["La bouée en fuite", "The buoy that got away"],
    ask: [
      "Ma bouée s'est sauvée vers Neon Harbour. Un comble, pour une bouée. Tu me la rapportes ?",
      "My lifebuoy ran away towards Neon Harbour. Who saves whom? Will you bring it back?",
    ],
    wait: [
      "Vers Neon Harbour, au sud. Rouge et blanche, avec un trou au milieu. C'est normal, le trou.",
      "Towards Neon Harbour, to the south. Red and white, with a hole. The hole is normal.",
    ],
    thanks: [
      "Ma bouée ! Elle voulait voir les lumières. On la comprend.",
      "My buoy! It wanted to see the lights. Who can blame it.",
    ],
    aside: [
      "Une bouée qui roule. Et dire qu'elle ne sait pas nager.",
      "A buoy on the road. And to think it can't even swim.",
    ],
    flees: [
      [
        "Elle a roulé plus loin. Elle court bien, pour une bouée.",
        "It rolled away. Quite a runner, for a buoy.",
      ],
    ],
    reward: COINS.find,
    thing: "buoy",
    place: "neon-harbour",
    toward: "sud",
  },
  // ---- Les Jardins suspendus (sky-garden/) : Tante Nimbe ----
  {
    id: "nuage-boudeur",
    kind: "carry",
    zone: "ciel",
    giver: "jardins-nimbe",
    name: ["Le nuage qui boude", "The sulking cloud"],
    ask: [
      "Mon petit nuage boude depuis mardi. Emmène-le chez Plumette, au Seuil : elle sait lui parler.",
      "My little cloud has been sulking since Tuesday. Take him to Featherly, on the Threshold?",
    ],
    wait: [
      "Plumette est sur l'île du Seuil. Il pleut sur ton kart ? Il t'a adopté.",
      "Featherly is on the Threshold isle. Raining on your kart? He likes you.",
    ],
    thanks: [
      "Oh, le beau nuage ! Viens, on part en vacances. Il sourit ! Toi, par contre, tu es trempé.",
      "Oh, what a lovely cloud! Come on, we're off on holiday. He's smiling! You, though, are soaked.",
    ],
    aside: [
      "Il pleut, mais seulement sur toi. Il le fait exprès.",
      "It's raining, but only on you. He's doing it on purpose.",
    ],
    reward: COINS.carry,
    thing: "cloud",
    to: "jardins-plumette",
  },
  // ---- Le Cratère de la météorite : Barnabé Binocle (meteorite/soup.ts) ----
  {
    id: "soupe-en-orbite",
    kind: "catch",
    zone: "cratere",
    giver: "astronome-binocle",
    name: ["La soupe en orbite", "Soup in orbit"],
    ask: [
      "Mon dîner s'est envolé : le pain, la cuillère, la soupe. Attrape-les en sautant. Pour la soupe, deux sauts.",
      "My dinner floated off: bread, spoon, soup. Jump and catch them! The soup takes two jumps.",
    ],
    wait: [
      "Ils tournent autour de la météorite. Saute, puis resaute en l'air. J'ai déjà mis ma serviette.",
      "They're circling the meteorite. Jump, then jump again in the air. My napkin's already on.",
    ],
    thanks: [
      "Ma soupe ! Enfin posée, enfin chaude, enfin... Non. Reviens ! Tiens. Le sol s'en va aussi.",
      "My soup! Served at last, warm at last, at... No. Come back! Oh. There goes the ground, too.",
    ],
    aside: [
      "Tout y est ! Barnabé Binocle se lèche déjà les babines.",
      "That's all of it! Barnabé Binocle is licking his lips.",
    ],
    catches: [
      ["Attrapé ! Encore deux qui flottent.", "Got it! Two more floating."],
      [
        "Et de deux ! Il en reste un là-haut.",
        "That's two! One left up there.",
      ],
    ],
    reward: COINS.find,
  },
  // ---- Le bayou : Gédéon Sourire (bayou/denture.ts) ----
  {
    id: DENTURE_QUEST,
    kind: "catch",
    zone: "bayou",
    giver: "gedeon-sourire",
    name: ["Le dentier de l'alligator", "The alligator's dentures"],
    ask: [
      "Mon dentier f'est fauvé ! Il claque tout feul autour de la lagune. Rattrape-le… et compte tes doigts après.",
      "My denturef ran away! They're clacking round the lagoon on their own. Catch them… then count your fingerf.",
    ],
    wait: [
      "Écoute… clac, clac, clac. F'est lui. Il se moque de moi.",
      "Lifften… clack, clack, clack. That'f them. They're laughing at me.",
    ],
    thanks: [
      "Mes dents ! Regarde ce sourire. Regarde bien. Pourquoi tu recules ? POURQUOI TOUT LE MONDE RECULE ?",
      "My teeth! Look at this smile. Take a good look. Why are you backing away? WHY IS EVERYBODY BACKING AWAY?",
    ],
    aside: [
      "Il a mordu un roseau. Il a encore de l'appétit.",
      "They bit a reed. Still got an appetite, then.",
    ],
    catches: [
      [
        "Touché ! Il t'a claqué au nez et il repart !",
        "Got them! They snapped at your nose and off they go!",
      ],
      [
        "Encore une fois ! Il commence à grincer des dents.",
        "Once more! They're starting to grind their teeth.",
      ],
    ],
    reward: COINS.find,
  },
  // ---- Les montgolfières : Célestine Nacelle (balloons/sulker.ts) ----
  {
    id: SULKER_QUEST,
    kind: "catch",
    zone: "ballons",
    giver: "celestine-nacelle",
    name: ["Le ballon qui boude", "The sulking balloon"],
    ask: [
      "Boudu refuse de se gonfler. Il lui faut de l'air très chaud : du piment, du thé brûlant… et un discours du maire.",
      "Boudu won't inflate. He needs very hot air: chilli, scalding tea… and one of the mayor's speeches.",
    ],
    wait: [
      "Il a soupiré ! C'est bon signe. Ou alors c'est une fuite.",
      "He sighed! That's a good sign. Or else it's a leak.",
    ],
    thanks: [
      "Il gonfle ! Le piment, le thé, et… « Mes chers concitoyens »… Il s'envole ! Monsieur le maire ? LÂCHEZ LA CORDE !",
      "He's filling up! The chilli, the tea, and… “Dear fellow citizens”… He's off! Mayor? LET GO OF THE ROPE!",
    ],
    aside: [
      "Le maire en est à son deuxièmement. Il fait déjà plus chaud.",
      "The mayor has reached his secondly. It's getting warmer already.",
    ],
    catches: [
      [
        "La marmite de piments ! Ça pique déjà les yeux. Au thé !",
        "The chilli pot! My eyes are watering already. Tea next!",
      ],
      [
        "La théière siffle. Il ne manque que le maire et son discours.",
        "The teapot is whistling. All we need now is the mayor and his speech.",
      ],
    ],
    reward: COINS.find,
  },
  // ---- L'aéroport : Odette Plumard (airport/suitcase.ts) ----
  {
    id: "valise-fugueuse",
    kind: "catch",
    zone: "aeroport",
    giver: "odette-plumard",
    name: ["La valise fugueuse", "The runaway suitcase"],
    ask: [
      "Ma valise rose est partie sans moi ! Elle file entre les avions. Coince-la, et ne la secoue pas trop.",
      "My pink suitcase left without me! It's dashing between the planes. Corner it, and don't shake it much.",
    ],
    wait: [
      "Elle court vite, mais elle s'essouffle. Oui, ma valise s'essouffle. Pourquoi cette tête ?",
      "It's fast, but it runs out of breath. Yes, my suitcase does. Why the funny look?",
    ],
    thanks: [
      "Mes poules ! Je me disais bien qu'elle pédalait trop vite, pour une valise. Allez, tout le monde rentre !",
      "My hens! I did think it was pedalling a bit fast for a suitcase. Come on, everybody back in!",
    ],
    aside: [
      "La valise a gloussé. Une valise, ça glousse ?",
      "The suitcase just clucked. Do suitcases cluck?",
    ],
    catches: [
      [
        "Touchée ! Elle repart. Tiens, une plume…",
        "Got it! Off it goes. Oh, a feather…",
      ],
      [
        "Encore ! Elle fatigue. Ça sent la basse-cour.",
        "Again! It's tiring. Smells like a farmyard.",
      ],
    ],
    reward: COINS.find,
  },
];

/** Celles du sol : la peinture ne demande pas de monter au ciel */
const APART: ReadonlySet<Quest["zone"]> = new Set([
  "ciel",
  "cratere",
  "aeroport",
  "ballons",
  "bayou",
]);
export const GROUND_QUESTS = QUESTS.filter(({ zone }) => !APART.has(zone));

/** Dans quelle zone du menu Progression montrer celles d'un lieu à part */
export const QUEST_REGIONS: Readonly<Record<string, CarnetRegionId>> = {
  cratere: "volcan",
  aeroport: "ville",
  ballons: "desert",
  bayou: "sud",
};

/** Toutes les quêtes du sol faites : une peinture (menu/style-rewards.service.ts) */
export const ALL_QUESTS_PAINT = "quetes-ile";

/** Le cratère fini : sa quête, et une médaille à chacun de ses défis */
export const SUITCASE_QUEST = "valise-fugueuse";
export const CRATER_QUEST = "soupe-en-orbite";
export const CRATER_PAINT = "meteorite";

/** Les habitants qui en proposent, chacun les siennes dans l'ordre */
export const QUEST_GIVERS: readonly string[] = [
  ...new Set(QUESTS.map((quest) => quest.giver)),
];

export const questById = (id: unknown): Quest | null =>
  QUESTS.find((quest) => quest.id === id) ?? null;
