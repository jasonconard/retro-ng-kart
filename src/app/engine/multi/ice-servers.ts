import {
  FALLBACK_ICE,
  ICE_ENDPOINT,
  ICE_KEEP,
  ICE_TIMEOUT,
} from "./multi-config";

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/**
 * The ICE servers a party opens with: the relay's credentials from our Worker,
 * kept a while; without an answer, the straight links only (never a dead relay).
 */
export class IceServers {
  private kept: { servers: RTCIceServer[]; at: number } | null = null;

  constructor(
    private readonly endpoint: string = ICE_ENDPOINT,
    private readonly fetcher: Fetcher = (url, init) => fetch(url, init),
    private readonly now: () => number = () => Date.now()
  ) {}

  async get(): Promise<RTCIceServer[]> {
    if (this.kept && this.now() - this.kept.at < ICE_KEEP) {
      return this.kept.servers;
    }
    const servers = await this.ask();
    if (servers) {
      this.kept = { servers, at: this.now() };
      return servers;
    }
    return FALLBACK_ICE;
  }

  private async ask(): Promise<RTCIceServer[] | null> {
    if (!this.endpoint) {
      return null;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ICE_TIMEOUT);
    try {
      const response = await this.fetcher(this.endpoint, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) {
        return null;
      }
      return validServers(await response.json());
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** The Worker's answer checked: a list of servers, each with its urls */
export function validServers(body: unknown): RTCIceServer[] | null {
  const list = (body as { iceServers?: unknown } | null)?.iceServers;
  if (!Array.isArray(list) || list.length === 0) {
    return null;
  }
  const ok = list.every((server: unknown) => {
    const urls = (server as RTCIceServer | null)?.urls;
    return (
      typeof urls === "string" ||
      (Array.isArray(urls) && urls.every((url) => typeof url === "string"))
    );
  });
  return ok ? (list as RTCIceServer[]) : null;
}
