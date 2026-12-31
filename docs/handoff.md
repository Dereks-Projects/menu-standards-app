# Menu Standards: handoff note

Written December 30, 2026, at the end of the thread that built chunk 7, the share links (decision 107), and agreed the next chunk with Derek.
Updated the same day by the thread that built chunk 8: the admin's Program screen, laid out like the team's view (decision 109). Chunk 8 is live: it passed lint and build and was pushed as commit `61c1009`.

Updated December 31, 2026 by the thread that built chunks 9 and 10. **Chunk 9, the "All groups" screen (decision 111), is live:** commit `db3ad74`, and Derek walked it.

**Chunk 10 is live: the team's link on a phone, the admin's tooltips, and the Overview fixes (decisions 113 and 114).** Commit `43ebe17` passed lint and build. Derek saw the welcome and said the phone is perfect. Two fixes came out of that walk. The band is a card on a wide screen: pushed as commit `9005338`. A lesson keeps its part in the page's address, so a refresh stays put and Back goes to the part before: pushed as commit `ddf5fb7`, live, and Derek tried it on his phone ("its awesome").

**Saving was broken on the live site and is fixed** (decision 112). Storage refused every save of the index, because the version tag that arrives with the file carries "W/" on the front. A save now asks storage for the tag. Derek pushed it and made a link at 5:44 PM on December 30, and the log proved the cause. The Vercel connector Derek added that day reads the logs. Use it to read only.

**Next, in this order:**
The walks of chunks 8, 9, and 10 are finished (December 31).
**The about page is live (decision 115):** commit `163509d`, with About in the menu and the footer and "Admin" renamed "All groups" in the menu. Derek looked at it and said "its done. good enough for now". The home page still reads "Hello world!", and the about page links to it.
**This thread ended here, on December 31, 2026. Derek asked to move on in a new thread.** Nothing is waiting for a push except this note and the build plan. The next thread starts by giving Derek a short plan for the next build (item 3 below: edit, archive, and delete groups and outlets) in plain words, and waits for his go. Draw it first if it adds a screen (decision 110).
1. Every check from chunks 7 to 10 is done. Asked about the paused links, Derek said "yes, links are behaving fine".
2. An open question he has not answered: keep showing the last approved version while a blocker is open, in place of pausing the links. It is written up under "Still to build in Phase 8" in the build plan.
3. The assistant proposed this order for what is left, and Derek has not said go on any of it: edit, archive, and delete groups and outlets; then the director's page and link; then the basics pages, the database, and the launch pages.
4. On December 31 Derek pointed out that the pending list left out the landing page, the about page, and the header and footer update. The landing page was already in Phase 11. The about page and the header and footer update were added to Phase 11 that day. He then gave the about page's six sections (decision 115), approved the drafted words with two changes, and the page was built the same day. For the header and footer he let the assistant's proposal stand: each public page is added to the menu and the footer as it is built, and "Admin" reads "All groups". Change the about page's words only with him. When he asks what is pending, list every open item in the build plan, the launch pages included.
The guest question in its own box (decision 113, item 4) is held. It reopens the lesson writer and needs a paid rebuild, so pitch its cost before building it.

**How Derek reads.** On December 31 a reply that named chunks, frames, a closed lesson writer, and a color code got "I don't know what the fuck you are talking about". Say what he will see, in his words, and nothing else. Do not ask him to decide what the assistant can decide. He said "we need to keep moving through these edits".

**The live site is `https://menu-standards-app.vercel.app`.** The menustandards.com domain is not connected to Vercel yet (it is at GoDaddy). The assistant sent him to menustandards.com on December 31, and that was wrong.

**Nothing is owed from the chunk 8 walk.** Derek has now seen every screen that is built: "All groups", the Overview, Review, Share, the four team tabs, the team's link, and a manager link. He made links and shut one off. No check is left.

