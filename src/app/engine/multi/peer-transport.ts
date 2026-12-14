import type { DataConnection, Peer, PeerError } from "peerjs";
import { IceServers } from "./ice-servers";
import { CONNECT_TIMEOUT, PEER_SERVER } from "./multi-config";
import {
  EndpointError,
  LinkEnd,
  LinkHandlers,
  MultiEndpoint,
  MultiLink,
  MultiTransport,
  TransportError,
} from "./multi-transport";

/**
 * The network over PeerJS: its server only introduces the players (WebRTC), the
 * messages then go straight from one to the other. PeerJS is loaded here, at the
 * first party created or joined (never in the game's first download).
 */
export class PeerTransport implements MultiTransport {
  constructor(private readonly ice = new IceServers()) {}

  async open(id: string | null): Promise<MultiEndpoint> {
    const [{ Peer }, iceServers] = await Promise.all([
      import("peerjs"),
      this.ice.get(),
    ]);
    return new Promise<MultiEndpoint>((resolve, reject) => {
      // (our own servers: PeerJS's default relay is gone)
      const options = { ...PEER_SERVER, debug: 0, config: { iceServers } };
      const peer = id ? new Peer(id, options) : new Peer(options);
      let settled = false;
      const timer = setTimeout(() => fail("network"), CONNECT_TIMEOUT);
      const fail = (kind: EndpointError) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        peer.destroy();
        reject(new TransportError(kind));
      };
      peer.on("open", () => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve(new PeerEndpoint(peer));
      });
      peer.on("error", (error: PeerError<string>) => {
        if (!settled) {
          fail(error.type === "unavailable-id" ? "taken" : errorKind(error));
        }
      });
    });
  }
}

function errorKind(error: PeerError<string>): EndpointError {
  switch (error.type) {
    case "network":
    case "server-error":
    case "socket-error":
    case "socket-closed":
    case "disconnected": {
      return "network";
    }
    case "unavailable-id": {
      return "taken";
    }
    default: {
      return "other";
    }
  }
}

class PeerLink implements MultiLink {
  private handlers: LinkHandlers = {};
  private ended = false;

  constructor(readonly connection: DataConnection) {
    connection.on("open", () => this.handlers.open?.());
    connection.on("data", (data) => {
      if (typeof data === "string") {
        this.handlers.message?.(data);
      }
    });
    connection.on("close", () => this.end("closed"));
    connection.on("error", () => this.end("failed"));
    // (WebRTC's own view of the link: gone, without a word)
    connection.on("iceStateChanged", (state) => {
      if (state === "failed" || state === "closed") {
        this.end("failed");
      }
    });
  }

  get open(): boolean {
    return this.connection.open;
  }

  listen(handlers: LinkHandlers) {
    this.handlers = handlers;
    if (this.connection.open) {
      handlers.open?.();
    }
  }

  send(text: string) {
    if (this.connection.open) {
      try {
        void this.connection.send(text);
      } catch {
        // (closing: the close comes next)
      }
    }
  }

  close() {
    this.connection.close();
    this.end("closed");
  }

  end(why: LinkEnd) {
    if (this.ended) {
      return;
    }
    this.ended = true;
    this.handlers.close?.(why);
  }
}

class PeerEndpoint implements MultiEndpoint {
  private readonly links = new Map<string, PeerLink>();
  private errorHandler: ((error: EndpointError) => void) | null = null;

  constructor(private readonly peer: Peer) {
    // (the server lost: the links stay, the host is found again by its id later)
    peer.on("disconnected", () => {
      setTimeout(() => {
        if (!peer.destroyed && peer.disconnected) {
          peer.reconnect();
        }
      }, 3000);
    });
    peer.on("error", (error: PeerError<string>) => {
      // (no host with that id: the links waiting for it fail)
      if (error.type === "peer-unavailable") {
        for (const link of this.links.values()) {
          if (!link.open) {
            link.end("unavailable");
          }
        }
        return;
      }
      this.errorHandler?.(errorKind(error));
    });
  }

  get id(): string {
    return this.peer.id;
  }

  connect(id: string): MultiLink {
    const connection = this.peer.connect(id, {
      serialization: "raw",
      reliable: true,
    });
    return this.track(connection);
  }

  onLink(handler: (link: MultiLink) => void) {
    this.peer.on("connection", (connection) => handler(this.track(connection)));
  }

  onError(handler: (error: EndpointError) => void) {
    this.errorHandler = handler;
  }

  wake() {
    if (!this.peer.destroyed && this.peer.disconnected) {
      try {
        this.peer.reconnect();
      } catch {
        // (already reconnecting)
      }
    }
  }

  destroy() {
    this.peer.destroy();
    this.links.clear();
  }

  private track(connection: DataConnection): PeerLink {
    const link = new PeerLink(connection);
    this.links.set(connection.connectionId, link);
    connection.on("close", () => this.links.delete(connection.connectionId));
    return link;
  }
}
