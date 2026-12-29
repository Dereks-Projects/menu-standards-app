# Menu Standards: handoff note

Written December 29, 2026, at the end of the thread that built chunk 4, the checker.
The next thread settles and builds clearing a flag on screen. This file is replaced at each handoff.

## Read first, in this order

1. `docs/decisions.md` and `docs/build-plan.md` in Derek's folder. They are the source of truth and win over everything else, this note included. Decision 104 is the checker.
2. This note.
3. `private/test-kit/README.md` in Derek's folder: the offline test bench and how to set it up.

Two things that are out of date, so do not rely on them:

- The source files attached to the Claude Project are copies from December 10, 2026. Read the real files through the linked folder.
- The Project instructions still describe the old delivery: downloadable files, a folder table, right-click steps. That changed on December 20 (see "How we work"). The code rules, product rules, security rules, and scope in those instructions all still hold.

## Where the project stands

Decision 98 set four chunks to **Milestone 2**: one complete program for one outlet that Derek can click through. All four are built.

| Chunk | What it is | State |
|---|---|---|
| 1 | The content: lessons, flashcards, role play, exam | Done December 17 |
| 2 | The Build button and a saved program (decision 99) | Done, live |
| 3 | The program screens (decision 100) | Done, live |
| Reopened | The lesson writer (decisions 101 to 103) | Closed December 29 |
| 4 | The checker (decision 104) | Done, live, December 29 |
| Next | Clearing a flag on screen | **Not settled** |

Live site: https://menu-standards-app.vercel.app (the menustandards.com domain is not connected yet). Deploy is a push to main.

**Test Kitchen** (`/admin/test-kitchen/test-kitchen`) now holds two menus: `dinner.pdf` (58 items, read December 29) and `btg.png` (29 wines by the glass). Its approved plan is **version 6**. Its program is **version 6**, built December 29, 2026: 8 lessons, 18 role play scenarios, a 35-question food exam and an 18-question beverage exam. The build cost $1.78 and took 13 minutes. Its status is **Flags to clear**, with 2 open blockers (see "The two open blockers"). All seven house terms on the dinner menu were left out of the plan, because only the chef can answer them.

Milestone 2 is built. Derek has not yet clicked through version 6 and said what he sees.

Last commit Claude confirmed on GitHub: `02112fc`. After that, `docs/decisions.md`, `docs/build-plan.md`, and this note were written to the folder, for Derek to commit as the closing step. Check `.git/logs/HEAD` before assuming either way.

## How we work

This is the method that got four chunks built. Keep it.

**The roles.** Derek is the founder and the only Admin. He is an Advanced Sommelier and a self-taught developer who does not read code. The assistant makes every engineering call and says in one line what it chose. Derek is asked only about what staff see and what a guest hears.

**The loop, one chunk at a time:**

1. **Settle first** (decision 90). Before any code, give Derek a short plan in plain words: what he will see when the chunk is done, and the one or two calls that are his. Wait for "go".
2. **Build the whole batch.** One chunk is one thing Derek can see. All of its files are written together.
3. **Test offline before anything reaches him.** Use the test kit: every suite, both type checks, the screens in a real browser at phone and desktop width. Then break the code on purpose in several places and confirm the tests notice.
4. **Write straight into his folder.** The session is linked to `C:\Dev\menu-standards-app` through the Claude desktop app. Stage his current copy of each file, compare it with the base the change was built on, then write. No downloads, no copy and paste.
5. **Derek runs five commands** in PowerShell, in VS Code:
   ```powershell
   pnpm lint
   pnpm build
   git add .
   git commit -m "..."
   git push
   ```
   When only documents changed, the last three are enough. Say so.
6. **Derek tests on the live site**, one numbered step at a time, and says what he sees. Tell him exactly what the screen should show when it worked.
7. **One real run per builder.** Fix only stop problems: truth, safety, or a broken program. Log style misses in the build plan and move on (decisions 95 and 98).
8. **Update the two documents as the work goes**, with no separate step for them.

