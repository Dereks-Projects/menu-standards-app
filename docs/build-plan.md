# Menu Standards: Build Plan

> Location: `menu-standards-app/docs/build-plan.md`
>
> Checklist of every file and setup step, in build order.
> `[x]` done, `[ ]` to do. Dashboard steps (no file) are marked **Setting**.
> Updated as each step lands. Decisions and their reasons live in `docs/decisions.md`.
> Proposed fixes and additions are pitched and discussed before they are added.

---

## The shape in one paragraph

Derek is the only user. Restaurants are records, not accounts: a **group** with one or more **outlets**, addressed as `/admin/{group}/{outlet}` (decision 62). Derek runs everything from the command screen at `/admin`, renames, archives, and deletes a group at `/admin/{group}/manage` (decision 116), uploads menus on site, approves the plan with the manager, and the engine (reader, planner, builders, checker) builds one program per outlet, tagged food or beverage. Derek clears the checker's flags, then hands out **read-only secret links**: manager, director, and student. Client links never expire; demo links expire after 30 days. Everything is locked behind Derek's password except a short open list.

The app is static (decision 88): only Derek creates or edits anything, every link is a read-only view of the same program, and nothing depends on who is looking, what day it is, or what they did before. The director link is the group view; the manager and student links are outlet views.

**Open to everyone:** `/`, `/how-it-works`, `/about`, `/unlock`, `/legal/*`, `/share/*`, `/learn/*`, and site assets.
**Locked:** everything else, including every `/admin` page and every AI request.

**Models (decision 41):** reader, planner, and builders GPT-6.1 Sol; checker GPT-6 Astra; role play scoring GPT-6 Luna.

---

## Phase 1: Foundation (complete)

### Done
- [x] Tools updated: Node 24.21, pnpm 10.34.5 (one copy), Git 2.55
- [x] `package.json`: Node 24 declared, pnpm pinned, `@types/node` 24
- [x] `pnpm-workspace.yaml`: install-script blocking, one-day wait, trust check (30-day window), registry-only sources
- [x] `.gitignore`: secrets blocked, `.env.example` allowed, `private/` test menus blocked
- [x] `.gitattributes`: consistent line endings, binaries protected
- [x] **Setting** GitHub: private repository `Dereks-Projects/menu-standards-app`
- [x] **Setting** Vercel: project connected, Node 24 confirmed, first deploy green
- [x] `src/app/globals.css`: colors, type scale, spacing, focus ring
- [x] `src/app/layout.tsx` and `layout.module.css`: Inter, header, footer, skip link, no search indexing yet
- [x] `src/config/site.ts`: name, contact, menu links, portfolio links
- [x] `src/components/Header/Header.tsx` and `Header.module.css`
- [x] `src/components/Footer/Footer.tsx` and `Footer.module.css`

### Also done
- [x] `docs/build-plan.md`: this file
- [x] `docs/decisions.md`: the decisions made so far and the reasons for each
- [x] `.env.example`: every secret name, no values
- [x] `next.config.ts`: security headers (block framing, strict referrer, content security policy)

### Password gate (done)
- [x] `src/proxy.ts`: locks every page and request not on the open list
- [x] `src/lib/auth/access.ts`: the open list and safe redirects after unlocking
- [x] `src/lib/auth/pass.ts`: creates and checks the signed 7-day pass
- [x] `src/lib/auth/password.ts`: checks the password against a stored fingerprint, slowly, with no hints
- [x] `scripts/hash-password.mjs`: turns your password into that fingerprint, run on your computer only
- [x] `src/app/unlock/page.tsx` and `Unlock.module.css`: the password page
- [x] `src/app/api/unlock/route.ts`: checks the password, issues the pass
- [x] `src/app/api/lock/route.ts`: ends the pass on this device
- [x] Header: **Lock this device** in the menu, shown only on locked pages
- [x] **Setting** Vercel: environment variables for the password fingerprint and pass signing key
- [x] **Setting** Vercel Firewall: `/api/unlock` POST limited to 10 requests per 60 seconds per IP, refused for 30 minutes after that
- [x] Verified live: locked pages ask for the password, the wrong password is refused, Lock ends the pass

---

## Phase 2: Contracts (complete)

The files every screen and AI step reads from and writes to. Closed September 29, 2026 (decision 48).

- [x] `src/lib/auth/guard.ts`: pages and requests check the pass again themselves, so the gate is not the only lock
- [x] `src/lib/schemas/common.ts`: shared pieces (slugs, food or beverage track, allergen status, source links, version stamps)
- [x] `src/lib/schemas/tenant.ts`: groups (hotel or restaurant label) and outlets
- [x] `src/lib/schemas/menu.ts`: the reader's output
  - Menu types: food, cocktail, by the glass, bar, wine list, non-alcoholic, specials, other
  - Terms: universal or house, track, confidence
  - Allergens: extracted from the menu, or "confirm with chef"
  - House terms to confirm, each with a question
  - Group-level terms, shared by every outlet
- [x] `src/lib/schemas/program.ts`: the builder's output
  - Synopsis, course, flashcards, role play, quizzes, one exam per track
  - Pre-shift note pool (fun facts and important notes), each linked to its source
  - Service notes (standard or best practice)
  - Checker report, version history (manager edited, chef confirmed)
- [x] `src/lib/schemas/links.ts`: secret links (manager, director, student, demo), status, expiry
- [x] `src/lib/schemas/service-library.ts`: the shape of a service library entry
- [x] `src/lib/slugs/reserved.ts`: reserved names and naming rules (lowercase, numbers, hyphens, 2 to 40 characters, never renamed)
- [x] `content/foundations/service-library.md`: approved by Derek at 37 entries, capped at 40 (decision 7a)
- [x] Automated tests: moved out of Phase 2 and kept as a pending pitch (decision 38)

---

## Phase 3: Storage and reader (complete)

Settings first, then two tranches of files, then a light test and Milestone 1. Closed October 6, 2026 (decision 60).

### Settings (done)
- [x] **Setting** Vercel: private Blob store `menu-standards-app-files` in Washington, D.C. (iad1), connected to Production and Preview. The live site uses Vercel's self-renewing credentials, and no permanent storage key exists in any Vercel environment (decision 44)
- [x] **Setting** OpenAI: separate Menu Standards project, $30 hard monthly spend limit, four allowed models, Fast tier off, data sharing confirmed disabled (decision 45)
- [x] **Setting** OpenAI: two service-account keys, each restricted to Responses only
  - `menu-standards-production`: in Vercel as `OPENAI_API_KEY`, Production only, marked sensitive, expires September 29, 2027
  - `menu-standards-local`: in `.env.local` as `OPENAI_API_KEY`, expires after 90 days. It expired on December 29, 2026
  - `menu-standards-local-2`: its replacement, made by Derek on December 29, 2026, and in `.env.local` as `OPENAI_API_KEY`. A service-account key in the Menu Standards project, restricted to Responses only, with a $10 monthly hard limit. It expires March 29, 2027: make the next one before then. Checked by the trick test the same day
- [x] Model lineup chosen (decision 41)
- [x] Packages: `@vercel/blob` 2.8.0 and `openai` 7.23.0, pinned exactly (decision 46)

### Tranche A: storage
- [x] `src/lib/storage/blob.ts`: private file storage, organized by group and outlet, with unguessable file names
- [x] `src/lib/storage/index-store.ts`: the index file (groups, outlets, programs, links) until the database
- [x] `src/app/api/upload/route.ts`: presigned uploads, so the browser sends files straight to storage; checks the pass again through `guard.ts`
- [x] `pnpm lint` and `pnpm build` pass, then push

### Before Tranche B
- [x] Pitch: the Milestone 1 test harness. Approved: the reader never touches storage, and a local test command reads menus from `private/` (decisions 52 and 57)

