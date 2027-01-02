import type { FolkSpecies } from "../village/folk-models";

/**
 * L'HABITANT de chaque défi du socle et des itinéraires (2026-12-29) : debout près du
 * départ, un problème drôle dit à l'approche (hub-talk.ts), puis le MOT DE LA FIN, selon
 * qu'on a gagné ou raté (challenge-result). Les défis à thème ont déjà leur donneur
 * (theme-table.ts) : ici, leurs mots de la fin seulement (ENDINGS).
 *
 * Son peuple : celui de sa zone (village/folk-models.ts). Sa place : cherchée par
 * tools/challenges/plan-hosts.ts (challenge-hosts.data.ts), contrôlée par
 * challenge-hosts.spec.ts.
 */
export interface Ending {
  /** Gagné (une médaille ; un duel : le champion battu), raté : français, anglais */
  win: readonly [string, string];
  lose: readonly [string, string];
}

export interface ChallengeHost extends Ending {
  name: string;
  nameEn: string;
  species: FolkSpecies;
  /** Tunique, tunique sombre, chapeau (ou écharpe, bandeau) */
  colors: readonly [string, string, string];
  /** Son problème : français, anglais */
  line: readonly [string, string];
}

export const CHALLENGE_HOSTS: Readonly<Record<string, ChallengeHost>> = {
  // ---- Retro City : des humains, des robots de service ----
  "trial-ville": {
    name: "Bip-Douze",
    nameEn: "Beep-Twelve",
    species: "robot",
    colors: ["#3a8ee8", "#2a68b0", "#ffd23a"],
    line: [
      "J'ai laissé la lumière allumée à la Visite Urbaine. Fonce l'éteindre : moi, je suis branché au mur.",
      "I left the light on at the Visite Urbaine. Go and switch it off: I'm plugged into this wall.",
    ],
    win: [
      "Lumière éteinte. Économie : trois centimes. Émotion : maximale.",
      "Light off. Savings: three pence. Emotion: maximum.",
    ],
    lose: [
      "La facture vient d'arriver. Elle est plus rapide que toi.",
      "The bill just came. It drives faster than you.",
    ],
  },
  "drift-ville": {
    name: "Sonia Gomme",
    nameEn: "Sonia Rubber",
    species: "human",
    colors: ["#e07a2a", "#a8571a", "#2a2a3a"],
    line: [
      "Je vends des pneus, et tout le monde roule droit. Glisse un peu, use-les, pense à ma famille !",
      "I sell tyres, and everyone drives straight. Slide a little, wear them out, think of my family!",
    ],
    win: [
      "Quelle belle odeur de brûlé ! Je t'en remets quatre ?",
      "What a lovely burnt smell! Shall I fit four more?",
    ],
    lose: [
      "Ces pneus sont encore neufs. Tu veux ma ruine ?",
      "These tyres are still like new. Do you want me ruined?",
    ],
  },
  "jump-ville": {
    name: "Ascenseur Sept",
    nameEn: "Lift Seven",
    species: "robot",
    colors: ["#5a6472", "#3e4652", "#ff6a5a"],
    line: [
      "Je suis un robot ascenseur. En panne. Montre-moi ce que ça fait, de monter.",
      "I am a lift robot. Out of order. Show me what going up feels like.",
    ],
    win: [
      "Troisième étage : rêves, nuages, atterrissages. Merci.",
      "Third floor: dreams, clouds, landings. Thank you.",
    ],
    lose: [
      "Rez-de-chaussée. Je connais bien. On n'y voit rien.",
      "Ground floor. I know it well. No view at all.",
    ],
  },
  // ---- La campagne : des cochons, des poules ----
  "trial-campagne": {
    name: "Norbert Groin",
    nameEn: "Norbert Snout",
    species: "pig",
    colors: ["#4f7fb8", "#38608e", "#e8d27a"],
    line: [
      "J'ai parié ma sieste que personne n'atteint les tours de guet avant moi. Je pars demain.",
      "I bet my nap that nobody reaches the watchtowers before me. I'm leaving tomorrow.",
    ],
    win: [
      "J'ai perdu ma sieste… Je vais devoir dormir la nuit, comme tout le monde.",
      "I lost my nap… I'll have to sleep at night, like everybody else.",
    ],
    lose: [
      "Pari gagné ! Je retourne me fatiguer à ne rien faire.",
      "I win the bet! Back to the hard work of doing nothing.",
    ],
  },
  "drift-campagne": {
    name: "Bernadette Plume",
    nameEn: "Bernadette Feather",
    species: "hen",
    colors: ["#c0504a", "#8e3833", "#f0d060"],
    line: [
      "Pas un souffle de vent, et mes moulins s'endorment. Tourne autour d'eux, ça va peut-être les réveiller.",
      "Not a breath of wind, and my windmills are dozing off. Go round them, it might wake them up.",
    ],
    win: [
      "Ils tournent ! Et moi aussi. Tout tourne. Je vais m'asseoir.",
      "They're spinning! So am I. Everything is. I'd better sit down.",
    ],
    lose: [
      "Un moulin a ronflé. Ne le prends pas mal.",
      "One of the mills snored. Don't take it personally.",
    ],
  },
  "jump-campagne": {
    name: "Poulette Ouragan",
    nameEn: "Hurricane Henny",
    species: "hen",
    colors: ["#6a8ad0", "#4a66a0", "#e8483a"],
    line: [
      "Je suis une poule. On me dit que je ne sais pas voler. Vas-y, je prends des notes.",
      "I'm a hen. They tell me I can't fly. You go first, I'll take notes.",
    ],
    win: [
      "C'est noté : il faut un kart. Les canards nous cachent tout.",
      "Noted: you need a kart. Ducks never tell us anything.",
    ],
    lose: [
      "Ah, mais ça, je sais le faire ! Bienvenue au club.",
      "Oh, but that I can do! Welcome to the club.",
    ],
  },
  "route-guinguette": {
    name: "Gontran Jambon-Beurre",
    nameEn: "Ham-and-Butter Gus",
    species: "pig",
    colors: ["#7fae4a", "#5a8232", "#d05a3a"],
    line: [
      "Ma chérie m'attend à la guinguette depuis ce matin. Va lui dire que j'arrive. Je mets mes chaussures.",
      "My sweetheart has been waiting at the lake café since this morning. Tell her I'm coming. Shoes first.",
    ],
    win: [
      "Déjà ? Elle n'a même pas eu le temps de se fâcher !",
      "Already? She didn't even have time to get cross!",
    ],
    lose: [
      "Elle a dansé avec le boulanger. Et le boulanger danse bien.",
      "She danced with the baker. And the baker dances well.",
    ],
  },
  // ---- Les collines sakura : des renards en kimono ----
  "trial-sakura": {
    name: "Kitsu le discret",
    nameEn: "Kitsu the discreet",
    species: "fox",
    colors: ["#3a3a5c", "#28283f", "#e86a9a"],
    line: [
      "Chut. Le village ninja est secret. Fais le grand tour des collines, pour semer les curieux !",
      "Shh. The ninja village is secret. Go the long way round the hills, to lose the nosy ones!",
    ],
    win: [
      "Personne n'a rien vu. Sauf moi. Et les voisins. Bravo quand même.",
      "Nobody saw a thing. Except me. And the neighbours. Well done anyway.",
    ],
    lose: [
      "Le village entier t'a fait coucou. Pour un ninja, c'est embêtant.",
      "The whole village waved at you. For a ninja, that's awkward.",
    ],
  },
  "drift-sakura": {
    name: "Dame Momiji",
    nameEn: "Lady Momiji",
    species: "fox",
    colors: ["#d0486a", "#98304c", "#f4d8e4"],
    line: [
      "Je peins au pinceau, mais j'ai le hoquet. Trace-moi ces belles courbes, je signerai en bas.",
      "I paint with a brush, but I've got hiccups. Draw me these fine curves, I'll sign at the bottom.",
    ],
    win: [
      "Un chef-d'œuvre. Hic. Je dirai que c'est de moi.",
      "A masterpiece. Hic. I shall say it's mine.",
    ],
    lose: [
      "C'est… moderne. Hic. On va le mettre dans le couloir.",
      "It's… modern. Hic. We'll hang it in the corridor.",
    ],
  },
  "jump-sakura": {
    name: "Kenta Cerf-Volant",
    nameEn: "Kenta the kite-flyer",
    species: "fox",
    colors: ["#4a9ab8", "#33708a", "#ffd23a"],
    line: [
      "Mon cerf-volant s'est coincé là-haut. Saute, attrape-le ! Où ça ? Là-haut, je te dis.",
      "My kite is stuck up there. Jump and grab it! Where? Up there, I said.",
    ],
    win: [
      "Magnifique ! Bon, il était dans mon dos. Mais quel saut !",
      "Splendid! Well, it was on my back. But what a jump!",
    ],
    lose: [
      "Il est toujours coincé. Toi aussi, un peu.",
      "It's still stuck. So are you, a bit.",
    ],
  },
  "route-sources": {
    name: "Inari Serviette",
    nameEn: "Towel Inari",
    species: "fox",
    colors: ["#e8e0d0", "#b8a88a", "#e0702a"],
    line: [
      "Les macaques ont gardé ma serviette, et moi, je sors du bain. Dépêche-toi, il y a du vent.",
      "The macaques kept my towel, and I've just left the bath. Do hurry, it's windy.",
    ],
    win: [
      "Ma serviette ! Elle est encore tiède. Je ne poserai aucune question.",
      "My towel! It's still warm. I won't ask any questions.",
    ],
    lose: [
      "J'ai séché tout seul. J'ai triplé de volume. On m'a pris pour un buisson.",
      "I dried on my own. I'm three times fluffier. Someone took me for a bush.",
    ],
  },
  // ---- La bambouseraie : des singes farceurs ----
  "trial-bambou": {
    name: "Wen Pirouette",
    nameEn: "Tumbling Wen",
    species: "monkey",
    colors: ["#d0482a", "#96301a", "#ffd23a"],
    line: [
      "J'ai dit au Roi singe que tu le trouves petit. Va vite t'excuser à l'oratoire !",
      "I told the Monkey King you find him short. Quick, go and apologise at the shrine!",
    ],
    win: [
      "Il a adoré tes excuses. Je lui ai dit aussi pour ses oreilles. Tu repars ?",
      "He loved your apology. I also told him about his ears. Off you go again?",
    ],
    lose: [
      "Trop tard, il s'est mesuré. Maintenant, il boude.",
      "Too late, he measured himself. Now he's sulking.",
    ],
  },
  "drift-bambou": {
    name: "Tao Banane",
    nameEn: "Banana Tao",
    species: "monkey",
    colors: ["#e8c030", "#b08f1e", "#4a8a3a"],
    line: [
      "J'ai mangé quarante bananes et je ne sais plus où j'ai mis les peaux. Enfin si. Glisse bien !",
      "I ate forty bananas and I've forgotten where I left the skins. Well, no. Happy sliding!",
    ],
    win: [
      "Même sans mes peaux, ça glissait tout seul. Quel gâchis de bananes !",
      "You'd have slid without my skins. What a waste of bananas!",
    ],
    lose: [
      "Il en restait une. Tu l'as trouvée. Avec style.",
      "There was one left. You found it. In style.",
    ],
  },
  "jump-bambou": {
    name: "Petit Lin Ressort",
    nameEn: "Springy Little Lin",
    species: "monkey",
    colors: ["#3a9a8a", "#286e62", "#e86a3a"],
    line: [
      "Moi, je saute de bambou en bambou. Toi, tu as des roues. Ça me rend triste. Essaie quand même.",
      "I leap from bamboo to bamboo. You've got wheels. It makes me sad. Have a go anyway.",
    ],
    win: [
      "Pas mal, pour quelqu'un sans queue !",
      "Not bad, for someone without a tail!",
    ],
    lose: [
      "C'est la queue qui manque. Je t'en prête une ?",
      "It's the tail you're missing. Want to borrow one?",
    ],
  },
  // ---- Les forêts du nord : des ours, des hérissons ----
  "trial-nord": {
    name: "Bûcheron Barnabuche",
    nameEn: "Barnaby Log",
    species: "bear",
    colors: ["#b8382e", "#80241c", "#3a5a3a"],
    line: [
      "La chouette du château me réveille chaque matin. J'hiberne, moi ! Va lui dire de hululer moins fort.",
      "The castle owl wakes me every morning. I'm hibernating! Go and tell her to hoot quietly.",
    ],
    win: [
      "Écoute… Plus rien. Bonne nuit. On se revoit au printemps.",
      "Listen… Silence. Good night. See you in spring.",
    ],
    lose: [
      "Elle hulule encore. En canon, avec sa sœur.",
      "She's still hooting. In harmony, with her sister.",
    ],
  },
  "drift-nord": {
    name: "Pic-Pic Châtaigne",
    nameEn: "Prickle Chestnut",
    species: "hedgehog",
    colors: ["#6a9a4a", "#4a7032", "#d8703a"],
    line: [
      "Je voulais t'embrasser pour te porter chance, mais on a déjà eu des crevaisons. Glisse bien !",
      "I wanted to hug you for luck, but we've had punctures before. Slide well!",
    ],
    win: [
      "Je suis tout hérissé d'émotion ! Enfin, plus que d'habitude.",
      "I'm bristling with joy! More than usual, I mean.",
    ],
    lose: [
      "Allez, viens là que je te console. Non ? Tu as raison.",
      "Come here, let me give you a hug. No? Fair enough.",
    ],
  },
  "jump-nord": {
    name: "Ourson Trampoline",
    nameEn: "Trampoline Cub",
    species: "bear",
    colors: ["#5a7ab8", "#405a8a", "#f0c040"],
    line: [
      "J'ai sauté sur un champignon géant. Il m'a rendu mes affaires, mais pas mon goûter. Il est là-haut.",
      "I jumped on a giant mushroom. It gave my things back, but not my snack. It's up there.",
    ],
    win: [
      "Mon goûter ! Il a goûté le premier, mais ce n'est pas grave.",
      "My snack! It took the first bite, but never mind.",
    ],
    lose: [
      "Le champignon digère. On va lui laisser un moment.",
      "The mushroom is digesting. Let's give it a minute.",
    ],
  },
  // ---- La toundra : des morses, des pingouins ----
  "trial-toundra": {
    name: "Gustave Moustache",
    nameEn: "Gustav Whiskers",
    species: "walrus",
    colors: ["#3a6a9a", "#284c70", "#e8e0d0"],
    line: [
      "Les aurores commencent dans une minute, et j'ai oublié mes lunettes ici. Vas-y, tu me raconteras.",
      "The northern lights start in a minute, and I left my glasses here. You go, and tell me about it.",
    ],
    win: [
      "Vertes, tu dis ? Je les avais imaginées en gras.",
      "Green, you say? I'd pictured them in bold.",
    ],
    lose: [
      "Fini ? Tant pis. J'ai regardé le frigo ouvert, c'est presque pareil.",
      "All over? Oh well. I watched the open fridge, it's much the same.",
    ],
  },
  "drift-toundra": {
    name: "Pingu-Lène",
    nameEn: "Marlene Flipper",
    species: "penguin",
    colors: ["#c04a7a", "#8e3258", "#7ad0e8"],
    line: [
      "Ici, on glisse sur le ventre. C'est plus digne. Montre-moi ta méthode avec des roues.",
      "We slide on our bellies here. More dignified. Show me how it's done with wheels.",
    ],
    win: [
      "Élégant ! Pense quand même au ventre : zéro essence.",
      "Elegant! Do consider the belly, though: no petrol.",
    ],
    lose: [
      "Tu vois. Le ventre. Toujours le ventre.",
      "You see. The belly. Always the belly.",
    ],
  },
  "jump-toundra": {
    name: "Commandant Banquise",
    nameEn: "Commander Icefloe",
    species: "penguin",
    colors: ["#2f5fa0", "#21446f", "#e8402a"],
    line: [
      "Je dirige l'aviation des pingouins. Nous avons les casquettes. Il nous manque juste le vol.",
      "I command the penguin air force. We have the caps. We're only missing the flying.",
    ],
    win: [
      "Un vol ! Un vrai ! Je te nomme général. J'avais une casquette en trop.",
      "A flight! A real one! I'm making you a general. I had a spare cap.",
    ],
    lose: [
      "Atterrissage réussi. C'est la partie que nous maîtrisons aussi.",
      "Perfect landing. That's the part we've mastered too.",
    ],
  },
  // ---- Les montagnes : des bouquetins guides ----
  "trial-montagne": {
    name: "Aldo Sabot",
    nameEn: "Aldo Hoof",
    species: "ibex",
    colors: ["#c84a3a", "#943226", "#f0e0b0"],
    line: [
      "Je grimpe sur des murs, mais les cabines me donnent le vertige. Va dire au téléphérique de partir sans moi.",
      "I climb sheer walls, but cable cars make me dizzy. Tell them to leave without me.",
    ],
    win: [
      "Il est parti ! Avec mon chapeau. Et mon casse-croûte. Bon.",
      "It's gone! With my hat. And my lunch. Right.",
    ],
    lose: [
      "Ils m'ont attendu une heure. J'ai dû saluer tout le monde.",
      "They waited an hour for me. I had to wave at everybody.",
    ],
  },
  "drift-montagne": {
    name: "Edelweiss Lacet",
    nameEn: "Hairpin Edelweiss",
    species: "ibex",
    colors: ["#5a8a5a", "#3e643e", "#f4f0f8"],
    line: [
      "Mon grand-père a tracé ces virages. Il cherchait ses clés. Prends-les bien, ils ont une histoire.",
      "My grandfather laid out these bends. He was looking for his keys. Take them well, they have a history.",
    ],
    win: [
      "Il serait fier ! Il aurait surtout demandé si tu as vu ses clés.",
      "He'd be proud! He'd mostly ask whether you saw his keys.",
    ],
    lose: [
      "Lui aussi, il finissait souvent dans l'herbe. C'est là qu'il cherchait.",
      "He often ended up in the grass as well. That's where he looked.",
    ],
  },
  "jump-montagne": {
    name: "Roc Cabriole",
    nameEn: "Rocky Caper",
    species: "ibex",
    colors: ["#4a4f5c", "#353945", "#f0a030"],
    line: [
      "La mine est pleine de trous. Un bon mineur saute par-dessus. Un très bon mineur reste au lit.",
      "The mine is full of holes. A good miner jumps over them. A very good miner stays in bed.",
    ],
    win: [
      "Ça, c'est du saut ! Je t'embauche. Le salaire est en cailloux.",
      "Now that's a jump! You're hired. We pay in pebbles.",
    ],
    lose: [
      "Tu as trouvé un trou. Félicitations, il portera ton nom.",
      "You found a hole. Congratulations, we'll name it after you.",
    ],
  },
  "route-refuge": {
    name: "Blanchette Bêle-Haut",
    nameEn: "Loud Blanchette",
    species: "ibex",
    colors: ["#e8e0d0", "#b0a48c", "#4a7ab8"],
    line: [
      "J'ai mis une fondue au feu, au refuge. Hier. Il faudrait la remuer. Vite.",
      "I put a fondue on the stove, up at the refuge. Yesterday. It could do with a stir. Quickly.",
    ],
    win: [
      "Sauvée ! La cuillère tient debout toute seule, c'est bon signe.",
      "Saved! The spoon stands up on its own, that's a good sign.",
    ],
    lose: [
      "Ce n'est plus une fondue, c'est un mur. On va s'en servir.",
      "It's no longer a fondue, it's a wall. We'll make use of it.",
    ],
  },
  // ---- Le volcan : des salamandres casquées ----
  "trial-volcan": {
    name: "Chef Tison",
    nameEn: "Foreman Cinder",
    species: "salamander",
    colors: ["#d8a020", "#a07414", "#e8e8f0"],
    line: [
      "Le règlement interdit de courir sur le chantier. Il ne dit rien du kart. Livre ce règlement aux forges !",
      "Site rules say no running. They don't mention karts. Take these rules to the forges!",
    ],
    win: [
      "Livré à temps ! Ils l'ont lu, puis fondu. C'est la procédure.",
      "Delivered on time! They read it, then melted it. That's procedure.",
    ],
    lose: [
      "Règlement arrivé en retard : le retard est maintenant autorisé.",
      "The rules came late, so being late is now allowed.",
    ],
  },
  "drift-volcan": {
    name: "Flamme Dérapette",
    nameEn: "Skiddy Ember",
    species: "salamander",
    colors: ["#b83a2a", "#80241a", "#ffd23a"],
    line: [
      "Ma saucisse ne cuit pas. Oui, sur un volcan. Fais chauffer tes pneus par ici, s'il te plaît.",
      "My sausage won't cook. Yes, on a volcano. Come and warm your tyres over here, please.",
    ],
    win: [
      "À point ! Un petit goût de gomme. J'aime bien.",
      "Done to perfection! A hint of rubber. I rather like it.",
    ],
    lose: [
      "Encore froide au milieu. Comme ta conduite.",
      "Still cold in the middle. Like your driving.",
    ],
  },
  "jump-volcan": {
    name: "Pépin Geyser",
    nameEn: "Geyser Pip",
    species: "salamander",
    colors: ["#4a7a5a", "#33563e", "#f08a24"],
    line: [
      "La lave, c'est le sol ! Non, attends. Le sol, c'est de la lave ! Saute, on ne sait jamais.",
      "The lava is the floor! No, wait. The floor is lava! Jump, just in case.",
    ],
    win: [
      "Pas une goutte de lave sur toi ! Il n'y en avait pas ici, mais bravo.",
      "Not a drop of lava on you! There wasn't any here, but well done.",
    ],
    lose: [
      "Tu as touché le sol. À ce jeu-là, tu es en train de fondre.",
      "You touched the floor. By the rules, you are now melting.",
    ],
  },
  // ---- La côte de basalte : des crabes, des loutres ----
  "trial-basalte": {
    name: "Pince-Moi Fanch",
    nameEn: "Pinch-Me Fanch",
    species: "crab",
    colors: ["#e8c030", "#b08f1e", "#2a3a5a"],
    line: [
      "Pour aller aux Marches du Géant, il me faut trois jours : je marche de côté. Toi, tu vas tout droit ?",
      "It takes me three days to reach the Giant's Steps: I walk sideways. You go straight ahead?",
    ],
    win: [
      "Tout droit ! Quelle idée ! Il faudra que j'essaie, une fois.",
      "Straight ahead! What an idea! I should try it, one day.",
    ],
    lose: [
      "Tu vois, tout droit, ce n'est pas si rapide.",
      "You see, straight ahead isn't that fast.",
    ],
  },
  "drift-basalte": {
    name: "Crabouille",
    nameEn: "Scuttle",
    species: "crab",
    colors: ["#3a7a9a", "#28566e", "#f0a030"],
    line: [
      "Avancer de travers ? C'est ma vie entière. Enfin quelqu'un qui me comprend !",
      "Going sideways? That's my whole life. At last, someone who understands me!",
    ],
    win: [
      "De travers et avec grâce. Viens dîner, ma mère va t'adorer.",
      "Sideways, and gracefully. Come to dinner, my mother will love you.",
    ],
    lose: [
      "Tu as roulé devant toi. Je ne t'en veux pas, mais ça m'a fait mal.",
      "You drove forwards. I'm not angry, but it hurt.",
    ],
  },
  "jump-basalte": {
    name: "Loutrine Plouf",
    nameEn: "Splash Otterly",
    species: "otter",
    colors: ["#d05a4a", "#983e32", "#e8c030"],
    line: [
      "Je note les plongeons depuis dix ans. Il n'y a pas d'eau ici, mais je suis souple.",
      "I've been scoring dives for ten years. There's no water here, but I'm flexible.",
    ],
    win: [
      "Neuf sur dix ! Un point en moins : il n'y a pas eu plouf.",
      "Nine out of ten! One point off: there was no splash.",
    ],
    lose: [
      "Un plat. À sec. J'ai eu mal pour toi.",
      "A belly flop. On dry land. I felt that.",
    ],
  },
  // ---- Les piliers de grès : des grues, des singes dorés ----
  "trial-gres": {
    name: "Ling Une-Patte",
    nameEn: "One-Leg Ling",
    species: "crane",
    colors: ["#3a7a7a", "#285656", "#e03a3a"],
    line: [
      "Je tiens sur une patte depuis mardi. J'attends un message de la Faille du Tigre. Dépêche-toi, ça tire.",
      "I've stood on one leg since Tuesday, waiting for news from the Tiger's Rift. Hurry, it's cramping.",
    ],
    win: [
      "Le message dit : « Change de patte. » Ah ! Merci.",
      "The message says: “Switch legs.” Ah! Thank you.",
    ],
    lose: [
      "Je suis tombée. Avec dignité, mais tombée.",
      "I fell over. With dignity, but I fell.",
    ],
  },
  "drift-gres": {
    name: "Dame Bai-He",
    nameEn: "Lady Bai-He",
    species: "crane",
    colors: ["#b8485a", "#84303e", "#ffe08a"],
    line: [
      "La cascade danse, le vent danse, et moi, j'ai oublié les pas. Fais-les devant moi, lentement. Non, vite.",
      "The waterfall dances, the wind dances, and I've forgotten the steps. Show me, slowly. No, quickly.",
    ],
    win: [
      "Voilà ! Un, deux, dérapage. Ça me revient.",
      "There! One, two, drift. It's coming back to me.",
    ],
    lose: [
      "Cette danse-là, je la connais. C'est la chute de la grand-mère.",
      "I know that dance. It's the one where grandma falls over.",
    ],
  },
  "jump-gres": {
    name: "Pépite",
    nameEn: "Nugget",
    species: "goldmonkey",
    colors: ["#3a8a5a", "#28623e", "#ffcf3a"],
    line: [
      "Je suis tout doré, alors on me prend pour une statue. Saute, qu'on regarde quelqu'un d'autre !",
      "I'm golden all over, so people take me for a statue. Jump, so they look at someone else!",
    ],
    win: [
      "Tout le monde te regarde ! Je peux enfin me gratter.",
      "Everyone's looking at you! I can finally scratch.",
    ],
    lose: [
      "Raté. Un touriste vient de me prendre en photo.",
      "Missed. A tourist just took my picture.",
    ],
  },
  "route-centre-spatial": {
    name: "Docteur Aile-Haute",
    nameEn: "Doctor Highwing",
    species: "crane",
    colors: ["#5a6ab0", "#404c84", "#e8e8f0"],
    line: [
      "La fusée part dans quelques minutes, et j'ai encore la clé dans ma poche. On ne le dira à personne.",
      "The rocket leaves in a few minutes, and the key is still in my pocket. Let's not tell anyone.",
    ],
    win: [
      "Décollage ! Ils ont dit que la clé était un peu collante. C'est le miel.",
      "Lift-off! They said the key was a bit sticky. That's the honey.",
    ],
    lose: [
      "Ils ont essayé avec une épingle à cheveux. La fusée boude.",
      "They tried with a hairpin. The rocket is sulking.",
    ],
  },
  // ---- Le désert : des fennecs, des chameaux ----
  "trial-desert": {
    name: "Oreillette",
    nameEn: "Earlet",
    species: "fennec",
    colors: ["#3a7ab0", "#28587e", "#e86a3a"],
    line: [
      "J'entends une goutte tomber à l'oasis. D'ici ! Va fermer le robinet, je ne dors plus.",
      "I can hear a tap dripping at the oasis. From here! Go and turn it off, I can't sleep.",
    ],
    win: [
      "Le silence… Ah non. Maintenant, j'entends un scarabée qui mâche.",
      "Silence… Oh no. Now I can hear a beetle chewing.",
    ],
    lose: [
      "Ploc. Ploc. Tu l'entends aussi, maintenant ? De rien.",
      "Drip. Drip. You can hear it too now, can't you? You're welcome.",
    ],
  },
  "drift-desert": {
    name: "Bossu Tranquille",
    nameEn: "Easy Humphrey",
    species: "camel",
    colors: ["#b84a3a", "#863226", "#f0d080"],
    line: [
      "Je n'ai pas bu depuis trois semaines et je vais très bien. Tourne dans le sable, ça me fait de l'air.",
      "I haven't had a drink in three weeks and I feel fine. Go and spin in the sand, I could use the breeze.",
    ],
    win: [
      "Quelle brise ! J'en ai plein les dents, mais quelle brise.",
      "What a breeze! My teeth are full of sand, but what a breeze.",
    ],
    lose: [
      "Pas un souffle. Je retourne à ma grande activité : attendre.",
      "Not a whiff. Back to my main hobby: waiting.",
    ],
  },
  "jump-desert": {
    name: "Zerda Mirage",
    nameEn: "Mirage Zerda",
    species: "fennec",
    colors: ["#8a5ac0", "#623e8c", "#7af0ff"],
    line: [
      "Je vois une piscine, juste après le tremplin. Un beau plongeoir, non ? Toi d'abord.",
      "I can see a swimming pool, right after the ramp. Nice diving board, isn't it? You first.",
    ],
    win: [
      "Elle était bonne ? Bizarre, pas une goutte sur toi.",
      "How was the water? Odd, you look completely dry.",
    ],
    lose: [
      "Ah, la piscine a bougé. Elles font souvent ça.",
      "Ah, the pool moved. They often do that.",
    ],
  },
  "route-marais": {
    name: "Chamelle Gourde",
    nameEn: "Flask the camel",
    species: "camel",
    colors: ["#4a8a8a", "#326262", "#e8a030"],
    line: [
      "On m'a parlé d'un endroit où l'eau est par terre, gratuite, partout. Va vérifier, moi je n'y crois pas.",
      "I've heard of a place where water just lies on the ground, free, everywhere. Go and check. I doubt it.",
    ],
    win: [
      "De l'eau verte, tu dis ? Avec des bulles ? Comme au restaurant !",
      "Green water, you say? With bubbles? Like in a restaurant!",
    ],
    lose: [
      "Tu as mis si longtemps que j'ai fini ma bosse.",
      "You took so long that I've used up my hump.",
    ],
  },
  // ---- Le sud et le marais : des grenouilles, des crocodiles ----
  "trial-sud": {
    name: "Croque-Monsieur",
    nameEn: "Mister Snap",
    species: "crocodile",
    colors: ["#2a2a3a", "#1c1c28", "#d03a4a"],
    line: [
      "On m'invite au gala, puis tout le monde s'en va quand je souris. Annonce-moi, tu veux bien ?",
      "I'm invited to the gala, then everybody leaves when I smile. Would you announce me first?",
    ],
    win: [
      "Ils m'ont gardé une place ! Au bout de la table. De l'autre table.",
      "They saved me a seat! At the end of the table. The other table.",
    ],
    lose: [
      "Le buffet est fini ? Dommage. J'aime surtout les serveurs.",
      "The buffet is over? Pity. I mostly like the waiters.",
    ],
  },
  "drift-sud": {
    name: "Reinette Patin",
    nameEn: "Slippy Reinette",
    species: "frog",
    colors: ["#e07a9a", "#a8526e", "#ffd23a"],
    line: [
      "J'ai ciré la base martienne. Toute la base. On m'avait dit « un coup de chiffon ». Bonne glissade !",
      "I waxed the Mars base. All of it. They'd said “a quick wipe”. Enjoy the slide!",
    ],
    win: [
      "Tu as tout poli dans les virages ! Je te paie en moucherons.",
      "You polished every bend! I'll pay you in midges.",
    ],
    lose: [
      "Des traces partout ! Je n'ai plus qu'à recommencer.",
      "Skid marks everywhere! I'll have to start all over.",
    ],
  },
  "jump-sud": {
    name: "Rainette Zéro-G",
    nameEn: "Zero-G Croaker",
    species: "frog",
    colors: ["#e8e8f0", "#b0b4c4", "#e8622a"],
    line: [
      "Je veux être astronaute. Je sais déjà sauter et gober. Montre-moi la suite.",
      "I want to be an astronaut. I can already jump and catch flies. Show me what comes next.",
    ],
    win: [
      "Un petit saut pour le kart, un grand bond pour la grenouille !",
      "One small jump for a kart, one giant leap for a frog!",
    ],
    lose: [
      "Mission annulée. On garde quand même les moucherons lyophilisés.",
      "Mission aborted. We'll keep the freeze-dried midges, though.",
    ],
  },
  "route-toit-neon": {
    name: "Alligator Néon",
    nameEn: "Neon Gator",
    species: "crocodile",
    colors: ["#7a3ac0", "#56288a", "#ff4fd8"],
    line: [
      "Je danse au Toit Néon ce soir, et mes chaussures y sont déjà. Prouve qu'on peut arriver à l'heure !",
      "I'm dancing at Toit Néon tonight, and my shoes are already there. Prove one can get there on time!",
    ],
    win: [
      "À l'heure ! Moi, il me faut deux jours : j'ai les pattes courtes.",
      "On time! It takes me two days: my legs are short.",
    ],
    lose: [
      "La piste ferme. J'ai dansé ici. Tu n'as rien vu, d'accord ?",
      "The dance floor is closing. I danced here. You saw nothing, all right?",
    ],
  },
  // ---- Le littoral : des mouettes, des pélicans ----
  "trial-cote": {
    name: "Mouette Rieuse",
    nameEn: "Giggling Gull",
    species: "gull",
    colors: ["#2f6fb0", "#204e7e", "#e8402a"],
    line: [
      "J'ai volé les frites du maître du dojo. Va voir s'il est fâché. Moi, je digère.",
      "I stole the dojo master's chips. Go and see if he's angry. I'm busy digesting.",
    ],
    win: [
      "Pas fâché ? Alors j'y retourne. Il avait aussi de la mayonnaise.",
      "Not angry? I'm going back, then. He had mayonnaise too.",
    ],
    lose: [
      "Il est déjà en route ? Tu ne m'as pas vue. Je suis un pigeon.",
      "He's on his way? You never saw me. I'm a pigeon.",
    ],
  },
  "drift-cote": {
    name: "Matelot Grand-Bec",
    nameEn: "Deckhand Bigbill",
    species: "pelican",
    colors: ["#e8e0d0", "#a8a090", "#2f5fa0"],
    line: [
      "J'ai trois poissons dans le bec, alors fa fait mal de parler. Tourne autour des cônes, f'est foli.",
      "I've got three fish in my beak, fo it'f hard to talk. Go round the conef, it'f pretty.",
    ],
    win: [
      "Fuperbe ! Oh. J'ai avalé un poiffon. Ça valait le coup.",
      "Fuperb! Oh. I fwallowed a fish. Worth it.",
    ],
    lose: ["F'est pas grave. Tu veux un poiffon ?", "Never mind. Want a fish?"],
  },
  "jump-cote": {
    name: "Goélise Tartine",
    nameEn: "Crusty Gullise",
    species: "gull",
    colors: ["#d0a040", "#98742c", "#3a8a8a"],
    line: [
      "Je sais voler, mais j'ai la flemme. Saute à ma place, je te regarde et je m'attribue la note.",
      "I can fly, but I can't be bothered. Jump for me, I'll watch and take the credit.",
    ],
    win: [
      "Quel vol j'ai fait ! Merci de ta participation.",
      "What a flight I made! Thanks for taking part.",
    ],
    lose: ["Celui-là, c'était toi.", "That one was yours."],
  },
};

