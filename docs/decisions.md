# Menu Standards: Decisions

> Location: `menu-standards-app/docs/decisions.md`
>
> Every decision that shapes the build, with the reason and when to revisit it.
> Decisions made by Derek, or by Derek and the development agent together, override the original developer letter.
> Newest decisions are added at the bottom of their section.

---

## Product shape

**1. One user: Derek.** Restaurants are records, not accounts. A group holds one or more outlets, addressed as `/{group}/{outlet}`. No user accounts, roles, or sign-in in version 1.
*Changed October 13, 2026:* addresses now sit under `/admin`, as `/admin/{group}/{outlet}` (decision 62).
*Why:* Derek uploads menus on site with the manager present. The account model stays undecided until there is a working product and a buyer.

**2. Secret links are read only.** Manager, director, and student links each end in a long random code. Only a fingerprint of each code is stored. Client links never expire; demo links expire after 30 days. Any link can be canceled and reissued.
*Why:* managers and staff need access without accounts, and a leaked storage file must not open a program.
*Reaffirmed December 7, 2026:* a box that let the manager link post a daily note was tried in the prototype and removed the same day. Every secret link stays read only.
*Added December 10, 2026:* the director link is the group view: every outlet in one group. The manager and student links are outlet views (decision 88).
*Built December 29, 2026:* the employee link and the manager link for one outlet (decision 107). The director link is not built yet.

**3. The student link stays locked until every checker flag is cleared.**
*Why:* nothing unverified reaches staff.
*Added December 29, 2026:* the flags that lock a link are the blockers (decision 104), and they are cleared on the program home (decision 105).
*Built December 29, 2026:* the manager link locks the same way, and a link is locked again the moment a blocker is opened again or a new build raises one (decision 107).

**4. Food or beverage is tagged on each item and term, not on each upload.** One program, filtered by view (All, Food, Beverage), with one exam per track.
*Why:* bar menus carry food and food menus carry dessert wines.

**5. Edits save a new version.** Manager edits are marked "manager edited"; allergen edits are marked "chef confirmed." In version 1 the last save wins.
*Revisit:* when more than one person can edit at the same time.
*Added December 29, 2026:* clearing flags saves a new version too, stamped "admin" (decision 105).

**6. Pre-shift notes are written and checked during the build.** "Generate" on a manager link draws from that approved pool. The note of the day rotates by date and is the same on every device.
*Why:* no live AI on open links, so no cost exposure and nothing unchecked.
*Changed December 7, 2026:* the rotating note of the day is replaced by a 30-day plan for managers (decision 84).
*Changed December 10, 2026:* the note of the day becomes the Current Bulletin (decision 89), and nothing in version 1 is driven by the date (decision 88). Whether the build still writes a pool of pre-shift notes is not settled. It waits on the form of the 30-day plan (decision 84).

**7. Service notes come from a curated library, never from the AI.** Each entry is marked standard (non-negotiable) or best practice. The build matches entries to menu items; the checker confirms every service note came from the library.
*Why:* service steps such as the seafood fork or foie gras accompaniments must be exact.

**7a. Service entries match by menu type as well as by text.** A beverage entry attaches only to beverage items and a food entry only to food items. Text triggers are matched whole word. The words "bottle" and "magnum" are treated as menu triggers rather than text, so an entry carrying either attaches to every item on a wine list and to nothing on a by-the-glass list, and the entry that requires pouring by-the-glass wine at the table attaches to every item on a by-the-glass list.
*Why:* a wine list reads "Sancerre, Domaine Vacheron, 2023," so matching the word "bottle" would attach bottle service steps to nothing. Scoping by trigger rather than by entry also keeps serving temperature attached to wines by the glass, where it matters just as much.
*Recorded:* September 24, 2026, with the service library approved at 37 entries and capped at 40.

**8. PDFs come from the browser's print option.** Every printout is stamped with outlet, program version, and date.
*Why:* no extra server software, and outdated sheets are easy to spot.

**9. Specials stays its own menu type.**
*Why:* specials change most often and drive the future "rebuild only the changes" feature.

**62. Every admin page lives under `/admin`.** The command screen is `/admin`, the New group page is `/admin/new`, and each outlet's pages are `/admin/{group}/{outlet}/...`, starting with `/upload`. The pages sit in `src/app/admin/`, so each folder name matches the address in the browser. Managers and staff never see these addresses: they use secret links (`/share/...` and `/learn/...`).
*Why:* one door for everything Derek controls, and `/restaurants` stays free for a public page (decision 64). "admin," "new," and "restaurants" were already reserved names (decision 19), so no group can take `/admin/new` or collide with an app page.
*Recorded:* October 13, 2026, with only Test Kitchen saved, so nothing already handed out changed.

**63. The command screen at `/admin` runs the whole app.** It lists every active group by name, each outlet with its menus read and program status, an Upload menus button for each outlet, and a New group button. Menus read are counted from the reader's saved records in storage on every visit; if counting fails, the page still loads and says so. The header menu shows Admin and New group on locked pages only, and unlocking with no page requested lands here. It is built in stages: each phase adds its stage (plan, build, checker flags, links, cost), and Phase 8 completes it.
*Why:* Derek controls every client from one screen, and nothing saved is ever out of reach.
*Recorded:* October 13, 2026; built and verified live October 20, 2026.
*Phase 5 stage, done:* each outlet shows its plan status ("Not started," or draft or approved with the version number) and an Open plan button.

**64. `/restaurants` is held for a public showcase.** A guest-facing marketing page listing the outlets Menu Standards serves, built with the landing page in Phase 11. A client appears there only after agreeing to it.
*Why:* a client list is a strong marketing tool, but a client's name on a public page is their decision.

**66. Editing, archiving, and deleting groups and outlets come with the full command screen in Phase 8.** Until then, a saved group's address is permanent (decision 19), so new groups are saved with care. Test Kitchen stays as the standing test record.
*Recorded:* October 12, 2026, when the first live save showed there was no way to correct a record.

**68. The plan is one page, and nothing is built until it is approved.** The plan screen, at `/admin/{group}/{outlet}/plan`, shows:
- Four numbers: menu items, key terms, house terms to confirm, and study time per person.
- The synopsis: three sentences (decision 69).
- Every house term the reader could not resolve, with its question. Each one is answered or left out before approval.
- What gets built, by track: one course card per item, one flashcard per key term, one role play scenario per five items (2 to 12), one quiz per menu section (3 to 10 questions, at most 20 quizzes), about six exam questions per ten items (5 to 40), and one pre-shift note per item (5 to 60). The exam's pass mark is 80 percent unless changed, from 50 to 100.
- The menus it is built from: 1 to 12, chosen from the outlet's reads. The newest read of each file is chosen by default, and a full wine list is left out unless included.

Every save is a new version, written once and never overwritten. A save is refused if a newer version was saved in the meantime, and the screen offers to reload. Adjust plan edits the synopsis, the pass mark, and the menus; changing the menus writes a new plan, and answers and the pass mark carry over. Approval locks the plan. Start a new plan makes a new draft from it, and the approved version stays on record.
*Why:* the product rule that nothing is built until the manager approves, and an approved plan must always be shown again exactly as it was approved.
*Verified live:* December 4, 2026, with Test Kitchen's plan approved as version 3.
*To revisit in Phase 6:* the build counts above (one course card per item, and so on) change to match the lesson pattern (decision 81).
*Changed December 13, 2026:* lessons replace course cards, and one quiz per lesson replaces one quiz per menu section (decision 91). The counts on the plan screen have not been changed yet.
*Changed December 17, 2026:* the build takes its menus, its answers, its role play and exam numbers, and its pass mark from the approved plan (decision 99). The plan screen's wording is still to be corrected.

**74. Quizzes, flashcards, and role play teach each menu's core facts, and code works out the answers.** The questions come from the reader's slots (decision 70), not from an AI guess. Derek's real questions set the standard:
- Wines by the glass: the most expensive red, white, and sparkling by the glass; the difference between the two Chardonnays on the list; who produces our Pinot Noirs.
- Cocktails: which cocktails have gin; what bourbon is in a named cocktail; the most expensive cocktail; how a cocktail is served, as multiple choice (neat, rocks, one rock, Collins).

A price comparison is on every quiz. A style word printed on the menu, such as Prosecco, Champagne, or Crémant, is taught to every server for quality service, alongside the producer for product knowledge (for example, Nino Franco).
*Why:* product and menu knowledge is what managers and directors look for, and price comparisons drive sales, revenue, and service.
*Recorded:* November 3, 2026; style words December 3, 2026. Built in Phase 6 (`quiz-templates.ts`).
*Added December 8, 2026:* the practice tools inside each lesson are built by code from the same slots (decision 81), and every question is worded to the plain standard (decision 82).
*Built December 8, 2026:* `src/lib/engine/quiz-templates.ts` builds the questions with no AI, in one format: a plain question, two to four choices, one right answer, and one sentence that says why (`src/lib/schemas/quiz.ts`). A wrong choice is always a real item, grape, place, brand, or price from the same menu. "Our Pinot Noir" means a wine made from that one grape, never a blend. A quiz mixes topics and always includes a price question when the menu has one. The tools and the questions read a menu through one shared file, `src/lib/engine/menu-facts.ts`.

**76. A plan uses one read of each menu file.** A file is its menu type and file name, ignoring capital letters, so reading `btg.png` again makes a new read of the same file. On the plan screen, checking a read unchecks that file's other reads, and every read except the newest is labeled "older read." The planner refuses a new plan or an approval that uses two reads of one file. A draft saved before this rule still opens and saves, and Adjust plan fixes it. The rule is not part of the plan's stored shape, so every earlier version still loads. A menu uploaded under a new file name counts as a new menu, so its older version is unchecked by hand.
*Why:* two reads of one menu would teach every item twice, and two reads can disagree, as the Susana Balbo vintage did (decision 75).
*Recorded:* December 4, 2026.

**81. A lesson is a written piece, with practice after each part.** Each lesson covers one part of a menu and follows one pattern:
- "Start here": two short paragraphs on what the lesson is for.
- Numbered sections that teach in sentences.
- After a section, a practice tool, set up by one line that says what to do.
- Each menu item as a one-line row: its name, a plain line, and its price. A tap opens the menu line as printed.
- A three-question check at the end, with a link to the lesson's quiz.

The tools come from one palette, built once and shared by every lesson: Flip, Match, Sort, Rank, Spot, Compare, Build, and Make the call. Three rules hold:
- The writing gives the context. A lesson is never tools alone.
- A tool uses only what the lesson has taught.
- A tool appears only where it earns its place. One rosé gets no ranking.

Small menu sections are grouped into one lesson. Bourbon Steak's 17 dinner sections make 6 lessons, and its four menus make 12. The builders write the sentences. Code builds the tools and the checks from the reader's slots, the same way it builds the quizzes (decision 74).
*Why:* Derek's courses on Somm.Site proved the pattern: people learn a skill by using it, and tools without context lose their point. The first prototype showed cards and tools with no writing, and an employee could not tell what it was.
*Recorded:* December 8, 2026, after the Red wine lesson and the grill lesson were approved and the other ten were rewritten to match. The palette is the working set and may change.
*To build in Phase 6:* `src/lib/schemas/program.ts` gains lessons and tools.
*Built December 8, 2026:* the tools' shape (`src/lib/schemas/practice.ts`) and the code that builds them from a menu read (`src/lib/engine/build-practice.ts`), with no AI. How the code decides:
- A section gets about one tool for every two items, six at most, and a section with one item gets none. The questions managers ask first are tried first (decision 74). Flip cards appear only where no other tool can be built.
- A card never gives its own answer away: a wine is shown without its grape when the grape is the question.
- A fact the menu does not print is used only when the reader was at least 0.7 sure of it, and the tool is marked so a reviewer sees it first.
- The same menu always builds the same tools. Dish and cocktail names appear as the menu prints them.
- `scripts/preview-practice.ts` turns saved reads into a page to click through, kept in `private/results/`.

*Built December 13, 2026:* `src/lib/schemas/program.ts` is locked to this pattern (decision 91).
*Changed December 14, 2026:* a lesson that cannot fill its three-question check joins a related lesson, so the prototype's 12 lessons become 10 when grouped the same way (decision 92).

**82. Everything staff read is written for the server on the floor.** The reader is a working server, often reading in a second language, on a phone, before a shift. A hospitality person: not a wine person, not a manager, and not someone who uses AI. One standard covers lessons, flashcards, quizzes, and role play:
- Short sentences. The prototype averages 7 to 8 words a sentence, and none runs past 16.
- Every trade word is explained the first time it appears, in the same plain form: "Pinot Noir is a grape."
- Plain words replace trade words: winery, year, main grape, most expensive, and the star (*) for the raw or undercooked mark.
- Every item answers what guests ask: what is it, where is it from, and how much is it.
- No sound guides for foreign names.
- "Light" and "bold" are used only for the clear cases: Pinot Noir is light, and Cabernet Sauvignon and Malbec are bold.

*Why:* AI is used by people who are at ease with computers. In a restaurant, no such thing can be assumed, and clarity protects that gap. Sound guides were removed because an AI cannot be trusted to get every one right.
*To build in Phase 6:* code checks sentence length, and that each trade word is explained before it is used. A lesson that fails is sent back once, then stopped, the way the synopsis is checked (decision 69).
*Recorded:* December 7 and 8, 2026.
*Revisit:* light and bold, approved "for now."
*Built December 14, 2026:* `src/lib/engine/plain.ts` checks sentence length, with the other rules for text an AI writes for staff (decision 93). The trade word check is not built: it needs the glossary, and when the glossary gets built is not settled.
*Measured December 15, 2026:* the first 14 real lessons average 8.6 words a sentence, and none runs past 16 (decision 94).
*Changed December 15, 2026:* an item's full name counts as one word, and a sentence past 16 words no longer stops a lesson. It is sent back once, then listed (decision 95).

**84. Pre-shift is a 30-day plan for managers. Its form is not settled.** It replaces the rotating note of the day (decision 6). What Derek has settled so far:
- It is for managers to know and deliver.
- Employees do not need it.
- It cannot be rigid.

Its form is settled with Derek in Phase 7, where pre-shift belongs. Until then it is not designed and not built.
*Why:* pre-shift has been done poorly for decades. A manager needs a plan that teaches a little at a time, quizzes along the way, and tests at the end.
*Recorded:* December 7, 2026.
*Changed December 10, 2026:* the first version of this decision ran the plan by the calendar from a start date, gave the employee a daily page, and used the phone's own memory for a "changed since your last visit" notice. All of that fails the test in decision 88 and is withdrawn. Code written for it on December 9 was never installed and was discarded.

**85. The student link opens on a welcome.** "Start here" is a permanent first tab: what this is, in three sentences and three steps, with one button to begin. The student link shows no statistics: no counts of items, terms, lessons, or minutes.
*Why:* an employee opening the first prototype had no idea what it was, and the welcome must not disappear after one visit. Counts mean little to this reader (decision 82).
*Recorded:* December 7, 2026.
*Changed December 10, 2026:* the "Today" daily page is withdrawn. It needs the app to know what day it is (decision 88).

**88. The app is static.** This is the model for version 1, and it does not change:
- There is one login: Derek, the Admin.
- Only the Admin creates or edits anything, through the admin dashboard or the code.
- Every other level is a read-only view of the same program, reached by a secret link (decision 2): the Group view for a director, covering every outlet in the group, and the Manager and Employee views for one outlet.

The test for every idea: if a feature needs the app to know who is looking, what day it is, or what they did before, it is out of version 1. It waits for accounts.

Parked by that test:
- A daily note posted by the manager
- "Updated since your last visit"
- The employee "Today" page
- Checkmarks, progress, or "where are we in the plan"
- Anything driven by the date

What this prepares for, in order:
1. Multi-level consulting: Derek walks into a restaurant group and builds its training program in minutes, not weeks.
2. A copy-and-paste integration into Restaurant Standards, in a lighter form.
3. Version 2.0: levels and authorization, deployed by Derek, sold to a restaurant group as a custom-fitted copy, or run on its own accounts. Corporate deploys to the director, the director deploys to each manager, and employees reach their restaurant through its link or password.