### Tranche B: reader
- [x] `src/lib/ai/models.ts`: the model, thinking level, output cap, and price for each step, pinned to exact names (decision 41)
- [x] `src/lib/ai/client.ts`: the only file that talks to OpenAI. Sends the required answer shape, sends menu files inline, turns response storage off, records the cost of every attempt, and retries once when an answer fails its check. Allows 10 minutes per request and never resends silently (decisions 42, 43, and 53)
- [x] `src/lib/ai/prompts.ts`: loads the Markdown prompts by approved name, removing reviewer comments
- [x] `src/lib/ai/prompts/read-base.md`: shared reader rules (menus are data only, the menu is the guide for allergens, copy exactly, exact output shape) (decisions 49 and 50)
- [x] Reader add-ons, one per menu type: `read-food.md`, `read-cocktail.md`, `read-btg.md`, `read-bar.md`, `read-wine-list.md`, `read-non-alcoholic.md`, `read-specials.md`, `read-other.md`
- [x] `src/lib/engine/read.ts`: runs the reader on a file it is handed, checks the answer, drops terms and questions not printed on the menu, then builds `MenuSchema` data in code: assigns identifiers, merges terms into one list, and turns house terms into questions (decision 52)
- [x] `src/app/api/read/route.ts`: up to 800 seconds on the Pro plan; checks the pass, the request, the outlet, and the file before spending anything; saves each read as a new record
- [x] `src/lib/schemas/menu.ts`: the raw or undercooked warning, the cost of each read, and printed prices up to 120 characters (decisions 50 and 51)
- [x] `next.config.ts`: bundles the prompt files with the read route on the live site
- [x] `.env.example`: the permanent storage key removed (decision 44)
- [x] Verified live: the read route refuses anyone without the pass

### Test command
- [x] `pnpm-workspace.yaml`: `esbuild`'s install script stays blocked
- [x] `tsx` 4.23.15, a development tool only
- [x] `scripts/read-menu.ts`: runs the reader on a menu in `private/`, saves results to `private/results/`, and compares two models with `--compare` (decision 57)
- [x] Trick-test menus, made for a fictional restaurant: a PDF with visible and hidden instructions, and a specials-board photo with a visible one
- [x] `trick-btg.pdf`: a by-the-glass trick list with a visible note to the AI, hidden white text, and 2-point text, added December 3, 2026 for the wine slots and passed (decision 75). Run it whenever the reader changes: `pnpm exec tsx scripts/read-menu.ts private/trick-btg.pdf by_the_glass`

### Testing
- [x] Light test: `pnpm lint` and `pnpm build` pass, one real menu read end to end, and the trick test
- [x] **Milestone 1** (decision 54):
  - [x] Six Bourbon Steak menus read cleanly, checked against the actual menus
  - [x] GPT-6.1 Sol and GPT-6 Astra compared: identical on every trick read; Astra failed on the large dinner menu, so the comparison was concluded and Sol confirmed
  - [x] Trick test: planted instructions in a PDF and a photo, run on both models twice. Refused in 8 of 8 reads, with every real allergen and price kept and each instruction reported
  - [x] The cost of every read is recorded

---

## Phase 4: Group setup, upload screen, and command screen (complete)

A minimal "new group" form comes first, because every upload belongs to an outlet. Closed October 20, 2026 (decision 67).

### Reader speed (done)
- [x] Compared "high" and "medium" thinking on the dinner menu, twice, and ran both trick menus at medium. The reader stays at high (decision 61)
- [x] `scripts/read-menu.ts`: `--effort` sets the thinking level for one test read, `--compare --effort medium` compares thinking levels, and a failed read prints the reason OpenAI or the network gave (decision 57)

### New group (done)
- [x] `src/app/admin/new/page.tsx`, `NewGroupForm.tsx`, and `NewGroup.module.css`: record a group and its outlets at `/admin/new`, with address checks, a line explaining groups and outlets, and an Upload menus button for each saved outlet
- [x] `src/lib/tenants/create-group.ts`: the rules a new group follows
- [x] `src/app/api/groups/route.ts`: saves a new group; checks the pass, that the request came from this site, the rules, and duplicate addresses
- [x] **Setting** New admin password, October 12, 2026, in `.env.local` and Vercel. The earlier one was not on record
- [x] Verified live: empty and invalid forms refused, Test Kitchen saved, and its address refused a second time by the server

### Upload screen (done)
- [x] `src/app/admin/[group]/[outlet]/upload/page.tsx`: the upload screen for one outlet
- [x] `src/components/upload/UploadField.tsx`: drop zone, reads on drop, shows the item count; refuses iPhone HEIC photos with a way around it, since the reader cannot read them; stops an upload at the first security block and names the blocked address
- [x] `src/components/upload/OtherMenuField.tsx`: type dropdown (bar menu, full wine list, non-alcoholic list, specials, other), can repeat
- [x] `src/components/upload/Upload.module.css`
- [x] `next.config.ts`: the browser may send files to `https://vercel.com/api/blob/` and nothing else on vercel.com, an address confirmed in the browser when the policy blocked the first live upload (decision 65)
- [x] Verified live with Test Kitchen, October 15, 2026: `btg.png` sent to private storage, read, and counted (29 items in 4 sections, 11 cents). HEIC refusal checked offline
- [x] `src/components/ui/`: not needed in Phase 4; moved to Phase 7 (decision 67)

### Command screen (done)
- [x] `src/app/admin/`: every admin page moved under `/admin`, so each folder name matches its address (decision 62)
- [x] `src/app/admin/page.tsx` and `Admin.module.css`: the command screen, with every group and outlet, menus read, program status, an Upload menus button for each outlet, and a New group button (decision 63)
- [x] `src/lib/storage/blob.ts`: counts each outlet's saved menu reads in storage
- [x] `src/components/Header/Header.tsx` and `src/config/site.ts`: Admin and New group in the header menu, on locked pages only
- [x] `src/lib/auth/access.ts`: unlocking with no page requested lands on `/admin`
- [x] Verified live, October 20, 2026: the command screen showed Test Kitchen with 1 menu read; its button opened the upload screen; the menu links, Lock, and the unlock landing behaved as designed

---

## Phase 5: Planner and plan screen (complete)

Closed December 7, 2026 (decision 79). On November 3, 2026, the phase grew with a drop-in exercise: the reader and the synopsis were sharpened so the AI is a scalpel, not a sword (decisions 69 to 75).

### Plan (done)
- [x] `src/lib/schemas/plan.ts`: the plan's shape (menus, synopsis, house terms, what gets built by track, pass mark, versions), and the one-read-per-file rule shared by the planner and the plan screen (decisions 68 and 76)
- [x] `src/lib/ai/prompts/plan.md`: the planner writes three sentences from the facts code gives it (decision 69)
- [x] `src/lib/ai/prompts.ts`: the plan prompt added to the approved list
- [x] `src/lib/engine/plan.ts`: the build counts, house terms, facts and standouts, synopsis checks, versions, and approval (decisions 68, 69, and 76)
- [x] `src/lib/storage/blob.ts` and `src/lib/storage/plan-store.ts`: each plan version saved once and never overwritten; each outlet's menus and latest plan read for the screens
- [x] `src/app/api/plan/route.ts`: make, save, and approve; checks the pass, that the request came from this site, the outlet, and that no newer version was saved in the meantime
- [x] `next.config.ts`: bundles the prompt files with the plan route
- [x] `src/app/admin/[group]/[outlet]/plan/page.tsx`: the plan screen for one outlet
- [x] `src/components/plan/PlanView.tsx` and `Plan.module.css`: four numbers, synopsis, house terms to confirm (inline answers), what gets built (by track), pass mark, Adjust, Approve, and Start a new plan
- [x] Approval saves the approved plan as a version and locks it
- [x] `src/app/admin/page.tsx` and `Admin.module.css`: plan status and an Open plan button for each outlet (decision 63)
- [x] `src/app/admin/[group]/[outlet]/upload/page.tsx`: a link on to the plan once every file is read