Derek added a frame of his own to the drawing (`Artboard-r0l4`). Read it before changing the drawing, and never overwrite it. This file is replaced at each handoff.

## Read first, in this order

1. `docs/decisions.md` and `docs/build-plan.md` in Derek's folder. They are the source of truth and win over everything else, this note included. Decisions 107 to 110 are this thread's work. Read 109 and 110 before anything else: they say what to build next and how Derek wants to be shown it.
2. This note.
3. `private/test-kit/README.md` in Derek's folder: the offline test bench and how to set it up.

Two things that are out of date, so do not rely on them:

- The source files attached to the Claude Project are copies from December 10, 2026. Read the real files through the linked folder.
- The Project instructions still describe the old delivery: downloadable files, a folder table, right-click steps. That changed on December 20 (see "How we work"). The code rules, product rules, security rules, and scope in those instructions all still hold.

## Where the project stands

Decision 98 set four chunks to **Milestone 2**: one complete program for one outlet that Derek can click through. All four are built, and three more since.

| Chunk | What it is | State |
|---|---|---|
| 1 | The content: lessons, flashcards, role play, exam | Done December 17 |
| 2 | The Build button and a saved program (decision 99) | Done, live |
| 3 | The program screens (decision 100) | Done, live |
| Reopened | The lesson writer (decisions 101 to 103) | Closed December 29 |
| 4 | The checker (decision 104) | Done, live, December 29 |
| 5 | Clearing a flag on screen (decision 105) | Done, live, tested by Derek December 29 |
| 6 | Fixing flagged words (decision 106) | Done, live, tested by Derek December 29 |
| 7 | The share links: employee and manager (decision 107) | Live December 30, commit `133bb57`. Lint and build passed first time. Derek made an employee link and used the program on his phone |
| 8 | The admin's Program screen as tabs (decision 109) | **Live December 30. The walk through (decision 110) is half done** |
| fix | Saving the index (decision 112) | **Live December 30, and proven by the log** |
| 9 | The "All groups" screen (decision 111) | **Live December 31, and walked** |
| 10 | The team's link on a phone, admin tooltips, and the Overview fixes (decisions 113 and 114) | **Live December 31, with both fixes from the walk. Walked and approved by Derek** |

Live site: https://menu-standards-app.vercel.app (the menustandards.com domain is not connected yet). Deploy is a push to main.

**Test Kitchen** (`/admin/test-kitchen/test-kitchen`) holds two menus: `dinner.pdf` (58 items) and `btg.png` (29 wines by the glass). Its approved plan is **version 6**. Its program is **version 11**, status **Ready to share**. It was built as version 6 on December 29, 2026: 8 lessons, 18 role play scenarios, a 35-question food exam and an 18-question beverage exam. Versions 7 to 11 are Derek's saves on the Program screen: he cleared its 2 blockers, opened one again twice, cleared it once, and fixed it once. Today the A5 RIBEYE flag is cleared and the BLACK TRUFFLE BREAD flag is fixed, both on Derek's own word. They were test clicks. No chef was asked.

Milestone 2 is built, and a program has reached "Ready to share" for the first time. Derek has not yet done a full click-through of the program itself and said what he sees.

Last commit Claude confirmed on GitHub: `04a1a6b`, the documents that closed chunks 5 and 6. After that, chunk 7's files, both documents, this note, and the test kit were written to the folder for Derek to lint, build, commit, and push. Check `.git/logs/HEAD` and `.git/logs/refs/remotes/origin/main` before assuming either way. Chunk 7 has never been through `pnpm lint` or `pnpm build` unless that log shows a commit for it. If lint or build failed, that is the first thing to fix: ask Derek for the exact message.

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
- The test bench has no real React types and no ESLint. Derek's `pnpm lint` and `pnpm build` are the first real check of screen code. Chunks 5 and 6 went live on their first push. New screen code is written the way `PlanView.tsx` and `FlagsPanel.tsx` are written, for that reason.
- The session can stop and start again in the middle of a build. Files under `/home/claude/work` survived it once. Save the test kit to Derek's folder as soon as a chunk's tests pass.
- Every command in the session shares one memory limit. A long run of the break-on-purpose tool can have a test stopped from outside. `mut/mutate.py` now tells a test that was stopped ("CRASHED") from one that failed ("noticed"). Run its groups one at a time.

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

