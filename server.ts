import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import next from "next";
import { Server } from "socket.io";
import path from "node:path";
import { Pool } from "pg";
import { registerChallengeHandlers } from "./src/challenge/server/handlers";
import { filePersistence, pgPersistence, type Persistence } from "./src/challenge/server/persistence";
import { mediaHandler } from "./src/challenge/server/media";
import { openStore } from "./src/challenge/server/store";
import { siteGate } from "./src/server/siteGate";
import { registerSocketHandlers } from "./src/server/socketHandlers";
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from "./src/shared/types";

// One process serves the Next.js app and the Socket.io game server, which
// holds all game state in memory. Run as a single instance.

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOST ?? "0.0.0.0";

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

/**
 * Challenge games are saved to Postgres when DATABASE_URL is set (Render's
 * free plan has no disk, so online we use a free Neon database), otherwise
 * to JSON files in CHALLENGE_DATA_DIR (default ./data).
 */
function challengePersistence(): Persistence {
  const url = process.env.DATABASE_URL;
  if (!url) return filePersistence(process.env.CHALLENGE_DATA_DIR ?? path.join(process.cwd(), "data"));
  const pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 30_000 });
  // Neon closes idle connections when it sleeps; that must not crash the server.
  pool.on("error", (err) => console.error("challenge db:", err.message));
  return pgPersistence(pool);
}

/** The database may be waking up; try a few times before giving up. */
async function openChallengeStore() {
  const persistence = challengePersistence();
  for (let attempt = 1; ; attempt++) {
    try {
      return { store: await openStore(persistence), persistence };
    } catch (err) {
      if (attempt >= 5) throw err;
      console.error(`challenge: loading saved games failed (try ${attempt}): ${(err as Error).message}`);
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
}

app.prepare().then(async () => {
  // Set below once saved games are loaded; until then uploads aren't served.
  let media: ReturnType<typeof mediaHandler> | null = null;
  // A password on the whole site (buzzers stay open). Defaults to the host password.
  const sitePassword = (process.env.SITE_PASSWORD ?? process.env.CHALLENGE_HOST_PASSWORD ?? "").trim() || null;
  const httpServer = createServer((req, res) => {
    void (async () => {
      // Render's health check: always open, so the site password can't fail a deploy.
      if (req.url === "/healthz") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("ok");
        return;
      }
      if (await siteGate(req, res, sitePassword, !dev)) return;
      if (media && (await media(req, res))) return;
      await handle(req, res);
    })();
  });
  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(httpServer, {
    // Phones lock their screens a lot; give them time before declaring a disconnect.
    pingInterval: 10_000,
    pingTimeout: 20_000,
  });
  registerSocketHandlers(io);
  // Challenge games: own namespace. Set CHALLENGE_HOST_PASSWORD online so
  // only the host can start sessions.
  const { store: challengeStore, persistence } = await openChallengeStore();
  media = mediaHandler(challengeStore, persistence);
  registerChallengeHandlers(io, challengeStore, { hostPassword: process.env.CHALLENGE_HOST_PASSWORD });
  for (const sig of ["SIGINT", "SIGTERM"] as const) {
    process.once(sig, () => {
      void challengeStore.flush().finally(() => process.exit(0));
    });
  }

  httpServer.listen(port, hostname, () => {
    const lan = Object.values(networkInterfaces())
      .flat()
      .find((i) => i && i.family === "IPv4" && !i.internal)?.address;
    console.log(`> Silent Mafia ready on http://localhost:${port}`);
    if (lan) console.log(`> On your Wi-Fi (open this on the host's phone so the QR code works): http://${lan}:${port}`);
  });
});