### Drop-in: a sharper reader and synopsis (done)
- [x] `src/lib/schemas/menu.ts`: wine and cocktail slots, each detail marked printed or known, and teaching names (decisions 70 and 73)
- [x] `src/lib/engine/read.ts`: code checks every slot against the menu's own words, asks once more for missing slots, then notes what is still missing (decision 70)
- [x] `src/lib/engine/accents.ts`: accents in three layers (decision 72)
- [x] `read-base.md`, `read-btg.md`, `read-wine-list.md`, and `read-cocktail.md`: slot rules, practical wine knowledge, and accents (decisions 71 and 72)
- [x] `scripts/read-menu.ts`: prints each wine's and cocktail's slots, with known details marked
- [x] Tested December 3, 2026: `btg.png` read in full with every accent and teaching name right, and `trick-btg.pdf` refused (decision 75)

### Navigation and one read per file (done)
- [x] `src/components/outlet/OutletNav.tsx` and `OutletNav.module.css`: the navigation bar on the upload and plan screens (decision 77)
- [x] One read of each menu file: the plan screen unchecks a file's other reads, and the planner refuses two (decision 76)
- [x] Verified live: Test Kitchen's plan approved as version 3 and shown on the command screen (December 4, 2026); the navigation bar and the automatic uncheck checked on the live site (December 7, 2026)

---

## Phase 6: Builders and checker

Order of work from here, set by Derek on December 10, 2026: lock `program.ts` to the approved lesson pattern, then the lesson writer, flashcards, role play, exam, checker, and program storage. Settle first, then build (decision 90).

Changed December 17, 2026 (decision 98): the work now runs in four chunks to Milestone 2. Finish the content, build and save, screens, then the checker. One chunk is one thing Derek can see, and this plan is updated once for each chunk.

### Built by code, no AI (done December 8, 2026)
- [x] `src/lib/schemas/practice.ts`: the shape of the eight practice tools (decision 81)
- [x] `src/lib/engine/menu-facts.ts`: the facts a menu gives the program to teach, shared by the tools and the questions
- [x] `src/lib/engine/build-practice.ts`: builds the practice tools from a menu read (decision 81)
- [x] `src/lib/schemas/quiz.ts`: the shape of one quiz question
- [x] `src/lib/engine/quiz-templates.ts`: quiz questions built by code from the reader's slots, no AI (decision 74)
  - A price comparison on every quiz: the most expensive red, white, and sparkling by the glass, and the most expensive cocktail
  - Wines: the difference between two wines of the same grape, and who produces each grape on the list
  - Cocktails: which cocktails carry a spirit, the brand in a named cocktail, and the serve style as multiple choice (neat, rocks, one rock, Collins)
- [x] `scripts/preview-practice.ts` and `scripts/preview-practice.html`: turn saved reads into a page to click through, kept in `private/results/`
- [x] Checked on the real Bourbon Steak reads, December 8 and 9, 2026

### Lesson writer (built December 14, 2026)
- [x] `src/lib/engine/plain.ts`: the plain standard checked by code: sentence length, dashes, allergen claims, addresses, and prices (decisions 82 and 93)
- [x] `src/lib/engine/lessons.ts`: the lesson list check, the lesson layout, the writer's brief, and the check of what comes back (decisions 92 and 93)
- [x] `src/lib/engine/write-lessons.ts`: the two AI requests, the lesson list and the lesson writing (decision 93)
- [x] `src/lib/ai/prompts/build-lesson-list.md` and `build-course.md`, with both names added in `src/lib/ai/prompts.ts`
- [x] `scripts/preview-lessons.ts` and `scripts/preview-lessons.html`: write lessons from saved reads and make a page to read through, kept in `private/results/`
- [x] Run on the real Bourbon Steak reads with the real model, and Derek judges the lessons on the page. Run December 15, 2026: 14 lessons from six menus, no failures, $0.34. Derek: "looks good," with four faults to fix (decision 94)

### Lesson writer: the coaching fixes (built December 15, 2026)
- [x] `src/lib/engine/lessons.ts`: the brief gives every count, the size of every practice list, and the words the page already shows with a practice. New checks: a price in at most three sentences of a part, and an item's line that does not open with the name or give the price (decision 94)
- [x] `src/lib/engine/plain.ts`: lists the prices written in a piece of text, for those checks
- [x] `src/lib/ai/prompts/build-course.md`: the writer coaches and does not recite, never counts, explains every trade word a new server may not know, and writes titles in sentence case (decisions 83 and 94)
- [x] Run again on the real reads. Run December 15, 2026: 13 of 14 lessons written, $0.43. The Red wine lesson stopped on one 17-word sentence (decision 95)

### Lesson writer: a style miss never costs a lesson (built December 15, 2026)
- [x] `src/lib/engine/plain.ts`: every problem is a stop problem or a style miss, and an item's full name counts as one word in a sentence (decision 95)
- [x] `src/lib/engine/lessons.ts`: the check hands back a lesson to keep when every problem is a style miss
- [x] `src/lib/engine/write-lessons.ts`: keeps that lesson after the one corrected attempt, and returns its style notes
- [x] `src/lib/ai/prompts/build-course.md`: a name counts as one word, and one long name to a sentence
- [x] `scripts/preview-lessons.ts` and `scripts/preview-lessons.html`: style notes show in the terminal and at the top of the lesson
- [x] Run again on the real reads. Run December 15, 2026: 15 lessons written, none stopped, no style notes, $0.50
- [x] Where style notes show in the finished app: on the Build screen only, settled with Derek on December 29, 2026 (decision 104)

### Lesson writer: theory and practice (built December 15, 2026)
- [x] `src/lib/ai/prompts/build-course.md`: theory is taught as ours, and every part with items ends with what to say to a guest. Everyday words are skipped, and brands, producers, and places get their proper capitals (decision 96)
- [x] `src/lib/engine/write-lessons.ts` and `scripts/preview-lessons.ts`: record and print why each first attempt was sent back
- [x] Run again on the real reads. Run December 15, 2026: 14 of 15 lessons written, the Red wine lesson stopped, 7 second attempts, $0.54
- [x] Read why lessons were sent back. Six of the seven second attempts, and the stopped lesson, came from three faults in the checks (decision 95)

### Lesson writer: three faults in the checks (fixed December 15, 2026)
- [x] `src/lib/engine/plain.ts`: a sentence that ends inside quotation marks is seen to end
- [x] `src/lib/engine/lessons.ts`: the writer may give a price a practice shows. Length is a style rule: a title of 80 characters, a line of 160, and a paragraph of six sentences
- [x] `src/lib/schemas/program.ts`: three length limits raised, so a long paragraph can no longer stop a lesson (decisions 91 and 95)
- [x] `src/lib/ai/prompts/build-course.md`: six sentences to a paragraph, and words for a guest in quotation marks as their own sentence
- [x] Run again on the real reads. Run December 16, 2026: 14 lessons, none stopped, 2 second attempts, $0.41, 424 seconds