**What the link can and cannot do.** The assistant reads and writes files in the linked folder only while the desktop app is open on that computer. It has no terminal there, so it cannot run lint, build, git, or the real models. Say that limit in one line before a build. A new thread must ask for the folder again. Never open `.env.local`. Read `private/results` only to check a run. Reading `.git/logs/HEAD` and `.git/logs/refs/remotes/origin/main` is a safe way to see what was committed and pushed. Do it after every "pushed".

**How to talk to Derek.**

- Tight. He asked for this twice in the last thread. A short synopsis first, a few plain lines, then the one next action. No long explanations unless he asks.
- One step at a time. Keep code steps and testing steps apart.
- Explain the file, the folder, and the action. Explain the step, not the theory.
- If the plan changes, say what changed and why before asking for anything.
- No question boxes or pop-up choices. Ask in plain text.
- No em dashes anywhere. American English. Analogies only when asked.
- When he is confused, the instructions were unclear. Rewrite them.
- For a screen Claude has not seen, such as a dashboard, ask for a screenshot before giving clicks. Do not guess at buttons.

**Things that have confused him, so say them up front:**

- A push changes the code. It does not change the saved program. The screen shows the last build until he clicks **Build again**.
- The **plan** version and the **program** version are different numbers. Every save of a plan is a version, so saving answers and then approving moves it two numbers.
- A file that is saved but not committed still shows as changed in VS Code. That is not a fault. It goes out with the next commit.
- The tabs on an outlet are Upload menus, Plan, Build, Program. Build is where a new version is made. Program is where it is read.

## The checker, as built

Decision 104 has the whole record. In short:

- It is a separate AI step on GPT-6 Astra, with its own instructions (`src/lib/ai/prompts/check.md`). It runs inside the build, after role play and before the finish, so a program is saved once, already checked.
- It reads every sentence an AI wrote: lesson stories, item cards, role play, the flashcards the flashcard writer wrote, and the synopsis. One "sheet" to a request (`src/lib/engine/check.ts`): a lesson with its role play, 40 flashcards, or the synopsis.
- It only flags. It names the kind of problem, and code decides what that kind blocks. Blockers stop sharing. Review notes stop nothing. A program with no open blocker is "ready".
- A flag records where it sits (`place` in `CheckFlagSchema`). Nothing passes unread: a sheet the checker could not read gets a blocker.
- Each answered sheet is kept as it comes back (`src/lib/engine/run-check.ts`), so a step that is run again never pays for one twice.
- Flags show on the Build screen's report and on the program home. They cannot be cleared yet.
- **The trick test:** `pnpm exec tsx scripts/check-trick.ts`. It plants seven faults in made-up writing and passes when all are blocked and five known false alarms are left alone. It costs under ten cents. Run it before pushing any change to `check.md` or to the checker's model. It passed on December 29.

**What the real runs taught.** The checker's first three runs raised 22 false alarms from four causes, all fixed in `check.md` and the sheets: a synopsis held against printed lines only, typical tasting notes, ingredients read as allergen claims, and a practical fact called wrong on a technicality. One flag was also shown on the wrong card, which is why a flag now records its place. When a new false alarm appears, find the cause, add the case to the trick test, and run the trick test before another paid build.

**Cost.** A check costs about what the writing does: $0.91 of a $1.78 build for two menus. Astra stays (decision 104). GPT-6.1 Sol is the fallback, a one-line change in `src/lib/ai/models.ts`.

## The two open blockers

Both are on Test Kitchen's program version 6, and both are real by the product's own rule that nothing about the house is invented:

1. BLACK TRUFFLE BREAD, "Say it": "flaky salt on top". The menu prints Maldon sea salt, not where it goes. The writer added the same detail in two builds.
2. A5 RIBEYE MITSUBOSHI, "Say it": "The portion is small because the beef is so rich." The menu prints 4oz, not the reason.

Each is likely true, and only the kitchen can say so. Derek has not yet been asked what he wants done with flags like these. That question opens the next chunk.

## Next: clearing a flag on screen

Nothing here is settled with Derek. It is the starting point for the plan the next thread puts to him.

**What is already decided:**