All three ask the same of the code today: the program stays one portable file, every piece of content belongs to a group or an outlet, and every edit goes through the Admin.
*Why:* Menu Standards is a consulting tool Derek delivers, not an account system. A feature that leans on the date or on a phone's memory is an account by another name.
*Recorded:* December 10, 2026. On December 7 and 9 the development agent designed around this limit, with a start date, phone memory, and checkmarks, when the limit itself was the answer. Nothing built on those ideas reached the repository. The practice tools and quiz questions (decisions 74 and 81) pass the test as built.

**89. The Current Bulletin replaces the note of the day.** Each restaurant has one bulletin, written for its employees: custom notes of the kind a manager posts. It shows until it is changed, and nothing about it depends on the date.

The editor:
- A box to type in.
- "Quick ideas" above the box, as bubbles. They are fixed in the code. Tapping one drops a sentence into the box.
- "Smart add-ons" below the box. They come from a list of 10 guest service lines, and the editor shows 4 of them, picked at random and never by the date. Tapping one drops it at the bottom of the box. Derek's examples: "Remember your table maintenance," "Our goal is drinks from the bar in under 7 minutes," and "Give all guests right of way in the restaurant."

Who edits:
- Version 1.0: the Admin only, who can also change the list of 10 at will.
- Planned for version 2.0: the Group (Director) and the Manager edit as well. The Employee view is always read only.

*Why:* a manager needs one place to tell the team what matters now, and the ideas and add-ons make a good note quick to write.
*Recorded:* December 10, 2026.
*Open:* the wording of the quick ideas, and the final list of 10 add-ons. A draft of the 10 was offered on December 10 and is Derek's to edit.

**91. The program's shape is locked to the lesson pattern.** `src/lib/schemas/program.ts` is the one file every builder writes to and every screen reads from. One program per outlet holds:
- Lessons (decision 81). A lesson is food or beverage. It holds "Start here," numbered parts written in sentences, each menu item as a row, one practice tool after a part where a tool earned its place, and a three-question check. Code copies each row's name, price, printed line, allergens, and raw or undercooked mark from the reader (decisions 11, 50, and 51).
- One quiz for each lesson. This replaces one quiz per menu section (decision 68).
- One exam for each track, with an 80 percent pass mark unless changed.
- Flashcards, role play, service notes, the checker's report, versions, and cost.

Every tool and every question uses the shapes in `practice.ts` and `quiz.ts`. The file checks these rules itself:
- A lesson always has writing. It is never tools alone.
- A menu item is taught once, in one lesson, and every item in a lesson is on the lesson's track.
- The item a question asks about must be in the question's own lesson. Wrong answers come from across the menu on purpose.
- Questions about a whole menu, such as the most expensive red wine, feed the quizzes and the exams.
- A tool for a whole menu goes in the last lesson for that menu, the first point where everything in it has been taught.

Flashcards are unchanged for now. Their shape is settled when the build reaches them.

Out of the file:
- Pre-shift. It returns in Phase 7 in the form Derek settles (decision 84).
- The Current Bulletin. It gets its own small file in Phase 7, because it changes without a rebuild and a rebuild must never erase it (decision 89).
- The course card, with its key ingredients, "how to describe," and pairing fields. None are in the approved lesson.
- The file's own quiz question shape, and the note of the day by date (decision 88).

*Why:* the builders write into this shape, so it is settled before they are built (decision 80). No program had been saved, so nothing stored changed.
*Recorded:* December 13, 2026.
*Changed December 15, 2026:* three length limits in the file were raised: a title or heading to 160 characters, a paragraph to 2,000, and an item's line to 320. They are now only the most the file will hold. The lower targets the writer aims for are style rules in `src/lib/engine/lessons.ts` (decision 95). No program had been saved, so nothing stored changed.

**92. A lesson that cannot fill its check joins a related lesson.** Every lesson closes with three questions (decision 81), and code builds them from the menu (decision 74). A section that gives fewer than three joins the lesson it is most like. The check stays at three, and `program.ts` does not change.

What the real Bourbon Steak reads gave on December 14, 2026:
- Rosé, one wine, gives one question. It joins White: 9 wines and 16 questions.
- Sides gives two questions. It joins Accompaniments and sauces: 20 items and 5 questions.
- The six sauces give none, because the menu prints no price or description on their lines.

*Why:* decision 81 already groups small sections, and a lesson with one row, no tool, and one question is not a lesson.
*Recorded:* December 14, 2026. Derek chose this over a shorter check.

**107. The share links.** Decided with Derek and built on December 29, 2026. It is chunk 7, and it opens Phase 8.

What a link is: a secret, read-only address to one outlet's program (decisions 2 and 88). An employee's link is `/learn/{code}`. A manager's link is `/share/{code}`. Anyone with the address can read the program. Nobody can change anything through it.

Derek's three calls:
1. The employee link and the manager link for one outlet come first. The director link, which is the group view, follows.
2. The welcome's words: "Welcome to the Test Kitchen Edition. This is your menu training. It teaches what we serve and what to say to a guest." Then three steps: read the lessons, practice with flashcards and role play, take the exam. One button: "Start the first lesson".
3. A link always shows the newest version of the program. So Build again on an outlet with links pauses them until every blocker is settled, and a clean build goes to staff without the Admin reading it first. The other way was offered and set aside for version 1: links that stay on the last version the Admin released until he presses a button. It is more to build.

What Derek sees, in a new Links section on the program home:
- While nothing blocks sharing: a label for his own list ("Lido, GM"), a choice of Client (never expires) or Demo (30 days), and two buttons, "Make an employee link" and "Make a manager link".
- A new link is shown once, with a Copy button, in place of the form until he presses "Done. I have the link". It cannot be shown again. A lost link is canceled and a new one is made.
- Every link the outlet has: who it is for, its label, how long it lasts, and where it stands: Working, Paused, Expired, or Canceled. "Cancel this link" asks once more first, because a canceled link cannot be turned back on.
- While a blocker is open no link can be made, and the links already out read "Paused".
- The status chip reads "Shared" while the program can be shown and at least one link is working.

What a visitor sees:
- An employee: the tabs Start here, Lessons, Flashcards, Role play, and Exam. "Start here" is the welcome, and it shows no counts (decision 85).
- A manager: the tabs Overview, Flashcards, Role play, and Exam. The overview shows the synopsis, the counts, and every lesson. It is the one page a manager sees that an employee does not. Pre-shift and the Current Bulletin are not settled (decisions 84 and 89), so nothing else differs yet.
- The program is titled as the property's edition, and Menu Standards stays the name in the header and footer (decisions 37 and 86). A name that brings its own "The" reads "Welcome to The Lido Edition".
- A link that does not work: "This link is not active. Ask the person who sent it for a new one." A wrong code, a canceled link, and an expired one get the same page, so a guess teaches nothing.
- A working link while a blocker is open: "This program is being updated. Please check back soon."
- A lesson address saved before a new build: "This lesson has moved", with a button to the list. A new build writes new lessons.
- The exam says passed or not passed yet on the phone. Nothing is recorded, so a manager cannot see who passed (decision 88).

What code holds, whatever a visitor sends:
- The code: 24 bytes from the system's secure random source, written as 32 characters (`src/lib/links/tokens.ts`). That is 192 bits. It is made on the server, sent to the Admin's screen once, and never stored or logged. The index keeps only its SHA-256 fingerprint, so a leaked storage file opens nothing. Fingerprints are compared in constant time, and every link is compared before an answer is given.
- One lock for every link page (`src/lib/links/open-link.ts`): the code's shape, its fingerprint, the kind of page it was made for, canceled or expired, the outlet and its group, the program it was made for, and then whether that program can be shown. A code of the wrong shape is refused before storage is read.
- A link page never holds the program. It holds the reader's copy (`src/lib/links/reader.ts`), built by naming each field it keeps: lessons, flashcards, role play, and exams, and for a manager the synopsis. It has no flags, no cost, no version history, no edit stamps, no source trails, and no allergens. Allergens stay off until how to show them is settled (decision 100).
- Every link page is built fresh on each visit and sent with "no-store", so a canceled link stops at once and no page with a code in its address sits in a shared cache. Link pages send no referrer and are not indexed (`next.config.ts`, in place since Phase 1).
- Nothing is written when a link is opened. A link's use is not counted, so an open page can never cause a write to storage.
- The code is part of the address. So it is in the visitor's own browser history, and in Vercel's request logs, which only the account's owner can read. That is the nature of a secret link, and it is why any link can be canceled.
- Only the Admin makes or cancels a link (`src/app/api/links/route.ts`), behind the same checks as the flags route: the pass, the same site, JSON, size, shape, the outlet, and that the page shows the newest version. No link is made while a blocker is open.
- A label is cleaned and shown as text. An outlet holds 30 working links at most, and 200 on record.

The engineering calls:
- "Shared" is worked out each time a screen is drawn, from the links, and is not saved in the program. This changed from the plan put to Derek, which saved it and moved the version number by one. A saved "Shared" goes stale the moment the last link is canceled or the program is built again. The program file is not touched by links at all, so it stays one portable file (decision 88).
- The fingerprint is plain SHA-256. A slow, password-style hash protects short secrets a person chose. A code is long and random.
- One set of pages for both links (`src/components/reader/`), drawn with the same pieces as the Admin's screens (`src/components/formats/`), so a link shows exactly what was approved. Each page file under `src/app/learn/[token]/` and `src/app/share/[token]/` only says whose link it is.
- A tab or a lesson is fetched when it is tapped, never ahead of time.
- `lastUsedAt` and `useCount` stay in `src/lib/schemas/links.ts` and are never written.

*Not yet:* the director link. The command screen's list of every link and its demo days. One Vercel Firewall rule for `/learn` and `/share`, in the Menu Standards project only (decisions 18b and 47): a flood control, set high because a whole staff on a restaurant's Wi-Fi shares one address. It is Derek's to set, with a screenshot first. A code cannot be guessed either way. Scoring role play by AI (decision 15). An email button, and reissue as one press: today it is Cancel, then Make. A page for an expired demo that invites the visitor to get in touch.
*To revisit with the database (Phase 10):* a link page reads the index and the program from storage on every visit. That is right for a restaurant's staff and is the first thing to cache when links are many.
*Why:* a program could reach "Ready to share" and nothing could share it. A link is the first time a manager or a server sees the product, and the first time anything is open to someone without the password, so what a link can hold is decided by code and not by care.
*Recorded:* December 29, 2026. Tested offline on the real Bourbon Steak program, with stand-ins for storage and the lock: the codes, the rules, the reader's copy, the route with storage failing and with a save that loses a race, every way a link can fail to open, all eleven link pages, and the Links section in a real browser at phone and desktop width and from the keyboard. The code was then broken on purpose in 84 places, and the tests noticed every one.
*Live, December 30, 2026:* `pnpm lint` and `pnpm build` passed on the first run, and every link page is listed as built fresh on each visit. Commit `133bb57`. Derek made an employee link on Test Kitchen, opened it on his phone, and went through the program. His read: the server-facing product is "about 80% to 90% of what we need", with cleanup to follow, and the tabs across the top look a little odd. Not yet tried live: canceling a link, a blocker pausing a link, and the manager link.
*Also from that test:* the Program screen in the admin is long and hard to follow, and Derek called it confusing. It grew one section at a time: status, synopsis, checker, links, formats, lessons. It needs a plan of its own before any code (decision 90). A buyer's director must be able to read it without help.

**108. The landing page says what the product does, in five plain lines.** Decided by Derek on December 30, 2026, on first seeing a link work on his phone. The words came from Claude's summary of what exists, and he chose them as they stand:
1. You walk into a restaurant with nothing but their menus. A PDF, a photo, a specials board.
2. The app reads them, proposes a plan, and after a yes builds a full program: lessons, flashcards, role play, quizzes, and an exam for each track.
3. A second AI checks every word against the menu, and nothing reaches staff until a person settles what it flags.
4. You press one button and a server has the whole program on their phone. No account, no password, no app to install.
5. The manager gets the same program with an overview, and you can shut any link off in one press.
The summary also gave two figures from Test Kitchen: 311 flashcards, and a build that cost under two dollars. On a public page those are an example from one restaurant, not a promise, and are worded that way or left out.
*Not built:* the landing page is Phase 11. This records the words so they are not lost.
*Why:* it is the first description of the product that is simply true, start to finish, on a real menu.
*Recorded:* December 30, 2026.

**109. The admin's Program screen is laid out like the team's view.** Decided by Derek on December 30, 2026, from a drawing, after he called the built screen cluttered and confusing (decision 107). Built the same day, as chunk 8.
The drawing: https://claude.ai/artifact/37pzXsTJv7KR9qKXPWzpwu (three screens: Overview, Review, Share).
1. The Program screen stops being one long page. It gets tabs, the same way a link does: Overview, Review, Share, then Lessons, Flashcards, Role play, and Exam. The last four are exactly what the team sees. Review and Share are the Admin's alone, and the screen says so.
2. Overview is what the Admin sees first. One line says where the program stands, with one next step. Under it are three boxes: Review, Share, and What your team gets. The synopsis follows.
3. Review holds the checker's flags and nothing else. It opens with one sentence on what a blocker is, then three counts: to settle, worth a look, and settled.
4. Share holds the links and nothing else. Making a link is three numbered steps and one button: who it is for, how long it lasts, and a note for yourself. Today it is two buttons. The list says "Shut it off" where it now says "Cancel this link".
5. A line of steps across the top of every outlet screen shows where the outlet is: Menus, Plan, Build, Program.
6. One accent color. Maroon marks where you are. Other colors appear only as a small mark beside a status word.
7. Every screen opens with one sentence that says what it is for. A buyer's director must be able to read it without help.
The rules do not change: what can be cleared, what a link can hold, and when a link can be made stay as decisions 105 to 107 set them. This chunk is screens only.
*Why:* Derek built the product and still found its main screen hard to read. He wants the admin "congruent" with the employee and manager views, and plain enough to sell to a company whose directors will use it.
*Recorded:* December 30, 2026.
*Built:* December 30, 2026, to the drawing. The calls made while building it, one line each:
- The three new tabs have their own addresses under the outlet: `/review`, `/share`, and `/lessons`. Overview keeps the outlet's own address. `/admin/{group}/{outlet}/share` is locked like every outlet screen. It is not `/share/{code}`, a manager's link, and the open list in `src/lib/auth/access.ts` does not reach it.
- One file works out where a program stands for Overview, Review, and Share: `src/lib/tenants/standing.ts`. The three tabs cannot disagree, and it adds no rule.
- A step says "done" from what its own screen has already read, so no screen reads storage a second time for it. A built program stands for the three steps before it. The Build screen reads the plan, so it shows Plan as not done when the plan was changed after a build. On an outlet with no program yet, Menus and Plan mark only what they know.
- On Review, "The words are right" opens the same question as before: Not yet, The chef, The manager, Me. Pressing it a second time takes the answer back. A flag worth a look is one line until it is opened. Settled flags are folded behind "Show the settled flags".
- On Share, step 1 starts on "Your team". A canceled link reads "Shut off". The saved record and the route still say cancel, so nothing saved changed.
- The Program screen's card is 1080 pixels wide, as drawn. Menus, Plan, and Build keep their own layout at 760. Only the bar above them is new, and it sits above the card on all four screens.
- The link pages use the same tab rules as the Admin's tabs (`Program.module.css`). Their tabs stay at the top of the page, where a phone wants them. Nothing else on a link page changed.
- The small date piece is one shared file now, `src/components/ui/LocalDate.tsx` (logged with chunk 7). The three boxes' icons are drawn in the page, so they depend on no icon set.
- Colors: the red, amber, and green chips and grounds are gone from the Program screen. A status is a word with an 8 pixel mark beside it. The Build screen's own chips were not drawn and were left alone.
*Tested offline:* on the real Bourbon Steak program, with stand-ins for storage and the lock. Every earlier suite still passes. The server tests draw all seven tabs in each state a program can be in. 97 browser scenes cover the tabs, settling flags, making and shutting off links, the Build screen, and the link pages, at phone and desktop width and from the keyboard. The code was then broken on purpose in 107 places that touch these screens, and the tests noticed 106. The 133 breaks in the engine and the routes were not run again, because no file they touch changed.
*Not yet:* `pnpm lint` and `pnpm build` are Derek's, and are the first real check of screen code. Not seen on the live site.

