# Menu Standards: handoff note

Written December 29, 2026, at the end of the thread that built chunk 5 (clearing a flag) and chunk 6 (fixing flagged words).
The next thread settles and builds the first share links. This file is replaced at each handoff.

## Read first, in this order

1. `docs/decisions.md` and `docs/build-plan.md` in Derek's folder. They are the source of truth and win over everything else, this note included. Decisions 105 and 106 are this thread's work.
2. This note.
3. `private/test-kit/README.md` in Derek's folder: the offline test bench and how to set it up.

Two things that are out of date, so do not rely on them:

- The source files attached to the Claude Project are copies from December 10, 2026. Read the real files through the linked folder.
- The Project instructions still describe the old delivery: downloadable files, a folder table, right-click steps. That changed on December 20 (see "How we work"). The code rules, product rules, security rules, and scope in those instructions all still hold.

## Where the project stands

Decision 98 set four chunks to **Milestone 2**: one complete program for one outlet that Derek can click through. All four are built, and two more since.

| Chunk | What it is | State |
|---|---|---|
| 1 | The content: lessons, flashcards, role play, exam | Done December 17 |
| 2 | The Build button and a saved program (decision 99) | Done, live |
| 3 | The program screens (decision 100) | Done, live |
| Reopened | The lesson writer (decisions 101 to 103) | Closed December 29 |
| 4 | The checker (decision 104) | Done, live, December 29 |
| 5 | Clearing a flag on screen (decision 105) | Done, live, tested by Derek December 29 |
| 6 | Fixing flagged words (decision 106) | Done, live, tested by Derek December 29 |
| Next | The share links | **Not settled** |

Live site: https://menu-standards-app.vercel.app (the menustandards.com domain is not connected yet). Deploy is a push to main.

**Test Kitchen** (`/admin/test-kitchen/test-kitchen`) holds two menus: `dinner.pdf` (58 items) and `btg.png` (29 wines by the glass). Its approved plan is **version 6**. Its program is **version 11**, status **Ready to share**. It was built as version 6 on December 29, 2026: 8 lessons, 18 role play scenarios, a 35-question food exam and an 18-question beverage exam. Versions 7 to 11 are Derek's saves on the Program screen: he cleared its 2 blockers, opened one again twice, cleared it once, and fixed it once. Today the A5 RIBEYE flag is cleared and the BLACK TRUFFLE BREAD flag is fixed, both on Derek's own word. They were test clicks. No chef was asked.

Milestone 2 is built, and a program has reached "Ready to share" for the first time. Derek has not yet done a full click-through of the program itself and said what he sees.

Last commit Claude confirmed on GitHub: `6ac1702`. After that, `docs/decisions.md`, `docs/build-plan.md`, and this note were written to the folder, for Derek to commit as the closing step. Check `.git/logs/HEAD` before assuming either way.

## How we work

This is the method that got six chunks built. Keep it.

**The roles.** Derek is the founder and the only Admin. He is an Advanced Sommelier and a self-taught developer who does not read code. The assistant makes every engineering call and says in one line what it chose. Derek is asked only about what staff see and what a guest hears.

**The loop, one chunk at a time:**

1. **Settle first** (decision 90). Before any code, give Derek a short plan in plain words: what he will see when the chunk is done, and the one or two calls that are his. Wait for "go".
2. **Build the whole batch.** One chunk is one thing Derek can see. All of its files are written together.
3. **Test offline before anything reaches him.** Use the test kit: every suite, both type checks, the screens in a real browser at phone and desktop width. Then break the code on purpose and confirm the tests notice (`mut/mutate.py` in the kit).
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
6. **Derek tests on the live site** and says what he sees. Tell him exactly what the screen should show when it worked.
7. **One real run per builder.** Fix only stop problems: truth, safety, or a broken program. Log style misses in the build plan and move on (decisions 95 and 98).
8. **Update the two documents as the work goes**, with no separate step for them.

