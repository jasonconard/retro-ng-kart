import {
  EndpointError,
  LinkEnd,
  LinkHandlers,
  MultiEndpoint,
  MultiLink,
  MultiTransport,
  TransportError,
} from "../multi-transport";

/**
 * A fake network in memory, for the tests: endpoints by id, links between them, the
 * messages queued until `flush()` (nothing is delivered on its own: the tests decide
 * when). `cut()` drops a link without telling either side (a lost player).
 */
export class MemoryNetwork {
  private readonly endpoints = new Map<string, MemoryEndpoint>();
  private queue: (() => void)[] = [];
  /** The server down: no endpoint can open */
  down = false;
  private next = 1;

  transport(): MultiTransport {
    return {
      open: (id) => {
        if (this.down) {
          return Promise.reject(new TransportError("network"));
        }
        const name = id ?? `peer-${this.next++}`;
        if (this.endpoints.has(name)) {
          return Promise.reject(new TransportError("taken"));
        }
        const endpoint = new MemoryEndpoint(this, name);
        this.endpoints.set(name, endpoint);
        return Promise.resolve(endpoint);
      },
    };
  }

  has(id: string): boolean {
    return this.endpoints.has(id);
  }

  /** Delivers everything queued (and what that sends in turn) */
  flush() {
    for (let round = 0; round < 1000 && this.queue.length > 0; round++) {
      const queue = this.queue;
      this.queue = [];
      for (const deliver of queue) {
        deliver();
      }
    }
  }

  later(deliver: () => void) {
    this.queue.push(deliver);
  }

  /** @internal */
  find(id: string): MemoryEndpoint | undefined {
    return this.endpoints.get(id);
  }

  /** @internal */
  remove(endpoint: MemoryEndpoint) {
    if (this.endpoints.get(endpoint.id) === endpoint) {
      this.endpoints.delete(endpoint.id);
    }
  }
}

class MemoryLink implements MultiLink {
  open = false;
  other: MemoryLink | null = null;
  private handlers: LinkHandlers = {};
  private ended = false;
  /** Cut: nothing goes through any more, nobody is told */
  cut = false;

  constructor(private readonly network: MemoryNetwork) {}

  listen(handlers: LinkHandlers) {
    this.handlers = handlers;
  }

  send(text: string) {
    const other = this.other;
    if (!this.open || !other || this.cut) {
      return;
    }
    this.network.later(() => {
      if (other.open && !other.cut) {
        other.handlers.message?.(text);
      }
    });
  }

  close() {
    if (this.ended) {
      return;
    }
    this.end("closed");
    const other = this.other;
    if (other && !this.cut) {
      this.network.later(() => other.end("closed"));
    }
  }

  /** @internal */
  opened() {
    this.open = true;
    this.handlers.open?.();
  }

  /** @internal */
  end(why: LinkEnd) {
    if (this.ended) {
      return;
    }
    this.ended = true;
    this.open = false;
    this.handlers.close?.(why);
  }
}

class MemoryEndpoint implements MultiEndpoint {
  private linkHandler: ((link: MultiLink) => void) | null = null;
  private errorHandler: ((error: EndpointError) => void) | null = null;
  readonly links: MemoryLink[] = [];
  private destroyed = false;

  constructor(
    private readonly network: MemoryNetwork,
    readonly id: string
  ) {}

  connect(id: string): MultiLink {
    const mine = new MemoryLink(this.network);
    this.links.push(mine);
    this.network.later(() => {
      const target = this.network.find(id);
      if (!target || this.destroyed) {
        mine.end("unavailable");
        return;
      }
      const theirs = new MemoryLink(this.network);
      target.links.push(theirs);
      mine.other = theirs;
      theirs.other = mine;
      target.linkHandler?.(theirs);
      theirs.opened();
      mine.opened();
    });
    return mine;
  }

  onLink(handler: (link: MultiLink) => void) {
    this.linkHandler = handler;
  }

  onError(handler: (error: EndpointError) => void) {
    this.errorHandler = handler;
  }

  /** The server lost (tests) */
  fail(error: EndpointError) {
    this.errorHandler?.(error);
  }

  /** Every link of this endpoint dropped silently (a player lost) */
  cutAll() {
    for (const link of this.links) {
      link.cut = true;
      if (link.other) {
        link.other.cut = true;
      }
    }
  }

  destroy() {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    for (const link of this.links) {
      link.close();
    }
    this.network.remove(this);
  }
}

export type { MemoryEndpoint };