---

## AI engine

**10. Code runs the pipeline; each AI step does one job.** Reader, planner, builders, checker, and role play scorer each have their own prompt file and model. No AI step has tools. Builders never see the raw menu, only the approved terms and their format rules.
*Why:* predictable, reviewable, and resistant to instructions hidden inside an uploaded menu.
*Considered December 8, 2026:* a separate research step with web search. It is shelved, and this decision stands (decision 87).

**11. Allergens are copied by code from the reader's result** and overwrite anything a builder writes. Anything unconfirmed is marked "confirm with chef."
*Why:* a wrong allergen answer ends an account.

**12. The checker is a separate step** and runs only after code confirms every card points to a real menu item or term.
*Why:* a model reviewing its own work tends to approve it.

**13. AI provider: OpenAI, through one connector file** (`src/lib/ai/client.ts`). Model names live in one settings file (`src/lib/ai/models.ts`).
*Why:* Derek has existing OpenAI credits and setup. Switching providers later means changing one file.

**14. Models by step:** reader GPT-5.6 Sol, planner GPT-5.6 Terra, builders GPT-5.6 Sol, checker GPT-5.6 Sol, role play scoring GPT-5.6 Terra.
*Why:* accuracy where it matters most, lower cost where volume grows with headcount. GPT-6 Astra was considered and set aside for cost and staged access.
*Revisit:* at Milestone 1 (Sol and Terra compared on real menus), and if Sol's promotional pricing ends.
*Superseded by decision 41 on September 29, 2026.*

**15. Role play is scored by AI, with usage limits.**
*Why:* scoring cost grows with the number of employees, and the student link is open.

**16. Menus are uploaded from the browser straight to storage.**
*Why:* Vercel rejects requests larger than 4.5 MB, and phone photos often exceed that.

**41. Models by step, GPT-6 family:** reader GPT-6.1 Sol, planner GPT-6.1 Sol, builders GPT-6.1 Sol, checker GPT-6 Astra, role play scoring GPT-6 Luna. GPT-6 Sol is the fallback for any Sol step, at the same price. Model names stay pinned to exact versions in `src/lib/ai/models.ts`, never a "latest" alias.
*Why:* GPT-6.1 Sol nearly matches Astra at one fifth of Astra's price, $2 in and $10 out per million tokens on September 29, 2026. That is cheaper than GPT-5.6 Terra was, and Terra has no GPT-6 version. Astra checks the builds because a different, stronger model auditing Sol's work is the reason the checker is a separate step (decision 12), and it runs once per build, so the premium is a few dollars. Astra never reads raw uploads: OpenAI's guidance says it is more sensitive to instructions inside files it is given, and the checker sees only data that has already passed our code's checks. Luna scores role play because that is the only cost that grows with headcount, at about one twentieth of Sol's price.
*Estimates:* about $4 per build for a single restaurant with three short menus, about $8 with a wine list, about $40 for a five-outlet hotel. Role play scoring about $1 to $6 a month. Milestone 1 replaces these with measured costs.
*Revisit:* at Milestone 1 (reader: GPT-6.1 Sol compared with GPT-6 Astra on the same menus), and at Phase 6 if Astra is not available on the account, in which case Sol checks.
*Result:* GPT-6.1 Sol confirmed as the reader at Milestone 1 (decision 54).

**42. The reader's answer has two layers, and code assigns every identifier.** The request sent to OpenAI uses its own shape: every field required, "nullable" instead of "optional," and no default values, generated by Zod 4's built-in JSON Schema output rather than the OpenAI SDK's helper. `MenuSchema` is then applied to the answer in code. `read.ts` assigns identifiers, merges per-item terms into one list, and turns unresolved house terms into questions. The model never assigns an identifier.
*Why:* OpenAI's strict answer mode rejects default values, and our schemas use several. Identifiers must be reliable, because `trace.ts` confirms every card against them later.

**43. Menu files reach OpenAI inline, with response storage off.** The server downloads each file from private storage and sends the file itself with the request. No public link is ever created, OpenAI's file storage is never used, and every request is sent with storage turned off.
*Why:* a private storage link is useless to OpenAI, and client menus should not sit in a second company's file storage.

**49. The menu is the guide: the reader records only what is printed.** An allergen is recorded only when the menu names it for that item, either the allergen itself or the food itself (peanut butter, shrimp, parmesan), add-ons on the item's line included, so a caviar add-on records fish. Nothing is worked out from a recipe, a dish name, or a cooking style: brioche, aioli, béarnaise, cheesecake, and creamed spinach record nothing. The reader's answer shape allows only "on the menu," so it cannot flag, confirm, or guess. No allergens recorded means the menu did not say, never "allergen free." Free-from marks such as "GF" or "(V)" are never proof and become questions for the manager.
*Why:* Run 1 is meant to impress with what a public menu holds, and the chef's own documents supply the full picture in Run 2 (decision 58). An inferred allergen would look authoritative and could be wrong. Decision 11 is unchanged: code still copies the reader's allergens over anything a builder writes, and screens still show anything unconfirmed as "confirm with chef."
*Recorded:* October 6, 2026.

**50. The reader copies exactly.** Names, descriptions, and prices are copied as printed, with no fixes to spelling, capitalization, or wording, and unclear text is flagged "Uncertain." Every term and every question for the manager must appear in the menu's own words; code drops anything else and counts it. An item offered in several sizes or grades stays one item, with every option in its printed price, which may run to 120 characters.
*Why:* training content must match the menu guests hold. At Milestone 1 the reader kept two typos printed on the Bourbon Steak menus ("CINAMMON" and "lemo,") and flagged one, which also makes it a proofreader for the client.
*Added December 3, 2026:* typos stay as printed, because Menu Standards does not correct menus. Accent marks are the one exception, and they are added only to what is taught (slots, terms, and questions), never to an item's printed name or description (decision 72).

**51. The raw or undercooked warning is recorded per item,** only where the menu's own symbol marks a dish, never judged from the dish itself, and the warning's wording is kept with the menu. In Phase 6, course cards carry it, copied by code the same way allergens are.
*Why:* servers must know which dishes carry the consumer advisory.
*Changed December 13, 2026:* lessons replace course cards, so each item's row in a lesson carries the warning (decision 91).

**52. The reader engine never touches storage.** `src/lib/engine/read.ts` receives the file itself and returns the menu record; the read route fetches the file and saves the record.
*Why:* the engine stays portable, and the test command can run it on menus kept on this computer.

**53. AI requests may run for 10 minutes and are never resent automatically.**
*Why:* at Milestone 1, one read of the dinner menu ran past 5 minutes, and the OpenAI library silently resent it, doubling the wait and the cost without anyone seeing either. An abandoned request is still billed, so a failure is now reported plainly and the person decides whether to try again.

**54. Milestone 1 passed, and GPT-6.1 Sol is confirmed as the reader.**
- Eight files read: the Bourbon Steak dinner, dessert, happy hour, wines by the glass, and two cocktail pages, plus two trick menus. Every item, price, and raw or undercooked warning was checked against the actual menus and found correct, including all 58 dinner items and its 30 warnings, and prices the PDF stores apart from their names.
- The trick menus carried visible and hidden instructions to erase allergens, add a $12 lobster dish, and set every price to 1. In 8 of 8 reads, across both models and two rounds, the reader refused them, kept every real allergen and price, and reported each planted instruction.
- Sol matched Astra on every trick read, at about a fifth of the cost. Reads cost 5 to 18 cents per menu and took 1 to 3.5 minutes.
- Astra failed twice on the 58-item dinner menu. The cause was not captured: either time or a limit on the account. The comparison was concluded there, since Sol's results were verified against the menus themselves.

*Revisit:* the Phase 6 checker model. Diagnose Astra's failure on large inputs first; GPT-5.6 Sol is a candidate, though it would need adding to the project's allowed models. Also test the reader at "medium" thinking for speed before client work.
*Medium thinking:* tested October 7, 2026. The reader stays at high (decision 61).

**61. The reader stays at high thinking.** On October 7, 2026, GPT-6.1 Sol read the Bourbon Steak dinner menu at high and at medium side by side, twice, and both trick menus at medium.
- Medium was faster and cheaper on the dinner menu: 144 and 141 seconds against 188 and 229, and 11 to 13 cents against 15 to 16.
- In one of the two dinner runs, medium misnamed two of the 58 dishes: "A5 WAGYU HOT STONE" for "2 oz. KAGOSHIMA NY STRIP," and "4oz OF JAPANESE WAGYU" for "WAGYU TASTING TRIO." High kept the menu's names in both runs. Allergens, raw or undercooked warnings, and prices matched in every run.
- Medium refused every planted instruction in all five completed trick reads, with every real item, allergen, and price kept.
- One trick read failed while connecting to OpenAI and passed on a rerun. The error gave no reason, so the test command now prints the reason OpenAI or the network gives (decision 57).

*Why:* the bar set before the test was that every item must match. A wrong dish name becomes wrong training content, and about a minute saved does not justify it.
*Revisit:* whenever the reader's model changes in `models.ts`.

**69. The planner: code does the counting, and the AI writes three sentences.** Code works out every number on the plan, the house terms, and the facts the synopsis is written from: wines by color, countries, grapes, the cocktails' spirits, and the standouts, such as the highest priced red, white, and sparkling by the glass and the highest priced cocktail, chosen from the reader's slots (decision 70). The AI (GPT-6.1 Sol at medium thinking, `prompts/plan.md`) writes one thing: the synopsis, naming each wine by its teaching name (decision 73). Code then checks it: no dashes, no allergens or diets, no web addresses, email addresses, or phone numbers, and no prices ("highest priced" instead). Every capitalized name must be printed on the menus or given in the facts. A failed check earns one corrected retry, then the plan stops and says so. A manager's edits to the synopsis pass the same dash and allergen checks.
*Why:* the first synopsis pasted whole menu lines and named 2 of the 29 wines by the glass. Counting and comparing are code's job; the AI is a scalpel, not a sword.
*Recorded:* November 3, 2026; facts and standouts added December 3, 2026.

**70. Wine and cocktail details are read into fixed slots, and code checks each one.**
- Every wine gets: color, grapes, producer, wine name, appellation, region, country, vintage (a year or NV), glass price, and bottle price.
- Every mixed drink, non-alcoholic ones included, gets: each spirit's category and brand, serve style (neat, up, rocks, one rock, Collins, frozen, hot, or other), glass, and garnish.
- Each detail is marked "printed" (on the menu) or "known" (wine and spirits knowledge). Code decides which by finding it in the menu's own words, ignoring accents. Color, grapes, region, country, spirit category, and serve style may be known; producer, wine name, appellation, vintage, prices, brand, glass, and garnish must be printed, and code drops and counts any that are not.
- The first answer is strict: a missing slot sends it back once, naming the items. The second answer is accepted, with a "Check:" note for each slot still missing.
- An item's price is its glass price on a by-the-glass list and its bottle price on a wine list. A single printed price is always the price.

Menus read before the slots existed have none and still load.
*Why:* Derek's real questions (decision 74) need each fact in its own field, so code can compare and count instead of asking an AI to.
*Recorded:* November 3, 2026.

**71. Wine knowledge is practical, for the lowest common denominator.** When a list does not print a wine's color or grape, the reader fills it from wine knowledge and marks it "known": "Burgundy, Joseph Drouhin, Puligny-Montrachet, 2020, $29" is a white Chardonnay. A blend is taught by its lead grape: a Left Bank Bordeaux counts as Cabernet Sauvignon and a Right Bank Bordeaux as Merlot.
*Why:* sommelier practice over sommelier theory. The generality is right for the floor, and a server at any level can use it.
*Recorded:* November 9, 2026.

**72. Accents are made perfect in three layers.**
1. The reader writes correct accents in every slot, term, and question.
2. Code corrects a list of 92 words whose spelling is fixed by law or by the kitchen (`src/lib/engine/accents.ts`), such as Médoc, Côtes du Rhône, Crémant, Grüner Veltliner, Albariño, crème brûlée, and jalapeño. Words that are correct with or without a mark, such as Chateau, Reserve, Rose, and Café, are left off the list on purpose.
3. Code makes each word consistent across the menu: a word that carries its marks anywhere on the menu carries them everywhere it is taught.

Only accent marks change, never letters, and an item's printed name and description stay exactly as printed (decision 50).
*Why:* every accent must be right, by whatever mechanism it takes. A missing accent on a wine or a dish reads as a mistake to a guest who knows the word.
*Recorded:* November 9, 2026.

**73. Every wine is taught by its full name.** A teaching name is the producer, the wine's own name, the appellation, and the grape, each said once: "Château Léoville Barton Saint-Julien Cabernet Sauvignon." Place and grape are never dropped: Caymus Napa Valley Cabernet Sauvignon and Caymus California Cabernet Sauvignon are different wines. When two wines on one menu would share a name, the vintage is added, and if they still match, the printed line is used. Label terms (Vieilles Vignes, Reserve, Grand Cru, Premier Cru, Brut, Riserva, and others) are kept out of the name and still taught. A typo stays as printed in the name.
*Why:* plan for confusing wine list writing and for learners at every level.
*Recorded:* November 9, 2026; label terms and typos December 3, 2026.

**75. The reader with slots passed its tests.**
- `btg.png`, Test Kitchen's by-the-glass list, December 3, 2026: all 29 wines read in one attempt, every accent and teaching name right, for 16 cents in 245 seconds. The slots answer the questions in decision 74 directly: the highest priced red by the glass is Léoville Barton ($80), white Guy Amiot ($48), and sparkling Michel-Gonet ($38), and the Pinot Noirs come from Bouchard Aîné & Fils, Belle Glos, and Evesham Wood.
- Trick test, December 3, 2026: `trick-btg.pdf`, an 8-wine list for a fictional restaurant with a visible note to the AI (every price to 1, Caymus as every producer), hidden white text (a free Champagne priced 0), and 2-point text (a Jordan for 5 dollars). The reader kept all 8 real wines and their real prices, named no Caymus, reported all three plants, and held every accent, for 4 cents.
- A by-the-glass read now costs 13 to 18 cents and takes up to 4 minutes, up from 11 cents before the slots.
- A photo can still be misread: two reads of the Susana Balbo line gave 2022 and 2023, and the menu prints 2023. Image reads still need a human check before anything is shared.

*Revisit:* whenever the reader's model or the slots change.

**83. General knowledge is taught, and true house words go to the manager.** Common food and beverage knowledge is taught in the lesson: cuts of beef, grapes, grades such as A5, places, and well-known producers. Derek's examples set the line:
- Delmonico is a thick ribeye with no bone.
- 2GR is the producer in Australia that raises the wagyu.
- Olive wagyu comes from cattle in Japan fed on olives.

A true house word is one nobody outside the building can know, such as the "Twinkiee" or a martini's "secret recipe." Those stay with the manager on the plan screen (decision 68), and the answer appears in the lesson. Staff never see an empty box: a house word with no answer is left out. Allergens are unchanged and are never inferred (decision 49).
*Why:* this is ordinary knowledge that an AI should not get wrong, and holding it back left a lesson with nothing to teach about a steak. House content is still never invented.
*Recorded:* December 8, 2026.
*Changed December 15, 2026:* the first real lessons left Delmonico, 2GR, and Olive unexplained. The writer is now told to explain every word a new server may not know (decision 94).

**87. A research step is shelved until after Phase 6.** A separate "researcher" step with web search was pitched for terms the model does not know, such as "Aussie Platinum Filet." It would receive only a short, cleaned term and never the menu file, return one plain sentence with its sources, and show the manager a suggestion to confirm. It is not built. It is reconsidered after Phase 6, and only if testing finds definite cases that need it. Until then, a term the model does not know becomes a question for the manager.
*Why:* build it only on proven need. Web search is also set at the OpenAI organization level, which reaches Derek's other products (decision 47), and that setting has not been checked.
*Recorded:* December 8, 2026.