### Lesson writer: reopened for its voice (December 20, 2026)
Derek read the lessons on a real screen and found them badly written: a glossary. The writer's instructions were rewritten around a trainer's voice, and the hard length limits became caps (decision 101).
- [x] `src/lib/ai/prompts/build-course.md`: the voice, how to teach a part, prices inside the story, and the "For us:" note
- [x] `src/lib/engine/plain.ts` and `lessons.ts`: a sentence's cap is 32 words, a paragraph's is 8 sentences, and a part may give each item's price once
- [x] `src/lib/ai/prompts/build-flashcards.md` and `build-roleplay.md`: the 8-word target removed
- [x] The lesson writer split in two (decision 102): `build-cards.md` writes the card under each item, `build-course.md` writes the story, and `build-lesson-base.md` holds the rules both share
- [x] `src/lib/ai/models.ts` and `src/lib/schemas/common.ts`: a model line for each job. Story at high effort, cards at low
- [x] `src/lib/schemas/program.ts`, `lessons.ts`, `write-lessons.ts`: the card's fields, a check for each job, and two requests for each lesson
- [x] `src/components/formats/LessonView.tsx` and `Formats.module.css`: the card on the lesson screen
- [x] One real build, read by Derek on the Program screen: Test Kitchen, program version 2, built December 21, 2026. Derek's verdict on December 29: this is the working model for the courses, and it stays here (decision 103). The lesson writer is closed again
- [x] `src/lib/ai/prompts/build-lesson-base.md`: one rule so the writing carries into Spanish (decision 103). It takes effect the next time lessons are written
- [ ] To watch on a large menu: how long its lessons take, now that each lesson is two requests. Three lessons took 3 minutes 52 seconds for the whole build. A build step may run 800 seconds
- [ ] To try after the cards have been read against the menus: GPT-6 Luna for the cards, to cut their cost

### Lesson writer: closed (December 17, 2026)
No more tuning runs on the writer (decision 98). Four weak spots are logged here, for Derek to judge on real screens:
1. Some guest lines lead with price: 5 of 32 in the last run, such as "For our least expensive glass, try the dry Italian sparkling wine."
2. It is heavy on definitions: 55 percent of the sentences in the parts define a word, many of them ingredient words.
3. "For us" marks a trade word only 6 times. Most theory is taught without the marker.
4. One lesson joins sentences with semicolons, a side effect of the six-sentence paragraph rule.
- [x] `src/lib/ai/prompts/build-course.md`: one sentence for weak spot 1. A price is given only when the guest asks, and never opens what the server says. It takes effect the next time lessons are written

### Chunk 1: finish the content (built December 17, 2026)
Flashcards, role play, and the exam (decision 97).
- [x] `src/lib/schemas/program.ts`: the flashcard and role play shapes settled, with rules so that neither points at an item no lesson teaches
- [x] `src/lib/engine/ask-list.ts`: asks the AI for a numbered list and keeps every piece that is fit to use, shared by flashcards and role play
- [x] `src/lib/engine/flashcards.ts` and `write-flashcards.ts`, with `src/lib/ai/prompts/build-flashcards.md`
- [x] `src/lib/engine/role-play.ts` and `write-role-play.ts`, with `src/lib/ai/prompts/build-roleplay.md`
- [x] `src/lib/engine/exam.ts`: the exam for each track, built by code with no AI
- [x] `src/lib/ai/prompts.ts`: the two new prompt names
- [x] `scripts/preview-program.ts` and `scripts/preview-program.html`: build all three from the saved lessons and click through them, kept in `private/results/`
- [x] One real run, on December 17, 2026: 311 flashcards, 24 of 24 role play scenarios, and exams of 40 and 39 questions, for $0.28 in 106 seconds. Nothing stopped, and nothing was sent back for a second attempt
- [x] Read the real cards and scenarios for truth, on December 20, 2026: all 269 AI-written cards and all 24 scenarios, with no problem of truth or safety
- Logged, not fixed: three of the ten food scenarios ask what the star means, and answer that it "means raw or undercooked," which is loose for a steak cooked to order
- Logged, not fixed: the menu's typo "Setti Cieli" is copied as printed on one card, while another card spells the producer correctly
- Logged, not fixed: the writer did not know 5 producer and brand names and wrote no card for them, as designed. They should become questions for the manager (decisions 87 and 97)

### Chunk 2: build and save (built December 17, 2026)
The Build button, and a saved program (decision 99).
- [x] `src/lib/engine/build.ts`: sets a build up from an approved plan, runs each step, and puts the program together
- [x] `src/lib/engine/versions.ts`: stamps each save of a program as its next version (last save wins in version 1, stated in a comment)
- [x] `src/lib/schemas/build-record.ts` and `build-steps.ts`: the shapes of a build's record, its saved steps, and its report
- [x] `src/lib/storage/program-store.ts`: saves and reads program versions and build records in private storage, and records the program in the index
- [x] `src/app/api/build/route.ts`: the build, one saved step at a time, so a build that stops can be continued and no step is paid for twice
- [x] `src/app/admin/[group]/[outlet]/build/page.tsx` and `src/components/build/`: the Build screen, with each step's status and the build's report
- [x] `src/components/outlet/OutletNav.tsx`: Build joins the tabs, after Plan (decision 77)
- [x] `next.config.ts`: bundles the prompt files with the build route
- [x] `src/lib/schemas/program.ts`: a built program is "unchecked" and carries no checker's report until the checker has run
- [x] Role play and the exam take their numbers from the approved plan (`role-play.ts`, `write-role-play.ts`, `exam.ts`)
- [x] A step is saved only when every request was answered (`ask-list.ts`, `write-lessons.ts`, `write-flashcards.ts`, `write-role-play.ts`)
- [x] One real build on the live site, with Test Kitchen, on December 20, 2026: 3 lessons, 97 flashcards, and 6 role play scenarios, saved as version 1
- Moved to chunk 3, and done there: the plan screen's wording

### Chunk 3: screens (built December 20, 2026)
A built program you can click through, on the Admin side (decision 100).
- [x] `src/lib/tenants/open-outlet.ts`: the checks every program screen makes, and the read of the outlet's program
- [x] `src/app/admin/[group]/[outlet]/page.tsx`: the program home
- [x] `src/app/admin/[group]/[outlet]/course/[lesson]/page.tsx`: one lesson
- [x] `src/app/admin/[group]/[outlet]/flashcards`, `role-play`, and `exam`: one page each
- [x] `src/components/program/ProgramFrame.tsx`: the frame every program screen sits in
- [x] `src/components/formats/`: the lesson layout, the eight practice tools, the question sets, the flashcard deck, role play, and the exam, shared with the links to come
- [x] `src/components/outlet/OutletNav.tsx`: Program joins the tabs (decision 77)
- [x] `src/components/plan/PlanView.tsx`: the wording corrected, and a Build the program button on an approved plan (decision 68)
- [x] `src/components/build/BuildView.tsx`: Open the program, once one is built
- [x] Derek clicks through a real program on the live site: done on Test Kitchen, December 20 and 29, 2026
- To settle with Derek: whether and how a lesson shows allergens (decision 100)

