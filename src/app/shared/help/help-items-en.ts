import type { HelpItemsLocale } from "./help-items";

/*
 * The help screen's object cards in English (Options → Aide when the game is in
 * English): the same cards as help-items.ts, every word translated, by object id.
 * Only types are imported from help-items.ts (it reads this file).
 */

const ordinal = (place: number) => {
  const tens = place % 100;
  const suffix =
    tens >= 11 && tens <= 13
      ? "th"
      : ({ 1: "st", 2: "nd", 3: "rd" }[place % 10] ?? "th");
  return `${place}${suffix}`;
};

/** The English words of the object cards */
export const EN_HELP_ITEMS: HelpItemsLocale = {
  genres: {
    boost: "Speed",
    attack: "Attack",
    trap: "Trap",
    defense: "Defence",
    area: "Area",
  },
  names: {
    shockwave: "Shockwave",
    lightning: "Lightning Strike",
    carrot: "Turbo Carrot",
    magicHat: "Magic Hat",
    oil: "Oil Slick",
    shield: "Electric Shield",
    potion: "Dodgy Potion",
    rock: "Exploding Rock",
    shuriken: "Shuriken",
    burger: "Burger",
    shootingStar: "Shooting Star",
    snatch: "Snatch",
    tripleStar: "Shooting Star ×3",
    rainbow: "Rainbow Flower",
    ufo: "U.F.O.",
    missile: "Missile",
    tripleMissile: "Missiles ×3",
    elekBall: "Elek Ball",
    comet: "Comet",
  },
  texts: {
    carrot: {
      effect: "An instant burst of speed: the kart leaps forward.",
      tips: [
        "Save it for a straight or the exit of a turn.",
        "Use it on the grass: it gets you out without losing speed.",
      ],
    },
    burger: {
      effect: "A burst of speed, like the carrot: munch it and zoom off.",
      tips: [
        "Chain it with a mini-turbo to go even faster.",
        "On an off-track shortcut, it keeps you from slowing down.",
      ],
    },
    rainbow: {
      effect:
        "A long burst of speed: the kart shines in rainbow colours for the whole boost.",
      tips: [
        "It lasts a long time: save it for a long straight.",
        "It mostly goes to the last karts: a way to catch up with the pack.",
      ],
    },
    elekBall: {
      effect:
        "An unbreakable golden shield: the kart drives itself along the track for 5 s and knocks aside the karts it meets.",
      tips: [
        "It drives for you: take a breather in the turns.",
        "Nothing stops it: even a missile bounces off.",
      ],
      targetNote: "The kart follows the track by itself",
    },
    comet: {
      effect:
        "You become a giant fireball for 2 s: very fast, and the karts you hit do a flip.",
      tips: [
        "Charge into a group of karts: each one does a flip.",
        "Save it for a straight: 2 s go by fast.",
      ],
    },
    magicHat: {
      effect: "Thrown ahead, it swaps your place with the kart it hits.",
      tips: [
        "Aim at a kart far ahead: you take its place in one go.",
        "Held behind you, it stops an incoming item.",
      ],
    },
    shuriken: {
      effect:
        "Three straight throws: each shuriken spins out the kart it hits.",
      tips: [
        "Throw them one at a time: a miss only wastes one of three.",
        "Aim behind you to bother whoever is on your tail.",
      ],
    },
    lightning: {
      effect:
        "A mark follows the targeted kart, even far ahead, then a lightning bolt falls on it: it spins out.",
      tips: [
        "Is the mark under you? When it stops following you, brake or boost to get out of it. A shield works too.",
        "Save it for the end: the kart hit loses precious places.",
      ],
      targetNote: "The targeted kart, even far away",
      breakableNote: "A boost, braking or a shield saves the kart",
    },
    rock: {
      effect:
        "Lob it: it explodes on hitting the ground and flips every kart close by. Even you, if you're in it!",
      tips: [
        "Aim at a group of karts: one rock can flip several.",
        "Held behind you, it stops an item… but it explodes on you: let go in time.",
      ],
    },
    snatch: {
      effect:
        "Steals the item of the kart just ahead of you: it lands in your slot.",
      tips: [
        "Wait until a kart close ahead of you has an item.",
        "With no kart close enough, it takes nothing: get closer first.",
      ],
      targetNote: "The kart close ahead of you",
    },
    missile: {
      effect:
        "It locks on by itself to the nearest kart in front of you, never behind, and chases it down. When it explodes, it spins out the karts close by.",
      tips: [
        "Don't stay glued to your target: the blast can hit you too.",
        "Missile incoming? Hold an item behind you, or use a shield, elek ball or comet.",
      ],
      targetNote: "The nearest kart in front of you",
      breakableNote: "An item held behind stops it",
    },
    tripleMissile: {
      effect:
        "Three homing missiles: each one chases the kart ahead of you down.",
      tips: [
        "Fire them one after another to climb kart by kart.",
        "The first one targets the kart ahead: wait until one is in sight.",
      ],
      targetNote: "The kart ahead of you",
      breakableNote: "An item held behind stops it",
    },
    ufo: {
      effect:
        "A flying saucer zooms to the leader and zaps it with a ray: it does a flip.",
      tips: [
        "It mostly goes to the last karts: it calms down the leader.",
        "In first place? Listen for the “beep-beep”: it speeds up as it gets closer.",
      ],
      targetNote: "The race leader",
    },
    oil: {
      effect:
        "An oil slick drops behind you for 20 s: karts that drive over it skid.",
      tips: [
        "Drop it just before a turn: skidding costs more there.",
        "Careful when you come back the same way: your slick makes you skid too.",
      ],
      targetNote: "Behind you",
      heldNote: "It drops as soon as you press",
    },
    potion: {
      effect:
        "Lobbed, it breaks into a green puddle: blurry vision and less speed for anyone driving through.",
      tips: [
        "Throw it on the racing line of a tight turn.",
        "Held behind you, it stops an item… but it breaks on you.",
      ],
      targetNote: "Ahead or behind",
      breakableNote: "An item breaks it",
    },
    shield: {
      effect:
        "An electric shield surrounds you for 10 s: it blocks one attack or bump.",
      tips: [
        "Use it when a missile alarm goes off.",
        "It only blocks one hit: don't waste it too early.",
      ],
      targetNote: "Around you",
      breakableNote: "One hit breaks it",
    },
    shootingStar: {
      effect:
        "A star flies straight and bounces off walls: the kart it hits spins out.",
      tips: [
        "In a narrow corridor, its bounces make it hard to dodge.",
        "Held behind you, it stops an incoming item.",
      ],
      breakableNote: "An item breaks it",
    },
    tripleStar: {
      effect:
        "Three stars spin around you: they protect you and hit karts they touch. Each press throws one.",
      tips: [
        "Keep them around you for protection, throw the last one.",
        "Stick close to a kart: the spinning stars hit it.",
      ],
      heldNote: "They spin around you",
      breakableNote: "An item breaks one",
    },
    shockwave: {
      effect:
        "A wave bursts out of your kart and pushes back every kart nearby, ahead and behind.",
      tips: [
        "Wait until you're surrounded: it hits everyone around.",
        "Near the edge of the track, it pushes the others off.",
      ],
      targetNote: "Every kart around",
    },
  },
  targets: {
    none: "No aiming",
    line: "Straight",
    lob: "Lobbed",
    lock: "Auto lock-on",
  },
  uses: (uses) => `${uses} use${uses > 1 ? "s" : ""}`,
  received: (places) => {
    const names = places.map(ordinal);
    const contiguous = places.every(
      (p, i) => i === 0 || p === places[i - 1] + 1
    );
    if (places.length >= 3 && contiguous) {
      return `From ${names[0]} to ${names.at(-1)}`;
    }
    if (names.length === 1) {
      return `Mostly ${names[0]}`;
    }
    return `Mostly ${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  },
  controls: (power) => {
    switch (power.aim) {
      case "lob":
        return {
          title: "Aim and throw",
          lines: [
            "Slide your finger on the item button: the length sets the range.",
            "Hold LB and aim with the right stick, then let go.",
            "Hold F: the longer you hold, the farther it goes.",
          ],
        };
      case "line":
        return {
          title: "Aim and throw",
          lines: [
            power.back
              ? "Slide your finger on the item button (down: behind), then let go."
              : "Slide your finger on the item button where you want to aim, then let go.",
            "Hold LB and aim with the right stick, then let go.",
            power.back
              ? "Press F (with ↓: behind you)."
              : "Press F: it flies straight ahead.",
          ],
        };
      case "lock":
        return {
          title: "Throw",
          lines: [
            "Tap the item button: the target shows up, it goes by itself.",
            "Press LB.",
            "Press F.",
          ],
        };
      default:
        return {
          title: "Use",
          lines: [
            "Tap the item button: it works right away.",
            "Press LB.",
            "Press F.",
          ],
        };
    }
  },
  devices: { touch: "Touch", pad: "Gamepad", keys: "Keyboard" },
  yes: "Yes",
  no: "No",
  notes: {
    front: "Ahead or to the side",
    frontBack: "Ahead or behind",
    none: "It works as soon as you press",
    holdYes: "Blocks what comes from behind",
    holdNo: "It goes as soon as you press",
    breakYes: "An item makes it explode",
    breakNo: "Nothing stops it",
  },
};