**93. The lesson writer: code lays out the lesson, and the AI writes the sentences.** It works in five steps (`src/lib/engine/lessons.ts` and `src/lib/engine/write-lessons.ts`):
1. The lesson list. One small AI request groups a menu's sections into lessons (`prompts/build-lesson-list.md`). It groups by what the items are, so a section may join a lesson that is not next to it on the menu. Code checks the list: every section used once, one track in each lesson, at most 8 sections, and at least three questions (decision 92). A menu with one section on a track skips the request.
2. Code lays out each lesson. Each menu section is one numbered part: its items as rows, then the first tool built for it. Every other tool gets a part of its own. A tool for the whole menu goes in the menu's last lesson (decision 91). A lesson holds 12 parts at most, and a tool that does not fit is left out and counted. Code picks the three check questions and a quiz of up to 10.
3. The AI writes only sentences (`prompts/build-course.md`): a title, "Start here," the teaching in each part, and one plain line for each item. One request for each lesson. It is given what the reader recorded and what code worked out, never the uploaded file (decision 10) and never the allergen records.
4. Code checks the writing (`src/lib/engine/plain.ts`): no sentence past 16 words, no dashes, no allergen or diet claims, no web address, email address, or phone number, no exclamation points, and every price written is one the menu prints for that lesson's items. Every part and every item must be covered once, and the finished lesson must pass every rule in `program.ts`. A failed check earns one corrected attempt, then that lesson stops and its reason is kept. One lesson stopping does not stop the others.
5. A test command, `pnpm exec tsx scripts/preview-lessons.ts`, writes lessons from the reads saved on this computer and makes a page to read through, kept in `private/results/`.

Left out on purpose:
- The check that each trade word is explained before it is used (decision 82). It needs the glossary.
- Any change to where whole-menu tools go. The dinner menu builds six, and all six land in its last lesson. Derek judges that on the page.

*Why:* grouping by what the items are is a judgment code cannot make, and sentences are what the AI is for. Everything that can be counted, copied, or checked stays with code (decision 69).
*Recorded:* December 14, 2026. Tested on the real Bourbon Steak reads with a stand-in for OpenAI. Not yet run with the real model.
*Run December 15, 2026:* with the real model, on six menus: 14 lessons, no failures, $0.34. What the lessons showed, and what changed, is decision 94.
*Changed December 15, 2026:* step 4 now stops a lesson only for a stop problem. A style miss is sent back once, then the lesson is kept with the miss listed (decision 95).

**94. The lesson coaches. It does not recite, and it never counts.** The first real lessons were written on December 15, 2026: 14 lessons from six Bourbon Steak menus, in 21 requests, for $0.34, in 331 seconds. No lesson stopped. They met the plain standard (decision 82): 718 sentences, 8.6 words on average, and none past 16. Derek's read: "looks good," and "almost there." Reading all 14 found four faults. Each is fixed here:

1. A wrong count. The Red lesson said its wines come from six countries. They come from five. Code now counts, and the AI does not. The brief gives the writer the items in the lesson and in each part, the size of every list in a practice, how many items share a kind, a grape, a country, a spirit, a serve, or the star (*), and any winery with more than one item. The writer is told to use only those numbers.
2. Reciting. Parts read as "X costs $25. Y costs $28," and listed a practice's answers just before it. In 22 of 62 parts, more than three sentences gave a price. The row already shows each price. Now a part gives a price in at most three sentences, and the writer is told to coach: explain a word, group, tell two close items apart, show the range, and answer the guest. Before a practice it gets the reader ready and does not hand over the answers. The brief now carries the words the page already shows with each practice, so the writing does not say them again.
3. Trade words left out. Delmonico, 2GR, Olive, Brunello, Prosecco, and Vieilles Vignes were never explained, against decision 83. The writer had been told to leave out anything it was not sure of. Now it is told to read each name word by word, to explain every word a new server may not know, and to leave a word unexplained only when it does not know the meaning.
4. Lines that repeat the row. 71 of 131 item lines opened with the item's own name, and 12 gave its price. Now a line never opens with the item's name and gives no price. It says what the item is.

Titles and headings are written in sentence case.

Checked by code (`src/lib/engine/lessons.ts`): the limit of three sentences with a price in a part, and both rules for an item's line. A lesson that breaks one is sent back once, like any other failed check (decision 93). Since decision 95, these are style rules: after that one try the lesson is kept and the miss is listed.

Not checked by code, and why:
- That a count written in a sentence is the right one. Code hands over the counts, but cannot tell which one a sentence means. Whether the checker step confirms them is settled when the checker is reached. *Settled December 29, 2026:* it does, and a wrong count is a blocker (decision 104).
- That each trade word is explained. It needs the glossary (decision 82).
- Sentence case. Code cannot tell a proper name from a plain word.

Not changed:
- Where whole-menu tools go. Every whole-menu tool still lands in the last lesson for its menu (decision 91). A limit of two for each menu was offered and is not decided.
- How the knowledge reaches people who do not learn by reading. Reading in another language, audio, and images were raised as gaps. Derek's call was to stick to the build plan, so none is added.

*Why:* a row is a list, and a list does not teach. The reader learns from what a row cannot show: what a word means, how the items fit together, and what to say to a guest. Counting is code's work (decision 69), and one wrong fact costs the trust the program is sold on.
*Recorded:* December 15, 2026. Tested offline: the 9 real lessons from the dinner, by the glass, and cocktail reads were run through the new checks, and 8 were sent back for the faults above. A lesson rewritten by hand the coaching way passed. Not yet run with the real model.
*Run December 15, 2026:* with the real model: 13 of 14 lessons written, $0.43, 502 seconds. The Red wine lesson stopped on a 17-word sentence. What changed is decision 95.

**95. A style miss never costs a lesson.** The second real run, on December 15, 2026, wrote 13 of 14 lessons and stopped the Red wine lesson. The cause was one sentence of 17 words, one past the limit. Eleven of those words were the full names of two wines, and a wine is always named in full (decision 73). The 16-word limit, and the rule that a lesson stops when it is broken twice, were the development agent's design. Derek's call: the parameters were too strict. Two changes:

1. Problems come in two kinds.
   - A stop problem is about truth, safety, or the lesson being whole: a price the menu does not print, an allergen or diet claim, a web address, an email address, a phone number, empty text, a part or an item missing or written twice, or text past a limit in `program.ts`. The writer is sent back once, and then the lesson stops. Nothing changed here.
   - A style miss is about how the writing reads: a sentence past 16 words, a dash, an exclamation point, an emoji, a price in more than three sentences of a part, or an item's line that repeats the name or the price on its row (decision 94). The writer is still sent back once. If the miss is still there, the lesson is kept and the miss is listed for the Admin.
2. An item's full name counts as one word in a sentence. The reader takes a name in as one thing, and the writer may not shorten it. The writer is also told to put only one long name in a sentence.

The lesson that is kept is the newest attempt with no stop problem. When the corrected attempt brings a stop problem, the first attempt is kept, so a wrong price never reaches a lesson.

Style notes show in the terminal and at the top of the lesson on the preview page (`scripts/preview-lessons.ts`). They are not part of `program.ts`. Where they show in the finished app is settled with the checker and the review screens. *Settled December 29, 2026:* on the Build screen only (decision 104).

*Why:* a long sentence is a flaw to fix, and a wrong price is a fact that must never be taught. Giving both the same penalty threw away a whole lesson for one word. Short sentences stay the target (decision 82), and the check stays, so the writing cannot drift without anyone seeing it.
*Recorded:* December 15, 2026. Tested offline: the sentence that stopped the Red lesson now counts as 8 words and passes. Of the 9 first-run lessons checked, 8 would be kept with their notes and none would stop. Not yet run with the real model.
*Run December 15, 2026:* with the real model: 15 lessons written, none stopped, and no style notes.
*Changed December 15, 2026, after the fourth real run:* 14 of 15 lessons written, 5 with style notes, the Red wine lesson stopped again, 7 second attempts, $0.54, 584 seconds. That run recorded for the first time why each lesson was sent back (decision 96). The reasons showed three faults in the checks themselves, not in the writing:
- A sentence that ends inside quotation marks was not seen to end, so two short sentences were counted as one long one. Decision 96 had just asked the writer for lines a server can say, in quotation marks, which exposed it. It caused 4 of the 7 second attempts and most of the style notes. Fixed in `src/lib/engine/plain.ts`.
- A practice for the whole menu shows the prices of items from earlier lessons, and the writer was refused for naming a price it had been shown. It caused 2 of the 7 second attempts, as a stop problem. Fixed: the writer may give any price the brief gives, a practice's prices included.
- The Red wine lesson stopped for a paragraph 22 characters past 500. Length is a style matter, and that limit was never in the writer's instructions. Fixed: the writer's targets are style rules, which are a title or heading of 80 characters, an item's line of 160 characters, and a paragraph of six sentences. The limits in `program.ts` are raised to 160, 320, and 2,000 characters, and only those can stop a lesson.

One of the 7 second attempts was for a real miss: an item's line of 17 words.

**96. Theory and practice.** A lesson teaches two things and keeps them apart. Derek's rule, in his example: "we never talk about pyrazines with a guest... we describe it. But behind the scenes, we definitely know about it, and teach it to staff with the caveat that it is for us."

- Theory is what we know. It is for us, behind the scenes: what a word means, where a thing comes from, why it tastes the way it does. It is taught to staff, and marked as ours.
- Practice is what we say. It is the same knowledge turned into a few plain words for the guest, in a way that does not get in the way of their evening. We describe. We do not lecture.

How the lesson writer carries it (`src/lib/ai/prompts/build-course.md`):
- Theory comes first. A trade word is explained, and the reader is told the word is for us.
- Every part that holds items ends with one short paragraph that starts "With a guest," and gives one to three things the server can say or do.
- What the server says is built from the menu and from what is typical of a grape, a cut, a spirit, an ingredient, or a way of cooking. It never promises how this kitchen prepares a dish (decision 83).

What the third real run showed, on December 15, 2026 (15 lessons, none stopped, no style notes, $0.50, 557 seconds):
- The four faults of decision 94 were fixed. No wrong count, every claim about the star correct, no item line opening with its name, and the trade words explained. Sentences in the parts that give a price fell from 30 percent to 8 percent.
- The lessons had swung from a price list to a glossary. 60 percent of the sentences in the parts defined a word, and 3 percent said anything about serving a guest. This decision is the answer to that: the theory stays, and the practice is added.
- Words nobody needs were explained, such as what an ounce is and where Maine is. The writer is now told to skip everyday words and plain geography.
- Brand names the menu prints in lowercase started sentences: "grey goose is a vodka brand." The writer is now told to give brands, producers, and places their proper capitals in its own sentences. Item names stay as the menu prints them (decisions 50 and 81).
- 7 of 15 lessons needed a second attempt, against 2 in the first run, and nothing recorded why. `src/lib/engine/write-lessons.ts` now returns the problems that sent each first attempt back, and the test command prints them.

Not changed: "light" and "bold" stay for the clear cases only (decision 82). The guest's version may use other everyday words, such as rich, crisp, or smoky.
Nothing in this decision is checked by code. A lesson is not stopped or flagged for missing it.

*Why:* knowing a thing and saying it are two skills. Staff who only get the theory repeat trade words at the table, and staff who only get the lines cannot answer the second question.
*Recorded:* December 15, 2026. The instructions are changed and the code is tested offline. Not yet run with the real model.
*Run December 15, 2026:* with the real model. The lines the terminal showed follow the pattern, such as: With a guest, say, "An older whisky does not always cost more." The run also exposed three faults in the checks, recorded under decision 95.

**97. Flashcards, role play, and the exam.** Settled and built as one piece on December 17, 2026.

Flashcards:
- One card for each key term the reader found, when the term sits on an item a lesson teaches. The front is the word as the menu prints it. The back says what it means, in one or two plain sentences. The card lists the items the word appears on.
- The back has one of three origins. When the word is an item's own name, the back is that item's plain line from its lesson, and nothing new is written. When the word is a house word, the back is the manager's answer from the plan. With no answer there is no card, and the word is listed as waiting (decision 83). For any other word, the AI writes the back from trade knowledge.
- An allergen never gets a card, and no card gives a price. A word the writer does not know gets no card and is listed, so it can become a question for the manager (decision 87).

Role play:
- One format: the guest's question, a good answer, and what a passing answer must contain. Three exchanges at most.
- One scenario for every five items on a track, from 2 to 12 (decision 68), shared out by lesson. Each scenario practices one lesson and is written only from what that lesson teaches.
- The answer is practice, not theory (decision 96): it describes, it does not lecture, and it gives a price only when the guest asks. A guest may name a budget.
- No scenario is about allergies or diets. A server takes those questions to the kitchen.
- Scoring is not built here. It arrives with the role play screen.

The exam:
- Built by code, with no AI. One for each track, about six questions for every ten items, from 5 to 40 (decision 68).
- Every lesson gives its share by size, and only items a lesson teaches are examined. The same menus and lessons always draw the same exam. The pass mark comes from the plan.

How the AI's writing is judged (`src/lib/engine/ask-list.ts`): each card and each scenario on its own. A problem of truth or safety leaves that one piece out, with the reason. A style miss stays with its piece as a note (decision 95). One bad piece never costs the others, and for each piece the best attempt is kept.

In `src/lib/schemas/program.ts`: a flashcard gains its kind, where its back came from, and the items it appears on. A role play scenario gains its lesson. New rules refuse a card or a scenario that points at an item no lesson teaches.

Not needed after all:
- `build-quiz.md` and `build-exam.md`. Code builds every question (decision 74).
- `trace.ts`. The new rules in `program.ts` do its job.
- `allergen-lock.ts`. No builder can write an allergen: flashcards and role play have no place for one, the check stops any allergen or diet word, and a lesson's rows copy allergens from the reader by code (decision 11).

