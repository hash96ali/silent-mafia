# Challenge games: plan (Phase 1)

The five live team games for فعاليات استراحة التحدي: Football Information (8 subcategories), Letters, Sin Jeem, Top 10 and Possession. They go next to Mafia on the home page.

## Decisions (approved 2026-12-19)

- Built inside this repo (Next.js + Socket.io), not a separate Vite app.
- Players buzz from their own phones (`/buzz/<code>`). The host can also pick the responding team by hand if a phone isn't connected.
- The server runs on the host's laptop on the venue Wi-Fi; state and uploads are saved in `data/`.
- Football Information: Acting, Password, Auction, Commentator Voice and Player Career give 1 point per round won.

## Progress

- [x] Phase 2 foundation: sessions with code + host token, `/host`, `/display/<code>` (code entry at `/display`), `/buzz/<code>` phone buzzers, teams and players, per-game lineups, server-owned timers, undo, saving to `data/`, home page card.
- [x] سين جيم, end to end. Assumed (from the spec's wording): a round is one question; if both teams answer wrong the round ends with no points (question 18).
- [ ] Phase 3: معلومات كورة.
- [ ] Phase 4: حروف, توب 10, الاستحواذ.
- [ ] Phase 5: polish and full two-device testing.

## Football Information rules (answered 2026-12-19, built)

- Every subcategory round won is 1 Football Information point (Acting, Password, Auction, Commentator Voice, Player Career).
- الهبد: exact = 2; otherwise closest = 1. Both equally close: 1 each. Both exact: 2 each.
- بدون كلام (renamed from التمثيل on 2026-12-19): 10 turns alternating, 5 per team. If the opponents get it right in their 10 seconds, they get the point.
- كلمة السر: no turn limit; the host can end the round with no points.
- المزاد: bidding continues (each bid must be higher) until a team withdraws. If the auction winner misses its bid, the other team gets the point. The bidding happens at the host's screen: one player from each team comes to read the question there, and the TV doesn't show it during bidding. The host then enters only the winning team and its number, shows the question on the TV, starts the 30 seconds, and marks whether the team reached its number (changed 2026-12-19; the app no longer tracks each bid or each answer).
- بنك: each team turn ends after 12 questions or 2 minutes, whichever comes first; after the 12th question the clock stops and the team can still bank. The first correct answer makes the round balance 1, then each correct answer doubles it (1, 2, 4, 8…). A wrong answer resets it to 0. The turn time is 2 minutes by default (host can change it); unbanked balance is lost when time runs out. Option A: each team plays 3 turns; option B: 2 turns each. Highest total bank wins 3 points; a tie gives 3 points to each (changed 2026-12-19, was 1). The host reads each question aloud: question and answer show only on the host's screen, never on the TV (2026-12-19).
- من اللاعب؟: after a wrong guess, the next clue is revealed and the team that guessed wrong can't answer for 50 seconds, so the other team has the advantage. If a team answers wrong while the other team is banned (or waiting for its ban), the other team's ban is lifted at once: it can answer or ask for the next clue (2026-12-19). Points 5/4/3/2/1 by clue.
- مسيرة لاعب: the host reads the career club by club and reveals each club's logo on the TV. Knowing the player before the last stage is shown = 2 points; after the whole career is shown = 1 point (changed 2026-12-19, was 1 point always). Each stage can have an uploaded club logo in the question bank. The question bank can also search real club badges on TheSportsDB (free, no key); the chosen badge is copied into our own media store, so play never depends on that site and no logo is kept in the repository.

## 1. What we're building

- A host runs a game from `/host` on a laptop or tablet. The host sees everything, including answers, secret identities and unrevealed clues.
- A TV or projector opens `/display`, enters a short code (or scans a QR code) and shows a read-only game-show screen. It only ever receives what the audience may see.
- Five games, each with its own session state, rounds, scoreboard, history, timers and controls. Scores never move between games. The only shared scoreboard is inside Football Information, where the selected subcategories add to one Football Information score.
- Arabic, RTL, dark premium look, built for a TV.

## 2. Architecture

**Proposal: build it inside this repo, not as a separate React + Vite app.** This needs your approval because the spec suggests Vite.

Why: this repo already has what the spec asks for. It runs one Node process that serves the pages (Next.js with React, TypeScript and Tailwind) and a Socket.io real-time server. That server already sends each screen only the data it is allowed to see, already handles reconnection, and already has a projector screen with a QR code. A Vite app would need its own WebSocket server anyway, so we would rebuild that layer and run two apps. Same server, same deploy, no paid services.

```
server.ts ── Next.js pages ── Socket.io
                                 ├── default namespace: Mafia (unchanged)
                                 └── /challenge namespace: challenge games
                                        ├── host sockets    → full HostView
                                        ├── display sockets → PublicView only
                                        └── buzzer sockets  → that player's button only (if approved)
```

Folders (new code only, Mafia untouched):

```
src/challenge/
  shared/        types, events, timer helpers, team and player models
  server/        session store, persistence, socket handlers, media upload
  features/
    football/    session + shared scoreboard + subcategory selection
      habd/ acting/ password/ auction/ commentator/ bank/ who-is-player/ career/
    letters/ sin-jeem/ top10/ possession/
      each: types.ts, reducer.ts (pure rules), publicView.ts, Host.tsx, Display.tsx, *.test.ts
  host/          host shell, team manager, content manager
  display/       display shell, waiting screen, shared TV components
src/app/host/... src/app/display/...   routes
```

Each game is a module with the same shape: a pure `reduce(state, action)` that holds that game's rules and scoring, a `toPublic(state)` that removes private data, a host panel and a display screen. There is no shared scoring function. A registry lists the modules, so adding a game later means adding one folder and one registry line.

## 3. Data model (simplified)

```ts
ChallengeSession {
  code: "K7QM"            // display joins with this
  hostToken               // only the host's devices have it
  teams: [Team, Team]     // name, colour, players[]
  games: {
    football:   FootballState
    letters:    LettersState
    sinJeem:    SinJeemState
    top10:      Top10State
    possession: PossessionState
  }
  activeGame: GameId | null   // what the display shows
}

each game state: lineup (players per team for this game), status (setup/playing/paused/finished),
                 round, totalRounds, scores [a, b], history[], undo stack, timer, game-specific fields

FootballState: selected subcategories, order, current subcategory, completed list,
               score [a, b] (the Football Information scoreboard),
               per-subcategory state (e.g. Bank keeps its own bank balances, never added to score)

Timer: { durationMs, startedAt | null, remainingMs }   // server-owned, survives refresh

Content library (shared across sessions): questions grouped by game and subcategory,
  with answers, images, audio, hints and host notes.
```

## 4. Real-time and privacy

- The server owns all state. Host actions are socket events; the server runs the game's reducer, saves, and sends a full HostView to host sockets and a PublicView to display sockets.
- PublicView is built on the server by each game's `toPublic`. Correct answers, secret identities, future clues, unrevealed Top 10 answers and host notes are never in it. Tests serialise every PublicView and check that no secret appears.
- The display cannot send any game action; the server ignores everything from a display socket except joining.
- Timers are stored as start time + duration, so a refreshed host or display shows the right time. Timeouts are run by the server.
- Reconnection: host keeps its token in the browser; display keeps the code. Both rejoin and get the current state immediately.

## 5. Persistence

Sessions and the content library are saved to JSON files in `data/` after each change, and loaded when the server starts. Uploaded images and audio go to `data/media/`. A host refresh or a server restart keeps the game. This depends on where the server runs (see question 3).

## 6. Phases

1. **Plan** (this document).
2. **Foundation:** session create/resume, `/host` shell, `/display` with code + QR + waiting screen, teams and players, per-game lineups, game switching, timers, undo, persistence, design system, home page card.
3. **Football Information:** subcategory selection, shared scoreboard, the 8 subcategories.
4. **Standalone games:** Letters, Sin Jeem, Top 10, Possession.
5. **Polish and testing:** animations, sound cues, two-device sync tests, reconnection tests, RTL review.

Each game's rules get unit tests (vitest) for every rule in the spec, plus browser checks with a host and a display open side by side.

## 7. Questions on the rules

The spec says to ask, not guess. Parts that don't depend on an answer get built first.

**Football Information scoring**
1. ~~Points per round for Acting, Password, Auction, Commentator Voice, Player Career~~ Answered: 1 point per round won.
2. Acting: when the opposing team answers correctly in its 10 seconds, do they get the same point?

**الهبد**
3. If both teams are equally close (and neither is exact), does each get 1 point, or nobody?
4. If both teams are exact, does each get 2?

**بدون كلام (التمثيل)**
5. Do the 10 turns alternate between teams (5 each)?

**كلمة السر**
6. Is a round worth the same no matter how many turns it took?
7. Is there a limit on turns, or a point where the host can end the round with nobody scoring?

**المزاد**
8. Bidding: does it keep going (each team must bid higher or withdraw) until one team withdraws?
9. If the winning team fails to reach its bid, does the other team get the point, or nobody?

**بنك**
10. What does the round balance start at before the first doubling (1, 10, 100…)?
11. What ends a team's round: a timer (how long?), a number of questions, or the host?
12. Option A "3 rounds total": how are 3 rounds shared between 2 teams? Does each team play 3 rounds?
13. If both teams finish with the same bank balance?

**من اللاعب؟**
14. If a team guesses wrong, can the other team still guess on that same clue, or does the next clue get revealed?

**مسيرة لاعب**
15. Is it 1 point per round regardless of how many stages were revealed (like question 1), or does it score like من اللاعب؟ (more points with fewer stages)?

**حروف**
16. Board shape: the classic hexagon board (5×5 hexagons, one team connects top–bottom, the other right–left) or a square grid?
17. The Letters scoreboard: 1 point per board won, over 5 boards?

**سين جيم**
18. If both teams answer wrong, does the question end with no points?

**Top 10**
19. Do teams take turns guessing, or does whoever answers first get the answer?
20. Is a wrong guess penalised (for example losing the turn)?

**الاستحواذ**
21. Each of the 5 rounds ends when a team wins (3 greens on its players, opponents all white), and the scoreboard counts rounds won?
22. If the player who answered correctly is white and all 3 markers are already on the board (so none left to place), can they only remove an opponent's marker?

**Teams**
23. Are the two team names the same across all games, with each game picking its own players from the teams?