/** Les mots de la fin de ceux qui étaient déjà là : les donneurs, les champions… */
export const ENDINGS: Readonly<Record<string, Ending>> = {
  "delivery-ville": {
    win: [
      "Des néons ! Mon œuf déteste dormir dans le noir. Il a six ans et il n'a pas éclos.",
      "Neon lights! My egg hates sleeping in the dark. It's six years old and hasn't hatched.",
    ],
    lose: [
      "J'entends les morceaux d'ici. On dira que c'étaient des confettis.",
      "I can hear the pieces from here. Let's say it was confetti.",
    ],
  },
  "night-ville": {
    win: [
      "Toutes mes lanternes ! Je vais pouvoir me coucher. Il fait jour dans combien de temps ?",
      "All my lanterns! I can go to bed. How long until morning?",
    ],
    lose: [
      "Les lanternes se sont endormies avant toi.",
      "The lanterns fell asleep before you did.",
    ],
  },
  "duel-ville": {
    win: [
      "Coupure de courant… Tu m'as mis dans le noir !",
      "Power cut… You left me in the dark!",
    ],
    lose: [
      "Le feu était vert. Tu attendais quoi, le bleu ?",
      "The light was green. Were you waiting for blue?",
    ],
  },
  "collect-campagne": {
    win: [
      "Tous mes œufs ! Ne le dis pas aux poules, elles recommenceraient.",
      "All my eggs! Don't tell the hens, they'd do it again.",
    ],
    lose: [
      "Il en manque pour l'omelette. On fera une omelette aux pommes. Sans omelette.",
      "Not enough for an omelette. We'll have an apple omelette. Without the omelette.",
    ],
  },
  "precision-campagne": {
    win: [
      "Au millimètre ! Tu viendras garer mon âne ?",
      "To the millimetre! Would you come and park my donkey?",
    ],
    lose: [
      "C'est garé, oui. Dans la commune d'à côté.",
      "It's parked, yes. In the next village.",
    ],
  },
  "duel-campagne": {
    win: [
      "Même mes poules t'ont applaudi. Les traîtresses !",
      "Even my hens clapped for you. Traitors!",
    ],
    lose: [
      "Et encore, j'avais oublié de desserrer le frein du tracteur.",
      "And I'd even forgotten to release the tractor's handbrake.",
    ],
  },
  "duel-sakura": {
    win: [
      "Battue sur mes propres collines… Joli pilotage !",
      "Beaten on my own hills… Nice driving!",
    ],
    lose: [
      "Tu as admiré les cerisiers ? Moi, j'ai eu le temps d'en planter un.",
      "Did you enjoy the cherry trees? I had time to plant one.",
    ],
  },
  "chase-bambou": {
    win: [
      "La lanterne ! Il l'a remplie de peaux de banane. C'est lui tout craché.",
      "The lantern! He filled it with banana skins. That's him all over.",
    ],
    lose: [
      "Il t'a salué en faisant le poirier. Je l'ai vu. Tout le monde l'a vu.",
      "He waved goodbye doing a handstand. I saw it. Everyone saw it.",
    ],
  },
  "collect-bambou": {
    win: [
      "Mon dos te remercie. Il a craqué, c'est sa façon de parler.",
      "My back thanks you. It cracked, that's how it talks.",
    ],
    lose: [
      "J'ai voulu ramasser les dernières. Maintenant, je suis pliée. Dis bonjour à mes pieds.",
      "I tried to pick the last ones. Now I'm stuck like this. Say hello to my feet.",
    ],
  },
  "duel-bambou": {
    win: [
      "L'élève dépasse le maître. Par l'extérieur, en plus !",
      "The pupil overtakes the master. On the outside, too!",
    ],
    lose: [
      "La patience, petit scarabée. J'en ai eu beaucoup, à l'arrivée.",
      "Patience, little beetle. I needed plenty at the finish line.",
    ],
  },
  "night-nord": {
    win: [
      "Te voilà dehors ! Moi, j'y habite parce que je n'ai jamais trouvé la sortie.",
      "You made it out! I only live here because I never found the exit.",
    ],
    lose: [
      "Perdu ? Installe-toi. J'étais venu pour dix minutes, en 1987.",
      "Lost? Make yourself at home. I came for ten minutes, in 1987.",
    ],
  },
  "duel-nord": {
    win: [
      "Tu m'as fait mordre la mousse. Bravo !",
      "You made me bite the moss. Well done!",
    ],
    lose: [
      "Tu as salué chaque arbre de près. Ils sont touchés. Littéralement.",
      "You greeted every tree up close. They're touched. Literally.",
    ],
  },
  "escape-toundra": {
    win: [
      "Ouf, te voilà ! Au fait, c'est moi qui ai éternué. Pardon.",
      "Safe and sound! By the way, I'm the one who sneezed. Sorry.",
    ],
    lose: [
      "On voit encore ton casque. Ne bouge pas, je cherche une cuillère.",
      "I can still see your helmet. Don't move, I'll find a spoon.",
    ],
  },
  "collect-toundra": {
    win: [
      "Tous les éclats ! Ça me rappelle une histoire. Assieds-toi. Elle dure quatre heures.",
      "All the shards! That reminds me of a story. Sit down. It lasts four hours.",
    ],
    lose: [
      "Il manque des éclats, alors il manque la fin de l'histoire. C'était un ours. Voilà.",
      "Some shards are missing, so the ending is too. It was a bear. There.",
    ],
  },
  "duel-toundra": {
    win: ["Tu m'as laissée de glace !", "You left me out in the cold!"],
    lose: [
      "J'ai eu le temps de tailler ta statue. En glace. Elle a l'air surprise.",
      "I had time to carve your statue. In ice. It looks surprised.",
    ],
  },
  "rings-montagne": {
    win: [
      "Dans le mille ! D'en bas, on aurait dit un bouquetin. Beau compliment.",
      "Spot on! From below, you looked like an ibex. That's high praise.",
    ],
    lose: [
      "L'anneau, c'est le trou au milieu. Le reste, c'est la montagne.",
      "The ring is the hole in the middle. The rest is the mountain.",
    ],
  },
  "duel-montagne": {
    win: [
      "Bon. La montagne a deux champions, alors.",
      "Fine. The mountain has two champions, then.",
    ],
    lose: [
      "La montagne a gagné. Et la montagne, c'est moi.",
      "The mountain won. And the mountain is me.",
    ],
  },
  "ascension-ermitage": {
    win: [
      "Là-haut ? Déjà ? Je note : « ne pas s'arrêter trois ans à mi-pente ».",
      "At the top? Already? Noted: “don't stop halfway for three years”.",
    ],
    lose: [
      "Ne t'en fais pas. Il me reste de la soupe et une deuxième tente.",
      "Don't worry. I've still got soup, and a second tent.",
    ],
  },
  "ascension-cratere": {
    win: [
      "Tout en haut ! J'ai le vertige rien qu'en te félicitant.",
      "Right to the top! I get dizzy just congratulating you.",
    ],
    lose: [
      "Ici, on tombe lentement. Ça laisse le temps d'y penser.",
      "You fall slowly here. It gives you time to think about it.",
    ],
  },
  "pluie-eclats": {
    win: [
      "Ma passoire est pleine ! Elle fuit un peu. C'est une passoire.",
      "My colander is full! It leaks a little. It's a colander.",
    ],
    lose: [
      "Le ciel a presque tout gardé. Quel radin !",
      "The sky kept nearly all of it. What a miser!",
    ],
  },
  "avion-decollage": {
    win: [
      "Tu l'as battu ! Il boude là-haut. Il ne m'a même pas attendu.",
      "You beat it! It's sulking up there. It didn't even wait for me.",
    ],
    lose: [
      "Trop tard, il est parti. Sans toi, sans moi, et avec mon sandwich.",
      "Too late, it's gone. Without you, without me, and with my sandwich.",
    ],
  },
  "bagages-couleur": {
    win: [
      "Tout est livré, et à la bonne couleur ! D'habitude, on tire au sort.",
      "All delivered, and to the right colour! We usually draw lots.",
    ],
    lose: [
      "Les avions sont partis en pyjama. Enfin, leurs passagers.",
      "The planes left in their pyjamas. Well, their passengers did.",
    ],
  },
  "allumeur-lanternes": {
    win: [
      "Tout brille ! Les lucioles sont vexées, mais elles s'en remettront.",
      "Everything's glowing! The fireflies are offended, but they'll get over it.",
    ],
    lose: [
      "Il en reste d'éteintes. On dira que c'est une ambiance.",
      "Some are still out. We'll call it mood lighting.",
    ],
  },
  "course-hydroglisseur": {
    win: [
      "TU AS GAGNÉ ? Je n'ai rien entendu. Ça m'arrange.",
      "YOU WON? I didn't hear a thing. Suits me.",
    ],
    lose: [
      "L'hélice, c'est le secret. Ça, et couper par l'eau.",
      "The propeller's the secret. That, and cutting across the water.",
    ],
  },
  "slalom-racines": {
    win: [
      "Une maille à l'endroit, une maille à l'envers. Quel joli pull tu fais !",
      "Knit one, purl one. What a lovely jumper you make!",
    ],
    lose: [
      "Tu as sauté une maille, mon petit. On détricote et on recommence.",
      "You dropped a stitch, dear. Unpick it and start again.",
    ],
  },
  "saute-ballons": {
    win: [
      "Boing jusqu'en haut ! Le ballon rouge dit que tu as les roues froides.",
      "Boing, all the way up! The red balloon says your wheels are cold.",
    ],
    lose: [
      "Le sol aussi, ça rebondit. Une seule fois, et moins bien.",
      "The ground bounces too. Just the once, and not so well.",
    ],
  },
  "lacher-lampions": {
    win: [
      "Tu as attrapé plein de vœux ! Il faut les exaucer, maintenant. C'est la règle.",
      "You caught lots of wishes! Now you have to grant them. Those are the rules.",
    ],
    lose: [
      "Ils sont partis voir la lune. Elle dit merci pour la décoration.",
      "They've gone to see the moon. It says thanks for the decorations.",
    ],
  },
  "atterrissage-precision": {
    win: [
      "Joli posé ! Le pigeon d'hier demande à revoir la note.",
      "Lovely landing! Yesterday's pigeon wants a recount.",
    ],
    lose: [
      "Ma règle fait vingt centimètres. J'en ai pour la nuit.",
      "My ruler is twenty centimetres long. This will take all night.",
    ],
  },
  "escape-volcan": {
    win: [
      "En vie, avec toutes tes roues ! J'avais parié sur trois.",
      "Alive, with all your wheels! I'd bet on three.",
    ],
    lose: [
      "Quarante ans que je dis qu'elle va vite. Quelqu'un m'écoute ? Non.",
      "Forty years I've said it moves fast. Does anyone listen? No.",
    ],
  },
  "duel-volcan": {
    win: [
      "Là, tu m'as laissé en cendres. Chapeau !",
      "You left me in ashes. Hats off!",
    ],
    lose: [
      "Tu sens la défaite ? Non, c'est mon échappement. Pardon.",
      "Smell that? Defeat. No, wait, it's my exhaust. Sorry.",
    ],
  },
  "escape-basalte": {
    win: [
      "Au sec ! La marée est vexée, elle repart en boudant.",
      "Dry as a bone! The tide is offended, it's leaving in a sulk.",
    ],
    lose: [
      "Tiens, une serviette. Et ce poisson, dans ta poche, il est à moi.",
      "Here, a towel. And that fish in your pocket is mine.",
    ],
  },
  "collect-basalte": {
    win: [
      "Tous ! Je vais les ranger. Ou les ressemer. On verra.",
      "All of them! I'll put them away. Or drop them again. We'll see.",
    ],
    lose: [
      "Ce n'est pas grave. Celui-là, c'était un caillou, mais il est gentil.",
      "Never mind. That one's a pebble, but it's a nice one.",
    ],
  },
  "duel-basalte": {
    win: [
      "Le vent s'est trompé. Je vais lui dire deux mots.",
      "The wind was wrong. I'll be having a word with it.",
    ],
    lose: [
      "Le vent te l'avait dit. Il fallait écouter le vent.",
      "The wind told you so. You should have listened to the wind.",
    ],
  },
  "precision-gres": {
    win: [
      "Là ! Parfait ! Ne bouge plus. Reste ici pour toujours.",
      "There! Perfect! Don't move. Stay here forever.",
    ],
    lose: ["Le frein, c'est l'autre pédale.", "The brake is the other pedal."],
  },
  "rings-gres": {
    win: [
      "Hou hou ! Dix en vol, dix en style, zéro en poils.",
      "Ooh ooh! Ten for flight, ten for style, zero for fur.",
    ],
    lose: [
      "Hou… Tu as sauté comme un rocher. Un beau rocher.",
      "Ooh… You jumped like a rock. A handsome rock.",
    ],
  },
  "duel-gres": {
    win: [
      "J'en tombe des nues. Heureusement, je connais le chemin.",
      "I'm falling from the clouds. Luckily, I know the way.",
    ],
    lose: [
      "Tu as regardé le vide, hein ? Il m'a dit que tu lui plaisais.",
      "You looked at the drop, didn't you? It says it likes you.",
    ],
  },
  "chase-desert": {
    win: [
      "L'eau de l'oasis est sauvée ! Il en avait déjà fait des glaçons.",
      "The oasis water is safe! He'd already made ice cubes with it.",
    ],
    lose: [
      "Il a filé avec toute l'eau. Il n'ira pas loin : il a envie de faire pipi.",
      "He got away with all the water. He won't get far: he needs the toilet.",
    ],
  },
  "duel-desert": {
    win: [
      "J'ai vidé le sable des deux karts, comme promis. Il y en avait beaucoup.",
      "I emptied the sand out of both karts, as promised. There was a lot.",
    ],
    lose: [
      "La pelle est là. Commence par mon kart, il en a plus.",
      "There's the shovel. Start with my kart, it has more.",
    ],
  },
  "delivery-sud": {
    win: [
      "Une fiole toxique ? J'avais commandé un sirop de menthe. Bon… Santé !",
      "A toxic flask? I ordered mint cordial. Oh well… Cheers!",
    ],
    lose: [
      "Boum. J'avais dit que je préférais ne pas y penser. J'y pense beaucoup.",
      "Boom. I said I'd rather not think about it. I'm thinking about it a lot.",
    ],
  },
  "night-sud": {
    win: [
      "Tu as suivi mes lanternes ! Les autres suivent les moustiques. On les retrouve en juin.",
      "You followed my lanterns! Others follow the mosquitoes. We find them in June.",
    ],
    lose: [
      "Ne bouge plus, ça s'enfonce. Moi, j'y ai laissé onze bottes.",
      "Stop moving, you'll sink. I've lost eleven boots in there.",
    ],
  },
  "duel-sud": {
    win: [
      "Le robot refait ses calculs. Il fume un peu.",
      "The robot is redoing its sums. It's smoking a little.",
    ],
    lose: [
      "Le robot avait prévu l'heure exacte de ta défaite. Il est insupportable, maintenant.",
      "The robot predicted the exact time of your defeat. It's unbearable now.",
    ],
  },
  "duel-cote": {
    win: [
      "Battu à plate couture ! Tu n'es plus un moussaillon.",
      "Soundly beaten! You're no deckhand any more.",
    ],
    lose: [
      "À la plonge, moussaillon ! Il y a trois ans de vaisselle.",
      "To the washing-up, deckhand! There's three years of it.",
    ],
  },
  "collect-cote": {
    win: [
      "Tout le courrier ! Celle-ci dit : « Au secours ». Elle date de 1902. J'y vais, j'y vais.",
      "All the mail! This one says “Help”. It's from 1902. I'm going, I'm going.",
    ],
    lose: [
      "Il manque des lettres. Je mettrai un avis de passage dans l'eau.",
      "Some letters are missing. I'll leave a missed-delivery note in the sea.",
    ],
  },
};

