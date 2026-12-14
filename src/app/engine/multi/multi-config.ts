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
/** Nothing heard from a player (or from the host) for this long: lost (ms) */
export const LOST_AFTER = 20_000;
/** Connecting (to the server, then to the host) gives up after this long (ms) */
export const CONNECT_TIMEOUT = 15_000;

/** The remote karts drawn this far in the past (ms): smooth between two states */
export const INTERP_DELAY = 120;
/** ...and carried on at most this long past the last state heard (ms) */
export const EXTRAPOLATE_MAX = 150;

/** A pause longer than this: the kart shown away to the others (ms) */
export const LONG_PAUSE = 20_000;

/** The pseudo: kept on the device, this long at most */
export const NAME_KEY = "retro-ng-kart.multi.name.v1";
export const NAME_MAX = 12;
