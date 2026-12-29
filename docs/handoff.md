# Menu Standards: handoff note

Written December 29, 2026, at the end of the thread that built chunks 1 to 3 and settled the lesson writer.
The next thread starts chunk 4, the checker. This file is replaced at each handoff.

## Read first, in this order

1. `docs/decisions.md` and `docs/build-plan.md` in Derek's folder. They are the source of truth and win over everything else, this note included.
2. This note.
3. `private/test-kit/README.md` in Derek's folder: the offline test bench and how to set it up.

Two things that are out of date, so do not rely on them:

- The source files attached to the Claude Project are copies from December 10, 2026. Much has changed. Read the real files through the linked folder.
- The Project instructions still describe the old delivery: downloadable files, a folder table, right-click steps. That changed on December 20 (see "How we work"). The code rules, product rules, security rules, and scope in those instructions all still hold.

## Where the project stands

The goal is **Milestone 2**: one complete program for one outlet that Derek can click through. Decision 98 set four chunks to get there.

| Chunk | What it is | State |
|---|---|---|
| 1 | The content: lessons, flashcards, role play, exam | Done December 17 |
| 2 | The Build button and a saved program (decision 99) | Done, live |
| 3 | The program screens (decision 100) | Done, live |
| Reopened | The lesson writer: voice (101), two jobs (102), settled (103) | Done, closed December 29 |
| 4 | The checker | **Next** |

Live site: https://menu-standards-app.vercel.app (the menustandards.com domain is not connected yet). Deploy is a push to main.

The outlet Derek tests on is **Test Kitchen** (`/admin/test-kitchen/test-kitchen`). It holds one menu, wines by the glass. Its program is **version 2**, built December 21, 2026 from **plan version 3**: 3 lessons, 97 flashcards, 6 role play scenarios, an 18-question beverage exam, $0.30, 3 minutes 52 seconds. Its status is "Not checked yet". To see food lessons on real screens, Test Kitchen needs the dinner menu uploaded, a new plan approved, and a build.

Last commit at this handoff: `d5fa480`, "Lessons in two jobs: item cards and the story (decisions 101 and 102)", pushed December 21. Written to the folder on December 29 and committed by Derek as the closing step of the old thread, if he ran the commands: `docs/decisions.md` (decision 103), `docs/build-plan.md`, `docs/handoff.md`, and `src/lib/ai/prompts/build-lesson-base.md` (one rule on translatable writing). Check the commit history before assuming either way.

## How we work

This is the method that got three chunks built. Keep it.

**The roles.** Derek is the founder and the only Admin. He is an Advanced Sommelier and a self-taught developer who does not read code. The assistant makes every engineering call and says in one line what it chose. Derek is asked only about what staff see and what a guest hears.

**The loop, one chunk at a time:**

1. **Settle first** (decision 90). Before any code, give Derek a short plan in plain words: what he will see when the chunk is done, and the one or two calls that are his. Wait for "go".
2. **Build the whole batch.** One chunk is one thing Derek can see. All of its files are written together.
3. **Test offline before anything reaches him.** Use the test kit: every suite, both type checks, the screens in a real browser at phone and desktop width. Then break the code on purpose in several places and confirm the tests notice.
4. **Write straight into his folder.** The session is linked to `C:\Dev\menu-standards-app` through the Claude desktop app. Stage his current copy of each file, diff it against the base the change was built on, then write. No downloads, no copy and paste.
5. **Derek runs five commands** in PowerShell, in VS Code:
   ```powershell
   pnpm lint
   pnpm build
   git add .
   git commit -m "..."
   git push
   ```
6. **Derek tests on the live site**, one numbered step at a time, and says what he sees. Tell him exactly what the screen should show when it worked.
7. **One real run per builder.** Fix only stop problems: truth, safety, or a broken program. Log style misses in the build plan and move on (decisions 95 and 98).
8. **Update the two documents once per chunk**, and record each decision as it is made.

**What the link can and cannot do.** The assistant reads and writes files in the linked folder only while the desktop app is open on that computer. It has no terminal there, so it cannot run lint, build, git, or the real models. Say that limit in one line before a build. A new thread must ask for the folder again. Never open `.env.local`. Read `private/results` only to check a run. Reading `.git/logs/HEAD` is a safe way to see what was committed and pushed.

**How to talk to Derek.**

- Short and plain. Explain the file, the folder, and the action. Explain the step, not the theory.
- One step at a time. Keep code steps and testing steps apart.
- If the plan changes, say what changed and why before asking for anything.
- No question boxes or pop-up choices. Ask in plain text.
- No em dashes anywhere. American English. Analogies only when asked.
- When he is confused, the instructions were unclear. Rewrite them.

**Three things that confused him, so say them up front:**

- A push changes the writer. It does not change the saved program. The screen shows the last build until he clicks **Build again**.
- The **plan** version and the **program** version are different numbers. Plan version 3 is the input. Program version 2 is the output.
- The tabs on an outlet are Upload menus, Plan, Build, Program. Build is where a new version is made. Program is where it is read.