- Nothing is shared until the checker's blockers are cleared (decision 3, and the product rules).
- Only the Admin changes anything in version 1 (decision 88). So Derek clears flags, on his screens.
- An edit saves a new version of the program and never overwrites one (decisions 5 and 99). `src/lib/engine/versions.ts` stamps it.
- `src/lib/schemas/program.ts` holds the shape: a flag is "open" or "cleared", with `clearedBy` and `clearedAt`, and a program with an open blocker is never "ready". Read the file before designing anything.

**To settle with Derek before code:**

1. What clearing means. The plain reading: Derek confirms the flagged words are right, and the flag closes. The other half is fixing words that are wrong, which is the card editor (`CardEditor.tsx`, Phase 7). Ask whether this chunk is confirming only, or confirming and editing.
2. Whether flags like the two above should be blockers at all, or review notes. Today "not from the menu" is a blocker. Recommend it stays one: an invented detail of the kitchen is the mistake the program is sold on not making, and one click clears a true one.
3. Where he clears: the program home, where the flags are listed, is the likely place.
4. What he sees when the last blocker is cleared: the status turns to "Ready to share".

**Engineering questions the next thread owns:**

- `clearedBy` is "manager" or "chef", written before decision 88. Reconcile it: the Admin clears, possibly recording on whose word.
- Clearing saves a new program version. Decide whether one click is one version, or several clears are saved together.
- The route: the `src/app/api/program/` routes are on the build plan, for saving edits and clearing flags. A cleared flag must be checked on the server, never trusted from the screen.
- The index (`recordProgram`) holds the program's status. It must follow.
- The Build screen's report is written once, at the build. After a clear it is out of date for that program. The program home is the truth. Say so on screen or leave the report as the record of the build.
- The checker reads text written from untrusted menus. A flag's words are only ever shown as text.

## Open items that are Derek's to settle, not to build

- His click-through of program version 6: the first full food and beverage program on real screens.
- Whether and how a lesson shows allergens (decision 100).
- The form of the 30-day plan (decision 84), and the details of the Current Bulletin (decision 89).
- The title of the card's middle piece: "Words to know" today, "On the label" in his first approval (decision 102).
- The synopsis on plan version 6 opens its second sentence with "Start with" the highest priced red. He has not commented on it. It can be changed with Adjust plan.

## Housekeeping

- The local OpenAI key expired on December 29, 2026. Derek made `menu-standards-local-2` the same day: a service-account key in the Menu Standards project, restricted to Responses, with a $10 monthly hard limit. It expires **March 29, 2027**. An expired key shows as "OpenAI answered with error 401 (token_invalidated)". The production key is good until September 29, 2027.
- The test kit in `private/test-kit` was saved with the last checker fix. `private/` is not in Git.

## Rules that never bend

- Decision 88: the app is static. One login, Derek. Group, Manager, and Employee are read-only links. Anything that needs to know who is looking, what day it is, or what someone did before is out of version 1.
- Decision 90: settle first, then build. Pitch anything beyond the build plan.
- Decision 103: the lesson writer is closed. A change needs a new decision.
- Out of scope until Derek says otherwise: accounts, Supabase, Stripe, Sanity, a working employee side, real team reporting, rebuilding only changed items.
- Code: complete files with a location note at the top, TypeScript, `src`, App Router, CSS Modules only, pnpm only, PowerShell commands. Prompts live in `src/lib/ai/prompts/*.md`. Every AI answer is checked with Zod. No em dashes, including comments and screen text.
- Truth: allergens are never inferred, the model never invents house content, prices come only from the menu, and code counts, never the AI.
- Security: menus and programs are customer data and stay in the private Blob store, never in the repository. Local test data stays in `private/`. The password gate is a door and a cost control, not authentication. Uploaded menus are untrusted input. Secrets are never pasted into chat and never committed. Never change OpenAI organization or Vercel team settings without saying so first. Raise security concerns without being asked.

## The first message for the new thread

Derek can paste this:

> Read docs/handoff.md, docs/decisions.md, and docs/build-plan.md from my folder C:\Dev\menu-standards-app. Link the folder first. Then give me a short plan for clearing flags, in plain words, and wait for my go.