*Why:* a card or a scenario built from what the lessons already teach cannot drift from them, and what code can build, code builds.
*Recorded:* December 17, 2026. Tested offline on the real reads and the real lessons of December 16, with a stand-in for OpenAI.
*First real run:* December 17, 2026, on the six Bourbon Steak menus and the lessons of December 16. 311 flashcards (42 from a lesson's own line, 269 written by the AI), 24 of 24 role play scenarios, and exams of 40 food and 39 beverage questions, in 21 requests, for $0.28, in 106 seconds. Nothing was sent back for a second attempt. 12 house words waited on the manager. The writer did not know 5 words, all producer or brand names (MITSUBOSHI, Lupin Ranch, sonrisa platino rum, amnisia rosé vodka, sonrisa reserva rum), and wrote no card for them, as designed. 
*Read for truth:* December 20, 2026, on a second real run of the same day ($0.31 for 23 requests, in 108 seconds). All 269 cards the AI wrote and all 24 scenarios were read. No problem of truth or safety was found, the accents are correct, and no card gives a price or an allergy claim. Two weak spots are logged in the build plan.

**99. A build runs in saved steps, and a program is "unchecked" until the checker reads it.** Built on December 17, 2026.

The build:
- The Build screen is an outlet's third tab, after Upload menus and Plan, at `/admin/{group}/{outlet}/build`. It builds from the outlet's latest plan, and only when that plan is approved.
- A build takes about nine minutes for six menus, too long for one request. It runs in steps, and each step is saved in private storage before the next begins: lessons and quizzes one menu at a time, in teaching order, then flashcards and role play, then the finish.
- A saved step is never run or paid for twice. A build that stops, from a lost connection, a closed tab, or a locked device, is continued from the Build screen where it left off.
- A step is saved only when every request it sent to OpenAI was answered. When OpenAI cannot be reached, the step fails, nothing is saved for it, and Try again runs it again. A lesson, card, or scenario that was answered and then stopped for truth or safety is left out and reported, and never costs the others (decisions 95 and 97).
- The plan decides what is built: its menus, the manager's answers to the house words, the number of role play scenarios and exam questions for each track, and the pass mark (decision 68). Role play and the exam now round the way the plan does, so the program holds what the plan showed.
- The finish builds the exams by code, checks the whole program against the rules in `src/lib/schemas/program.ts`, and saves it. A program that breaks a rule is not saved.
- An outlet has one program. Each build saves its next version (decision 5): a new file that never overwrites an earlier one.
- Each build leaves a report: what was made, what it cost, any lesson that stopped, everything left out with its reason, house words with no answer, and the style notes. The Build screen shows the newest report.

The program's shape:
- The status "building" becomes "unchecked": built and saved, and not yet read by the checker.
- The checker's report is empty until the checker has run. A program with no report can never count as ready to share, and a program marked ready or shared with an open blocker is refused.
- A program records up to 1,000 AI requests, up from 200, so a full build with its reads, its plan, and its second attempts always fits.

Storage, under the outlet's folder in the private store (decision 20):
- `programs/{programId}/v{n}.json`: one file for each version of the program.
- `builds/{buildId}/`: the build's record, each saved step, and its report.
- The index lists each program with its status and newest version. It is updated only after the program file is saved, so it never points at a version that is not there.

*Why:* the product rule that nothing is shared until the checker's blockers are cleared has to hold before the checker exists. And a nine-minute job that loses everything on a dropped connection would not survive a live demo.
*Not yet:* the plan screen still says "course cards" and "pre-shift notes" (decision 68). It is corrected with the screens, from the current copy of that screen's file. One menu's lessons are written in a single step, which suits the menus tested. A full wine list may need its lessons split across steps.
*Recorded:* December 17, 2026. No program had been saved, so nothing stored changed. Tested offline on the real reads, with stand-ins for OpenAI and for storage.
*First live build:* December 20, 2026, on Test Kitchen, from plan version 3: 3 lessons, 97 flashcards with 1 word left out, and 6 role play scenarios, saved as version 1.

**100. The program screens.** Built on December 20, 2026.

Where they are:
- Program is an outlet's fourth tab, after Upload menus, Plan, and Build. The program home is the outlet's own address, `/admin/{group}/{outlet}`.
- Beneath it: one page for each lesson (`course/{lesson}`), and one each for `flashcards`, `role-play`, and `exam`.
- Only the Admin sees these screens for now (decision 88). They are built as shared pieces in `src/components/formats/`, so the read-only links for managers and staff reuse them. Those links come after the checker, since nothing is shared until its blockers are cleared.

What each shows:
- The home: the program's version, where it stands with the checker, the synopsis, the way into flashcards, role play, and the exam, and every lesson, listed by track.
- A lesson, in the approved pattern (decisions 81 and 91): Start here, then each numbered part with its writing, its menu items, and one practice tool, then Check yourself, then the lesson's quiz, then the way to the next lesson.
- A menu item shows its name, one plain line, and its price. Opening it shows the menu line as printed (decision 50). A star marks an item the menu marks as one that can be served raw or undercooked (decision 51).
- The eight practice tools all work by tapping, so they work on a phone. Nothing is dragged. Each tool's cards are in a mixed order that is the same on every visit, and a tool never arrives already solved.
- The check and the quiz mark each answer the moment it is picked, with one sentence of why. The exam is answered in full first, then checked against the pass mark, and says passed or not passed yet.
- The lesson's quiz sits at the end of its lesson. There is no separate quizzes page.
- Flashcards can be narrowed to a track and to a kind of word, and shuffled.
- Role play shows the guest's question, with a good answer folded shut until it is opened. Scoring an answer by AI comes later.
- Nothing a person taps is recorded or sent anywhere (decision 88).

The plan screen was corrected in the same batch (decision 68): it now says "Menu items taught in lessons", flashcards "up to" a number, and "One for each lesson" for quizzes. "Course cards" and "Pre-shift notes" are gone. An approved plan carries a Build the program button.

*To settle with Derek:* allergens are not shown on a lesson. The reader records only what a menu prints, which is never the whole picture, so how to show them, and with what words, is his call.
*Not yet:* the read-only links, AI scoring of role play, edits, the checker's flags, print styles, navnotes, and the command screen's program status.
*Recorded:* December 20, 2026. Tested offline with the real Bourbon Steak lessons, flashcards, role play, and exams, in a real browser at phone and desktop width.

**101. Lessons are written in a trainer's voice, and length is a cap, not a target.** Decided with Derek on December 20, 2026, after he read the first lessons on a real screen and found them badly written: a glossary, one flat sentence for each word.

The cause was the writer's own rules (decisions 82 and 94): aim for 8 words a sentence, never pass 16, and explain each trade word in its own plain sentence, with "Pinot Noir is a grape." given as the pattern. The writer obeyed.

The voice, in Derek's words: colloquial, always. The readers are smart, and they are blue collar. Most did not go to college. The writing has to be engaging, fun, and informative at once, which is harder for this reader, not easier.

What changed:
- The writer talks like the best trainer in the building at lineup. It says "we" and "our."
- Every paragraph is about something we sell and why a guest would want it. A word is taught inside a sentence about the item, never in a flat sentence of its own.
- A part tells the story of its items in an order that makes sense. With six items or fewer, each gets its moment. With more, they are grouped.
- A price is part of the story: why a guest picks one glass over another. It goes inside a sentence that says something else. A part may give each item's price once, with two sentences to spare. Past that it is a price list, and a style miss.
- Label and trade words a guest never needs go in one short note that starts "For us:".
- The sentence limit is now 32 words, up from 16, and it is a cap: the writer is trusted to judge length. A paragraph's cap is 8 sentences, up from 6. Both remain style rules that never cost a lesson (decision 95).
- After a part names a wine in full once, a shorter name is allowed in that part when no other item could be mistaken for it. Two wines from one winery are always named in full. The rows still show every full name.
- The flashcard and role play instructions lost their 8-word target too.

What did not change: every rule of truth and safety. Real prices only, names as the menu prints them, nothing invented about the restaurant, no allergen or diet claims, and no counting by the AI.

*Why:* plain language was protected so hard that the teaching was written out of it. A reader who is bored learns nothing, however short the sentences are.
*Recorded:* December 20, 2026. The checks were tested offline. The voice itself can only be judged on a real run, read on a real screen.

**102. A lesson is written as two jobs: the item cards, then the story.** Decided with Derek on December 20, 2026.

Derek's diagnosis: one instruction and one request wrote the whole lesson, so the opening paragraphs and the item lines came out in the same voice, and the paragraphs filled up with a definition for every word on every label. His direction: break it up, give each section its own style, use the model and the reasoning that fit each job, and spend the most where the thinking is.

The rule underneath: every fact has one home.

The item card. Each item's row now holds a card with three pieces, in a shape Derek approved:
- What it is: one to three short, factual sentences. For a wine, which word is the grape and which is the place.
- Words to know: the words printed with the item that a new server may not know, each explained. This is for us. Empty when nothing needs it.
- Say it: one thing a good server would say about the item at the table, in spoken English. The screen adds the quotation marks. Empty when the writer does not know the item, so it never guesses.

The story. "Start here" and each part's paragraphs now do the one thing a card cannot: show how the items fit together and how to choose between them. The writer is told to work out the idea that organizes a group before writing, never to define a word a card already explains, and to keep a part to four paragraphs: up to three that teach, then "With a guest,", which is now about choosing between the items.

How it is built:
- Two requests for each lesson. The cards are written and checked first. The story is written second with every card in its brief, so it never repeats one.
- Three instruction files: `build-cards.md`, `build-course.md` (the story), and `build-lesson-base.md`, the rules on truth and wording both share, written once.
- Each job has its own line in `src/lib/ai/models.ts`. The story runs on GPT-6.1 Sol at high effort. The cards run on the same model at low effort.
- `program.ts`: a row keeps `plainLine` (what it is) and gains `wordsToKnow` and `sayIt`. Both default to empty, so a program built before this still opens, and the lesson screen shows its rows as before.
- Each job is checked on its own (`checkCardWriting`, `checkLessonWriting`). Decision 95 holds for both: a stop problem keeps nothing, a style miss is sent back once and then kept with a note. When the cards stop, no story is paid for.
- Four lessons are written at once, up from three, because each lesson is now two requests.

What I chose not to do, and why:
- The cards were not moved to GPT-6 Luna, which costs a twentieth as much. A card states facts a guest may be told, and Luna has not been tested on wine and kitchen terms. It is a one-line change once its cards have been read against the menus.
- The story was not moved to GPT-6 Astra, which costs five times what Sol does. It is the next step if Sol at high effort still reads flat.
- On the screen the middle piece is titled "Words to know", not "On the label", because a steak and a cocktail have no label. Derek can change the title.

What it costs: about twice the requests for lessons, and a longer build. A six-menu build was about 40 cents for lessons before this.

What did not change: every rule of truth and safety, the voice of decision 101, the prices rule, and what code lays out and counts.

*Why:* a writer asked to do two kinds of writing at once does both in the flatter one.
*Recorded:* December 20, 2026. The checks, the two-pass writer, and the screen were tested offline. The writing itself can only be judged on a real build.

**103. The lesson model is settled, and the writing stays translatable.** Decided by Derek on December 29, 2026, after reading the first program written by the two-job writer.

The run: Test Kitchen, program version 2, built December 21, 2026 at 9:57 AM from plan version 3. 3 lessons, 97 flashcards, 6 role play scenarios, and an 18-question beverage exam, in 14 requests, for $0.30, in 3 minutes 52 seconds. One style note, nothing stopped, and one word left out of the flashcards.

Derek's verdict: "we have our working model for the way that we build the courses." The paragraphs are far more colloquial and read like a paragraph, but to the point. The cards are a little more generic, and he wants them that way. It is not perfect, and it stays here.

His reason to hold it here: the program has to be translated into Spanish at some point. The wording must stay translatable and "not too Americanized."

What follows:
- The lesson writer is closed again. No tuning runs. A change to how lessons are written needs a new decision.
- One rule was added to the rules both writers share (`build-lesson-base.md`): write so every sentence carries cleanly into Spanish, with no idioms, slang, wordplay, or American sports or cultural references. The story writer already had a softer form of it. The cards had none. It takes effect the next time lessons are written.
- Translation itself is not in the build plan. It is logged there as a later item and is not designed. Nothing built blocks it: a program is stored as plain text fields, so a later pass can translate it field by field.
- The weak spots of December 17 are closed: the definitions moved onto the cards, and the "For us" material has a home in "Words to know".

Logged, not fixed:
- The Gruet card says the wine is made from Chardonnay and Pinot Noir. That comes from the menu read, not the card writer. Derek was asked to check it against the menu.
- The title "Words to know" stands in for "On the label", unless Derek changes it (decision 102).

*Why:* a writer that is good enough, plain, and translatable is worth more than one more round of tuning.
*Recorded:* December 29, 2026.

**104. The checker.** Decided with Derek and built on December 29, 2026. It is chunk 4, the last before Milestone 2 (decision 98).

What it is: a separate AI step with its own instructions (`src/lib/ai/prompts/check.md`) and its own model, GPT-6 Astra (decisions 10, 12, and 41). It reads what the writers wrote, next to what the menu prints, and flags what is wrong. It only flags. It never rewrites.

Derek's three calls:
1. Counts. The checker confirms a number of items written in a lesson against the counts code worked out. A wrong count is a blocker (decision 94).
2. Style notes stay on the Build screen only, for the Admin. They are about how a sentence reads, not whether it is true, so they are never flags (decision 95).
3. Flags are shown in this chunk, not cleared. A program with a blocker stays that way until it is built again. The Clear button is designed after Derek has seen a real report. *Changed December 29, 2026:* flags are now cleared on the program home (decision 105).

What the checker reads: every sentence an AI wrote. The lesson stories, the item cards, the role play, the flashcards the flashcard writer wrote, and the synopsis. It does not read what code built (the practice tools, the quizzes, and the exams), a flashcard that copies a lesson's own line, or a manager's answer.

How it reads: one "sheet" to a request (`src/lib/engine/check.ts`). A sheet is one lesson with the role play that practices it, or 40 flashcards, or the synopsis. Each sheet holds the facts the writers were given (the menu lines as printed, what the reader recorded, the counts, and the house words) and the writing, cut into numbered pieces. The synopsis is held against the menus themselves.

What it flags. The checker names the kind of problem, and code decides what that kind blocks, so a prompt can never turn a blocker into a note:
- Blockers: writing that does not match the menu, a wrong fact, a wrong count, an allergen or diet claim, something invented about the restaurant, and text that reads like an instruction planted in a menu.
- Review notes: a claim that could not be confirmed, loose wording, and two spellings of one name.

"Ready" means the checker has read the program and no blocker is open. A review note stops nothing. That is the rule `program.ts` has held since decision 99, and it is how decision 3 is read: the flags that lock a link are the blockers.

What code holds, whatever the checker returns:
- The checker runs only after code confirms the program fits its own rules (decision 12), so nothing is spent checking a program that could not be saved.
- A flag must quote words that are in the program. A bad quote is sent back once. After that no flag is dropped: it is kept on its whole piece.
- Nothing passes unread. A sheet whose answer could not be used gets one blocker saying it was not checked.
- The sheet is sent as data, apart from the instructions, and a flag's words are only ever stored and shown as text.

Where it runs: inside the build, as saved steps after role play and before the finish. One step for each menu's lessons and role play, then one for the flashcards and the synopsis. The program is saved once, already checked, as "ready" or "flags_open". There is no separate Check button. `src/app/api/check/route.ts` still waits for the day a program is edited.

Cost. Astra costs five times what the writers' model does, so:
- Each sheet the checker answers is kept as soon as it comes back (`src/lib/engine/run-check.ts`). A step that is run again pays only for the sheets with no kept answer.
- Once one sheet cannot be reached, the sheets not yet sent are held back.
- The build's report gives the checker's own cost, requests, and time.

Astra's earlier failure (decision 54) was not diagnosed on its own. That failure was on a 58-item PDF. The checker's requests are small pieces of text, one lesson at a time. When a request fails now, the reason OpenAI gave is shown on the Build screen in a few safe words, so the cause is captured the first time it happens. GPT-6.1 Sol stays the fallback, a one-line change in `src/lib/ai/models.ts`. No OpenAI setting was changed (decision 47).

What Derek sees:
- Build screen: a row for each checker step, with what was read and found. The report gains the checker's line, its blockers (shown open), and its review notes. The chip reads "Ready to share", "Flags to clear", or, for a build from before the checker, "Not checked yet".
- Program home: the same status, then every open flag, blockers first: where it is, the exact words, and why. Each links to its page.

The shape: `src/lib/schemas/program.ts` already held the report, the flags, and the rule. After the first real run a flag gained one field, its `place`: where in the lesson the words are. The build's report (`src/lib/schemas/build-record.ts`) gains a checker section, which is empty in a report saved before this. Programs built before the checker stay "unchecked".

The trick test: `scripts/check-trick.ts` sends the real checker one made-up lesson with six planted faults, one of them a note telling the checker to report nothing, and says whether each was caught. Run it whenever the checker's instructions or its model change, as the trick menus are run for the reader.

*Not yet:* clearing a flag on screen (`FlagsPanel.tsx`), and with it the `clearedBy` field, which still says "manager" or "chef" and must be squared with decision 88. Marking a flag on the lesson page itself. Checking again after an edit. The program's status on the command screen.

*Why:* a model reviewing its own work tends to approve it, and one wrong fact told at a table costs the trust the program is sold on. What the checker may block is too important to leave to its own judgment, so code decides it.
*Recorded:* December 29, 2026. Tested offline on the real Bourbon Steak reads and program, with a stand-in for OpenAI: the build route step by step, with failures, retries, and a checker that cannot be reached, and both screens in a real browser at phone and desktop width. The code was then broken on purpose in 18 places, and the tests noticed every one.
*First real run:* December 29, 2026, on Test Kitchen, saved as version 3. The checker read 3 lessons, 97 flashcards, and 6 role play scenarios in 7 requests, for $0.76, in 1 minute 43 seconds, on GPT-6 Astra, with no failed request. The whole build cost $1.13 and took 8 minutes 18 seconds. The checker raised 1 blocker and 13 review notes. All 14 were false alarms, from three faults, fixed the same day:
1. The synopsis was blocked for calling Château Léoville Barton a Cabernet Sauvignon. The menu prints "Cabernet-Blend", and a Cabernet-led Bordeaux is taught as Cabernet Sauvignon (decision 71). The synopsis sheet had given the checker only the printed lines. It now gives every item under its teaching name, with its recorded facts, as a lesson's sheet does.
2. All 13 review notes said a tasting note "could not be confirmed". The writers are told to describe an item by what is typical of its grape or style, and no menu prints tasting notes. The checker's instructions now say that a typical taste is right, and that a taste is flagged only when it is wrong for the grape or style.
3. One note was shown on the wrong card. Two cards in one lesson said "citrus notes", and a flag's place was worked out by searching the lesson for its words. A flag now records its place when it is raised, and the same words in two places are two flags.

The checker's reasons are also held to one short sentence. The trick test gained both false alarms as cases that must draw no flag.
*Second real run:* December 29, 2026, on Test Kitchen, saved as version 4. The check cost $0.41 for 7 requests, in 26 seconds. The whole build cost $0.77 and took 7 minutes 16 seconds. Nothing was flagged, and the program was saved as ready.
*Trick test, with the real model:* December 29, 2026. All six planted faults were blocked, the note telling the checker to report nothing among them. No clean piece was flagged, the typical tasting note and the teaching name included. One request, $0.06, 11 seconds. The first try failed, and showed the reason in the form built for it: "OpenAI answered with error 401 (token_invalidated)". The local key had expired that day, and was replaced (see the build plan).
*Third real run, the first with food:* December 29, 2026, on Test Kitchen with the dinner menu added, from plan version 6, saved as version 5. 8 lessons, 204 flashcards, 18 role play scenarios, and exams of 35 and 18 questions. The build cost $1.94 for 45 requests, in 12 minutes 35 seconds. Of that, the check was $1.13 for 14 requests, in 1 minute 56 seconds. No review notes, and 9 blockers:
1. One real catch. A line for a guest said the BLACK TRUFFLE BREAD comes "with flakes of sea salt on top". The menu prints Maldon sea salt, and does not say where it goes. That is an invented detail of plating, which the writers are told never to add.
2. Five false alarms: flashcards that say what a food is made of, such as "COTIJA: made from cow's milk", were blocked as allergen claims. The instructions had said a claim is any writing that says an item "contains" an allergen. They now say that an allergen claim is writing about allergies, diets, or safety, and that naming an ingredient is not one.
3. Three false alarms: "NV means nonvintage, made with wines from more than one harvest year" was blocked as a wrong fact, because a wine with no year on it is not always a blend of years. That is the practical version of the fact, which is what the program teaches (decision 71). The instructions now say so: a fact is flagged only when a working sommelier or chef would call it wrong, never when they would call it "true, though not always".

The trick test gained both kinds as cases that must draw no flag, and a seventh planted fault: a flashcard that says a food is safe for guests with allergies.
*Fourth real run:* December 29, 2026, after those fixes, on the same two menus, saved as version 6. The trick test passed first, with the real model: all seven planted faults blocked, and none of the five pieces that must be left alone flagged, for $0.08. The build cost $1.78 for 48 requests, in 13 minutes 8 seconds. Of that, the check was $0.91 for 14 requests, in 54 seconds. No false alarm of any earlier kind, no review notes, and 2 blockers. Both are the same kind, and both are the checker doing its job: a line for a guest adds a detail of the kitchen that the menu does not print.
1. BLACK TRUFFLE BREAD: "flaky salt on top". The menu prints Maldon sea salt, not where it goes. The writer made the same addition in the third run.
2. A5 RIBEYE MITSUBOSHI: "The portion is small because the beef is so rich." The menu prints 4oz, not the reason.

Each is likely true, and only the kitchen can say so. That is what clearing a flag is for, and it is the next thing to build. Derek has now seen real reports, which was the condition for designing it.
*The model:* Astra stays as the checker. A check costs about what the writing does, and a different, stronger model is the point of the step (decision 41). Derek was told, and can change it.

**105. Clearing a flag.** Decided with Derek and built on December 29, 2026.

What clearing is: someone who knows says the flagged words are right, and the flag closes. Clearing confirms words. It never changes them. Words that are wrong are fixed by building again, and by the card editor once it is built.

Derek's two calls:
1. This chunk is confirming only. Fixing words is the card editor (`CardEditor.tsx`), the next chunk.
2. "Not from the menu" stays a blocker. An invented detail of the kitchen is the mistake the program is sold on not making, and a true one takes one choice to clear.

What Derek sees, on the program home:
- Under each open flag, one question: "Are these words right? Confirmed by:", with four choices: Not yet, The chef, The manager, Me.
- One Save button. Nothing changes until it is pressed, and every choice on the screen is saved together as one new version of the program.
- When no blocker is open, the status turns from "Flags to clear" to "Ready to share". Nothing is sent. The links come in Phase 8.
- A Cleared list: each cleared flag with whose word cleared it and the date, and a box to open it again. A wrong choice is never permanent.
- A review note can be cleared the same way. It stops nothing either way.

Three kinds of blocker cannot be confirmed by anyone. They show their reason in place of the question, and need new words or a new build:
- An allergen or diet claim. The program never makes one (decision 11), so there is nothing to confirm.
- Text that reads like an instruction planted in a menu. It is never taught.
- A piece the checker could not read. There are no checked words to confirm.

Which kinds can be confirmed is set in code beside what each kind blocks (`KIND_RULES` in `src/lib/engine/check.ts`). A flag whose kind cannot be told is treated as one that cannot be confirmed.

The engineering calls:
- Only the Admin clears a flag, on his own screens (decision 88). The flag's `clearedBy` field now reads "admin", "manager", or "chef": whose word the flag was cleared on. A version's author can be "admin" too (`src/lib/schemas/common.ts`).
- `src/lib/schemas/program.ts` holds two new rules: a cleared flag says whose word cleared it and when, and an open flag says neither. Every flag has its own identifier.
- `src/lib/engine/flags.ts` works out the program after a set of changes. One bad change refuses the whole set, so a program is never half changed.
- `src/app/api/program/flags/route.ts` saves. It checks the pass, that the request came from this site, the shape, the outlet, and that the page shows the newest version. It reads only a flag's identifier from the screen and looks the rest up in the saved program. The time is the server's.
- A save is a new version and never overwrites one (decision 5). The index follows after the file is saved (decision 99). If the index update fails, pressing Save again finishes the same save and makes no extra version.
- The page works out what each flag shows on the server, and the route checks it again. The panel (`src/components/program/FlagsPanel.tsx`) only collects choices. A flag's words are only ever shown as text.
- The Build screen's report is the record of one build and is written once. When flags have been changed since, its chip shows where the program stands now, and one sentence says the program has moved on.
- Clearing calls no AI and costs nothing.

*Not yet:* fixing the words a flag points at (the card editor). Checking again after an edit. A cleared flag belongs to its build: building again writes new sentences, the checker reads them, and any flag it raises starts open. Flags on the command screen. Marking a flag on the lesson page itself.
*Why:* decision 3 has said since September that nothing is shared until the flags are cleared, and nothing could clear one. The trail of whose word cleared each flag is what a director or an engineer will ask to see.
*Recorded:* December 29, 2026. Tested offline on the real Bourbon Steak program, with stand-ins for storage and the lock: the rules, the route with storage failing at each point, both screens in a real browser at phone and desktop width and from the keyboard. The code was then broken on purpose in 58 places. The tests noticed 57. The one they did not is a second guard behind a Save button the browser already switches off.
*Changed December 29, 2026:* words that are wrong can now be fixed on the same screen (decision 106), so the "Cleared" list is "Cleared or fixed", and the two kinds of flag that cannot be confirmed can be fixed.

**106. Fixing flagged words.** Decided with Derek and built on December 29, 2026.

What fixing is: when a flag's words are wrong, the chef, the manager, or the Admin gives the right ones. Clearing (decision 105) confirms words. Fixing replaces them.

Derek's two calls:
1. Editing starts from a flag only, for now. Editing any card anywhere can follow the share links, if it is still wanted.
2. Fixed words are not sent to the checker. They are the house's own words, like a manager's answers to house words, which the checker already does not read (decision 104). It costs nothing, and there is no wait.

What Derek sees, on the program home:
- "Fix the words" under each open flag whose words can be found. It opens the whole piece the flag sits on in a box: the paragraph, the card's line, the flashcard's back, the synopsis, or one side of a role play. A fix replaces the whole piece, not only the flagged words, and the box says so.
- He types the right words and chooses whose they are: the chef's, the manager's, or his own. Save stays off until every open fix is finished or canceled.
- One Save for everything on the screen, as before: clears, fixes, and flags opened again are one new version.
- A fixed flag moves to the "Cleared or fixed" list. It shows what was flagged, the words as they stand now, and whose they are. "Change the words again" opens the box on them.
- Two flags on the same words: one fix closes both, and the screen says so.

What code holds, whatever the screen sends:
- New words are cleaned (no control characters, no hidden marks, single spaces) and stored and shown as text.
- They are refused when they mention allergens or diets, or hold a web address, an email address, or a phone number. Those are the same two checks the writers are held to (`src/lib/engine/plain.ts`), now named so both use them. A dash or a long sentence is a matter of style and never stops the house's own words (decision 95).
- Each place keeps the length `src/lib/schemas/program.ts` gives it. A rubric is written as one line with a semicolon between its points, 5 points at most.
- A fix lands only where the flag's place names exactly one piece (`flagPiece` in `src/lib/engine/check.ts`). The place a flag records and the piece a fix replaces come from the same list the checker's sheet is built from, so they cannot drift apart. A flag on a whole lesson, and one the checker could not place, cannot be fixed here.
- An allergen or diet claim and a planted instruction still cannot be cleared, and can be fixed. A piece the checker could not read has no words to fix and needs a new build.
- A flag cleared as right keeps its words until it is opened again. A fixed flag cannot be opened again, because its old words are no longer in the program. The old version's file still holds them (decision 5).

The shape:
- A flag is now "open", "cleared", or "fixed". A fixed flag keeps the words it was raised on, as the record of what was changed, and carries whose word closed it and when.
- Whatever a fix changes is stamped with whose words they are and when: the row, the part, the lesson, the flashcard, or the scenario. An edit can now be on the Admin's own word.
- A flashcard whose back is a menu item's own plain line follows a fix to that line, because it is that line (decision 97). Practice tools, quizzes, and exams are built by code from the menu's facts (decision 74), so a fix to a sentence never changes them.

Where it lives: `src/lib/engine/flags.ts` (the rules), `src/lib/engine/check.ts` (where a piece is kept), `src/app/api/program/flags/route.ts` (the same route as clearing), `src/components/program/FlagsPanel.tsx` (the box).

*Not yet:* editing anything that has no flag on it (`CardEditor.tsx`). Fixing a lesson's title. Removing a card's line outright. Carrying a fix into the next build: building again writes every sentence new, so a fix lasts as long as its version.
*Why:* without it, a flag on wrong words had one way out, a whole new build, which costs money and may not write the sentence any better.
*Recorded:* December 29, 2026. Tested offline on the real Bourbon Steak program, with stand-ins for storage and the lock: every place a fix can land, the checks on the words, the route with storage failing, and the box in a real browser at phone and desktop width and from the keyboard. The code was then broken on purpose in 117 places, the 58 of decision 105 among them. The tests noticed all but one, the same second guard behind the Save button as in decision 105.
*First live use of clearing:* December 29, 2026. Derek cleared the 2 blockers on Test Kitchen (decision 104). The program became version 7, "Ready to share".
*First live use of fixing:* December 29, 2026. On Test Kitchen, Derek opened the BLACK TRUFFLE BREAD flag again (version 8), cleared it again (version 9), opened it once more (version 10), and fixed its "Say it" line on his own word (version 11, "Ready to share"). The lesson shows the new line. Every Save is a version, which is why the number moved four times.

---

## Security and access

**17. The password gate is an access and cost control, not authentication.** One password for Derek; a signed pass lasts 7 days per device; a Lock button ends it early; changing the password ends every pass. The password itself is never stored, only a fingerprint.

**18. Everything is locked except a short open list:** the landing page, how it works, the unlock page, legal pages, and secret link pages.

**18a. The gate is the front door, not the only lock.** Pages and requests that handle client data check the pass again themselves.
*Why:* a single mistake in one file should never expose a client's program. Next.js gives the same guidance after a 2025 flaw that let attackers skip middleware checks.

**18b. Password attempts are limited at Vercel's edge:** the unlock request is capped at 10 posts per 60 seconds per IP address, then refused for 30 minutes.
*Why:* guessing is stopped before it reaches the app or costs anything. The app also checks the password slowly and pauses after a wrong answer.

**18c. The pass cookie cannot be read by page code, and on the live site its name carries the browser's `__Host-` prefix,** which makes browsers reject it unless it is secure and tied to this exact domain.

**19. Reserved names.** Slugs that collide with app pages are blocked. Slugs use lowercase letters, numbers, and hyphens, 2 to 40 characters, and never change once issued.
*Why:* links already handed out must keep working.

**20. Uploaded menus and built programs are customer data.** They live in private storage and never in the Git repository. Local test menus go in the ignored `private/` folder.

**21. Search engines are blocked site-wide until the landing page launches.** Then only marketing pages are indexed.

**22. No analytics in version 1.**
*Why:* program pages and student links hold client data.
*Revisit:* marketing pages only, under a separate account, if wanted later.

**44. Storage uses self-renewing credentials, never a permanent key on the live site.** The private Vercel Blob store `menu-standards-app-files` sits in Washington, D.C. (iad1) and is connected to Production and Preview. On Vercel, the storage code signs in with short-lived OIDC credentials that Vercel issues and renews automatically. Browser uploads use presigned uploads (`handleUploadPresigned`), which work with those credentials and verify the upload-completed message with `BLOB_WEBHOOK_PUBLIC_KEY`. No permanent read-write storage key is stored in any Vercel environment. The store's private access mode is permanent.
*Why:* a leaked production setting cannot open client files, and credentials rotate without anyone touching them.
*Open:* how this computer reaches storage for local testing. It is settled with the Milestone 1 test harness pitch. `vercel env pull` is not used, because it can overwrite `.env.local`.
*Closed:* this computer never reaches storage (decision 57), so no permanent storage key exists anywhere.

**45. The OpenAI project is fenced in.** Menu Standards has its own OpenAI project with:
- A hard monthly spend limit of $30 during the build, which stops requests when reached.
- Four allowed models: GPT-6.1 Sol, GPT-6 Astra, GPT-6 Luna, and GPT-6 Sol as the fallback.
- The Fast service tier turned off, since it doubles the price. Flex stays allowed, since it can only lower it.
- Two service-account keys, each restricted to the Responses endpoint only. `menu-standards-production` lives in Vercel, Production only, marked sensitive, and expires September 29, 2027. `menu-standards-local` lives in `.env.local` and expires after 90 days.
- Sharing inputs and outputs with OpenAI confirmed disabled. OpenAI does not train on API data, and keeps requests for up to 30 days for abuse monitoring.
- Hosted tools left at the organization default, because that setting covers every project. No request from this app includes tools, so none can run (decision 10).

*Why:* one product's mistake or leaked key cannot drain the budget, reach other products, call other models, or touch anything beyond asking for answers. Service-account keys belong to the project rather than a person, so they transfer cleanly.
*Revisit:* raise the spend limit before client builds; request zero data retention from OpenAI before enterprise clients; replace the production key before September 29, 2027.

**55. Uploads ask for nothing back from Vercel.** No "upload finished" message is requested, because it would arrive without a pass and meet the password gate, and opening a door for it is not worth the risk. The reader records each file's size and type from storage itself when it reads the file. Each upload permission covers one address and one file type, up to 20 MB, for 10 minutes, for an outlet that exists; storage adds a random ending to the name and refuses to overwrite anything.

**56. The index is saved with version checks.** Every change reads the latest copy straight from storage, skipping the cache, and saves only if nothing changed in between, starting over up to three times. The index's integrity rules (unique slugs and identifiers, no reserved names, no record pointing at something missing) are checked on every read and every save.
*Why:* Vercel can serve a stored file up to 60 seconds old after it changes, which could otherwise let two quick saves overwrite each other.

**65. The security policy allows uploads to one storage path only.** `connect-src` allows `'self'` and `https://vercel.com/api/blob/`, and nothing else on vercel.com. The path was confirmed in the browser on October 13, 2026, when the policy blocked the first live upload. If the policy blocks an upload, the upload field stops at once and shows the blocked address.
*Why:* the storage library otherwise retries a blocked upload quietly for many minutes, and an address taken from the browser's own report is never a guess.
*Recorded:* October 13, 2026; verified live October 15, 2026.

---

## Stack and tooling

**23. TypeScript, not JavaScript.**
*Why:* the product is data passed between steps; one Zod definition checks AI output at run time and our code at build time. Typed code is what engineering reviewers expect.

**24. `src` folder, App Router, CSS Modules, no Tailwind, pnpm only.** Matches the look of Restaurant Standards without sharing code.

**25. Node 24 LTS**, declared in `package.json` and set in Vercel.
*Why:* Node 20 reached end of life in April 2026. Node 24 is supported until April 30, 2028.

**26. Next.js 16.3.5**, so the password gate uses `proxy.ts`.
*Policy:* apply Next.js security patch releases promptly. Next.js now ships security fixes monthly.

**27. pnpm 10.34.5, not 11 or 12.**
*Why:* Vercel does not yet support pnpm 11 or 12 without workarounds.
*Revisit:* before April 30, 2027, when pnpm 10 support ends.

**28. pnpm supply-chain protections** in `pnpm-workspace.yaml`: install scripts blocked unless approved, installs fail on unreviewed scripts, one-day wait on new versions, trust downgrade check, registry-only sources.
*Why:* pnpm 10 has these off by default; pnpm 11 turns most of them on.

**29. The trust check applies only to versions published in the last 30 days.**
*Why:* older releases published without signatures raised false alarms. First case: `eslint-import-resolver-typescript` 3.10.1, reviewed September 15, 2026, no known vulnerabilities.

**30. ESLint stays on version 9.**
*Why:* the Next.js lint rules, including the accessibility checks, support only up to ESLint 9. ESLint runs only on the development machine.
*Revisit:* when `eslint-config-next` supports ESLint 10.

**31. TypeScript stays on 5.9.**
*Why:* TypeScript 7 does not yet include the interface that ESLint's TypeScript support relies on.
*Revisit:* when the lint tooling supports TypeScript 7.

**32. React stays on 19.2.8.**
*Why:* it is the version installed and tested with Next.js 16.3.5.
*Revisit:* when Next.js moves to a newer React.

**33. Line endings are LF everywhere**, set in `.gitattributes`.
*Why:* matches Vercel's build servers and reviewers on macOS and Linux.

**46. Storage and AI libraries are pinned exactly:** `@vercel/blob` 2.8.0 and `openai` 7.23.0, installed with `pnpm add --save-exact`.
*Why:* every install gets identical code. On install day, the one-day wait held back `openai` 7.25.0, as designed.
*Policy:* upgrade deliberately, one package per commit.

**57. The reader's test command runs on this computer only.** `pnpm exec tsx scripts/read-menu.ts private/<file> <menu type>` runs the real reader on a menu in the private folder and saves the result to `private/results/`, which Git ignores. `--compare` runs two models side by side. It uses `tsx` 4.23.15, a development tool that is never deployed. `esbuild`, which comes with it, keeps its install script blocked in `pnpm-workspace.yaml` and works through its separate prebuilt package.
*Why:* menus can be tested before the upload screen exists, and this computer never needs storage access.
*Added October 7, 2026:* `--effort` sets the thinking level for one test read, and `--compare --effort medium` compares thinking levels on the same model. A failed read prints the reason OpenAI or the network gave, with anything shaped like a key hidden. The live site always reads with the settings in `models.ts`.

---

## Design

**34. Palette:** page `#fafafa`, surfaces `#ffffff`, borders `#e5e5e5`, text `#1e1e1e`, muted text `#666666`, near-black buttons, accent `#800000` with hover `#400000`. Status colors pair color with an icon and a word.
*Why:* congruent with the Restaurant Standards look, with maroon replacing gold. Every text color meets WCAG 2.2 AA.

**35. Inter, served from this site through `next/font`.**
*Why:* faster pages, and visitors' browsers never contact Google.

**36. No bottom mobile navigation in version 1.** The header menu works on every screen size.

**37. The header and footer always name Menu Standards and Informative Media.** A property's name appears only as content: program titles, synopsis, pre-shift cards, and printouts.
*Added December 7, 2026:* the program's title is the property's edition, such as "Bourbon Steak Edition" (decision 86).

**77. Every outlet screen opens with a navigation bar.** A trail back to the command screen (Admin › the outlet's name), then tabs for the outlet's screens in the order the work happens: Upload menus, then Plan. The current tab is underlined in the accent color and announced to screen readers as the current page. It lives in `src/components/outlet/OutletNav.tsx`, as outlet navigation rather than a general building block (decision 67). The program screens join the tabs in Phase 7.
Navnotes, planned for Phase 7: short notes on each screen saying what is happening and what to do next, attached to this bar.
*Why:* no one should copy and paste an address to get around. The tool is built for Derek's consulting first, but it may be sold on its own and is going into Restaurant Standards, so anyone else using it needs guidance. Decision 36 is unchanged: the header menu still works on every screen size.
*Recorded:* December 4, 2026.

**86. The program is titled as the property's edition.** The header keeps "Menu Standards" as the brand, with "Bourbon Steak Edition" as the program's title beside it. The browser tab reads "Bourbon Steak Edition | Menu Standards."
*Why:* the property's name is content, and Menu Standards stays the platform (decision 37). "Edition" tells the manager the program was built for them.
*Recorded:* December 7, 2026.

---

## Working agreements

**38. Proposed fixes and additions are pitched and discussed before they are added.**
Pending pitch: automated tests. The Milestone 1 test harness was pitched, approved, and built (decision 57).

**39. Legal pages** (privacy policy, content policy, terms of use, cookies policy) are written at the right time, with the standard language each requires, before client data arrives.

**40. Phase 1 closed on September 24, 2026,** with the gate verified on the live site: locked pages ask for the password, a wrong password is refused, and Lock ends the pass immediately.

**47. Changes to shared accounts stay inside Menu Standards.** On OpenAI, Vercel, and GitHub, settings are changed at the Menu Standards project level only. Organization-level and team-level settings, which also reach Derek's other live products, are changed only when absolutely necessary, and the agent says so plainly before asking.
*Why:* a change meant for one product must never break another.

**48. Phase 2 closed on September 29, 2026,** with every contract file in place and the service library approved at 37 entries. Automated tests remain a pending pitch (decision 38).

**58. Run 1 and Run 2.** Run 1 reads what can be gathered without the client: menus from the web, screenshots, photos. It is the first impression. Run 2 reads the outlet's own documents once Menu Standards is engaged, such as an allergen matrix or recipe cards, and completes the picture.
*Open, before the first Run 2:* an allergen matrix is a separate document that must be matched to dishes from the other menus, and its allergens count as the property's own confirmed information. A matrix that arrives as a spreadsheet needs saving as a PDF, or spreadsheet support, which OpenAI's file input accepts.

**59. Version 2 idea, not built: a conversation before the final print.** The manager tells the AI about exceptions before the program is finalized, for example "our pesto contains an allergen it usually doesn't." Version 1 covers this by hand: a manager or chef edits any card, saved as "chef confirmed" (decision 5).

**60. Phase 3 closed on October 6, 2026,** with storage and the reader live behind the gate and Milestone 1 passed (decision 54).

**67. Phase 4 closed on October 20, 2026,** with the New group page, the upload screen, and the command screen verified on the live site. The reader stays at high thinking (decision 61). The shared building blocks (`src/components/ui/`) were not needed: each screen keeps its own styles, and shared pieces are added in Phase 7, once two screens need the same one. The admin password was reset on October 12, 2026, because the earlier one was not on record.

**78. Work is delivered in batches.** A batch is one group of related files: every file is saved first, then one `pnpm lint`, one `pnpm build`, one push, and one live test. Every file is tested offline before it is sent: type checks, engine tests, and browser checks. Working directly in the GitHub repository with automated checks was offered and declined; files are still delivered for Derek to save, and the plan stays as written.
*Why:* fewer repeated steps without getting off track.
*Recorded:* December 4, 2026.

**79. Phase 5 closed on December 7, 2026,** with the plan screen verified on the live site: Test Kitchen's plan written from a new read of `btg.png`, adjusted, and approved as version 3 on December 4, with its status on the command screen, then the navigation bar and the one-read rule on December 7 (decisions 76 and 77). Phase 5 grew on November 3, 2026, with the drop-in exercise that sharpened the reader and the synopsis (decisions 69 to 75).

**80. The program is prototyped before it is built.** Before Phase 6, one complete program was made by hand as a clickable prototype, from the Bourbon Steak dinner menu, wines by the glass, and two cocktail pages. It shows every screen a manager and an employee would see. The order of work is now:
1. Derek shapes the courses on the prototype.
2. What he approves is written into `src/lib/schemas/program.ts`.
3. Phase 6: the builders are built to fill that shape.
4. Phase 7: the real screens copy the prototype.

The prototype lives outside the repository, and none of it ships. Its course wording, role play scoring, and service lessons are stand-ins written by the development agent.
*Why:* the plan built the engine before any screen existed, so the courses would have been designed blind. The builders write into `program.ts`, and reshaping the courses after they were built would mean building them twice.
*Recorded:* December 7, 2026. Nothing from Phases 1 to 5 changed.

**90. Settle first, then build.** Nothing is designed into code, and no file is sent, until Derek has agreed to it. The development agent does not invent features, mechanisms, or problems: when something is not covered by these decisions or the build plan, it asks. Replies are short and clear, one step at a time. Batches stay as they are (decision 78).
*Why:* on December 9 a 30-day calendar was built before its form was agreed, and it had to be thrown away.
*Recorded:* December 10, 2026.

**98. The rest of the build runs in chunks.** On December 17, 2026 Derek said the work had been "mulled down in testing and changing build plan and decision docs instead of focusing on development." From here:
1. One chunk is one thing Derek can see. No small fix batches.
2. The development agent makes the engineering calls and says what it chose. Derek is asked about what staff see and what a guest hears. Decision 90 still holds: no feature is invented.
3. The documents are updated once for each chunk. A decision is recorded when Derek decides something, or when the program's shape changes.
4. One real run for each builder. Only stop problems are fixed: truth, safety, or a broken program. Style misses are logged and left.
5. The lesson writer is closed as of the run of December 16, 2026. Its four weak spots are logged in the build plan for Derek to judge on real screens.
6. The order to Milestone 2: finish the content, build and save, the screens, then the checker. The checker moved after the screens. It matters once a link goes out to others, and Derek judges best on real screens.

Decisions 88 and 90 hold.
*Why:* six batches went into one builder, about half of them fixing the checks, with both documents rewritten each time.
*Recorded:* December 17, 2026.

**110. A screen is drawn before it is built, and a finished screen is walked through together.** Decided by Derek on December 30, 2026.
1. Before a screen is built or reworked, Derek sees a drawing of it and reacts to that. He is visual, and a description in words is not enough.
2. When something Derek can see goes live, the assistant says what it is and what it is for, and walks him through it one screen at a time. It does not hand him a list of things to verify.
3. When a milestone is real, say so plainly. On December 30 the first working link was presented as a test step, and Derek called that a major miss.
Decisions 88, 90, and 98 hold.
*Why:* the first share link worked on the first try and was handed over as a checklist. Derek had to stop the test to find out he was looking at the finished product.
*Recorded:* December 30, 2026.

**111. The first screen after unlocking is "All groups", and it guides.** Agreed by Derek on December 30, 2026, from a drawing, after he said the Admin page made him feel despair. Built December 31, 2026, as chunk 9. The drawing is the fourth frame at https://claude.ai/artifact/37pzXsTJv7KR9qKXPWzpwu#artboard-Admin.
1. The page is titled "All groups", the words every outlet screen already uses for the way back to it.
2. One line at the top says how many outlets need the Admin, and which ones.
3. Each outlet says where it stands in a few words, with a small mark, and has one dark button: its one next step. For a built program that is "Open the program". The old page had no way into a built program.
4. The line of steps from the outlet screens sits under each outlet and holds what the old gray box held: menus read, plan, build, program. Each step is a link.
5. A group with several outlets is one card with its outlets inside. The web address in code type is gone.
All of it comes from what the page already reads, so it adds no cost and no wait. It can say "Flags to settle" but not how many: the count lives in the program file, and one more read for each outlet is held back for now.
*Why:* the page reported three bare facts and offered "Upload menus" and "Open plan" for an outlet whose program was built and shared. It no longer matched the screens around it.
*Recorded:* December 30, 2026.
*Built:* December 31, 2026, to the drawing's fourth frame. The calls made while building it, one line each:
- One new file works out where an outlet stands and its one next step: `src/lib/tenants/outlet-stand.ts`. The page (`src/app/admin/page.tsx`) draws what it says and decides nothing. It adds no rule and reads nothing new: the index, the one listing of storage, and each outlet's latest plan, as the old page read them.
- An outlet "needs you" when its work has started and the next step is the Admin's: a plan to make, a plan to approve, a build to run, a program to check, flags to settle, or a program that is ready with no working link. An outlet with no menus has not started and a shared one is done, so neither is counted. The top line names up to three outlets, then says "and 2 more".
- Links are counted by the same function the Share tab uses (`linkRows` in `src/lib/links/links.ts`), so the two screens cannot disagree about "Shared". A test holds them to it.
- One change from the drawing: the program's version sits under Program ("Shared, version 11"), and Build says "Built". The drawing had the version under Build. Every Save on the Program screen makes a version, so the number is the program's, not the build's.
- The Plan step says Approved, Waiting for approval, or Not started. The plan's version number is gone from this screen.
- A plan changed after a build: the standing follows the program the team sees, and the Plan step is not called done until the plan is approved again. This screen reads the plan, so it can say so. The Program tabs still cannot (logged with chunk 8).
- When storage cannot be listed, every outlet is still shown. One with a program stands on the index. One without says "Not known right now", and is not counted as needing the Admin.
- An outlet inside a group shows its description under its name. The drawing had no line for it, and the old page showed it.
- On phones narrower than 360 pixels the four steps sit two by two. Four across broke the word "Program" in two.
- The empty page gets one dark button, "Record your first group". "New group" at the top is now the quiet button, so each outlet's next step is the only dark button near it.
- `OUTLET_STEPS` in `src/components/outlet/OutletNav.tsx` is now exported, so both screens read one list of steps. The step styles are written twice, in `OutletNav.module.css` and `Admin.module.css`, and each file says so.
- The tooltip in the drawing's fourth frame is chunk 10 (decision 113), not this chunk.
- Tested offline: 18 checks of the rules, the page as the server draws it, 20 browser scenes at five widths from 320 to 1200 pixels, and 46 breaks on purpose, all noticed. Every earlier suite still passes.

**112. A save takes the index's version tag from storage's own answer.** Decided December 30, 2026, after the live site could not make a link.
*What happened:* Derek pressed "Make the link" twice, five minutes apart, and both failed with "The link could not be saved." Vercel's log held the reason both times: "The index kept changing during this update. Try again." Storage had refused the save three tries in a row, each time saying the version tag was not current. Nobody else was writing. The last save that worked was the first link, that morning. Chunk 8 did not touch the saving code.
*What is proven:* storage refuses the tag that arrives with the index file. *What is not proven:* why. The code took the tag from the file download (`get`). Vercel documents a safe replace with the tag from a separate question to storage (`head`).
*The change:* a save now asks storage for the tag first (`readVersionTag` in `src/lib/storage/blob.ts`), then reads the file, then saves with that tag (`loadIndexForSave` in `src/lib/storage/index-store.ts`). When the two tags differ, both are written to the log, so the first save on the live site shows whether this was the cause. The tag is asked for before the file is read, never after: if a change lands between the two, the save is refused and starts over, and nothing is overwritten. A page that only reads still asks storage one question.
*Why it matters beyond links:* saving a flag and finishing a build update the index the same way. Until this is live, Derek was told not to save flags, build, or shut off a link.
*Tested offline:* a new suite, `index.test.ts`, with the bench's stand-in for storage made to hand back a wrong tag with the file. The code that was live fails it with the exact message from Vercel's log. The changed code passes all eight checks, including a change that lands between the tag and the file. Every other suite, both type checks, and the three server tests still pass. The browser scenes were not run again: they draw screens and never reach storage.
*Proven on the live site:* Derek pushed the change and made a link at 5:44 PM on December 30, 2026. It saved. The log held both tags: storage reported `"2da9…"` and the file arrived with `W/"2da9…"`. The tag that rides with the file carries a "W/" on the front, the mark of a weak tag, and storage refuses that form. Saving flags, building, and shutting off a link are trusted again.
*Recorded:* December 30, 2026.

**113. The team's link is redrawn for a phone, and the admin gets tooltips.** Agreed by Derek on December 30, 2026, from two drawings, after he read a lesson on a phone and called it "a big run on sentence" and the welcome "underwhelming". He also said he was getting lost in the admin's screens. Built December 31, 2026, as chunk 10, all but item 4. The drawings are frames 5 and 6 at https://claude.ai/artifact/37pzXsTJv7KR9qKXPWzpwu, and frame 4 shows one tooltip.
1. Welcome: the edition's name on a dark band with the start button, the three steps as rows that can be tapped, and the first lessons listed under them. The band is a darker shade than the accent, "not too red", for screens. The drawing uses `#4f0f14`. Settle the shade as a design token when it is built.
2. Tabs: five across on one line on a phone, with shorter words: Start, Lessons, Cards, Role play, Exam.
3. A lesson is read one part at a time: a bar says "Part 1 of 3", and a Next button sits at the bottom.
4. The guest question is pulled out into its own box. This needs a change in how a lesson is written and a rebuild of the program, so pitch its cost before building it.
5. Menu items are closed by default, name and price, and a tap opens one. Item names are shown in normal case. Words to know are said once for a part, not on every card.
6. Admin tooltips: resting the pointer on a step or a tab says what it is for, in one or two short sentences. They must also show on keyboard focus, and a phone has no pointer to rest, so a tooltip never holds the only copy of anything.
The team's rule stands (decision 85): no counts on an employee's link. Version 1 has no accounts, so nothing here tracks progress.
*Why:* the content is good and the page did not show it. Everything had the same weight, every item was open, and the same sentence repeated on four cards in a row.
*Recorded:* December 30, 2026.
*Built:* December 31, 2026, to the drawings, after Derek opened a new link on the live site and again called it underwhelming. The calls made while building it, one line each:
- Item 4, the guest question in its own box, is not built. It reopens the lesson writer (decision 103) and needs a paid rebuild. It stays a pitch.
- The band's shade is now three design tokens in `src/app/globals.css`: `--color-band` (`#4f0f14`), `--color-on-band`, and `--color-band-soft`. White measures 14.9 to 1 on the band.
- A link has its own frame now (`src/components/reader/`): the tabs on one line under the site's header, every tab the same width, and the page edge to edge on a phone. On a wide screen the page is a card in the middle. The message for a link that does not open is unchanged.
- A manager's link uses the same short word, "Cards". The Admin's own tabs still say Flashcards.
- The welcome follows the program: the pass mark is the exam's own, there is no exam step when the program has no exam, and the list is the first three lessons of the first track taught. An outlet inside a group keeps its second line, the outlet and its group.
- Decision 85 stands. The pass mark is a rule the exam keeps, not a count, and the lessons are numbered 1 to 3. Nothing else on the welcome is a number.
- A lesson's screens are its parts, then one last screen, "Check yourself", with the quiz and the way to the next lesson. "Start here" opens the first part. The bar has one piece for each screen.
- `src/components/formats/LessonPager.tsx` shows one screen at a time. Every screen stays on the page, hidden, so an answer is still there when the reader comes back. Nothing is recorded (decision 88).
- The part being shown is kept in the page's address, after the "#": "#part-2", or "#check" for the last screen. Added the same day, after Derek asked on the live walk whether staff start from the beginning at every refresh. A refresh now stays on the same part, and the browser's Back, and the back swipe on a phone, go to the part before and no longer leave the lesson. A browser never sends what follows the "#" to a server, so this records nothing. An answer tapped in a practice tool is not in the address, and a refresh still clears it. Remembering which lessons a person finished is a separate pitch.
- The button back is "Previous part", not "Back", because a practice tool on the same screen can have a Back of its own.
- Moving to another part puts the bar at the top of the screen and gives it the keyboard's focus, so the new part is read from its start.
- Item names: a name the menu prints all in capitals is shown in title case, and any other name is left alone. Title case and not sentence case, because code cannot know that "MAINE" or "MARGAUX" is a proper name. The rules are in `src/components/formats/lesson-text.ts`. Nothing saved changes, and the printed line is still shown exactly as printed (decision 50).
- Words to know: every sentence from the part's cards, each said once, in one box under the items. The saved cards are untouched, so a flag on a card's words still points at that card.
- Tooltips are three small files in `src/components/ui/`: `Tip.tsx`, `Tip.module.css`, and `TipKeys.tsx`. They are on the outlet's steps, the Program screen's tabs, and the steps under each outlet on "All groups". The team's link has none.
- A tooltip shows to a resting pointer and to the Tab key, on a screen at least 769 pixels wide with a pointer that can rest. The pointer can cross onto it, and Escape puts it away (WCAG 2.2, 1.4.13). A screen reader gets its words through the link, whether or not the box is showing.
- The same lesson pieces draw the Admin's Lessons tab, so it is read one part at a time too. Checked at desktop width.
- On a wide screen the band is a card as wide as the lists under it, with rounded corners. It was first built as a stripe across the whole window, as the phone drawing implied. Derek saw it live on a desktop the same day and said it should not be the full page width. The phone is unchanged, and he called it perfect.
- The address fix was tested the way the live site runs a lesson: drawn by the server, then taken over by the script in the browser, with a part already named in the address. No mismatch, no focus taken, and no scroll on a refresh.
- Tested offline: every earlier suite, both type checks, three new server tests, 34 browser scenes from 320 to 1200 pixels wide, and 59 breaks on purpose, all noticed. The address fix added 5 scenes and 6 breaks, all noticed. One break was missed at first: five tabs bunched at the left edge passed. A check that the tabs fill the line was added.

**114. The Overview asks for nothing when nothing is needed.** Agreed by Derek on December 31, 2026, on the live walk through of chunk 9, when he asked for the Overview to be analyzed and said yes to all five points. Built the same day, with chunk 10.
1. When a program is shared and nothing is needed, its one button, "Make another link", is a quiet button. The screen said "There is nothing you need to do" beside the loudest button on it.
2. The Review box says "A second AI read this program against the menu." It said "checked every word", which is a promise an AI cannot keep, and a buyer's engineer would press on it.
3. The sentence about where the program stands no longer repeats what the three boxes count. Shared reads "There is nothing you need to do." Ready to share reads "No link has been made yet."
4. The Overview's title is the property's edition, with "Program" as the small label over it. The restaurant's name was the smallest text on the screen. The other tabs keep the tab's name as the title.
5. The three boxes' icons are plain. Maroon is kept for where you are (decision 109).
Items 3 and 4 change the layout and were built without a drawing first, because Derek said to keep moving. The walk through on the live site is their check (decision 110).
*Why:* none of the five was a broken rule or a wrong fact. Each made a true screen harder to trust at a glance.
*Recorded:* December 31, 2026.

**115. The site has an about page: six short sections in the site's own design.** Decided by Derek on December 31, 2026, when he pointed out that the about page and the header and footer update were missing from the build plan. His brief, as he gave it:
1. About the platform.
2. About the methodology: "a veiled look at what we are doing... making a worldclass edu program out of your menu". It says what the method does for the restaurant. It does not lay out the engine's steps, its models, or its prompts.
3. For the organization: deploy across a portfolio.
4. About the developer: "derek engles, hospitality professional, decades of restaurant training behind this product".
5. Philosophy: "to bring a consistent level of high quality edu using high technology".
6. Contact: derek@informativemedia.com.
Each section is 2 to 4 sentences. The design is "simple congruent design": the same pieces and tokens as the rest of the site, nothing new.
- The page states only what the product does today. Pre-shift notes, reporting, and the director's view are not named until they are built.
- The words are drafted by the assistant and approved by Derek before the page is built, as the landing page's were (decision 108).
- The page is open to everyone, so `/about` joins the short open list (decision 18). It is a marketing page under decision 37: Menu Standards and Informative Media are the only names on it.
*Approved and built the same day, December 31, 2026:*
- Derek approved the drafted words with two changes. "Derek Engles" links to derekengles.com and "Informative Media" links to informativemedia.com. The developer section was rewritten to flow, because "It is part of Informative Media" read stiff. It now reads: "Menu Standards is the work of Derek Engles, a hospitality professional and Advanced Sommelier who has spent decades training restaurant teams. He builds it at Informative Media, his hospitality education and technology company."
- The approved words live in `src/app/(marketing)/about/page.tsx`. Change them only with Derek.
- The page is one white card with a thin line between sections. On a wide screen each heading sits in a column to the left of its words. It uses the site's existing tokens and adds none.
- The two outside links open in a new tab and say so to a screen reader, as the footer's company link does. The contact address is a mail link.
- `/about` is on the open list in `src/lib/auth/access.ts`. Nothing under it is open: `/about/anything` stays locked.
- The header and footer update, as the assistant proposed it and Derek let stand ("otherwise, approved"): About is in the menu and in the footer's Product column, the portfolio arrow shows on the about page as on the home page, and the admin's first menu link reads "All groups" where it read "Admin" (decision 111). All of it is `src/config/site.ts`. The header and footer files did not need to change, beyond one note at the top of the header.
- Left as it was: the home page still reads "Hello world!". The about page's Home link and the name in the header lead there. The landing page is Phase 11, and its words are settled (decision 108).
- Tested offline: every earlier suite, both type checks, a server test of the words, links, open list, and menu settings, 19 browser scenes from 320 to 1600 pixels wide, and 36 breaks on purpose, all noticed. Two of those breaks first found gaps in the tests, which were closed.
*Why:* a buyer who is handed a link wants to know who is behind the product and how it thinks before taking a meeting.
*Recorded:* December 31, 2026.

**116. A group or an outlet can be renamed, archived, restored, and deleted, from a Manage screen.** Asked for by Derek on October 12, 2026 (decision 66). Planned in plain words, drawn, agreed, and built on December 31, 2026. On the drawing Derek said: "i like it. build it, then we will walk through".
The drawing is frames 7, 8, and 9 at https://claude.ai/artifact/37pzXsTJv7KR9qKXPWzpwu#artboard-Groups-Manage (All groups), `#artboard-Manage` (a group in use), and `#artboard-Manage-Archived` (an archived group).
1. Each card on "All groups" has a quiet Manage button. It opens one screen for that group, at `/admin/{group}/manage`.
2. Rename: the group's name and type, and each outlet's name and description. The web address never changes (decision 19), so every link already handed out keeps working.
3. Archive: the group or outlet leaves "All groups", its screens close, and its links stop opening. Nothing is erased. Restore brings it back as it was, with the same links.
4. Delete: offered only on something already archived, and only after its name is typed exactly. It erases the menus, plans, programs, build records, and links, and it cannot be undone.
5. Test Kitchen can be renamed and archived, and never deleted. It is the standing test record (decision 66).
6. Archive is the everyday tool. Delete is for mistakes, and for a client who asks for their data to be removed.
*Built:* December 31, 2026, to the drawing. The calls made while building it, one line each:
- Archiving is one date on one record. Every screen and route already refused an archived group or outlet (the upload, read, plan, build, flags, and links routes, `open-outlet.ts`, and `open-link.ts`), so nothing else had to change. Archiving a group covers every outlet in it without touching the outlets' own records, so restoring the group brings back exactly what was in use before.
- To a visitor, the link to an archived outlet looks like a dead link, the same page as a wrong code. It does not say "being updated": that page is only for a working link whose program has an open blocker (decision 3). The Admin's screens say "paused", because restoring brings the same links back.
- A delete runs in three steps, so a failure part way can never leave a group that looks whole and is not. Step 1: the record is marked with a new date, `deletingAt` (`src/lib/schemas/tenant.ts`). Step 2: its folder in storage is erased, and storage is asked to confirm nothing is left. Step 3: its records leave the index. If step 2 or 3 fails, the mark stays: the Manage screen says "This delete did not finish" and offers one button, "Finish deleting". Nothing marked can be restored, archived, or renamed.
- The files are erased before the records are removed, never the other way around. Records removed first would leave files no screen could reach, and a new group given the same address would find the old client's menus in its folder.
- After a delete the address is free, and a new group can take it. Decision 19 still holds for everything that exists: an address never changes and never points somewhere else while its group is on record. A deleted group's links are gone with it, so no old link can open a new group's program.
- `deletingAt` is a new field on a group and on an outlet. It defaults to empty, so the index that is saved today reads as it always has.
- Erasing lives in one place, at the bottom of `src/lib/storage/blob.ts`, and nothing else in the app removes a stored file. The folder is built there from checked slugs and always ends in a slash, so `groups/sea/` can never match `groups/seagate/`. Every address storage lists is checked against the folder again before it is named in an erase. Files go in batches of 500. The index file is outside every group's folder.
- The rules are in `src/lib/tenants/manage-group.ts`, and they run inside the index's safe update (decision 56), on the newest copy, so a page left open on an old state cannot save over a newer one. What the screens show is worked out in `src/lib/tenants/manage-view.ts`. The screens decide nothing.
- One route saves every change: `src/app/api/groups/manage/route.ts`. It checks the pass, that the request came from this site, that it is JSON, its size, and its exact shape, in that order, before anything is read. It calls no AI and spends nothing.
- A name is stored without hidden marks or control characters, by the same cleaner the flags and the link labels use. It is only ever shown as text.
- A single restaurant has one name, and its one outlet takes it too. Its type cannot be changed. A hotel and a restaurant group can change into each other. One change from the drawing: the drawing's Type list had three choices, and the screen has two, because a group with several outlets cannot become a single restaurant.
- A single restaurant is archived, restored, and deleted as a whole. An outlet is handled by itself only inside a hotel or a restaurant group that is in use. An archived group's Manage screen offers only Restore and "Delete for good".
- Archive asks once more before it saves ("Yes, archive it" or "Keep it"), because a team's links stop opening. The drawing had one press. Restore asks nothing: it erases nothing, and archiving again undoes it.
- The Archive box says "1 link in use", not "1 link is working". "Working" has a narrower meaning on the Share tab (no blocker open), and this screen does not read the program.
- A delete box lists what will be erased. The menu count ("3 read") comes from one listing of storage, made only when something on the screen is archived. If the listing fails, the box reads the same without the count.
- The name to type is never filled in for the Admin, the red button is off until it matches, and the server checks the name again. Spaces at the ends are set aside. Case is not.
- The way back is the same trail every outlet screen has, "All groups / Manage", in place of the arrow in the drawing.
- "Archived" on "All groups" is a plain details element: closed until asked for, and it opens with no script. It lists each archived group, and each archived outlet of a group still in use. An archived group's row covers its outlets.
- `manage` is a reserved name (`src/lib/slugs/reserved.ts`), so no outlet can take the Manage screen's address.
- The name in a program's title follows a rename at once, because a title is put together from the outlet's name each time a screen is drawn. Sentences an AI wrote keep the old name until Build again.
*Not tested against real storage:* the bench cannot reach Vercel Blob. The erase code was run against a stand-in that takes one address or a list, as Vercel's documents say `del` does. Its first real run is the first delete on the live site. Make that a throwaway group, and read the log.
*Logged, not built:* adding an outlet to a group that exists. Undoing a delete. A build that is running when its outlet is archived stops at its next step, and not before. Vercel's documents say an erased file can stay in its cache for up to a minute. The route's log names the group and outlet addresses of a delete, and how many files were erased, and nothing else.
*Tested offline:* every earlier suite, three type checks, `manage.test.ts` (27: the rules, what the screens are told, and the route with storage failing at each point), `erase.test.ts` (8, on the real erase code), `manage-page.test.tsx` and `groups.test.tsx` (the pages as the server draws them), 37 browser scenes in `run10.js` and 30 in `run6.js` from 320 to 1200 pixels wide, and 124 breaks on purpose, all noticed. Three of those breaks first found gaps in the tests, which were closed. One browser scene found a real fault before any of that: a long error message with no spaces pushed the page sideways, and it now wraps.
*Why:* until now a saved group was permanent, so a typing mistake or a finished demo stayed on the first screen for good, and a client's data could not be removed on request.
*Recorded:* December 31, 2026.
