import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

const SOURCE = readFileSync(path.resolve(import.meta.dirname, "../../public/sw.js"), "utf8");

type Handler = (e: unknown) => void;

/** Runs public/sw.js against a fake worker scope registered as /sw.js?v=<version>. */
function loadWorker(version: string, existingCaches: string[] = []) {
  const handlers: Record<string, Handler> = {};
  const stores = new Map<string, Map<string, string>>(existingCaches.map((k) => [k, new Map()]));
  const caches = {
    open: vi.fn(async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        add: async (url: string) => void store.set(url, `body of ${url}`),
        addAll: async (urls: string[]) => urls.forEach((u) => store.set(u, `body of ${u}`)),
        put: async (req: { url: string }, res: string) => void store.set(req.url, res),
      };
    }),
    keys: async () => [...stores.keys()],
    delete: vi.fn(async (name: string) => stores.delete(name)),
    match: async (req: string | { url: string }) => {
      const key = typeof req === "string" ? req : new URL(req.url).pathname;
      for (const s of stores.values()) if (s.has(key)) return s.get(key);
      return undefined;
    },
  };
  const self = {
    location: new URL(`https://app.test/sw.js?v=${version}`),
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  };
  const fetch = vi.fn();
  vm.runInNewContext(SOURCE, { self, caches, fetch, URL, Promise });
  const fire = async (type: string, extra: object = {}) => {
    let waited: Promise<unknown> | undefined;
    let responded: Promise<unknown> | undefined;
    handlers[type]({ ...extra, waitUntil: (p: Promise<unknown>) => (waited = p), respondWith: (p: Promise<unknown>) => (responded = p) });
    await waited;
    return responded;
  };
  return { stores, fetch, fire };
}

describe("service worker", () => {
  it("names its cache after the deploy and precaches the offline page", async () => {
    const w = loadWorker("abc123");
    await w.fire("install");
    expect([...w.stores.keys()]).toEqual(["vhy-abc123"]);
    expect(w.stores.get("vhy-abc123")!.has("/offline.html")).toBe(true);
  });

  it("deletes the caches of earlier deploys on activate", async () => {
    const w = loadWorker("new", ["vhy-static-v1", "vhy-old"]);
    await w.fire("install");
    await w.fire("activate");
    expect([...w.stores.keys()]).toEqual(["vhy-new"]);
  });

  it("shows the offline page when a navigation fails", async () => {
    const w = loadWorker("v1");
    await w.fire("install");
    w.fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    const request = { url: "https://app.test/lich", method: "GET", mode: "navigate" };
    const res = await w.fire("fetch", { request });
    expect(res).toBe("body of /offline.html");
  });

  it("leaves other requests alone", async () => {
    const w = loadWorker("v1");
    const res = await w.fire("fetch", { request: { url: "https://app.test/api/export", method: "GET", mode: "cors" } });
    expect(res).toBeUndefined();
  });
});