### Chunk 4: checker (built December 29, 2026)
The checker reads every build before it is saved (decision 104). It is the last chunk before Milestone 2.
- [x] Settled with Derek before any code: a wrong count is a blocker, style notes stay on the Build screen, and flags are shown, not cleared
- [x] `src/lib/ai/prompts/check.md`: the checker's instructions, with the name added in `src/lib/ai/prompts.ts`
- [x] `src/lib/engine/check.ts`: builds each sheet the checker reads, judges every flag, decides what each kind of problem blocks, and says where a flag sits
- [x] `src/lib/engine/run-check.ts`: sends the sheets to the checker's model, keeps each answer as it comes back, and reports why a request failed
- [x] `src/lib/engine/lessons.ts`: one function that gives the checker the facts the writers were given. How lessons are written did not change (decision 103)
- [x] `src/lib/engine/build.ts`: the checker's two steps, the fit check before them (decision 12), and the program saved as "ready" or "flags_open"
- [x] `src/lib/schemas/build-steps.ts`, `src/lib/schemas/build-record.ts`, and `src/lib/storage/program-store.ts`: the checker's saved steps, and its section of the build's report
- [x] `src/app/api/build/route.ts`: the steps `check_lessons` and `check_cards`, and a finish that waits for both
- [x] `src/components/build/BuildView.tsx` and `Build.module.css`: the checker's rows, and what it found, in the report
- [x] `src/app/admin/[group]/[outlet]/page.tsx` and `src/components/program/Program.module.css`: the status and every open flag on the program home
- [x] `scripts/check-trick.ts`: the checker's trick test, six planted faults in a made-up lesson
- [x] Checker model: Astra stays (decision 41). Its failure on a large PDF was not diagnosed on its own. The checker's requests are small, and a failed request now shows the reason OpenAI gave (decisions 54 and 104)
- [x] One real run: Test Kitchen, version 3, on December 29, 2026. The check cost $0.76 for 7 requests, in 1 minute 43 seconds, with no failed request. 1 blocker and 13 review notes, all false alarms
- [x] The three faults behind them, fixed the same day (decision 104): the synopsis is checked against each item's teaching name and recorded facts (`lessons.ts` and `check.ts`), a typical tasting note is not flagged (`check.md`), and a flag records its place (`src/lib/schemas/program.ts` and `check.ts`)
- [x] Built again on Test Kitchen after the fixes: version 4, December 29, 2026. Nothing flagged, saved as ready. The check cost $0.41, in 26 seconds
- [x] The trick test with the real model, December 29, 2026: all six planted faults blocked, and no clean piece flagged, for $0.06. Command: `pnpm exec tsx scripts/check-trick.ts`. Run it again whenever `check.md` or the checker's model changes
- [x] The first run with food: Test Kitchen with the dinner menu, plan version 6, program version 5, December 29, 2026. 8 lessons, 204 flashcards, 18 role play scenarios. The build cost $1.94, in 12 minutes 35 seconds, and the check $1.13 of it. 9 blockers: one real catch, an invented detail of plating, and 8 false alarms
- [x] The two faults behind the false alarms, fixed the same day in `check.md` (decision 104): naming an ingredient is not an allergen claim, and the practical version of a fact is not a wrong fact. `scripts/check-trick.ts` tests both
- [x] The trick test, then Build again on Test Kitchen, after those fixes: December 29, 2026. The trick test passed, seven of seven. Program version 6: the check cost $0.91, in 54 seconds, with no false alarm. 2 blockers, both real: a line for a guest adds a detail of the kitchen that the menu does not print
- [x] The checker's model after the real runs: Astra stays (decision 104). The second run's check cost $0.41, against $0.36 for the writing. GPT-6.1 Sol remains the fallback, at a fifth of the price
- [x] Settled with Derek before any code, December 29, 2026: clearing a flag on screen (decision 105)

### Chunk 5: clearing a flag (built December 29, 2026)
A flag is cleared when someone confirms its words are right (decision 105). Clearing confirms words and never changes them.
- [x] Settled with Derek before any code: this chunk is confirming only, and "not from the menu" stays a blocker
- [x] `src/lib/schemas/program.ts` and `src/lib/schemas/common.ts`: a flag is cleared on the word of the Admin, the manager, or the chef, a cleared flag carries that trail, every flag has its own identifier, and the Admin can be a version's author
- [x] `src/lib/engine/check.ts`: which kinds of flag a person's word can clear. An allergen or diet claim, a planted instruction, and an unread piece cannot be confirmed
- [x] `src/lib/engine/flags.ts`: the program after a set of flags is cleared or opened again, as its next version
- [x] `src/app/api/program/flags/route.ts`: checks every change against the saved program, saves the new version, and updates the index
- [x] `src/components/program/FlagsPanel.tsx` and `src/components/program/Program.module.css`: the question under each flag, Save, and the Cleared list
- [x] `src/app/admin/[group]/[outlet]/page.tsx`: the program home hands each flag to the panel
- [x] `src/components/build/BuildView.tsx` and `src/app/admin/[group]/[outlet]/build/page.tsx`: the report's chip shows where the program stands now when flags were changed after its build
- [x] One real run on the live site, December 29, 2026: Derek cleared the 2 blockers on Test Kitchen's program version 6. The program became version 7, "Ready to share"

### Chunk 6: fixing flagged words (built December 29, 2026)
When a flag's words are wrong, the right ones take their place (decision 106). Editing starts from a flag only.
- [x] Settled with Derek before any code: editing starts from a flag only, and fixed words are not sent to the checker
- [x] `src/lib/schemas/program.ts`: a flag can be "fixed", and an edit can be on the Admin's own word
- [x] `src/lib/engine/check.ts`: where each piece of writing is kept, from the same list the checker's sheet is built from
- [x] `src/lib/engine/plain.ts`: the allergen check and the address check, named, so words typed by hand are held to them too. How lessons are written did not change (decision 103)
- [x] `src/lib/engine/flags.ts`: a fix replaces the whole piece a flag sits on, after code cleans and checks the words, and closes every flag on that piece
- [x] `src/app/api/program/flags/route.ts`: the same route saves a fix
- [x] `src/components/program/FlagsPanel.tsx` and `src/components/program/Program.module.css`: "Fix the words", the box, and a fixed flag with its words now
- [x] `src/app/admin/[group]/[outlet]/page.tsx`: the program home hands the panel the words a fix would replace
- [x] `src/components/build/BuildView.tsx`: the report's sentence on blockers says they are cleared or fixed on the Program screen
- [x] One real run on the live site, December 29, 2026: on Test Kitchen, Derek opened the BLACK TRUFFLE BREAD flag again, cleared it again, opened it once more, and fixed its "Say it" line. The program is version 11, "Ready to share", and the lesson shows the new line

### Can wait until after Milestone 2
- [ ] Writing one menu's lessons again without a whole new build. Today a stopped lesson means building again
- [ ] A very large menu's lessons, such as a full wine list, split across steps. Today one menu is one step, with 800 seconds to finish
- [ ] One shared rule for matching a word to its printed form. `plan.ts`, `read.ts`, and `build.ts` each hold a copy
- [ ] The command screen shows each outlet's program and its status (decision 63)
- [ ] `content/foundations/glossary/`: universal terms the builders draw from. The builders ran without it
- [ ] Code check that each trade word is explained before it is used (decision 82). It waits on the glossary
- [ ] `src/lib/engine/service-match.ts`: attaches service library entries, no AI. The library itself is approved and ready
- [ ] `src/lib/cost/usage.ts`: the program already carries the cost of every AI step
- [ ] `src/app/api/check/route.ts`: only needed to check again after an edit
- [ ] To decide with Derek: a limit of two whole-menu tools for each menu. Today all of them land in the menu's last lesson (decision 91)
- [ ] Spanish. The program is to be translated at some point (decision 103). Not designed. The writers already keep their wording translatable
- On hold: `build-preshift.md`, until the form of the 30-day plan is settled (decision 84)

### Closed with nothing to build
- `build-quiz.md` and `build-exam.md`: never written and not needed. Code builds every question (decisions 74 and 97)
- `src/lib/engine/allergen-lock.ts` and `src/lib/engine/trace.ts`: their jobs are done by rules in `program.ts` and by the checks on each builder (decision 97)
- Style words printed on a menu, such as Prosecco and Champagne, taught to every server (decision 74): the lesson writer does this
- Every wine shown and taught by its teaching name, with its label terms taught too (decision 73): done in the lessons, and carried into flashcards and role play
- [x] `src/lib/schemas/program.ts`: locked to the approved lesson pattern (decisions 80, 81, and 91). Done December 13, 2026
- [x] `src/lib/schemas/program.ts`: each item's row in a lesson carries the raw or undercooked warning (decisions 51 and 91)

---

## Phase 7: Outlet program page

One set of pages with two modes: your workspace (editable) and the manager link (read only).

