import { IceServers, validServers } from "./ice-servers";
import { FALLBACK_ICE, ICE_KEEP } from "./multi-config";

const RELAY = {
  iceServers: [
    { urls: ["stun:stun.cloudflare.com:3478"] },
    {
      urls: ["turn:turn.cloudflare.com:3478?transport=udp"],
      username: "u",
      credential: "c",
    },
  ],
};

function answer(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

describe("IceServers", () => {
  it("gives the Worker's servers, then keeps them a while", async () => {
    let asked = 0;
    let now = 0;
    const ice = new IceServers(
      "https://turn.example",
      () => {
        asked++;
        return answer(RELAY);
      },
      () => now
    );
    expect(await ice.get()).toEqual(RELAY.iceServers);
    now = ICE_KEEP - 1;
    await ice.get();
    expect(asked).toBe(1);
    now = ICE_KEEP + 1;
    await ice.get();
    expect(asked).toBe(2);
  });

  it("falls back on the straight links when the Worker fails", async () => {
    const down = new IceServers("https://turn.example", () =>
      Promise.reject(new Error("offline"))
    );
    expect(await down.get()).toBe(FALLBACK_ICE);
    const refused = new IceServers("https://turn.example", () =>
      answer({ error: "origin" }, 403)
    );
    expect(await refused.get()).toBe(FALLBACK_ICE);
    const none = new IceServers("", () => answer(RELAY));
    expect(await none.get()).toBe(FALLBACK_ICE);
  });

  it("refuses a malformed answer", () => {
    expect(validServers(null)).toBeNull();
    expect(validServers({ iceServers: [] })).toBeNull();
    expect(validServers({ iceServers: [{ urls: 3 }] })).toBeNull();
    expect(validServers(RELAY)).toEqual(RELAY.iceServers);
  });
});
