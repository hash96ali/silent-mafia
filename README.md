# Silent Mafia

A silent moderator for Mafia / Werewolf. Everyone plays from their own phone, so nobody has to open their eyes or move at night.

## Run

```bash
npm install
npm run dev        # http://localhost:3000, plus your Wi-Fi URL printed in the console
npm test           # game-rule unit tests
npm run build && npm start
```

Open the **Wi-Fi URL** (not `localhost`) on the host's device so the share link and QR code work for other phones.

## Roles

Host toggles each role in the lobby. Mafia, Citizen and (optionally) Doctor / Detective, plus:

- **Sheik of Citizens (شيخ المواطنين)** — The first time the town votes him out he reveals his card and survives. From then on his vote counts as 3. A second conviction kills him. The Mafia can kill him at night as normal.
- **Sniper (القناص)** — One bullet per game, and he can hold fire on any night. Shooting Mafia kills only the target; shooting anyone else kills the target *and* the Sniper. The shot lands at dawn along with the Mafia kill, and the Doctor can't block it. Enabling the Sniper turns off the Detective.
- **Upright Citizen (المواطن الصالح)** — If voted out, their card is revealed and they get 30s (`REVENGE` phase) to drag one alive player down with them. Being killed at night gives no revenge.

## Deploy

`render.yaml` deploys to [Render](https://render.com) as a single Node web service on the **free** plan. Push the repo to GitHub, then in Render choose **New → Blueprint** and pick the repo. The free plan sleeps after 15 minutes without visitors (the first visit then takes about a minute) and has no disk, so the challenge games save to a free [Neon](https://neon.tech) Postgres database. In the service's Environment settings set:

- **`DATABASE_URL`**: the Neon connection string. Without it, saved games and the question bank are lost whenever the server sleeps.
- **`CHALLENGE_HOST_PASSWORD`**: the site's password. Every page asks for it once per browser (a cookie keeps it for a year), and it is needed to start a session on `/host`. The players' buzzers (`/buzz/…`, opened from the QR code) never ask for it.
- **`SITE_PASSWORD`** (optional): a different password for the site's door, if it shouldn't be the host password.

The tables are created on first start. Locally, with no `DATABASE_URL`, games are saved to `data/` instead. Any host that runs a long-lived Node process with WebSockets works the same way (`npm ci --include=dev && npm run build`, then `npm start`). Serverless hosts such as Vercel won't work, because the game server must stay running.

## Night order

The night runs one role at a time: **Mafia → Doctor → Detective → Sniper** (only roles the host enabled). Each role gets its own full turn timer (lobby: "مؤقت كل دور ليلي", default 30s), so a slow turn never takes time from the roles after it; under the turn timer everyone also sees the latest the whole night can end. Every screen switches with the server's stage (`NIGHT_MAFIA_TURN`, `NIGHT_DOCTOR_TURN`, `NIGHT_SPECIAL_TURN`, `DAY_ANNOUNCEMENT`, `DISCUSSION`, `VOTING`, ...), and the projector shows whose turn it is.

- **Godfather (كبير المافيا):** one Mafia member, chosen at random when roles are dealt, makes the kill. The other Mafia see his highlighted pick live but can't choose. If the Godfather dies (vote, Sniper, drag-down), a random living Mafia member takes over immediately. If his turn times out, his highlighted pick still counts.
- **Dead or spent roles still get a turn.** It shows the same countdown and ends by itself after a random 6–14s, so nobody can tell that role is gone.

## Leaving and expired sessions

- Every screen has a home button (top bar; also on the night and storyteller screens). After a confirmation it leaves the room on the server, forgets the saved seat and goes home. In the lobby the player is removed; mid-game the seat stays (shown offline) because roles and turns depend on it, and a host who leaves hands over immediately.
- On opening the home page or a room, the saved seat is checked with the server. If the room is gone (e.g. after a server restart), the seat no longer exists, or the session has been idle for over 2 hours, it is cleared and the player is sent home with "جلسة اللعبة السابقة انتهت، تم إعادتك للصفحة الرئيسية." A still-live seat is offered on the home page ("العودة إلى غرفتك"). Kicked players also land on the home page with the reason.

## How to play guide

The lobby has a **طريقة اللعب والأدوار** button that opens the rules guide: both teams' goals, then a card per role. Optional roles (Doctor, Detective, Sniper, Sheik, Upright Citizen) appear only when the host has them switched on in that room.

## Morning announcement

When the night resolves (Godfather's target vs. the Doctor's save, then the Sniper's shot: one death on a Mafia hit, two on a miss), the dead are marked `DEAD` and a dawn screen (crimson, 15s) shows "طلع الصباح..." with a skull card per victim (their role too if roles are revealed on death), or "هادئة كانت الليلة، ولم يمت أحد!". The host can move on early with **الانتقال للنقاش (Start Discussion)**; otherwise the timer does.

## Night screen, Detective result, End Game

- At night every phone turns into a full-screen night sky with a large countdown and whose turn it is. A player's menu appears, openly, only when their own turn comes.
- The Detective's result fills their screen: red **مافيا (Mafia)** or calm **سليم (Innocent / Safe)**. Their turn ends when they tap **فهمت** (or after 10s, or when the turn's time runs out).
- The storyteller (الراوي) device shows only the current phase, whose turn it is at night, and a large countdown (plus the host buttons if they host); the full results appear at game over.
- The host has **إنهاء اللعبة** during play. After a confirmation, the server resets roles, votes, deaths and night state, returns everyone (players, spectators, projector) to the lobby with their seats kept, and every phone shows who ended it and vibrates.

## Vibration

Room setting **الاهتزاز**: *حسب الدور* (default: Godfather `[400,120,400]`, other Mafia `[200,100,200]`, Doctor `[300]`, Detective/Sniper `[100,60,100,60,100]`, everyone alive `[120,60,120]` at the morning announcement and when voting opens), *للجميع* (every living phone buzzes the same on every turn, so a buzz reveals nothing), or *صامت*. Uses `navigator.vibrate` via `triggerHaptic()` in `src/client/haptics.ts`; it fails quietly where unsupported (iPhone) and shows a "tap to enable" hint until the browser allows vibration.

## Phase changes

Every phase change raises a full-screen card on all phones and the projector (icon, phase name, what just happened) and vibrates every phone together. Phases have their own colour: night red, day gold, voting violet. After the vote, a **result screen** (10s, host can skip) shows who was eliminated, the vote count per player, abstentions and how many didn't vote in time, before the game moves on. Individual votes stay secret.

## Architecture

One Node process (`server.ts`) serves Next.js and Socket.io. The game state lives in server memory and is authoritative.

| Path | Role |
| --- | --- |
| `src/shared/types.ts` | Phases, roles, `Room` (server-only), `PlayerView` (what a client sees), socket event contracts |
| `src/server/gameMachine.ts` | Pure `reduce(room, action, ctx)` state machine: `LOBBY → ROLE_REVEAL → NIGHT → DAY → VOTING → … → GAME_OVER` |
| `src/server/resolve.ts` | Night kill/save, vote tally, win check |
| `src/server/view.ts` | Builds each player's redacted view. This is the only way state leaves the server |
| `src/server/socketHandlers.ts` | Socket events → actions, per-player broadcast, phase timers, reconnection, host hand-off |
| `src/client/useRoom.ts` | Connects, resumes the stored session on every reconnect, exposes the live view |

Secrets: clients never receive another player's role (except Mafia teammates, dead players when "reveal on death" is on, the GM, and everyone at game over) or anyone's session token.

Reconnection: the seat token is kept in `localStorage`. A refreshed or re-woken phone reclaims its seat automatically. If the host is offline for 30s, host passes to another connected player.

Limits: a single server instance; restarting it ends all games.

## Challenge games (التحدي Arena)

Two-team games for a host and a TV, next to Mafia on the home page. Plan, decisions and open rule questions: [docs/challenge-games-plan.md](docs/challenge-games-plan.md).

- `/host` is the host's control panel (laptop or tablet): teams and players, question bank, and each game's controls. It sees answers and secrets.
- `/display/<code>` is the TV. It only receives the public view (built on the server) and can't change anything.
- `/buzz/<code>` is a player's phone buzzer: pick your name once, then one big button.
- Online (Render) or on the host's laptop (open its Wi-Fi address on the TV and phones). Sessions and the question bank are saved to Postgres when `DATABASE_URL` is set, otherwise to `data/` (override with `CHALLENGE_DATA_DIR`), so a refresh, restart or sleep keeps the game.

Built so far: سين جيم. Coming next: 90+ (football quiz, was معلومات كورة; 8 subcategories), حروف, توب 10, الاستحواذ.

Code lives in `src/challenge/`: `features/<game>/` holds each game's pure rules and public view, `server/` the sessions, saving and sockets (`/challenge` Socket.io namespace), `ui/` the host, display and buzzer screens.
