---
name: question-bank
description: Find new questions for the «التحدي Arena» question bank and add the ones the user approves. Use when the user asks for new questions, players, clues or lists for ٩٠+ (any round type or level), توب 10، حروف، الاستحواذ or سين جيم, or says "/question-bank".
---

# بنك الأسئلة: بحث، مراجعة، إضافة

Talk to the user in short Gulf Arabic. Nothing goes into the bank without their approval.

## 1. Understand the request
Game, round type (or letter), level, how many. If the user gave enough, start right away;
otherwise ask once, in one short question. Defaults: 10 questions, levels spread evenly
for ٩٠+, the local bank (http://localhost:3000). "أونلاين" means `--online`.

## 2. Research
Hand the research to the `question-researcher` agent (Agent tool,
`subagent_type: "question-researcher"`) with: game, sub/letter, level(s), count, local or
online, and anything the user asked for (themes, eras, leagues). For big orders, run one
agent per game or round type in parallel. The agent writes
`data/proposals/<name>.json` + `.md` and runs the check.

## 3. Show the user
Read the `.md` and show the questions with their answers in a compact numbered list
(the user is the reviewer, so answers are shown), plus the agent's flags. Ask which to
keep: «كلها»، numbers to keep, or numbers to drop / fix.

## 4. Add what was approved
1. Set `"approved": true` on exactly the entries the user approved (edit the JSON; apply
   any fixes they asked for first).
2. `npx tsx scripts/bank.ts check data/proposals/<name>.json` (add `--online` if online).
3. `npx tsx scripts/bank.ts add data/proposals/<name>.json` (same flag). Online needs
   `CHALLENGE_HOST_PASSWORD` in the user's environment: if it's missing, ask them to run
   the command themselves with it set; never type the password.
4. Tell the user how many were added and which were skipped (duplicates, problems).

## Rules
- Never change game rules or scoring; follow `src/challenge/features/football/rules.ts`
  and each game's `types.ts`.
- صوت معلق can't be added by the script (needs audio): give the ideas, the user uploads
  the clip from the host's question panel.
- Don't edit `data/challenge-content.json` by hand: the running server overwrites it.
  Always add through `scripts/bank.ts`.
- `data/` is never committed.