## Share links, as built

Decision 107 has the whole record. In short:

- **Two links for one outlet.** An employee's is `/learn/{code}` and opens on the welcome. A manager's is `/share/{code}` and opens on the overview. Both are read only and show the same program.
- **Made on the Program screen**, in the Links section, and only while nothing blocks sharing. A new link is shown once. Only its fingerprint is stored, so it cannot be shown again: cancel it and make a new one.
- **A link always shows the newest version.** Build again, or opening a blocker again, pauses every link until the blockers are settled. A visitor is told the program is being updated. Derek chose this over links that stay on the last version he released.
- **A dead link looks one way.** A wrong code, a canceled link, and an expired one get the same page.
- **"Shared" is worked out, not saved.** Making or canceling a link never makes a program version. The program file is not touched by links.
- **A link page holds the reader's copy only** (`src/lib/links/reader.ts`): no flags, cost, history, edit stamps, or allergens. A field added to the program stays out of every link until it is named there.
- **Where it lives:** `src/lib/links/` (`tokens.ts`, `links.ts`, `reader.ts`, `open-link.ts`), `src/app/api/links/route.ts`, `src/components/reader/` (the pages both links share), `src/app/learn/[token]/` and `src/app/share/[token]/` (thin page files), `src/components/program/LinksPanel.tsx`, and the Links section in `src/app/admin/[group]/[outlet]/page.tsx`.
- **Fresh on every visit.** `open-link.ts` reads the request's headers first, which keeps Next.js from saving a link page. Do not remove that line. If Derek's build or the live site shows a link page being kept after its link is canceled, that line is where to look.

**What Derek was told to test on the live site:** make an employee link and a manager link on Test Kitchen, open each on a phone, cancel one and see it stop, then open a blocker again and see the other say the program is being updated. Ask him what he saw before building anything else.

**Still open from chunk 7:**

- One Vercel Firewall rule for `/learn` and `/share`, in the Menu Standards project only: a flood control, set high because a whole staff on a restaurant's Wi-Fi shares one address. It is a dashboard step for Derek. Ask for a screenshot of the Firewall screen before giving clicks, and say first that it is a project setting, not a team one (decision 47).

## Chunk 8, the admin's Program screen: built, not yet live

Decision 109 has the seven points and the calls made while building, and the build plan has the list and what was logged. The drawing Derek agreed is at https://claude.ai/artifact/37pzXsTJv7KR9qKXPWzpwu.

- **What is in the folder.** New: `src/app/admin/[group]/[outlet]/review/page.tsx`, `share/page.tsx`, and `lessons/page.tsx`, `src/lib/tenants/standing.ts`, and `src/components/ui/LocalDate.tsx`. Changed: the outlet's `page.tsx` (now the Overview), the four team pages beside it, the `upload`, `plan`, and `build` pages, `OutletNav`, `ProgramFrame`, `FlagsPanel`, `LinksPanel`, `ReaderFrame`, `PlanView`, `BuildView`, `open-outlet.ts`, and their style sheets.
- **If lint or build fails,** that is the first thing to fix. Ask Derek for the exact message. The bench has no real React types and no ESLint, so his two commands are the first real check.
- **When it is live, walk Derek through it** (decision 110): the line of steps, then Overview, Review, Share, and the four team tabs, one screen at a time, saying what each is for. Test Kitchen should open on "Ready to share" or "Shared with your team", depending on whether his link from this morning is still working.
- **During the walk, try what chunk 7 left:** shut a link off on the Share tab, open a blocker again on the Review tab and see the Share tab say the links are paused, and make a manager link.
- **The test kit was saved again with chunk 8.** Its README says what is new: `make-pages.js`, the scenes for the tabs in `run2.js`, and the breaks for chunk 8 in `mut/mutate.py` (groups `c8s`, `c8r`, `c8p`, `c8l`, `c8n`).