/** Qui parle à la fin des défis dont l'habitant est ailleurs (climb-folk, meteorite) */
export const ENDING_NAMES: Readonly<Record<string, readonly [string, string]>> =
  {
    "ascension-ermitage": ["Gaston Piolet", "Gaston Piolet"],
    "ascension-cratere": ["Gontran Vertige", "Gontran Vertige"],
    "pluie-eclats": ["Zélie Passoire", "Zélie Passoire"],
    "avion-decollage": ["Fernand Turbine", "Fernand Turbine"],
    "bagages-couleur": ["Gaston Soute", "Gaston Hold"],
    "allumeur-lanternes": ["Luciole Tamisée", "Luciole Dimley"],
    "course-hydroglisseur": ["Gaspard Hélice", "Gaspard Propeller"],
    "slalom-racines": ["Mamie Palétuve", "Granny Mangrove"],
    "saute-ballons": ["Isidore Rebond", "Isidore Bounce"],
    "lacher-lampions": ["Lucette Mèche", "Lucette Wick"],
    "atterrissage-precision": ["Bérangère Plumet", "Bérangère Plumet"],
  };

/** Celui qui attend une livraison, à l'arrivée : c'est lui qui remercie */
export interface Receiver {
  name: string;
  nameEn: string;
  species: FolkSpecies;
  colors: readonly [string, string, string];
  lines: readonly (readonly [string, string])[];
}

