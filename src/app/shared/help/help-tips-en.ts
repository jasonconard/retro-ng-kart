/*
 * The help screen's game tips in English (Options → Aide when the game is in
 * English), by tip id: every text of a tip of help-tips.ts (the legend's entries in
 * the same order). A test checks every tip has its English.
 */

/** A tip's texts in English */
export interface HelpTipTexts {
  title: string;
  summary: string;
  steps: string[];
  tips: string[];
  legend?: { title: string; entries: { name: string; text: string }[] };
  /** The illustration's caption */
  caption?: string;
}

export const EN_HELP_TIPS: Record<string, HelpTipTexts> = {
  drift: {
    title: "Drift and mini-turbo",
    summary:
      "Hold jump in a turn: the flames go from blue to orange. Let go for the turbo.",
    steps: [
      "In a turn, steer and hold jump: the kart drifts.",
      "Keep drifting: the wheels' flames go from blue to orange.",
      "Let go of jump at the exit of the turn: mini-turbo!",
    ],
    tips: [
      "Orange flames give a longer turbo than blue ones.",
      "Countersteer a little while drifting to hug the inside line.",
    ],
  },
  "start-boost": {
    title: "Turbo start",
    summary: "During the countdown, keep the gauge's cursor in the green.",
    steps: [
      "During the countdown, hold the accelerator: the cursor moves up, faster and faster.",
      "Let go to bring it back, press again to push it on.",
      "At “GO”, if it's in the green: turbo start!",
    ],
    legend: {
      title: "The 4 zones",
      entries: [
        { name: "Grey", text: "Normal start" },
        { name: "Yellow", text: "Small boost" },
        { name: "Green", text: "Turbo!" },
        { name: "Red", text: "Stall 1 s" },
      ],
    },
    tips: [
      "Small taps move the cursor gently: perfect to aim for the green.",
      "Too late, in the red? Let go fast, it comes back down by itself.",
    ],
    caption: "Here, the cursor is in the yellow: small boost",
  },
  "fire-hopping": {
    title: "Fire-hopping",
    summary: "Do little hops during a mini-turbo: it lasts longer.",
    steps: [
      "Get a mini-turbo at the end of a drift.",
      "During the turbo, tap jump in short, steady taps.",
      "Each little hop keeps the flames: the turbo lasts longer.",
    ],
    tips: [
      "Short hops: holding jump starts a new drift.",
      "Mostly useful on long straights.",
    ],
  },
  slipstream: {
    title: "Slipstream",
    summary:
      "Drive right behind a kart: you go a little faster, and when the gauge is full, you get a boost.",
    steps: [
      "Get right behind a kart, on its line.",
      "Stay close: air streaks appear, the gauge fills up and you speed up.",
      "Gauge full: you get a boost, pull out to overtake.",
    ],
    tips: [
      "Pull out at the last moment, or you're back in its wind.",
      "Watch out for the items it drops behind it.",
    ],
  },
  dive: {
    title: "Rising and diving underwater",
    summary:
      "Underwater, hold jump to rise, and the dive key (C, LB or DIVE) to shoot down to the bottom.",
    steps: [
      "Hold jump: the kart rises to the surface.",
      "Hold C on a keyboard, LB on a pad or the DIVE button: it plunges, nose down.",
      "Let go of everything: it levels out and sinks slowly.",
    ],
    tips: [
      "Both keys together: you keep your depth.",
      "The gauge shows your depth; in a race, the gold mark is the route's height.",
    ],
  },
};
