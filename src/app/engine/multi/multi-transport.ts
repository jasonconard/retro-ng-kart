/**
 * What the online game needs from the network, whatever carries it: PeerJS
 * (peer-transport.ts, loaded only when a party is created or joined) or, in the
 * tests, a fake one in memory (testing/memory-transport.ts).
 */

/** Why a link was closed: by either side, or never opened (no such peer) */
export type LinkEnd = "closed" | "unavailable" | "failed";

export interface LinkHandlers {
  open?: () => void;
  message?: (text: string) => void;
  close?: (end: LinkEnd) => void;
}

/** A link to another player (a guest to the host, the host to a guest) */
export interface MultiLink {
  readonly open: boolean;
  /** The handlers (set once, before it opens) */
  listen(handlers: LinkHandlers): void;
  send(text: string): void;
  close(): void;
}

/** Why the endpoint failed: its id taken, no server, anything else */
export type EndpointError = "taken" | "network" | "other";

/** This player's place on the network: where links come in, where they go from */
export interface MultiEndpoint {
  readonly id: string;
  /** A link to another endpoint (its id) */
  connect(id: string): MultiLink;
  /** The links coming in (the host's guests) */
  onLink(handler: (link: MultiLink) => void): void;
  /** Lost the server, after it opened (the links may stay) */
  onError(handler: (error: EndpointError) => void): void;
  /** The app shown again: the server found again at once if it was lost */
  wake?(): void;
  destroy(): void;
}

export class TransportError extends Error {
  constructor(readonly kind: EndpointError) {
    super(kind);
  }
}

export interface MultiTransport {
  /**
   * An endpoint with this id (null: any): resolved once usable, rejected with a
   * TransportError (its id taken, the server unreachable)
   */
  open(id: string | null): Promise<MultiEndpoint>;
}
