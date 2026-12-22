import type { FR_HELP } from "./fr-help";

/** The English texts: the « help » part (every key of fr-help.ts) */
export const EN_HELP: Record<keyof typeof FR_HELP, string> = {
  "help.back": "Back to the list",
  "help.itemCounter": "Item {i} / {n}",
  "help.prevItem": "Previous item",
  "help.nextItem": "Next item",
  "help.effect": "What it does",
  "help.target": "Aiming",
  "help.held": "Held behind",
  "help.breakable": "Breakable",
  "help.received": "Mostly given to",
  "help.receivedAria": "Mostly given to: {places}",
  "help.tips": "Tips",
  "help.tip": "Tip",
  "help.tipCounter": "Tip {i} / {n}",
  "help.prevTip": "Previous tip",
  "help.nextTip": "Next tip",
  "help.holdAccel": "Hold the accelerator",
  "help.how": "How to do it",
  "help.tabItems": "Items",
  "help.tabTips": "Game tips",
  "help.leadItems": "Pick an item to see its card",
  "help.leadTips": "More tips come with the updates",
  "help.all": "All",
  "help.new": "New",
  "help.soonTitle": "More tips to come",
  "help.soonText":
    "Tight turns, shortcuts, items for defence… they'll show up here.",
};