What follows is the plan this chunk was built from, kept for the record.

- **What happened on December 30.** The first link worked on Derek's phone on the first try. He called the server-facing product "about 80% to 90% of what we need" and "awesome". He also called the admin's Program screen cluttered and confusing, and he called the way the link was handed to him, as a checklist, a major miss. Decision 110 is the fix: draw a screen before building it, and walk him through a finished one, one screen at a time, saying what it is for.
- **This chunk is screens only.** Today the program home at `src/app/admin/[group]/[outlet]/page.tsx` stacks status, synopsis, the checker (`FlagsPanel.tsx`), the links (`LinksPanel.tsx`), the format tiles, and every lesson. They move onto tabs. `ProgramFrame.tsx` and `OutletNav.tsx` are where the tabs and the line of steps go. The lesson, flashcards, role play, and exam pages already exist under that folder.
- **Two small changes to how Share works**, both in the drawing and agreed: one "Make the link" button after choosing who it is for, and "Shut it off" in place of "Cancel this link". The route does not change.
- **Colors.** One accent. Status is a word with a small mark beside it, never a colored chip alone.
- **Still to try live, during the walk through:** shutting a link off, a blocker pausing a link, and the manager link.
- **Derek's own list for the link pages is open.** He said the tabs across the top look a little odd. Ask what else as he uses it. Do not go looking for more.
- **The landing page's words are settled** (decision 108). The page itself is Phase 11.
- **Uncommitted in his folder as this note was updated:** every chunk 8 file, `docs/decisions.md`, `docs/build-plan.md`, and this file. The three documents as they stood before chunk 8 were committed and pushed on December 30 ("Docs: decisions 108 to 110, chunk 8 planned").

## Chunk 10: live, with one fix waiting for a push

Decisions 113 and 114 have the calls made while building, and the build plan has the list and what was logged.

- **What is in the folder.** New: `src/components/formats/lesson-text.ts` and `LessonPager.tsx`, and `src/components/ui/Tip.tsx`, `Tip.module.css`, and `TipKeys.tsx`. Changed: `src/app/globals.css` (three tokens for the band), `LessonView.tsx`, `Formats.module.css`, the three files in `src/components/reader/`, `OutletNav.tsx`, `ProgramFrame.tsx`, `Program.module.css`, `src/app/admin/page.tsx`, and `src/app/admin/[group]/[outlet]/page.tsx`.
- **What Derek should see on a phone.** A team link opens on a dark band with the restaurant's name and one white button, "Start the first lesson". Five tabs sit on one line: Start, Lessons, Cards, Role play, Exam. A lesson shows "Part 1 of 2", menu items closed with a name and a price, and a dark "Next" button at the bottom.
- **What Derek should see on a desktop.** Resting the pointer on Menus, Plan, Build, Program, or any Program tab shows a small dark box that says what it is for. The Overview's title is the restaurant's name, and "Make another link" is a white button.
- **No saved program changed.** Test Kitchen does not need a rebuild.
- **The test kit was saved again with chunk 10.** Its README says what is new.

## Chunk 9, the "All groups" screen: live

Decision 111 has the calls made while building, and the build plan has the list and what was logged.