export const RECEIVERS: Readonly<Record<string, Receiver>> = {
  "delivery-ville": {
    name: "Cigogne Édredon",
    nameEn: "Eiderdown the stork",
    species: "crane",
    colors: ["#6a9ad0", "#486e9a", "#f0c0d0"],
    lines: [
      [
        "Je couve cet œuf depuis six ans. Il a peur du noir. J'attends une livraison.",
        "I've sat on this egg for six years. It's afraid of the dark. I'm waiting for a parcel.",
      ],
      [
        "Tu as entendu ? Il a bougé. Ah non, c'était mon ventre.",
        "Did you hear that? It moved. Oh no, that was my stomach.",
      ],
    ],
  },
  "delivery-sud": {
    name: "Grenadine Têtard",
    nameEn: "Grenadine Tadpole",
    species: "frog",
    colors: ["#d0703a", "#985026", "#7ad0e8"],
    lines: [
      [
        "J'ai planté ces voitures il y a dix ans. Pas une seule n'a donné de moto.",
        "I planted these cars ten years ago. Not one of them has grown a motorbike.",
      ],
      [
        "J'attends un sirop du labo. Ils sont gentils, là-bas : ils mettent même une tête de mort dessus.",
        "I'm waiting for cordial from the lab. They're so kind: they even put a skull on the label.",
      ],
    ],
  },
};

/** Le mot de la fin d'un défi, et qui le dit (`id` : le parcours, courseIdOf) */
export function endingOf(
  id: string,
  won: boolean,
  giver?: { name: string; nameEn?: string }
): { name: readonly [string, string]; text: readonly [string, string] } | null {
  const host = CHALLENGE_HOSTS[id];
  const words: Ending | undefined = host ?? ENDINGS[id];
  if (!words) {
    return null;
  }
  const speaker = (won ? RECEIVERS[id] : undefined) ?? host ?? giver;
  const name = speaker
    ? ([speaker.name, speaker.nameEn ?? speaker.name] as const)
    : ENDING_NAMES[id];
  return name ? { name, text: won ? words.win : words.lose } : null;
}