**What the link can and cannot do.** The assistant reads and writes files in the linked folder only while the desktop app is open on that computer. It has no terminal there, so it cannot run lint, build, git, or the real models. Say that limit in one line before a build. A new thread must ask for the folder again: ask for read access to read the documents, and for write access only at "go", and warn Derek that the second ask shows a prompt. Never open `.env.local`. Read `private/results` only to check a run. Reading `.git/logs/HEAD` and `.git/logs/refs/remotes/origin/main` is a safe way to see what was committed and pushed. Do it after every "pushed".

Two limits met in this thread:

- Files under `node_modules` cannot be read through the link, so the Next.js guides that `AGENTS.md` points to cannot be opened. Follow the patterns already working in this repository: `src/app/api/plan/route.ts` for a route, and `window.location.reload()` after a save, as `PlanView.tsx` and `FlagsPanel.tsx` do.
- The test bench has no real React types and no ESLint. Derek's `pnpm lint` and `pnpm build` are the first real check of screen code. Both chunks in this thread went live on their first push, so the build passed, and Derek reported no lint errors. New screen code was written the way `PlanView.tsx` is written, for that reason.

**How to talk to Derek.**

- Tight. A short synopsis first, a few plain lines, then the one next action. No long explanations unless he asks.
- Keep code steps and testing steps apart.
- Explain the file, the folder, and the action. Explain the step, not the theory.
- If the plan changes, say what changed and why before asking for anything.
- No question boxes or pop-up choices. Ask in plain text.
- No em dashes anywhere. American English. Analogies only when asked.
- When he is confused, the instructions were unclear. Rewrite them. In this thread a test step that packed a check, an action, and three expected results into one list lost him. What worked: one line on what is being tested and why, then the clicks as a short numbered list that names the exact words on his screen, then what he should see.
- He moves ahead of the steps once he knows a screen. Say plainly what a test did and did not cover. When he cleared a flag again instead of fixing it, the fix had still not been tested, and it needed saying.
- For a screen Claude has not seen, such as a dashboard, ask for a screenshot before giving clicks. Do not guess at buttons.

**Things that have confused him, so say them up front:**

- A push changes the code. It does not change the saved program. The screen shows the last build until he clicks **Build again**.
- The **plan** version and the **program** version are different numbers. Every Save is a version, on the plan and on the program, so the number moves with each press.
- A file that is saved but not committed still shows as changed in VS Code. That is not a fault. It goes out with the next commit.
- The tabs on an outlet are Upload menus, Plan, Build, Program. Build is where a new version is made. Program is where it is read, and where flags are settled.
- Build again starts every flag fresh. Sentences are written new, the checker reads them, and nothing cleared or fixed on the old version carries over.

## Flags, as built

Decisions 104, 105, and 106 have the whole record. In short:

- **The checker** (decision 104) reads every sentence an AI wrote, inside the build, and only flags. Code decides what each kind of problem blocks. Blockers stop sharing. Review notes stop nothing. The trick test is `pnpm exec tsx scripts/check-trick.ts`. Run it before pushing any change to `src/lib/ai/prompts/check.md` or to the checker's model.
- **Clearing** (decision 105): someone who knows says the flagged words are right. On the Program screen, under each flag: "Are these words right? Confirmed by:" Not yet, The chef, The manager, Me. A cleared flag can be opened again.
- **Fixing** (decision 106): the words are wrong, so the right ones replace the whole piece the flag sits on. "Fix the words" opens that piece in a box. Code refuses an allergen or diet claim, a web address, an email address, and a phone number. The checker does not read fixed words: they are the house's own. A fixed flag cannot be opened again. Its words can be changed again.
- **One Save** for everything on the screen. Each Save is one new program version, stamped "admin". Nothing is overwritten.
- **Never cleared by anyone:** an allergen or diet claim, a planted instruction, and a piece the checker could not read. The first two can be fixed. The third needs a new build.
- **Where it lives:** `src/lib/engine/check.ts` (kinds, places, and where a piece is kept), `src/lib/engine/flags.ts` (the rules), `src/app/api/program/flags/route.ts` (the one route), `src/components/program/FlagsPanel.tsx` (the screen), and the rules in `src/lib/schemas/program.ts`.
- The screen decides nothing. The page works out what each flag offers on the server, and the route checks every change again against the saved program.

## Next: the share links

