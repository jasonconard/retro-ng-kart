import type { FR_ONLINE } from "./fr-online";

/** The English texts: the « online » part (every key of fr-online.ts) */
export const EN_ONLINE: Record<keyof typeof FR_ONLINE, string> = {
  // ---- Play together: the welcome ----
  "online.choice.eyebrow": "Not online yet",
  "online.choice.title": "Play together",
  "online.name.label": "Your nickname",
  "online.name.wanted": "Pick a nickname first: it shows above your kart.",
  "online.create.title": "Host a game",
  "online.create.text":
    "You're the host: your island, your time, your weather. You get a code and a QR code to share.",
  "online.create.opening": "Opening…",
  "online.create.open": "Open my game",
  "online.join.title": "Join a game",
  "online.join.cardText":
    "Type the code your friend sees on their screen, or scan their QR code with your camera.",
  "online.join.go": "Join",
  "online.join.qrAria": "Join with a QR code",
  "online.code.label": "Game code",
  "online.code.aria": "Game code (6 characters)",
  "online.step.server": "Matchmaking server",
  "online.step.host": "Looking for the game",
  "online.step.welcome": "Connecting to the host",
  "online.step.welcomeHost": "Connecting to {name}, the host",
  "online.step.done": "Arriving on the island, right where you are",
  "online.qrHelp":
    "Scan your friend's QR code with your phone or tablet camera: the link opens the game and joins their game.",
  "online.qrHelpPaste":
    "Scan your friend's QR code with your phone or tablet camera: the link opens the game and joins their game. You can also paste a copied link into the boxes.",
  "online.connecting": "Connecting…",
  "online.perk.players": "Up to 4 players",
  "online.perk.direct": "Direct connection between devices",
  "online.perk.account": "No account needed",
  "online.retry": "Try again",
  "online.back": "Back",
  "online.cancel": "Cancel",
  "online.later": "Later",

  // ---- The host's game ----
  "online.pill": "Online",
  "online.host.where": "You're the host · Island no. 1 · {biome} · {clock}",
  "online.host.title": "Your game is open",
  "online.host.lead":
    "Give this code to your friends. They arrive on your island where they were, with your time and weather.",
  "online.host.copy": "Copy link",
  "online.host.copied": "Link copied",
  "online.host.share": "Share",
  "online.host.shareText": "Join my game on the island: code {code}",
  "online.host.qrAria": "QR code of the game's link",
  "online.host.scan": "Scan to join",
  "online.clockWeather": "Time and weather",
  "online.host.yours": "Yours · {clock}",
  "online.host.noteGames":
    "Races and arena games together: the host enters a circuit or an arena, the others get invited. A guest can suggest it.",
  "online.host.noteEmotes":
    "Emotes: T then 1 to 6 on the keyboard, right stick click on a gamepad, the button next to BRAKE on touch.",
  "online.players": "Players",
  "online.hostBadge": "Host",
  "online.itsYou": "That's you",
  "online.you": "You",
  "online.kick": "Remove {name}",
  "online.freeSlot": "Free spot · waiting for a friend",
  "online.host.sideNote":
    "The game stays open while you ride. The × removes a player.",
  "online.ride": "Ride on the island",
  "online.closeParty": "Close the game",
  "online.backToPause": "Back to pause",
  "online.sub.race": "{driver} · racing",
  "online.sub.arena": "{driver} · in an arena",
  "online.sub.away": "{driver} · paused",

  // ---- Joining (the guest) ----
  "online.guest": "Guest",
  "online.noName": "No nickname",
  "online.join.inside": "You're in the game",
  "online.join.lead": "Type the code your friend sees on their screen.",
  "online.or": "or",
  "online.paste": "Paste a link",
  "online.qrAsk": "A QR code?",
  "online.preview.label": "The game",
  "online.preview.partyOf": "{name}'s game",
  "online.preview.count": "{n} players out of {max}",
  "online.preview.clock": "{clock}, {host}'s",
  "online.version": "Version",
  "online.preview.version": "{version}, same as you",
  "online.preview.note":
    "Your time and weather are {host}'s. Yours come back when you leave the game.",
  "online.preview.codeRule":
    "The code has 6 characters, letters and digits, no O, 0, I or 1.",
  "online.preview.arrive":
    "When you arrive, your time and weather become the host's. Yours come back when you leave the game.",
  "online.leave": "Leave the game",

  // ---- The errors ----
  "online.friend": "your friend",
  "online.Friend": "Your friend",
  "online.error.title": "Can't connect",
  "online.error.serverRetry":
    "The matchmaking server isn't answering. Check your Internet connection, then try again.",
  "online.error.network":
    "The matchmaking server isn't answering. Check your Internet connection.",
  "online.error.blocked":
    "The network is blocking the connection between your devices. Try on Wi-Fi, or ask your friend to restart their game.",
  "online.error.unavailable": "Code not found",
  "online.error.unavailableText":
    "No open game with this code. Check the letters, or ask your friend if their game is still open.",
  "online.error.fixCode": "Fix the code",
  "online.error.full": "Game full",
  "online.error.fullText":
    "{host}'s game already has {max} players. A spot opens up when someone leaves.",
  "online.error.version": "Update the game",
  "online.error.versionNewer":
    "{host} is playing a newer version. Both games need the same version to ride together.",
  "online.error.versionOlder":
    "{host} is playing an older version. Both games need the same version to ride together.",
  "online.error.versionRestart":
    "If the update doesn't come right away, close and reopen the game.",
  "online.error.versionTheirs":
    "You have the newest one: {host} needs to update.",
  "online.error.update": "Update and restart",

  // ---- A race or an arena game launched (invitation, suggestion) ----
  "online.line.hearts": "{n} hearts",
  "online.line.heart": "{n} heart",
  "online.line.minutes": "{n} min",
  "online.line.noLimit": "no time limit",
  "online.line.crazy": "crazy items",
  "online.line.items": "items",
  "online.line.noItems": "no items",
  "online.line.ai": "AI to fill in",
  "online.line.noAi": "no AI",
  "online.line.lap": "{n} lap",
  "online.line.laps": "{n} laps",
  "online.game.battle": "Battle",
  "online.game.survival": "Survival",
  "online.game.bomb": "Bomb",
  "online.game.virus": "Outbreak",
  "online.game.zone": "Zone",
  "online.game.flag": "Flag",
  "online.game.paint": "Paint",
  "online.game.destruction": "Destruction",
  "online.call.launchesArena": "{host} starts an arena game",
  "online.call.launchesRace": "{host} starts a race",
  "online.call.notedArena":
    "Got it: start in {n} s, you'll be teleported into the arena.",
  "online.call.notedRace":
    "Got it: start in {n} s, you'll be teleported to the grid.",
  "online.call.yes": "I'm in",
  "online.call.stay": "Stay on the island",
  "online.call.enter": "Enter",
  "online.call.note":
    "No answer, you stay on the island. You'll be teleported to the start if you come.",
  "online.call.leaves": "{name} · going",
  "online.call.comes": "{name} · I'm in",
  "online.call.accepted": "{name} · accepted",
  "online.call.stays": "{name} · stays on the island",
  "online.call.unknown": "{name} · ?",
  "online.proposal.from": "Suggested by {name}",
  "online.proposal.atArena": "{name} is at the arena's entrance",
  "online.proposal.atCircuit": "{name} is at the circuit's entrance",
  "online.proposal.onIsle": "{name} wants to race on your island",
  "online.proposal.distance": "{distance} from you",
  "online.proposal.yes": "Let's all go",
  "online.proposal.no": "Not now",
  "online.proposal.noteArena":
    "If you accept, you set up the arena game, then everyone gets the invitation.",
  "online.proposal.noteRace":
    "If you accept, everyone gets the invitation and you set up the race at the start.",

  // ---- The host's lobby ----
  "online.lobby.arena": "Arena together",
  "online.lobby.race": "Race together",
  "online.lobby.where": "Entrance of {name}",
  "online.lobby.leadArena":
    "Your friends got the invitation. Players are spread across the grid, AIs fill in.",
  "online.lobby.leadRace":
    "Your friends got the invitation. Set up the race while they answer.",
  "online.lobby.game": "Game",
  "online.lobby.cc": "Engine class",
  "online.lobby.laps": "Laps",
  "online.lobby.items": "Items",
  "online.lobby.ai": "AI",
  "online.lobby.yes": "Yes",
  "online.lobby.no": "No",
  "online.lobby.fill": "Fill up to {n}",
  "online.lobby.none": "None",
  "online.lobby.startIn": "Start in",
  "online.lobby.early":
    "If everyone answers sooner, the race starts right away.",
  "online.lobby.go": "Start now",
  "online.lobby.cancelArena": "Cancel the game",
  "online.lobby.cancelRace": "Cancel the race",
  "online.lobby.grid": "Starting grid",
  "online.lobby.places": "{n} spots",
  "online.lobby.ready": "Ready",
  "online.lobby.readyAny": "Ready",
  "online.lobby.ais": "{n} AI, run on your console",
  "online.lobby.foot":
    "Automatic start in {n} s. Those who don't answer stay on the island.",
  "online.lobby.subHost": "You · host",
  "online.lobby.subYes": "Accepted",
  "online.lobby.subNo": "Stays on the island",
  "online.lobby.subWait": "Answering…",

  // ---- The host lost ----
  "online.lost.title": "{name} isn't answering",
  "online.lost.waitArena":
    "Waiting for them to come back: they're running the arena game.",
  "online.lost.waitRide": "Waiting for them to come back. You can keep riding.",
  "online.lost.noteArena":
    "No news within {n} s, the arena game stops: you go back to the island, solo, with your own time and weather.",
  "online.lost.noteRide":
    "No news within {n} s, the game ends: you stay on the island, solo, with your own time and weather.",
  "online.lost.quit": "Leave the game now",

  // ---- The emotes ----
  "online.emotes": "Emotes",
  "online.emotes.close": "Close the emotes",
  "online.emote.hi": "Hi",
  "online.emote.gg": "GG",
  "online.emote.lol": "LOL",
  "online.emote.wow": "Wow",
  "online.emote.fire": "On fire",
  "online.emote.race": "Race?",

  // ---- The game's messages (under the minimap) ----
  "online.toast.proposed": "Suggestion sent to {host}: {name}",
  "online.toast.cancelledArena": "{host} cancelled the arena game",
  "online.toast.cancelledRace": "{host} cancelled the race",
  "online.toast.declined": "{host} can't right now",
  "online.toast.endedArena": "{host} ended the arena game · back to the island",
  "online.toast.endedRace": "{host} ended the race · back to the island",
  "online.toast.stays": "{name} stays on the island",
  "online.toast.emote": "{name}: {icon} {label}",
  "online.toast.hostBack": "{host} is back · the game goes on",
  "online.toast.joined": "{name} joined the game",
  "online.toast.backKart": "{name} is back and takes their kart again",
  "online.toast.backPlace": "{name} is back and takes their spot again",
  "online.toast.lostAi": "{name} isn't answering: an AI drives their kart",
  "online.toast.left": "{name} left the game",
  "online.toast.kicked": "{name} was removed from the game",
  "online.toast.lost": "{name} lost the connection",
  "online.toast.thenArena": "arena game over, back to the island",
  "online.toast.thenSolo": "you carry on solo",
  "online.toast.hostClosed": "{host} closed the game · {then}",
  "online.toast.hostGone": "Game over: {host} didn't come back · {then}",
  "online.toast.hostSilent": "Game over: {host} isn't answering · {then}",
  "online.toast.kickedMe": "{host} removed you from the game · {then}",
  "online.toast.networkThen": "The game closed: network lost · {then}",
  "online.toast.network": "The game closed: network lost",
  "online.toast.closed": "Game closed · {then}",
  "online.toast.leftMe": "You left the game · {then}",
};