- **What is in the folder.** New: `src/lib/tenants/outlet-stand.ts`. Rewritten: `src/app/admin/page.tsx` and `src/app/admin/Admin.module.css`. One word changed: `OUTLET_STEPS` is exported from `src/components/outlet/OutletNav.tsx`.
- **What Derek should see on the live site.** The page is titled "All groups". One line at the top says what needs him. Test Kitchen is one card: "Shared with your team" and a dark "Open the program" button if a link is working, or "Ready to share" and "Make a link" if none is. Under it, four steps: Menus, Plan, Build, Program.
- **One change from the drawing**, said to Derek: the version number sits under Program, and Build says "Built".
- **The test kit was saved again with chunk 9.** Its README says what is new: `stand.test.ts`, `groups.test.tsx`, `run6.js`, and the groups `c9s`, `c9g`, and `c9b` in `mut/mutate.py`.

## After chunk 8: the rest of Phase 8

Nothing here is settled with Derek. Draw it, put a short plan to him, and wait for "go" (decisions 90 and 110). The candidates, from the build plan:

1. The director link and the group page: every outlet of one group, read only.
2. The command screen: each outlet's program status, open flags, links, and demo days left.
3. Editing writing that has no flag on it (`CardEditor.tsx`), which Derek agreed can follow the share links, if he still wants it.

His own open items below may come first: his full click-through of the program, now possible on a phone through a link.

**Background that still holds:**

- Every link is read only, ends in a long random code, and only a fingerprint of the code is stored (decision 2). `src/lib/schemas/links.ts` already holds the shape: audience (manager, director, student), kind (client or demo), fingerprint, label, expiry, cancel. The index already has a list for links. Read both before designing anything.
- Client links never expire. Demo links expire after 30 days. Any link can be canceled and reissued (decision 2).
- The student link stays locked until every blocker is settled (decision 3). `isShareable` in `src/lib/schemas/program.ts` is the test. A blocker opened again takes a program back to "Flags to clear", and that must lock its links.
- The app is static (decision 88). A link is a read-only view of the same program. Nothing a visitor taps is recorded. Nothing depends on who is looking, the date, or what they did before.
- The student link opens on a welcome, "Start here", and shows no counts (decision 85). The program is titled as the property's edition, and Menu Standards stays the platform name on every link page (decisions 37 and 86).
- `/share/*` and `/learn/*` are already on the open list in `src/lib/auth/access.ts`, so a link page checks its own code. The program screens were built as shared pieces in `src/components/formats/` so the links can reuse them (decision 100).

**Still true for whatever comes next:**

- Role play scoring by AI is not built, and it is the one planned request from outside the gate. Leave it out unless Derek asks, and when it comes it needs its own usage limits (decision 15).
- The director link covers a whole group. `src/lib/schemas/links.ts` already allows it (no outlet, no program). `open-link.ts` refuses it today, and the links route will not make one.

## Open items that are Derek's to settle, not to build

- His full click-through of the program on real screens: the first complete food and beverage program.
- Whether and how a lesson shows allergens (decision 100).
- The form of the 30-day plan (decision 84), and the details of the Current Bulletin (decision 89).
- The title of the card's middle piece: "Words to know" today, "On the label" in his first approval (decision 102).
- The synopsis on plan version 6 opens its second sentence with "Start with" the highest priced red. He has not commented on it. It can be changed with Adjust plan.
- Editing writing that has no flag on it (`CardEditor.tsx`). He agreed it can follow the share links, if he still wants it.

## Housekeeping

- The local OpenAI key `menu-standards-local-2` expires **March 29, 2027**. An expired key shows as "OpenAI answered with error 401 (token_invalidated)". The production key is good until September 29, 2027. Nothing in this thread called a model.
- The test kit in `private/test-kit` was saved with chunk 7. `private/` is not in Git. Its `mut/mutate.py` breaks the code in 201 named places, 84 of them for the links. Run it one group at a time, and never touch `src` in the bench while it runs.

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

> Read docs/handoff.md, docs/decisions.md, and docs/build-plan.md from my folder C:\Dev\menu-standards-app. Link the folder first. Then tell me where chunk 8 stands, and walk me through the Program screen one screen at a time.