## The lesson writer, as settled

Closed by decision 103. No tuning runs. A change needs a new decision.

- A lesson is two requests (decision 102). **Item cards** first: under each item, "What it is", "Words to know", and "Say it" (`build-cards.md`, GPT-6.1 Sol at low effort). **The story** second, with the cards in its brief: "Start here" and each part's short paragraphs (`build-course.md`, GPT-6.1 Sol at high effort). Both end with `build-lesson-base.md`, the shared rules on truth and wording.
- The voice is a trainer at lineup (decision 101). The reader is smart, blue collar, often reading English as a second language. Length limits are caps, not targets.
- The wording stays translatable. Spanish is coming at some point. It is logged in the build plan and is not designed.
- Derek's words on the result: "we have our working model for the way that we build the courses." The cards are plain on purpose.

## Chunk 4: the checker

Nothing here is settled with Derek. It is the starting point for the plan the next thread puts to him.

**What is already decided:**

- The checker is a separate AI step, with its own prompt and model, and it runs only after code confirms every card points to a real menu item or term (decisions 10 and 12).
- Nothing is shared until the checker's blockers are cleared (decision 3, and the product rules).
- `src/lib/schemas/program.ts` already holds the shape: `CheckReportSchema`, `CheckFlagSchema` (a flag is a "blocker" or a "review", and is open or cleared), the statuses "unchecked", "flags_open", "ready", "shared", and "archived", and the rule that a program with no report or an open blocker is never shareable (decision 99). Read the file before designing anything.
- `src/lib/ai/models.ts` gives the checker GPT-6 Astra (decision 41).

**What the build plan lists:**

- Diagnose Astra's failure on large inputs first. It failed on the large dinner menu in the reader tests (decision 54). GPT-6.1 Sol is the alternative already allowed. GPT-5.6 Sol would need adding to the project's allowed models, which is an OpenAI organization setting that reaches Derek's other products: do not change it without saying so first.
- `src/lib/ai/prompts/check.md` and `src/lib/engine/check.ts`.

**To settle with Derek before code:**

1. What the checker reads and what it flags, in plain words, with one example of a blocker and one of a review.
2. Whether it confirms a count written in a lesson against the menu, which code cannot do (decision 94).
3. Where style notes show in the finished app (decision 95). Today they show on the Build screen only.
4. What he sees when it has run: where the report appears, and what "ready" looks like on the Build and Program screens.

**Engineering questions the next thread owns:**

- Where the checker runs: as a last saved step of the build (decision 99's pattern), as its own button, or both. `src/app/api/check/route.ts` is listed as "can wait" and is only needed to check again after an edit.
- How much of a program one request can hold, given Astra's trouble with large inputs. Checking lesson by lesson is the likely answer.
- Clearing flags (`FlagsPanel.tsx`) and the read-only links are Phase 7 and 8 items. Decide with Derek whether Milestone 2 needs the flags cleared on screen or only shown.
- A flag's `clearedBy` is "manager" or "chef". That was written before decision 88, under which only the Admin changes anything. Reconcile it when clearing flags is built.
- The checker reads text written from untrusted menus. Its instructions must treat the program as data, as every other prompt does.

**One small item to carry:** the Gruet card on Test Kitchen says Chardonnay and Pinot Noir. That came from the menu read. Derek was asked to check it against the menu and has not answered.

## Open items that are Derek's to settle, not to build

- Whether and how a lesson shows allergens (decision 100).
- The form of the 30-day plan (decision 84), and the details of the Current Bulletin (decision 89).
- The title of the card's middle piece: "Words to know" today, "On the label" in his first approval (decision 102).

## Rules that never bend

- Decision 88: the app is static. One login, Derek. Group, Manager, and Employee are read-only links. Anything that needs to know who is looking, what day it is, or what someone did before is out of version 1.
- Decision 90: settle first, then build. Pitch anything beyond the build plan.
- Out of scope until Derek says otherwise: accounts, Supabase, Stripe, Sanity, a working employee side, real team reporting, rebuilding only changed items.
- Code: complete files with a location note at the top, TypeScript, `src`, App Router, CSS Modules only, pnpm only, PowerShell commands. Prompts live in `src/lib/ai/prompts/*.md`. Every AI answer is checked with Zod. No em dashes, including comments and screen text.
- Truth: allergens are never inferred, the model never invents house content, prices come only from the menu, and code counts, never the AI.
- Security: menus and programs are customer data and stay in the private Blob store, never in the repository. Local test data stays in `private/`. The password gate is a door and a cost control, not authentication. Uploaded menus are untrusted input. Secrets are never pasted into chat and never committed. Raise security concerns without being asked.

## The first message for the new thread

Derek can paste this:

> Read docs/handoff.md, docs/decisions.md, and docs/build-plan.md from my folder C:\Dev\menu-standards-app. Link the folder first. Then give me the plan for the checker in plain words and wait for my go.
