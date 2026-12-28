import type { FightInfo } from "./boss-catalog";

/** A fight's texts shown to the player (its card, its defeat, its notice) */
type FightTexts = Pick<
  FightInfo,
  "tagline" | "boxes" | "weakness" | "defeat" | "tip"
> & { noticeTitle?: string };

/**
 * The fights' texts in English, by id (boss-catalog.ts has them in French; the names,
 * the places, the successes and the accessories stay as they are)
 */
const FIGHTS_EN: Readonly<Record<string, FightTexts>> = {
  "sand-serpent": {
    defeat: "THE SERPENT GOT YOU",
    tagline:
      "Guardian of the red dunes. It dives, bursts out… and spits rocks.",
    boxes: "missiles, exploding rocks",
    tip: "Purple zone = it will dive back there: wait for it with a missile, it has to come through.",
  },
  wukong: {
    defeat: "THE MONKEY KING GOT YOU",
    tagline:
      "The monkey king of the bamboo grove. He flies, strikes… and multiplies.",
    boxes: "mostly missiles, exploding rocks",
    weakness: "when he lands",
    noticeTitle: "A divine monkey challenges you…",
    tip: "Items only hurt him when he's landed (bamboo, ground) or right after his staff strike. Phase 4: a clone you hit vanishes for 10 s, aim at the others!",
  },
  bourbeux: {
    defeat: "THE GLUTTON GOT YOU",
    tagline:
      "A slime so greedy it swallows anything on wheels. It leaps, swells… and dives.",
    boxes: "missiles, exploding rocks",
    weakness: "mouth open, or swollen",
    noticeTitle: "Something is very hungry…",
    tip: "It absorbs everything, except with its mouth wide open or while it swells: keep an item for those moments. A swallowed exploding rock counts double! Once divided, pop the big ones and ram the small ones before they merge.",
  },
  kraken: {
    defeat: "THE KRAKEN SANK YOU",
    tagline:
      "Eight arms, one eye, and the sea all to itself. Floats on loan… then diving on loan!",
    boxes: "missiles, exploding rocks",
    weakness: "when it opens its eye",
    noticeTitle: "Something is stirring out at sea…",
    tip: "Only its open eye can be hurt: keep an item for that moment. A fallen tentacle is a ramp: jump from it onto the eye for double damage! Under the sea, dodge its charge and it will knock itself out; breathe in the bubble columns.",
  },
  "dragon-azur": {
    defeat: "THE DRAGON BLEW YOU AWAY",
    tagline:
      "It sleeps in the sea of clouds above the thousand pillars. Its rails lead up to it… and onto its back.",
    boxes: "festival rockets, gong",
    weakness: "from the rail facing its golden throat",
    noticeTitle: "A dragon rumbles in the clouds…",
    tip: "Left and right switch rails, the jump clears gaps and low tail sweeps. Only shots from the rail facing its throat hurt it. A rocket sends back the pearls rolling at you; the gong, charged by holding the button, hits from anywhere and counts double!",
  },
  aigle: {
    defeat: "THE EAGLE GOT YOU",
    tagline:
      "Ruler of the summits. It dives, raises the wind… and retreats to its nest.",
    boxes: "mostly missiles, exploding rocks",
    weakness: "sitting on its perch",
    noticeTitle: "A shadow sweeps over the peaks…",
    tip: "Keep a missile for when it lands. Its shadow freezes: move away. The wind rises: get behind a rock! On the way up, change lanes as soon as a stone is announced, then ram it in its nest.",
  },
  "roi-champignon": {
    defeat: "THE KING GOT YOU",
    tagline:
      "He rules the mushroom forest and never sits still. No item can reach him: aim for his crown.",
    boxes: "shields and boosts",
    weakness: "land on his crown",
    noticeTitle: "The mushroom ring is waking up…",
    tip: "Drive onto a cap of his ring, facing him: you land on his crown. Three kings? The real one is the only one with a shadow. As a giant, his steps send out waves: jump. Once he is tiny, catch him when he trips.",
  },
  colosse: {
    defeat: "THE COLOSSUS FROZE YOU",
    tagline:
      "A walking mountain that charges without looking. Its ice armour stops everything: shatter it.",
    boxes: "shields, boosts, a few missiles",
    weakness: "its heart, once it is down",
    noticeTitle: "A mountain has stood up in the tundra…",
    tip: "When it paws the ground, put a rock between the two of you: it shatters against it, then ram its heart twice. In the blizzard, look for its glow and light three fires. At the end your studs grip the ice: catch its heart.",
  },
  "titan-lave": {
    defeat: "THE TITAN GOT YOU",
    tagline:
      "He sleeps in his lake of lava, at the foot of the volcano. His fists are as hard as rock… until steam cools them down.",
    boxes: "missiles, shields and boosts",
    weakness: "a fist frozen by a geyser",
    noticeTitle: "The ground rumbles at the foot of the volcano…",
    tip: "Stay on a geyser until his circle turns blue, then get away: his fist freezes, ram it. The lava rises? Climb onto a mound. At the end, take the ledge and never slow down.",
  },
  capitaine: {
    defeat: "THE CAPTAIN SANK YOU",
    tagline:
      "His galleon broke apart on the shore, but he is still in command. Send his barrels back, then board him.",
    boxes: "shields, boosts, a few missiles",
    weakness: "when he is dazed or stuck",
    noticeTitle: "A green glow on the shore…",
    tip: "Ram a barrel while facing the cannons: it flies back into the hull. Two barrels from the fuse-bearers and the gate opens: climb the ramp. Jump the anchor's chain, then ram him while the anchor is stuck. On deck, get into the green lane.",
  },
  "dj-neon": {
    defeat: "DJ NÉON THREW YOU OFF BEAT",
    tagline:
      "He plays so loud that the whole city dances and never sleeps. Steal his rhythm, then unplug his speakers.",
    boxes: "shields, boosts, a few missiles",
    weakness: "when his image scrambles",
    noticeTitle: "Music on the rooftops…",
    tip: "On the strong beat, be on a golden tile, never on a red one. Steal enough rhythm and his plugs drop onto the floor: drive into them, one after the other. His image scrambles: ram him twice, and he switches tracks. Jump the lasers, or let them pass inside the green ring.",
  },
  moissonneuse: {
    defeat: "THE HARVESTER MOWED YOU DOWN",
    tagline:
      "She left her farm one night, and took the village tractor with her. She charges anything that moves, head down… without looking where she is going.",
    boxes: "shields, boosts, a few missiles",
    weakness: "when she has stalled, from behind",
    noticeTitle: "An engine rumbles behind the fields…",
    tip: "When she lowers her head, put a boulder between the two of you: she rams it. Three crashes break her blades; after that she stalls, and you get two hits on her engine, at the back. Once she runs wild, only a whole boulder stops her.",
  },
  "carpe-celeste": {
    defeat: "THE CARP SWEPT YOU AWAY",
    tagline:
      "She swims in the sky, and in the earth as if it were water. They say she once climbed the great waterfall, only once.",
    boxes: "shields, boosts, a few missiles",
    weakness: "her golden scales, when she drinks",
    noticeTitle: "A huge shadow swims over the cherry trees…",
    tip: "Her shadow follows you: the moment it freezes, change course. When she is thirsty, drive along her back and tear off her golden scales, two at most before she leaves. Caught in a bubble? Tap jump fast. At the end your claws grip the water: climb, and go through the gaps in the waves.",
  },
  "casse-boites": {
    defeat: "YOU LOST!",
    tagline: "Five stacks of tin cans to knock down, as fast as you can.",
    boxes: "missiles and rocks",
    tip: "Turn your kart towards a stack: the missile flies there on its own. The rock is lobbed: the longer you hold the button, the farther it goes.",
  },
  "canon-tomates": {
    defeat: "TOMATO SAUCE!",
    tagline:
      "Stop the tomatoes with a shield, then with an item held behind you.",
    boxes: "shields, then stars and hats",
    tip: "A shield stops one hit and lasts ten seconds. With the star and the hat, keep the item button held: they stay behind your kart and take the tomato for you.",
  },
  loterie: {
    defeat: "TIME'S UP",
    tagline: "Two minutes, nineteen items: try as many as you can.",
    boxes: "an item you have not tried, every time",
    tip: "Don't wait for the right moment: use each item at once and grab another box. You need five to win.",
  },
  gardien: {
    defeat: "THE GUARDIAN GOT YOU",
    tagline:
      "A sandstone golem, the star of the fair. It charges, strikes… and throws rocks.",
    boxes: "mostly missiles, exploding rocks",
    weakness: "when it staggers",
    noticeTitle: "The Guardian of the hollow awakens…",
    tip: "Let it charge, drift aside: it smashes into the wall and staggers. Then items, or jump on it from a big ramp! Its fists raised: a wave is coming. Jump as soon as “JUMP!” shows.",
  },
};

/** A fight's texts in the player's language (French: the catalog's own) */
export function fightTexts(info: FightInfo, language: "fr" | "en"): FightTexts {
  const en = language === "en" ? FIGHTS_EN[info.id] : undefined;
  return en
    ? { ...en, weakness: info.weakness && (en.weakness ?? info.weakness) }
    : {
        tagline: info.tagline,
        boxes: info.boxes,
        weakness: info.weakness,
        defeat: info.defeat,
        tip: info.tip,
        noticeTitle: info.notice?.title,
      };
}