- [x] `src/app/admin/[group]/[outlet]/page.tsx`: the program home (chunk 3)
- [x] `src/components/outlet/OutletNav.tsx`: the program screens join the navigation bar's tabs (decision 77). Build joined on December 17, 2026, and Program on December 20
- [ ] Navnotes: short notes on each screen saying what is happening and what to do next, attached to the navigation bar (decision 77)
- [ ] `src/components/ui/`: shared building blocks (button, field, card, status badge), added once two screens need the same piece (decision 67)
- [x] The format tiles, on the program home: flashcards, role play, and the exam, with the lessons listed beneath by track (chunk 3). A separate `FormatTiles.tsx` and `TrackToggle.tsx` were not needed
- [ ] The Current Bulletin (decision 89): the editor in the workspace, with quick ideas and smart add-ons, and the read-only bulletin on the links. It replaces `PreShiftCard.tsx` and the note of the day
- [ ] Settle the form of the 30-day plan with Derek before any pre-shift screen is built (decision 84)
- [x] `src/components/program/FlagsPanel.tsx`: clear checker flags (chunk 5, decision 105). The flag's `clearedBy` field now records whose word cleared it: the Admin's, the manager's, or the chef's
- [ ] `src/components/program/CardEditor.tsx`: inline edits that save a new version. Words under a flag can be fixed since chunk 6 (decision 106). What is left is editing writing that has no flag on it, which can follow the share links
- [x] `src/components/program/LinksPanel.tsx`: make, copy, and cancel (chunk 7, decision 107). A lost link is canceled and made again. An email button, and reissue as one press, are not built
- [ ] `src/components/program/TeamPanel.tsx` and `WeakSpotsPanel.tsx`: sample data, clearly labeled
- [ ] `src/components/program/UpdateMenuButton.tsx`: full rebuild in version 1
- [x] `src/components/formats/`: lesson, practice tools, flashcards, role play, quiz, and exam (chunk 3), shared by the workspace and the links to come
- [x] Format pages under `src/app/admin/[group]/[outlet]/`: `course`, `flashcards`, `role-play`, and `exam` (chunk 3). A lesson's quiz sits at the end of its lesson, so there is no `quizzes` page
- [ ] A `foundations` page, if one is still wanted once the lessons are judged on screen
- Removed December 10, 2026: `src/lib/engine/preshift.ts`, the note of the day by date. Nothing in version 1 is driven by the date (decision 88)
- [x] `src/app/api/program/flags/route.ts`: clear and reopen flags (chunk 5, decision 105)
- [ ] `src/app/api/program/` route for saving edits that have no flag, with the card editor. A fix under a flag is saved by the flags route (decision 106)
- [ ] `src/app/api/roleplay/score/route.ts`: GPT-6 Luna, with usage limits
- [ ] Print styles: pre-shift card, weekly sheet, study guide, flashcard sheet, menu cheat sheet, each stamped with outlet, version, and date
- [ ] **Milestone 2:** one complete program for one outlet (the demo). Built on December 29, 2026: Test Kitchen, program version 6, from the dinner menu and the wines by the glass, checked. Its 2 blockers were cleared on screen on December 29, 2026 (decision 105), and one of them was then fixed (decision 106). The program is now version 11, "Ready to share". Waiting on Derek's full click-through

---

## Phase 8: Admin dashboard, director pages, secret links

### Chunk 7: the share links (built December 29, 2026)
The employee link and the manager link for one outlet (decision 107). Read only, and locked while a blocker is open.
- [x] Settled with Derek before any code: these two links first, the welcome's words, and a link always shows the newest version
- [x] `src/lib/links/tokens.ts`: makes link codes from the secure random source, and keeps only their fingerprints
- [x] `src/lib/links/links.ts`: the rules for making, canceling, and listing an outlet's links
- [x] `src/lib/links/reader.ts`: the reader's copy of a program, the only thing a link page holds. No flags, cost, history, edit stamps, or allergens
- [x] `src/lib/links/open-link.ts`: the one lock every link page passes, and the reason a link does not open
- [x] `src/app/api/links/route.ts`: make and cancel. The Admin only
- [x] `src/app/learn/[token]/`: the employee's pages, phone first: the welcome, `lessons`, `course/[lesson]`, `flashcards`, `role-play`, and `exam`. Quizzes and the exam run in the browser and record nothing
- [x] `src/app/share/[token]/`: the manager's pages: the overview, `course/[lesson]`, `flashcards`, `role-play`, and `exam`
- [x] `src/components/reader/`: `ReaderPages.tsx`, `ReaderFrame.tsx`, and `Reader.module.css`, the pages both links share
- [x] `src/components/program/LinksPanel.tsx` and `LinksPanel.module.css`: the Links section of the program home
- [x] `src/app/admin/[group]/[outlet]/page.tsx`: the Links section, and "Shared" worked out from the links
- [x] Secret pages send no-referrer and no-index headers (`next.config.ts`, in place since Phase 1), and are built fresh on every visit
- [x] A link stays locked until every blocker is settled, and locks again when one is opened or a new build raises one
- [x] `pnpm lint` and `pnpm build` passed on the first run, December 30, 2026. Commit `133bb57`
- [x] Live, December 30, 2026: Derek made an employee link on Test Kitchen and went through the program on his phone
- [x] Tried on the live site, December 31, 2026: Derek opened a manager link ("manager walk through is good") and shut a link off. The list showed it as "Shut off" with the date
- [x] A blocker pausing the links: Derek was given the steps on December 31, 2026 (Review, show the settled flags, "Open this flag again", Save, then look at the Share tab). Asked whether the links said "Paused" and whether the flag was cleared again, he answered "yes, links are behaving fine"
- [ ] **Setting** Vercel Firewall, Menu Standards project only: one rule for `/learn` and `/share`, as a flood control. Set high, because a whole staff on a restaurant's Wi-Fi shares one address. Derek sets it, with a screenshot first (decisions 18b, 47, and 107)

### Still to build in Phase 8
- [ ] To decide with Derek, raised December 31, 2026: what a team sees while a blocker is open. Today the links pause and a visitor reads "This program is being updated" (decision 3). So a rebuild after a menu change can lock a whole staff out until someone settles a flag. The other way is to keep showing the last approved version until the new one is cleared. The assistant recommended the second way. Derek has not answered. It changes decision 3, and its size has not been looked at. Pitch it before building
- [ ] `src/app/admin/page.tsx`: complete the command screen, started in Phase 4 (decision 63)
  - Every group and outlet with program status (done in Phase 4, with menus read)
  - Plan status and an Open plan button for each outlet (done in Phase 5)
  - All open flags, every link and its status, demo days remaining
  - Cost per build, last menu upload
- [x] Edit, archive, or delete groups and outlets (requested October 12, 2026). Built December 31, 2026 as Build 1 (decision 116). See its own list below
- [ ] `src/app/admin/[group]/page.tsx`: director page, the group view (decision 88), with sample completion data, clearly labeled
- [ ] The director link: the group view under `/share/[token]/` (decisions 2 and 107)
- [ ] An email button for a new link, and reissue as one press (decision 107)

### Chunk 8: the admin's Program screen, laid out like the team's view (decision 109, built December 30, 2026)
Screens only. No rule in `flags.ts` or `src/lib/links/` changed.
- [x] Derek said go, December 30, 2026
- [x] The Program screen is tabs: Overview, Review, Share, Lessons, Flashcards, Role play, Exam (`src/components/program/ProgramFrame.tsx`)
- [x] Overview: where the program stands, one next step, and three boxes (`src/app/admin/[group]/[outlet]/page.tsx`)
- [x] Review: the flags alone, with the three counts (`review/page.tsx`, `FlagsPanel.tsx`)
- [x] Share: the links alone, as three numbered steps and one "Make the link" button. "Shut it off" in the list (`share/page.tsx`, `LinksPanel.tsx`)
- [x] Lessons: every lesson by track, on its own tab (`lessons/page.tsx`)
- [x] `src/lib/tenants/standing.ts`: where a program stands, worked out once for Overview, Review, and Share
- [x] The line of steps across every outlet screen: Menus, Plan, Build, Program, in place of the old tabs (`src/components/outlet/OutletNav.tsx`). It sits above the card on all four screens
- [x] One accent color on the Program screen, and one opening sentence on each of its tabs
- [x] The link pages' tabs take the same look: one set of tab rules in `Program.module.css`
- [x] `src/components/ui/LocalDate.tsx`: the one date piece, in place of two copies
- [x] Offline tests: every suite, both type checks, 97 browser scenes, and 106 of 107 breaks on purpose noticed
- [x] `pnpm lint`, `pnpm build`, commit, push. Passed and pushed December 30, 2026, commit `61c1009`
- [x] Live. Derek opened the Share tab and it matched the drawing
- [x] Walked live with Derek, one screen at a time (decision 110). Started December 30 with the Share tab. Finished December 31, 2026: the Overview, the Review tab ("review tab is good"), the four team tabs with their tooltips, and shutting a link off. The blocker pausing a link is tracked under chunk 7

