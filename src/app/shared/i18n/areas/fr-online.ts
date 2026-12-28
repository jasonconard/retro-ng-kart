/** Les textes français de l'interface : partie « online » (fusionnés dans fr.ts) */
export const FR_ONLINE = {
  // ---- Jouer à plusieurs : l'accueil ----
  "online.choice.eyebrow": "Pas encore en ligne",
  "online.choice.title": "Jouer à plusieurs",
  "online.name.label": "Ton pseudo",
  "online.name.wanted":
    "Choisis d'abord un pseudo : il s'affiche au-dessus de ton kart.",
  "online.create.title": "Créer une partie",
  "online.create.text":
    "Tu es l'hôte : ton île, ton heure, ta météo. Tu reçois un code et un QR code à partager.",
  "online.create.opening": "Ouverture…",
  "online.create.open": "Ouvrir ma partie",
  "online.join.title": "Rejoindre une partie",
  "online.join.cardText":
    "Tape le code que ton ami voit sur son écran, ou scanne son QR code avec l'appareil photo.",
  "online.join.go": "Rejoindre",
  "online.join.qrAria": "Rejoindre avec un QR code",
  "online.code.label": "Code de la partie",
  "online.code.aria": "Code de la partie (6 caractères)",
  "online.step.server": "Serveur de rencontre",
  "online.step.host": "Recherche de la partie",
  "online.step.welcome": "Connexion à l'hôte",
  "online.step.welcomeHost": "Connexion à {name}, l'hôte",
  "online.step.done": "Arrivée sur l'île, là où tu es",
  "online.qrHelp":
    "Scanne le QR code de ton ami avec l'appareil photo de ton téléphone ou de ta tablette : le lien ouvre le jeu et rejoint sa partie.",
  "online.qrHelpPaste":
    "Scanne le QR code de ton ami avec l'appareil photo de ton téléphone ou de ta tablette : le lien ouvre le jeu et rejoint sa partie. Un lien copié se colle aussi dans les cases.",
  "online.connecting": "Connexion…",
  "online.perk.players": "Jusqu'à 4 joueurs",
  "online.perk.direct": "Connexion directe entre appareils",
  "online.perk.account": "Pas de compte à créer",
  "online.retry": "Réessayer",
  "online.back": "Retour",
  "online.cancel": "Annuler",
  "online.later": "Plus tard",

  // ---- La partie de l'hôte ----
  "online.pill": "En ligne",
  "online.host.where": "Tu es l'hôte · Île n°1 · {biome} · {clock}",
  "online.host.title": "Ta partie est ouverte",
  "online.host.lead":
    "Donne ce code à tes amis. Ils arrivent sur ton île là où ils étaient, avec ton heure et ta météo.",
  "online.host.copy": "Copier le lien",
  "online.host.copied": "Lien copié",
  "online.host.share": "Partager",
  "online.host.shareText": "Rejoins ma partie sur l'île : code {code}",
  "online.host.qrAria": "QR code du lien de la partie",
  "online.host.scan": "Scanne pour rejoindre",
  "online.clockWeather": "Heure et météo",
  "online.host.yours": "Les tiennes · {clock}",
  "online.host.noteGames":
    "Courses et jeux d'arène à plusieurs : l'hôte entre sur un circuit ou dans une arène, les autres sont invités. Un invité peut le lui proposer.",
  "online.host.noteEmotes":
    "Émoticônes : T puis 1 à 6 au clavier, clic du stick droit à la manette, bouton près de FREIN au tactile.",
  "online.players": "Joueurs",
  "online.hostBadge": "Hôte",
  "online.itsYou": "C'est toi",
  "online.you": "Toi",
  "online.kick": "Retirer {name}",
  "online.freeSlot": "Place libre · en attente d'un ami",
  "online.host.sideNote":
    "La partie reste ouverte pendant que tu roules. Le × retire un joueur.",
  "online.ride": "Rouler sur l'île",
  "online.closeParty": "Fermer la partie",
  "online.backToPause": "Retour à la pause",
  "online.sub.race": "{driver} · en course",
  "online.sub.arena": "{driver} · en arène",
  "online.sub.away": "{driver} · en pause",

  // ---- Rejoindre (l'invité) ----
  "online.guest": "Invité",
  "online.noName": "Sans pseudo",
  "online.join.inside": "Tu es dans la partie",
  "online.join.lead": "Tape le code que ton ami voit sur son écran.",
  "online.or": "ou",
  "online.paste": "Coller un lien",
  "online.qrAsk": "Un QR code ?",
  "online.preview.label": "La partie",
  "online.preview.partyOf": "Partie de {name}",
  "online.preview.count": "{n} joueurs sur {max}",
  "online.preview.clock": "{clock}, celles de {host}",
  "online.version": "Version",
  "online.preview.version": "{version}, comme toi",
  "online.preview.note":
    "Ton heure et ta météo sont celles de {host}. Les tiennes reviennent quand tu quittes la partie.",
  "online.preview.codeRule":
    "Le code a 6 caractères, lettres et chiffres, sans O, 0, I ni 1.",
  "online.preview.arrive":
    "En arrivant, ton heure et ta météo deviennent celles de l'hôte. Les tiennes reviennent quand tu quittes la partie.",
  "online.leave": "Quitter la partie",

  // ---- Les erreurs ----
  "online.friend": "ton ami",
  "online.Friend": "Ton ami",
  "online.error.title": "Connexion impossible",
  "online.error.serverRetry":
    "Le serveur de rencontre ne répond pas. Vérifie ta connexion à Internet, puis réessaie.",
  "online.error.network":
    "Le serveur de rencontre ne répond pas. Vérifie ta connexion à Internet.",
  "online.error.blocked":
    "Le réseau bloque la connexion entre vos appareils. Essaie en Wi-Fi, ou demande à ton ami de relancer sa partie.",
  "online.error.unavailable": "Code introuvable",
  "online.error.unavailableText":
    "Aucune partie ouverte avec ce code. Vérifie les lettres, ou demande à ton ami si sa partie est toujours ouverte.",
  "online.error.fixCode": "Corriger le code",
  "online.error.full": "Partie complète",
  "online.error.fullText":
    "La partie de {host} a déjà {max} joueurs. Une place se libère quand quelqu'un part.",
  "online.error.version": "Mets le jeu à jour",
  "online.error.versionNewer":
    "{host} joue avec une version plus récente. Les deux jeux doivent avoir la même version pour rouler ensemble.",
  "online.error.versionOlder":
    "{host} joue avec une version plus ancienne. Les deux jeux doivent avoir la même version pour rouler ensemble.",
  "online.error.versionRestart":
    "Si la mise à jour ne vient pas tout de suite, ferme et rouvre le jeu.",
  "online.error.versionTheirs":
    "C'est toi le plus récent : c'est {host} qui doit mettre à jour.",
  "online.error.update": "Mettre à jour et redémarrer",

  // ---- Une course ou une partie d'arène lancée (invitation, proposition) ----
  "online.line.hearts": "{n} cœurs",
  "online.line.heart": "{n} cœur",
  "online.line.minutes": "{n} min",
  "online.line.noLimit": "sans limite de temps",
  "online.line.crazy": "objets fous",
  "online.line.items": "objets",
  "online.line.noItems": "sans objets",
  "online.line.ai": "IA pour compléter",
  "online.line.noAi": "sans IA",
  "online.line.lap": "{n} tour",
  "online.line.laps": "{n} tours",
  "online.game.battle": "Bataille",
  "online.game.survival": "Survie",
  "online.game.bomb": "Bombe",
  "online.game.virus": "Épidémie",
  "online.game.zone": "Zone",
  "online.game.flag": "Drapeau",
  "online.game.paint": "Peinture",
  "online.game.destruction": "Destruction",
  "online.call.launchesArena": "{host} lance une partie d'arène",
  "online.call.launchesRace": "{host} lance une course",
  "online.call.notedArena":
    "C'est noté : départ dans {n} s, on te téléporte dans l'arène.",
  "online.call.notedRace":
    "C'est noté : départ dans {n} s, on te téléporte sur la grille.",
  "online.call.yes": "Je viens",
  "online.call.stay": "Rester sur l'île",
  "online.call.enter": "Entrée",
  "online.call.note":
    "Sans réponse, tu restes sur l'île. On te téléporte au départ si tu viens.",
  "online.call.leaves": "{name} · part",
  "online.call.comes": "{name} · je viens",
  "online.call.accepted": "{name} · a accepté",
  "online.call.stays": "{name} · reste sur l'île",
  "online.call.unknown": "{name} · ?",
  "online.proposal.from": "Proposition de {name}",
  "online.proposal.atArena": "{name} est à l'entrée de l'arène",
  "online.proposal.atCircuit": "{name} est à l'entrée du circuit",
  "online.proposal.onIsle": "{name} veut courir sur ton île",
  "online.proposal.distance": "à {distance} de toi",
  "online.proposal.yes": "On y va tous",
  "online.proposal.no": "Pas maintenant",
  "online.proposal.noteArena":
    "Si tu acceptes, tu règles la partie d'arène, puis chacun reçoit l'invitation.",
  "online.proposal.noteRace":
    "Si tu acceptes, chacun reçoit l'invitation et tu règles la course au départ.",

  // ---- Le salon de l'hôte ----
  "online.lobby.arena": "Arène à plusieurs",
  "online.lobby.race": "Course à plusieurs",
  "online.lobby.where": "Entrée de {name}",
  "online.lobby.leadArena":
    "Tes amis ont reçu l'invitation. Les joueurs sont répartis sur la grille, les IA complètent.",
  "online.lobby.leadRace":
    "Tes amis ont reçu l'invitation. Règle la course pendant qu'ils répondent.",
  "online.lobby.game": "Partie",
  "online.lobby.cc": "Cylindrée",
  "online.lobby.laps": "Tours",
  "online.lobby.items": "Objets",
  "online.lobby.ai": "IA",
  "online.lobby.yes": "Oui",
  "online.lobby.no": "Non",
  "online.lobby.fill": "Compléter à {n}",
  "online.lobby.none": "Aucune",
  "online.lobby.startIn": "Départ dans",
  "online.lobby.early":
    "Si tout le monde répond avant, le départ est donné tout de suite.",
  "online.lobby.go": "Partir maintenant",
  "online.lobby.cancelArena": "Annuler la partie",
  "online.lobby.cancelRace": "Annuler la course",
  "online.lobby.grid": "Grille de départ",
  "online.lobby.places": "{n} places",
  "online.lobby.ready": "Prêt",
  "online.lobby.readyAny": "Prêt·e",
  "online.lobby.ais": "{n} IA, calculées sur ta console",
  "online.lobby.foot":
    "Départ automatique dans {n} s. Ceux qui ne répondent pas restent sur l'île.",
  "online.lobby.subHost": "Toi · hôte",
  "online.lobby.subYes": "A accepté",
  "online.lobby.subNo": "Reste sur l'île",
  "online.lobby.subWait": "Répond…",

  // ---- L'hôte perdu ----
  "online.lost.title": "{name} ne répond plus",
  "online.lost.waitArena":
    "On attend son retour : c'est lui qui mène la partie d'arène.",
  "online.lost.waitRide": "On attend son retour. Tu peux continuer à rouler.",
  "online.lost.noteArena":
    "Sans nouvelles dans {n} s, la partie d'arène s'arrête : tu reviens sur l'île, en solo, avec ton heure et ta météo.",
  "online.lost.noteRide":
    "Sans nouvelles dans {n} s, la partie se termine : tu restes sur l'île, en solo, avec ton heure et ta météo.",
  "online.lost.quit": "Quitter la partie maintenant",

  // ---- Les émoticônes ----
  "online.emotes": "Émoticônes",
  "online.emotes.close": "Fermer les émoticônes",
  "online.emote.hi": "Salut",
  "online.emote.gg": "GG",
  "online.emote.lol": "Mdr",
  "online.emote.wow": "Waouh",
  "online.emote.fire": "En feu",
  "online.emote.race": "Course ?",

  // ---- Les messages de la partie (sous la minicarte) ----
  "online.toast.proposed": "Proposition envoyée à {host} : {name}",
  "online.toast.cancelledArena": "{host} a annulé la partie d'arène",
  "online.toast.cancelledRace": "{host} a annulé la course",
  "online.toast.declined": "{host} ne peut pas maintenant",
  "online.toast.endedArena":
    "{host} a clos la partie d'arène · retour sur l'île",
  "online.toast.endedRace": "{host} a clos la course · retour sur l'île",
  "online.toast.stays": "{name} reste sur l'île",
  "online.toast.emote": "{name} : {icon} {label}",
  "online.toast.hostBack": "{host} est de retour · la partie reprend",
  "online.toast.joined": "{name} a rejoint la partie",
  "online.toast.backKart": "{name} est revenu : il reprend son kart",
  "online.toast.backPlace": "{name} est revenu : il reprend sa place",
  "online.toast.lostAi": "{name} ne répond plus : une IA conduit son kart",
  "online.toast.left": "{name} a quitté la partie",
  "online.toast.kicked": "{name} a été retiré de la partie",
  "online.toast.lost": "{name} a perdu la connexion",
  "online.toast.thenArena": "fin de la partie d'arène, retour sur l'île",
  "online.toast.thenSolo": "tu continues en solo",
  "online.toast.hostClosed": "{host} a fermé la partie · {then}",
  "online.toast.hostGone": "Partie terminée : {host} n'est pas revenu · {then}",
  "online.toast.hostSilent": "Partie terminée : {host} ne répond plus · {then}",
  "online.toast.kickedMe": "{host} t'a retiré de la partie · {then}",
  "online.toast.networkThen": "La partie s'est fermée : réseau perdu · {then}",
  "online.toast.network": "La partie s'est fermée : réseau perdu",
  "online.toast.closed": "Partie fermée · {then}",
  "online.toast.leftMe": "Tu as quitté la partie · {then}",
} as const;
