import { describe, expect, it } from "vitest";
import { GATE_COOKIE, gateToken, hasPass, isOpenPath, readCookie } from "@/server/siteGate";

describe("site password", () => {
  it("keeps the buzzers and their files open, and locks everything else", () => {
    expect(isOpenPath("GET", "/buzz/ABCD")).toBe(true);
    expect(isOpenPath("GET", "/_next/static/chunks/x.js")).toBe(true);
    expect(isOpenPath("GET", "/socket.io/?EIO=4")).toBe(true);
    expect(isOpenPath("GET", "/challenge-media/0123456789abcdef01234567")).toBe(true);
    expect(isOpenPath("POST", "/challenge-media")).toBe(false);
    expect(isOpenPath("GET", "/challenge-media/logos?q=x")).toBe(false);
    for (const p of ["/", "/host", "/display/ABCD", "/preview?code=ABCD", "/mafia", "/join/ABCD"]) expect(isOpenPath("GET", p)).toBe(false);
  });

  it("lets in only a browser holding the right password's cookie", () => {
    const cookie = `a=1; ${GATE_COOKIE}=${gateToken("secret")}`;
    expect(readCookie(cookie, GATE_COOKIE)).toBe(gateToken("secret"));
    expect(hasPass(cookie, "secret")).toBe(true);
    expect(hasPass(cookie, "other")).toBe(false);
    expect(hasPass(undefined, "secret")).toBe(false);
    expect(gateToken("secret")).not.toContain("secret");
  });
});

describe("site password over HTTP", () => {
  it("shows the form, refuses a wrong password, and lets the right one in", async () => {
    const { createServer } = await import("node:http");
    const { siteGate } = await import("@/server/siteGate");
    const srv = createServer((req, res) => {
      void siteGate(req, res, "secret", false).then((done) => {
        if (!done) res.end("PAGE");
      });
    });
    await new Promise<void>((r) => srv.listen(0, r));
    const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
    try {
      const locked = await fetch(`${base}/host`);
      expect(locked.status).toBe(401);
      expect(await locked.text()).toContain("كلمة السر");
      expect(await (await fetch(`${base}/buzz/ABCD`)).text()).toBe("PAGE");

      const post = (pw: string) => fetch(`${base}/__site-login`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ password: pw, next: "/host" }) });
      const wrong = await post("nope");
      expect(wrong.status).toBe(401);
      expect(await wrong.text()).toContain("غلط");

      const right = await post("secret");
      expect(right.status).toBe(303);
      expect(right.headers.get("location")).toBe("/host");
      const cookie = right.headers.get("set-cookie")!.split(";")[0];
      expect(cookie).not.toContain("secret");
      expect(await (await fetch(`${base}/host`, { headers: { cookie } })).text()).toBe("PAGE");
    } finally {
      srv.close();
    }
  });
});
