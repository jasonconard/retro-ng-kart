/**
 * Retro NG Kart: the TURN relay's credentials, for the online game.
 *
 * A Cloudflare Worker (no dependency): the game asks it for short-lived ICE servers
 * before opening a party. The TURN key's secret stays here, never in the game.
 *
 * Settings of the Worker (Settings > Variables and Secrets):
 * - TURN_KEY_ID      (text):   the TURN key's id (Realtime > TURN Server)
 * - TURN_KEY_SECRET  (secret): the TURN key's secret, shown once at its creation
 *
 * Only the game's pages may ask (ALLOWED_ORIGINS, and any localhost for the dev).
 */

const ALLOWED_ORIGINS = ["https://jasonconard.github.io"];

/** The credentials last this long (s): longer than a party */
const TTL = 6 * 60 * 60;

function allowed(origin) {
  if (!origin) {
    return false;
  }
  if (ALLOWED_ORIGINS.includes(origin)) {
    return true;
  }
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      /^192\.168\.\d+\.\d+$/.test(hostname) ||
      /^10\.\d+\.\d+\.\d+$/.test(hostname)
    );
  } catch {
    return false;
  }
}

function reply(body, status, origin) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...(origin
        ? {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "GET, OPTIONS",
            Vary: "Origin",
          }
        : {}),
    },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (!allowed(origin)) {
      return reply({ error: "origin" }, 403, null);
    }
    if (request.method === "OPTIONS") {
      return reply(null, 204, origin);
    }
    if (request.method !== "GET") {
      return reply({ error: "method" }, 405, origin);
    }
    // (a space or a line break pasted with the values: ignored)
    const keyId = String(env.TURN_KEY_ID ?? "").trim();
    const secret = String(env.TURN_KEY_SECRET ?? "").trim();
    if (!keyId || !secret) {
      return reply({ error: "settings" }, 500, origin);
    }
    const response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: TTL }),
      }
    );
    if (!response.ok) {
      return reply({ error: "turn", status: response.status }, 502, origin);
    }
    const { iceServers } = await response.json();
    return reply({ iceServers }, 200, origin);
  },
};
