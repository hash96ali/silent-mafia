import { describe, expect, it } from "vitest";
import { fetchLogo, isBadgeUrl, logoQueries, searchLogos } from "@/challenge/server/logos";

const badge = (n: string) => `https://r2.thesportsdb.com/images/media/team/badge/${n}.png`;
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

describe("club logos", () => {
  it("only accepts badge images from TheSportsDB", () => {
    expect(isBadgeUrl(badge("abc123"))).toBe(true);
    expect(isBadgeUrl("http://r2.thesportsdb.com/images/media/team/badge/a.png")).toBe(false);
    expect(isBadgeUrl("https://evil.example/images/media/team/badge/a.png")).toBe(false);
    expect(isBadgeUrl(`${badge("a")}?x=1`)).toBe(false);
    expect(isBadgeUrl("https://r2.thesportsdb.com/../etc/passwd")).toBe(false);
  });

  it("turns Arabic names and years into English searches", () => {
    expect(logoQueries("سبورتنغ لشبونة (2002)")[0]).toBe("Sporting CP");
    expect(logoQueries("الهلال")[0]).toBe("Al Hilal SFC");
    expect(logoQueries("Arsenal")).toContain("Arsenal FC");
    expect(logoQueries("  ")).toEqual([]);
  });

  it("keeps football clubs only and stops at the first spelling that finds one", async () => {
    const f = (async (url: string) =>
      json({
        teams: url.includes("Al%20Hilal%20SFC")
          ? [{ strTeam: "Al-Hilal", strCountry: "Saudi Arabia", strSport: "Soccer", strBadge: badge("hilal") }]
          : [
              { strTeam: "Al Hilal Wau", strCountry: "South Sudan", strSport: "Soccer", strBadge: badge("wau") },
              { strTeam: "Al Hilal", strCountry: "Saudi Arabia", strSport: "Basketball", strBadge: badge("bball") },
            ],
      })) as unknown as typeof fetch;
    // Asks one spelling at a time and stops at the first that finds a football club.
    const hits = await searchLogos("Al Hilal", f);
    expect(hits.map((h) => h.name)).toEqual(["Al Hilal Wau"]);
    expect((await searchLogos("الهلال", f)).map((h) => h.name)).toEqual(["Al-Hilal"]);
  });

  it("refuses to save anything that isn't a PNG or JPEG badge", async () => {
    await expect(fetchLogo("https://evil.example/x.png")).rejects.toThrow();
    const svg = (async () => new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } })) as unknown as typeof fetch;
    await expect(fetchLogo(badge("a"), svg)).rejects.toThrow();
    const png = (async () => new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png" } })) as unknown as typeof fetch;
    expect((await fetchLogo(badge("a"), png)).mime).toBe("image/png");
  });
});
