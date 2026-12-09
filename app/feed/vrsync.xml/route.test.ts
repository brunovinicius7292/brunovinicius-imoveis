// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarSupabaseFake, SupabaseFake } from "@/test/fakeSupabaseClient";

let fake: SupabaseFake;
vi.mock("@supabase/supabase-js", () => ({ createClient: () => fake.client }));

import { GET } from "@/app/feed/vrsync.xml/route";

beforeEach(() => {
  fake = criarSupabaseFake();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /feed/vrsync.xml", () => {
  it("responde XML em UTF-8, com cache de 1 hora e noindex", async () => {
    vi.stubEnv("VRSYNC_EMAIL", "contato@exemplo.com.br");
    const resposta = await GET();
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("Content-Type")).toBe("application/xml; charset=utf-8");
    expect(resposta.headers.get("Cache-Control")).toBe("public, max-age=3600, s-maxage=3600");
    expect(resposta.headers.get("X-Robots-Tag")).toBe("noindex");
    const corpo = await resposta.text();
    expect(corpo.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(corpo).toContain("<ListingDataFeed");
  });

  it("sem VRSYNC_EMAIL responde 503 sem cache", async () => {
    vi.stubEnv("VRSYNC_EMAIL", "");
    const resposta = await GET();
    expect(resposta.status).toBe(503);
    expect(resposta.headers.get("Cache-Control")).toBe("no-store");
    expect(resposta.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(await resposta.text()).toContain("VRSYNC_EMAIL");
  });
});
