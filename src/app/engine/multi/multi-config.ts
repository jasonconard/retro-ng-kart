/**
 * The online game's settings, in one place: the signalling server (PeerJS's free
 * cloud one by default), the prefix of the host's PeerJS id, the number of players,
 * the network's rhythms.
 */

/** The PeerJS server the players meet on (only the handshake: the game is peer to peer) */
export const PEER_SERVER = {
  host: "0.peerjs.com",
  port: 443,
  path: "/",
  secure: true,
} as const;

/**
 * The relay's credentials (TURN, Cloudflare): asked to our Worker
 * (tools/turn-worker/worker.js) before a party opens. Two players who can't reach
 * each other straight (4G, most boxes) talk through the relay.
 * Empty: no relay, only the straight links (STUN).
 */
export const ICE_ENDPOINT =
  "https://retro-ng-kart-turn.conard-jason.workers.dev/";

/** No answer from the Worker: the straight links only */
export const FALLBACK_ICE: RTCIceServer[] = [
  { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] },
];

/** The Worker's credentials kept this long, then asked again (ms; they last 6 h) */
export const ICE_KEEP = 4 * 60 * 60 * 1000;
/** ...and awaited at most this long (ms) */
export const ICE_TIMEOUT = 5000;

/**
 * The host's PeerJS id is this prefix and the party's code (the cloud server is
 * shared by every PeerJS app: the prefix keeps the game's codes apart)
 */
export const PEER_PREFIX = "retro-ng-kart-v1-";

/** Players in a party, the host included */
export const MAX_PLAYERS = 4;

/** A kart's state sent this often (Hz), at least every KART_KEEP_ALIVE ms standing still */
export const KART_RATE = 15;
export const KART_KEEP_ALIVE = 1000;

/** The host's clock and weather sent this often (ms) */
export const WORLD_EVERY = 2000;
/** The host pings every guest this often (ms) */
export const PING_EVERY = 2000;
/**
 * Nothing heard from a guest for this long (its kart comes every second at least,
 * its pong every 2 s): lost on the host's side, at once told to the others (an AI
 * takes its kart in a race); close to HOST_SILENT, so both sides see it (ms)
 */
export const LOST_AFTER = 8000;
/** Connecting (to the server, then to the host) gives up after this long (ms) */
export const CONNECT_TIMEOUT = 15_000;

/**
 * A guest hears nothing from its host for this long (its pings come every 2 s), or
 * its link is cut without a « close »: the host is lost. The guest then tries to
 * reach it again (the same code) for RECONNECT_WINDOW, a try every RECONNECT_EVERY
 * (each given RECONNECT_TRY at most), before its party ends (ms)
 */
export const HOST_SILENT = 6000;
export const RECONNECT_WINDOW = 30_000;
export const RECONNECT_EVERY = 2500;
export const RECONNECT_TRY = 8000;
/** A guest lost: its place (its id, its colour) kept this long for its return (ms) */
export const RETURN_WINDOW = 45_000;
/**
 * The party's timers stopped this long (the app in the background, a phone's
 * screen locked): nobody counted lost for that time, everyone given its chance (ms)
 */
export const FROZEN_GAP = 4000;

/** The remote karts drawn this far in the past (ms): smooth between two states */
export const INTERP_DELAY = 120;
/** ...and carried on at most this long past the last state heard (ms) */
export const EXTRAPOLATE_MAX = 150;

/** A pause longer than this: the kart shown away to the others (ms) */
export const LONG_PAUSE = 20_000;

/** The pseudo: kept on the device, this long at most */
export const NAME_KEY = "retro-ng-kart.multi.name.v1";
export const NAME_MAX = 12;