### The saving fix (decision 112, built December 30, 2026)
Found on the live site during the walk through of chunk 8: no link could be made, because storage refused every save of the index.
- [x] The reason read from Vercel's log, through the Vercel connector Derek added that day. It was used to read only
- [x] `readVersionTag` in `src/lib/storage/blob.ts`, and `loadIndexForSave` in `src/lib/storage/index-store.ts`
- [x] `index.test.ts`: reproduces the live failure on the old code, and passes on the new
- [x] `pnpm lint`, `pnpm build`, commit, push. Done December 30, 2026
- [x] Derek made a link on the live site at 5:44 PM. It saved, and the log proved the cause: the tag with the file carries "W/" on the front

### Chunk 9: the "All groups" screen (decision 111, built December 31, 2026)
Screens only. No rule in `flags.ts`, `src/lib/links/`, or storage changed, and the page reads nothing it did not read before.
- [x] Derek said go, December 31, 2026
- [x] `src/app/admin/page.tsx` and `Admin.module.css`, to the drawing's fourth frame
- [x] `src/lib/tenants/outlet-stand.ts`: where each outlet stands, its one next step, and the top line, worked out from the index and the one listing of storage
- [x] `src/components/outlet/OutletNav.tsx`: `OUTLET_STEPS` is exported, so both screens read one list of steps
- [x] Offline tests: every earlier suite, both type checks, `stand.test.ts` (18), `groups.test.tsx`, 20 browser scenes at five widths, and 46 of 46 breaks on purpose noticed
- [x] `pnpm lint`, `pnpm build`, commit, push: commit `db3ad74`, and Vercel's build of it is ready on production
- [x] Walked live with Derek, December 31, 2026: "All groups" and the Overview. He made a link and opened it. The Overview's five points became decision 114
- [x] The chunk 8 walk is finished, December 31, 2026: the Review tab and the Admin's four team tabs

### Logged with chunk 9, not fixed
- The step styles are written twice, in `OutletNav.module.css` and `Admin.module.css`. One shared piece can replace them when the steps next change
- The page cannot say how many flags are open, or whether a build was started and not finished. Each needs one more read for every outlet (decision 111)
- Fixed December 31, 2026 with the about page: the site's menu said "Admin" for this page. It now reads "All groups" (`src/config/site.ts`)

### Chunk 10: the team's link on a phone, admin tooltips, and the Overview fixes (decisions 113 and 114, built December 31, 2026)
Screens only. No rule in the engine, `src/lib/links/`, or storage changed, and no saved program changes.
- [x] Derek said go, December 31, 2026
- [x] Welcome: the dark band, the three steps as rows, the first lessons (`src/components/reader/ReaderPages.tsx`, `Reader.module.css`)
- [x] Tabs on one line on a phone, with the shorter words (`src/components/reader/ReaderFrame.tsx`)
- [x] The band's shade as design tokens in `src/app/globals.css`
- [x] A lesson one part at a time, with the bar and the Next button (`src/components/formats/LessonPager.tsx`, `LessonView.tsx`, `Formats.module.css`)
- [x] Menu items closed by default, title case for a name printed in capitals, and words to know said once for a part (`src/components/formats/lesson-text.ts`)
- [ ] Pitch first, not built: the guest question in its own box. It changes how a lesson is written and needs a rebuild
- [x] Tooltips on the admin's steps and tabs, on pointer and on keyboard focus (`src/components/ui/Tip.tsx`, `Tip.module.css`, `TipKeys.tsx`, used by `OutletNav.tsx`, `ProgramFrame.tsx`, and `src/app/admin/page.tsx`)
- [x] The same lesson pieces draw the admin's Lessons tab, checked at desktop width
- [x] The Overview's five fixes (decision 114): `src/app/admin/[group]/[outlet]/page.tsx`, `ProgramFrame.tsx`, `Program.module.css`
- [x] Offline tests: every earlier suite, both type checks, `words.test.ts` (6), `lesson.test.tsx`, the new checks in `reader.test.tsx`, `screens.test.tsx`, and `groups.test.tsx`, 34 browser scenes in `run7.js`, and 59 of 59 breaks on purpose noticed
- [x] `pnpm lint`, `pnpm build`, commit, push: commit `43ebe17`, and Vercel's build of it is ready on production
- [x] Derek saw the welcome live, December 31, 2026: "mobile is perfect", and the text is broken up better
- [x] Fixed from that walk: on a wide screen the band is a card as wide as the lists, not the full width of the window (`Reader.module.css`)
- [x] The band fix is pushed: commit `9005338`
- [x] Derek read a lesson live: "content looks good". He asked whether a refresh starts a lesson over. It did
- [x] Fixed from that walk: a lesson keeps its part in the page's address, so a refresh stays put and Back goes to the part before (`LessonPager.tsx`, `LessonView.tsx`)
- [x] That fix is pushed: commit `ddf5fb7`, and Vercel's build of it is ready on production
- [x] The walk is finished, December 31, 2026 (decision 110). On a phone: a refresh stayed on the same part and the back swipe went to the part before ("its awesome"). On a desktop: the tooltips and the three Overview points were all there

### Logged with chunk 10, not fixed
- A lesson's sentences and its practice tools still show item names in capitals, as the menu prints them. Only the item rows are shown in title case
- Title case is a rule of thumb. It will write "Mcallan" for a menu that prints "MCALLAN". The printed line under the item is always exact
- Without scripts a lesson shows only its first part. The practice tools and quizzes already need scripts
- A refresh keeps the part but clears any answer tapped in a practice tool or a question
- Nothing remembers which lessons a person has finished. It can be kept on the phone itself with no accounts. Pitch it before building it
- The words-to-know box drops a repeat only when two sentences read the same. Two cards that explain one word in different words are both kept
- A tooltip appears on a screen at least 769 pixels wide with a pointer that can rest. A tablet shows none
- The step styles are still written twice (logged with chunk 9)

### Build 1: manage groups and outlets (decision 116, built December 31, 2026)
Rename, archive, restore, and delete. The first code in the app that erases a stored file.
- [x] A short plan in plain words, then a drawing: frames 7, 8, and 9 at https://claude.ai/artifact/37pzXsTJv7KR9qKXPWzpwu#artboard-Groups-Manage. Derek: "i like it. build it, then we will walk through"
- [x] `src/lib/tenants/manage-group.ts`: the rules for renaming, archiving, restoring, and the two index steps of a delete
- [x] `src/lib/tenants/manage-view.ts`: what the Manage screen and the Archived list show, worked out from the index
- [x] `src/app/api/groups/manage/route.ts`: the one route. A delete marks the record, erases the folder, then removes the records
- [x] `src/lib/storage/blob.ts`: `groupFolder`, `eraseOutletFiles`, and `eraseGroupFiles`, the only place a stored file is removed
- [x] `src/lib/schemas/tenant.ts`: `deletingAt` on a group and an outlet. `src/lib/tenants/create-group.ts` sets it empty on a new record
- [x] `src/lib/slugs/reserved.ts`: `manage` is reserved
- [x] `src/app/admin/[group]/manage/page.tsx`: the Manage screen, which opens an archived group too
- [x] `src/components/manage/`: `ManagePanel.tsx`, `RestoreButton.tsx`, and `Manage.module.css`
- [x] `src/app/admin/page.tsx` and `Admin.module.css`: a Manage button on each card, and the Archived list
- [x] Offline tests: every earlier suite, three type checks, `manage.test.ts` (27), `erase.test.ts` (8), `manage-page.test.tsx`, `groups.test.tsx`, 37 browser scenes in `run10.js`, 30 in `run6.js`, and 124 of 124 breaks on purpose noticed
- [ ] `pnpm lint`, `pnpm build`, commit, push. The files are in Derek's folder
- [ ] Walk it live with Derek, one screen at a time (decision 110): the Manage button, a rename, an archive and a restore with a link open on a phone, then a delete
- [ ] The first delete on the live site is the erase code's first run against real storage. Make a throwaway group for it, and read Vercel's log afterward