Nothing here is settled with Derek. It is the starting point for the plan the next thread puts to him.

Why this is next: a program can now reach "Ready to share", and nothing can share it. The links are the first time a manager or a server sees the product. They open Phase 8 of the build plan.

**What is already decided:**

- Every link is read only, ends in a long random code, and only a fingerprint of the code is stored (decision 2). `src/lib/schemas/links.ts` already holds the shape: audience (manager, director, student), kind (client or demo), fingerprint, label, expiry, cancel. The index already has a list for links. Read both before designing anything.
- Client links never expire. Demo links expire after 30 days. Any link can be canceled and reissued (decision 2).
- The student link stays locked until every blocker is settled (decision 3). `isShareable` in `src/lib/schemas/program.ts` is the test. A blocker opened again takes a program back to "Flags to clear", and that must lock its links.
- The app is static (decision 88). A link is a read-only view of the same program. Nothing a visitor taps is recorded. Nothing depends on who is looking, the date, or what they did before.
- The student link opens on a welcome, "Start here", and shows no counts (decision 85). The program is titled as the property's edition, and Menu Standards stays the platform name on every link page (decisions 37 and 86).
- `/share/*` and `/learn/*` are already on the open list in `src/lib/auth/access.ts`, so a link page checks its own code. The program screens were built as shared pieces in `src/components/formats/` so the links can reuse them (decision 100).

**To settle with Derek before code:**

1. Which links come first. The plain reading: the employee link and the manager link for one outlet, since he has said they are "basically the same" in version 1. The director link is the group view and can follow.
2. What a manager sees that an employee does not, if anything, in this first chunk. Pre-shift and the Current Bulletin are not settled (decisions 84 and 89), so the honest first answer may be "nothing yet".
3. Where he makes and cancels a link: the Program screen is the likely place (`LinksPanel.tsx` in the build plan).
4. What a visitor sees when a link is canceled, expired, or locked by an open blocker.

**Engineering and security questions the next thread owns:**

- `src/lib/links/tokens.ts`: codes from the system's secure random source, 32 characters or more, shown once when made, and compared by fingerprint in constant time.
- Guessing: a wrong code must look the same as a canceled one, and the link pages need a limit on attempts at Vercel's edge, as the unlock page has (decision 18b). That is a Vercel project setting, so say so first (decision 47).
- Link pages send no-referrer and no-index headers, and are never cached with someone's code in a shared cache.
- Only what a reader needs reaches a link page: lessons, flashcards, role play, exams. Never the flags, the cost, the version history, or any admin address.
- Role play scoring by AI is not built, and it is the one planned request from outside the gate. Leave it out of the first chunk unless Derek asks, and when it comes it needs its own usage limits (decision 15).
- The program's status becomes "shared" when a link goes out. `statusAfter` in `flags.ts` already keeps "shared" only while no blocker is open.

## Open items that are Derek's to settle, not to build

- His full click-through of the program on real screens: the first complete food and beverage program.
- Whether and how a lesson shows allergens (decision 100).
- The form of the 30-day plan (decision 84), and the details of the Current Bulletin (decision 89).
- The title of the card's middle piece: "Words to know" today, "On the label" in his first approval (decision 102).
- The synopsis on plan version 6 opens its second sentence with "Start with" the highest priced red. He has not commented on it. It can be changed with Adjust plan.
- Editing writing that has no flag on it (`CardEditor.tsx`). He agreed it can follow the share links, if he still wants it.

## Housekeeping

- The local OpenAI key `menu-standards-local-2` expires **March 29, 2027**. An expired key shows as "OpenAI answered with error 401 (token_invalidated)". The production key is good until September 29, 2027. Nothing in this thread called a model.
- The test kit in `private/test-kit` was saved with chunk 6. `private/` is not in Git. Its `mut/mutate.py` breaks the code in 117 named places and takes about 25 minutes in all. Never touch `src` in the bench while it runs.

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

> Read docs/handoff.md, docs/decisions.md, and docs/build-plan.md from my folder C:\Dev\menu-standards-app. Link the folder first. Then give me a short plan for the share links, in plain words, and wait for my go.