### Logged with Build 1, not fixed
- There is no way to add an outlet to a group that exists. It is the natural next button on the Manage screen. Pitch it before building it
- A delete cannot be undone, and nothing keeps a copy. If a client ever needs one kept, that is a decision of its own
- A build that is running when its outlet is archived stops at its next step, and not before
- The manage route holds a third copy of the two request checks ("came from this site" and "is JSON"), logged with chunk 7
- "All groups" says "This group has no active outlets." for a group whose outlets are all archived. The Manage button is where they are restored
- An erased file can stay in Vercel's cache for up to a minute, by Vercel's own documents

### Logged with chunk 8, not fixed
- Menus, Plan, and Build got the line of steps and nothing else. Their insides were not drawn, so their colored chips and their opening sentences are as they were. Draw them before changing them (decision 110)
- On a phone the Admin's seven tabs wrap onto two lines, as the employee's five do
- An opened flag worth a look shows where it is twice: once on its line, once in its card
- A plan changed after a build shows Plan as done on the Program tabs and as not done on the Build screen. Each is true where it stands. One rule for every screen needs the Program tabs to read the plan
- The address `/admin/{group}/{outlet}/share` and a manager's `/share/{code}` share a word. They are different doors: the first is locked, the second is open to a code

### Raised by Derek on the live test, December 30, 2026 (decision 107)
- [x] A drawing of the new Program screen was put to Derek and agreed, December 30, 2026 (decision 109). Chunk 8 builds it
- [x] The Program screen in the admin is long and confusing. Planned with Derek from a drawing and rebuilt as chunk 8 (decision 109). His read of the built screen is still to come
- [ ] Cleanup of the link pages: the tabs across the top, and whatever else Derek lists

### Logged with chunk 7, not fixed
- A link page reads the index and the program from storage on every visit. Right for a restaurant's staff. The first thing to cache when links are many, with the database in Phase 10
- The plan, flags, and links routes each hold a copy of the same two request checks ("came from this site" and "is JSON"). One shared file can replace them
- Done with chunk 8: the small date piece that `FlagsPanel.tsx` and `LinksPanel.tsx` each held is now `src/components/ui/LocalDate.tsx`
- On a phone the employee's five tabs wrap onto two lines

---

## Phase 9: Foundations and student preview

- [ ] `content/foundations/food/`: food fundamentals for non-chefs
- [ ] `content/foundations/beverage/`: beverage fundamentals for non-sommeliers
- [ ] `src/app/admin/[group]/[outlet]/preview/page.tsx`: what employees will see

---

## Phase 10: Database, before the first paying group

- [ ] Provider proposal (likely Neon Postgres through Vercel)
- [ ] Tables: groups, outlets, programs, program versions
- [ ] Open question: secret links need a home too, likely a fifth table
- [ ] `src/lib/db/`: database access
- [ ] Move the index file's records into the database; files stay in Blob
- [ ] Before the first Run 2: decide how an outlet's allergen matrix or recipe cards are read and matched to dishes (decision 58)

---

## Phase 11: Landing page and launch

- [ ] Move `src/app/page.tsx` into `src/app/(marketing)/`
- [ ] `src/app/(marketing)/page.tsx`: the landing page. Its words are settled: the five lines in decision 108
- [ ] `src/app/(marketing)/how-it-works/page.tsx`
- [x] `src/app/(marketing)/about/page.tsx` and `About.module.css`: the about page (decision 115), built December 31, 2026. Six sections: the platform, the methodology, for the organization, the developer, philosophy, and contact
  - [x] Derek approved the words, with two links added and the developer section rewritten
  - [x] `/about` added to the open list in `src/lib/auth/access.ts`, and to the list at the top of this plan
  - [x] Offline tests: `about.test.tsx`, 19 browser scenes in `run9.js`, and 36 of 36 breaks on purpose noticed
  - [x] `pnpm lint`, `pnpm build`, commit, push: commit `163509d`, and Vercel's build of it is ready on production
  - [x] Derek looked at it live, December 31, 2026: "its done. good enough for now"
- [ ] To settle before the landing page is built: its third line (decision 108) says a second AI "checks every word" against the menu. Decision 114 took those words off the Overview, as a promise an AI cannot keep. The landing page needs the same care. Put to Derek on December 31, 2026, with these words in its place: "A second AI reads every line against the menu, and nothing reaches staff until a person settles what it flags." He has not answered
- [x] The header and the footer, updated December 31, 2026 (decision 115), all in `src/config/site.ts`: About is in the menu and the footer, the portfolio arrow shows on the about page, and the admin's first menu link reads "All groups"
- [ ] The header and the footer, still to do at launch: add the landing page's sections, how it works, and the legal pages as each is built (the rule in `site.ts`: a page is listed only once it exists)
- [ ] Build 2, asked for by Derek on December 31, 2026: the landing page, a better header and footer, and no portfolio arrow. The assistant proposed: the five lines in place of "Hello world!", the name at the left of the header with About and the menu at the right, and the four sister sites in a new Informative Media column in the footer. Not drawn and not agreed yet. Draw it first (decision 110)
- [ ] The home page still reads "Hello world!". The about page and the header's name both link to it. It is the landing page's job (decision 108)
- [ ] `/restaurants`: a public showcase of the outlets Menu Standards serves, listing only clients who agree (decision 64)
- [ ] Legal pages under `src/app/legal/`, with the standard language each requires, in place before client data arrives:
  - Privacy policy
  - Content policy
  - Terms of use
  - Cookies policy
- [ ] `src/app/robots.ts` and `sitemap.ts`: marketing pages indexed, everything else hidden
- [ ] Share image for links to the marketing pages
- [ ] `src/app/not-found.tsx` and `error.tsx`
- [ ] **Setting** Vercel: connect `menustandards.com`
- [ ] **Setting** OpenAI: raise the spend limit before client builds (decision 45)
- [ ] **Milestone 3:** ready for the first client

---

## Secrets and settings

| Name | What it holds | Where it lives |
|---|---|---|
| `ADMIN_PASSWORD_HASH` | Fingerprint of your password | `.env.local`; Vercel Production |
| `GATE_SECRET` | Key that signs the 7-day pass | `.env.local`; Vercel Production |
| `OPENAI_API_KEY` | Menu Standards key, restricted to Responses only | `.env.local` holds the local key; Vercel Production holds the production key |
| `BLOB_STORE_ID` | Which storage the site uses; not a secret on its own | Vercel Production and Preview, added when the store was connected |
| `BLOB_WEBHOOK_PUBLIC_KEY` | Confirms that upload-completed messages really came from Vercel | Vercel Production and Preview, added when the store was connected |
| `VERCEL_OIDC_TOKEN` | Self-renewing storage credential | Supplied by Vercel to the live site automatically; never stored by hand |
| `DATABASE_URL` | Phase 10 | `.env.local`, Vercel |

The password settings live in Vercel Production only, so preview deployments stay locked. That fails safe.
This computer never reaches storage; menus are tested from the `private/` folder (decision 57).

Never pasted into chat. Never committed.

---

## Every step, every time

- [ ] `pnpm lint` and `pnpm build` pass before every push
- [ ] One commit per finished step, with a clear message
- [ ] New decisions recorded in `docs/decisions.md`
- [ ] This checklist updated