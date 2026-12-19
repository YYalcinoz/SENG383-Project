# Final Report

**Project:** AI-Assisted Child Development Platform
**Course:** SENG 383 Software Project III (Fall 2026)
**Team:** Team Helix: Yağız Yalçınöz, Zeynep Dila Tetik, Kerem Alp Ustaoğlu
**Version:** v1.0 (20 Dec 2026), [Releases page](https://github.com/YYalcinoz/SENG383-Project/releases)

This report summarizes the project. The details are in the other documents, and the report refers to them instead of repeating them:

- [SRS](SRS.md): requirements and critical flows
- [SDD](SDD.md): architecture, data model, API formats and screenshots
- [PMP](PMP.md): plan, sprints, progress reviews and retrospective

<!--
Notes for the authors (delete each note when the section is written):
- Write in the same plain English as the other documents. Short sentences, no marketing words.
- Keep each section short: summarize and link to the SRS, SDD or PMP section with the details.
- Numbers (tests, coverage, tasks) must match the documents and the v1.0 state.
-->

---

## 1. Introduction

Parents, specialists (teachers, psychologists, doctors, special education teachers, coaches) and the child usually follow the child's development in different places: a notebook at home, notes at school, messages between people. Nobody sees the whole week, and what one person observes often does not reach the others.

The AI-Assisted Child Development Platform brings these people together around one shared schedule, task list and record of observations for each child. An AI component summarizes the week's records for each reader according to their role. The AI only supports decisions: every summary is labelled as AI-generated, links to the records it is based on, and never gives a diagnosis.

The platform has three roles:

- **Parent:** owns the child's data, sees all records and decides which specialists are linked to the child.
- **Specialist:** works only with the children linked to them and adds events, tasks, observations and documents.
- **Child:** sees their own schedule and tasks and marks tasks as done.

It has eight modules:

- **M1 – Login and roles:** login and logout; every role sees only its own screens.
- **M2 – Linking specialists:** a parent links a specialist to their child by email and unlinks them.
- **M3 – Weekly schedule:** the child's week with events from parents and specialists.
- **M4 – Tasks:** tasks for the child, which the child marks as done.
- **M5 – Specialist entries:** dated observations from linked specialists.
- **M6 – Documents:** PDF and image files about the child, such as reports.
- **M7 – Weekly statistics:** how many of the week's tasks were done, in total and for each development area.
- **M8 – Role-based AI summary:** a summary of the child's week, different for parents and specialists.

## 2. Requirements

The requirements are in the [SRS](SRS.md). There is one table for each module, and each requirement has an ID such as FR-M4-05, a sentence that starts with "The system shall" and a priority. There are 61 functional requirements: 53 Must, 3 Should and 5 Could. The IDs are never deleted or reused, so a test, a comment or a pull request that names an ID always points to the same requirement.

There are five non-functional requirements. Passwords are stored only as bcrypt hashes (NFR-01). Every request about a child is authorized on the server: 401 without a valid token and 403 outside the user's permissions (NFR-02). The system uses only synthetic data, and the AI receives only data that the user may see (NFR-03). The application can be installed from a clean clone with `npm install`, `npm run seed` and `npm start` (NFR-04). All tests run in CI on every pull request, and branch coverage must be at least 40% at v0.2 and 60% at v1.0 (NFR-05).

The SRS also describes three critical flows with acceptance criteria. They are the flows that the whole system depends on, and each one has an end-to-end test:

- **Flow 1:** a parent links a specialist, and after the parent unlinks them the specialist's requests about the child are refused.
- **Flow 2:** a specialist assigns a task, the child marks it as done, and the specialist sees it as done.
- **Flow 3:** a parent opens the weekly summary and sees it labelled "AI-generated", with links to the records it is based on.

Every Must and Should requirement is implemented. Five Could requirements are not, and the SRS lists them in the section "Not implemented". All five were left out because of time, after the Must and Should requirements were finished:

- **FR-M3-06, monthly view:** the weekly view already shows every event of a week, so the schedule can be used without it.
- **FR-M4-09, "Overdue" label:** the due date and the status are shown for every task, so a late task can still be seen.
- **FR-M5-07, sharing an entry with chosen specialists:** every linked specialist sees all of the child's records (FR-M2-07), so this would have needed a new access rule for entries, on top of the check of the link.
- **FR-M5-08, edit history of an entry:** an edited entry is marked "Edited", but the earlier versions are not kept.
- **FR-M8-10, AI task suggestions:** this needs an approval step, and the AI would add data to the system, not only text to read.

## 3. Architecture and Design

### 3.1 Overview

The platform is a client–server web application. A React single-page application (built with Vite) runs in the browser and talks only to an Express REST API under `/api`, with JSON and a JWT in every request. The backend checks the user's access on every request, stores the data in one SQLite file and the uploaded documents in a folder next to it, and is the only part that calls the AI service (the Gemini API). So the API key never reaches the browser, and the AI only receives records the user may see. In the tests and in CI the AI runs in a mock mode, so no test depends on an outside service.

The backend listens only on `127.0.0.1` by default, so other devices on the network cannot reach the API. All endpoints about a child share the prefix `/api/children/:childId/...`, so one access check covers every module.

See [SDD, section 1](SDD.md#1-architecture-overview) for the diagram and the technology stack.

### 3.2 Access control

Every protected request passes through three checks on the backend:

1. `authenticate` verifies the JWT. Without a valid token the answer is 401.
2. `requireRole` checks that the user's role may use the endpoint, for example that a child cannot see documents. Otherwise the answer is 403.
3. `requireChildAccess` checks in the database that the user may access the child in the URL: the parent must be the child's parent, a specialist must be linked to the child, and a child may only see their own data.

The link is checked in the database on every request and not stored in the token, so a specialist loses access as soon as the parent unlinks them, even while their token is still valid. A child that does not exist gets the same 403 as a child the user may not access, so the API does not reveal which child ids exist.

The backend is the real check. The frontend only hides what a role cannot use, so that the screens stay simple; a user who calls the API directly gets the same 403. The tests check this too: they call the API directly as a user without access and expect 403.

The login is protected in several ways. Passwords are stored as bcrypt hashes. After 10 failed attempts from one IP address in 15 minutes the login answers 429; the limit is per IP and not per email, so nobody can lock another user out. For an unknown email the backend still checks a password against a dummy hash, so the response time does not reveal which emails are registered. The token is signed with HS256, expires after 2 hours, and after the login the app only returns to a page inside the app (no open redirect). There is no sign-up page: the accounts are created by the seed script.

See [SDD, access control](SDD.md#access-control) and [rate limits](SDD.md#rate-limits) for the details and the error responses.

### 3.3 AI module

All AI calls go through one module, `server/src/ai/`; the summary route builds the list of records and never calls the Gemini SDK itself. The module has two modes. In `mock` mode it returns a fixed text built from the record counts, which starts with "(Mock summary)"; in `gemini` mode it sends the prompt to the Gemini API with a 15-second timeout. The tests always run in mock mode, whatever `.env` says, so the tests and CI never call an outside service and always get the same text (FR-M8-07).

There is one prompt for parents and one for specialists (FR-M8-03). The parent prompt asks for plain language: what was done this week and what is still planned. The specialist prompt groups the week by development area, with the tasks and the entries, and their types, in each area. Both prompts contain the same rules: use only the given records, say when information is missing, and never make decisions, diagnoses or treatment suggestions (FR-M8-04).

Only records that the user may see are sent (FR-M8-02): the backend checks the access first and then selects the records of the week. It adds no names, email addresses or ids; the child is called "the child". Titles and notes are sent as the user wrote them, so a note can still contain a first name; this is acceptable only because all data in the system is synthetic (NFR-03). The records are placed between delimiters as data that must not be followed as instructions, and the answer is shown as plain text, never as HTML, so a note cannot turn into an attack on the page.

The page shows the summary with the "AI-generated" label, the time it was written and a link to each record it is based on (FR-M8-05). The links are built by the backend from the records it sent, not from the AI's answer, so the model cannot invent a source. Under the summary the page says that it can be wrong and is not a diagnosis, and the user can rate it "Helpful" or "Incorrect info" (FR-M8-06). A week without records gets a message and no AI call (FR-M8-09). The last summary of each week and role is stored with a hash of its input, so the AI is called again only when a record of the week changes; opening the same week again is fast and uses no quota. If the AI fails or does not answer in time, the page shows a message with "Try again", and the rest of the app keeps working.

Tests with the real Gemini API found two problems that the mock mode could not show. First, the specialist summary left out the tasks and called areas with done tasks "no records"; the prompt was fixed. Second, during the demo preparation the larger models on the free tier (`gemini-3.6-flash` to `gemini-3.8-flash`) took 20 to 90 seconds or returned 503, so the page showed an error after 15 seconds. `gemini-3.5-flash-lite` wrote the same weekly summaries in about 3 seconds, so it is the model we use. Its summaries matched the records, and the problem with the tasks did not come back. One weakness remains: the specialist summary sometimes starts every task line with "Task done:", even for a task it then calls "to do". This is why the summary is labelled and links to its records: the reader checks it against them.

See [SDD, AI module](SDD.md#ai-module-m8) for the prompts, the limits on the input and the stored summaries.

## 4. Modules

### M1 – Login and roles

A user logs in with their email and password and lands on the home page of their role: a parent sees their children, a specialist the children linked to them, and a child their own modules. A page of another role cannot be opened, and "Log out" ends the session. When the token expires during work, the app goes to the login page and returns to the same page after the login; an entry being written is kept and filled in again (M5).

![Parent home page](img/parent-home.png)

### M2 – Linking specialists

A parent links a registered specialist to their child by typing the specialist's email, and unlinks them after a confirmation step. The specialist then sees the child in their list and can work with the child's records in every module. Since each answer tells whether an email belongs to a specialist, failed attempts are limited to 20 per parent in 15 minutes. Only the parent sees the list of linked specialists, because only the parent links and unlinks them. Names are shown in Turkish alphabetical order.

![Linked specialists page](img/linked-specialists.png)

### M3 – Weekly schedule

Parents and linked specialists add events for the child with a title, a date, a time and a type (school, support, health, sports or other), and see the child's week from Monday to Sunday, with today highlighted. "Previous week", "This week" and "Next week" move between weeks, and the shown week is kept in the address, so a reload or a link opens the same week; the AI summary uses this to link an event to its own week. The child sees their own schedule for this week and next week, but cannot add events. The week is always computed on the backend with the same function as in M7 and M8, so the three modules agree on which days a week has.

![Weekly schedule](img/schedule.png)

### M4 – Tasks

A parent or a linked specialist assigns a task to the child with a title, an optional description, a development area and a due date. The form shows what is missing before it sends anything. Every new task starts as "To do". The parent and the specialists see all of the child's tasks in the order of their due dates, each with its status and the name of the person who assigned it. The child sees their own tasks and marks them as done. Only the child can do this: the same request from a parent or a specialist gets 403. Marking a task as done twice is not an error and keeps the first time. The child's own page takes the child's id from the login and never from the address.

![Tasks page](img/tasks.png)

### M5 – Specialist entries

A linked specialist writes dated entries about the child: an observation, a session note or an evaluation, with a development area, a title and a text. A date in the future is rejected. The parent and every linked specialist see all entries with the name of the specialist who wrote them, but only the author can edit an entry, and an edited entry is labelled "Edited". The child never sees entries, in the interface or in the API. An entry being written is kept when the session expires and filled in again after the login, so a long note is not lost.

![Specialist entries](img/entries.png)

### M6 – Documents

Parents and linked specialists upload PDF, PNG and JPEG files of at most 10 MB for a child, see who uploaded each file and when, and open or download it. A child does not see documents. Uploaded files are the riskiest input of the platform, so the design is careful with them: the type is checked from the file's content and not from its name, the file is stored under a random name, and it is always opened with its stored type, never as HTML, so an uploaded file cannot run scripts in the app.

![Documents page](img/documents.png)

### M7 – Weekly statistics

A parent or a linked specialist sees how many of the child's tasks were done in one week (Monday to Sunday), in total and for each of the five development areas, for example "3 / 4, 75%". The rate is a whole number. A week without tasks shows "No tasks this week" and not 0%, because they are not the same. The page opens on the current week and has "Previous week", "This week" and "Next week" buttons; the week is kept in the address, so a refresh keeps it. A task counts in the week of its due date and is done if it is done now, even if it was finished later. The bar is only decoration; the numbers are also written as text. M7 has no table of its own: the backend counts the tasks again on every request. A child cannot see statistics, and the API refuses the request.

![Weekly statistics page](img/weekly-statistics.png)

### M8 – Role-based AI summary

A parent or a linked specialist chooses a week and gets a summary of the child's tasks, events and specialist entries in that week. The parent gets it in plain language; the specialist gets it grouped by development area. The summary is labelled "AI-generated", shows when it was written and links to every record it is based on, and the user can rate it "Helpful" or "Incorrect info". A week without records shows a message instead of a summary, and the child cannot see summaries. Section 3.3 describes the AI module behind this page.

![AI summary](img/summary.png)

## 5. Testing and Quality

The project has three kinds of automated tests:

- **Server tests (Jest and Supertest):** unit tests for the helpers and API tests that send real HTTP requests to the app with a test database. They check every endpoint for the success case, the validation errors and the access rules: no token (401), the wrong role and a child the user may not access (403).
- **Client tests (Vitest and Testing Library):** component tests for the pages and unit tests for the helpers, with the API mocked.
- **End-to-end tests (Playwright):** a real browser against the real backend and a freshly seeded database. There is at least one test for each module, and one for each of the three critical flows in the SDD: linking a specialist, assigning and completing a task, and the weekly AI summary. Several tests also call the API directly as a user without access, so the backend check is tested and not only the screen.

| Tests at v1.0 | Count | Branch coverage |
|---|---|---|
| Server (Jest) | 812 | 95.3% |
| Client (Vitest) | 611 | 94.5% |
| End-to-end (Playwright) | 30 | – |

NFR-05 asks for at least 60% branch coverage at v1.0. This limit is set in the Jest and Vitest configurations, so CI fails if the coverage falls below it.

CI runs on every pull request: the server and the client are linted (oxlint, warnings count as errors) and tested with coverage, the client is built, and the end-to-end tests run in a second job. The end-to-end tests have no retries: a flaky test is fixed, not hidden. GitHub's CodeQL scans the code for security problems as well.

The reviews checked the tests themselves, not only the code. When a reviewer was not sure that a test would notice a mistake, they broke the code on purpose and ran the test again. This found tests that passed for the wrong reason, for example an access test that only checked the message on the screen and not the API's answer (another example is in section 7). They were fixed before merging.

Dependabot reported several alerts in dependencies during the project. We updated where the fix was in the allowed versions, as for `semver` and the critical alert in the Vite development server. Where the only fix was a new major version that another package does not allow yet, we checked the real risk and dismissed the alert with the reason written down: the `tar` alerts, because `sqlite3` requires `tar` 7, and the `glob` and `minimatch` alerts, which come only through Jest and never see user input. When this report was written, no alert was open.

## 6. Project Management

We worked in nine one-week sprints (Monday–Sunday) that followed the course weeks, from Sprint 1 (19 Oct) to Sprint 9 (14–20 Dec). Every sprint had a goal and ended with a deliverable of the course: a PMP section, a release or an evaluation.

The work was planned and tracked in Jira (Scrum template, board columns To Do → In Progress → In Review → Done). Each module, each document and each PMP section was an epic with one owner, so it was always clear who answered for what. Every task had its own branch and pull request, both named with the task's key, so Jira showed the pull request and its checks on the task. A teammate reviewed every pull request, and a Jira automation moved the task to Done when its pull request was merged into `main`.

| Release | Date | Content |
|---|---|---|
| v0.0 | 31 Oct 2026 | Walking skeleton: React frontend, Express backend, SQLite database, CI and README |
| v0.1 | 22 Nov 2026 | M1–M4 complete, first end-to-end test in CI |
| v0.2 | 6 Dec 2026 | All eight modules complete, end-to-end tests for the three critical flows |
| v1.0 | 20 Dec 2026 | An end-to-end test for each module, fixes from the code review, UI polish, final documents |

The main changes to the plan were:

- **M5, M6 and M8 started one sprint later.** Sprint 5 fell in the midterm exam week, so its scope was limited to finishing M1–M4 and releasing v0.1. The three modules were still complete for v0.2, as planned.
- **Tasks were taken over in Sprint 6.** Two tasks had not started by the last day of the sprint; the project manager took them over and recorded this in Jira, so the sprint ended with all its tasks done.
- **A late delivery in Sprint 7 changed how we worked.** A task merged on the last day left no time to fix what a review finds. From Sprint 8 on, every task had a draft pull request by the middle of the sprint, delays were reported by Wednesday, and tasks had priorities.
- **Review findings became tasks.** A review of the whole code base at the end of Sprint 6 found no serious problem; its 16 Low and Medium findings were fixed as small, separate tasks in Sprints 7 and 8.
- **The last sprint made no risky changes.** After the course schedule set v1.0 for 20 Dec and the lab evaluation for 21 Dec, all features were finished in Sprint 8, and Sprint 9 only prepared the release, the documents and the demo.

The retrospective after Sprint 8 found that the one-task-one-pull-request rule, epics as work packages and reviews before merging worked well; the reviews stopped several problems before they reached `main`. We would write a description with the expected result for every task when it is created (62 of 100 tasks had none), move every task to "In Progress" when the work starts, and use priorities and rough estimates from the start, so that a full sprint shows early.

See the [PMP](PMP.md) for the sprint plan, the progress reviews and the full retrospective.

## 7. Use of AI in Development

We used AI tools during the whole project, but as a helper and not as a member of the team: every change went through a teammate's review and CI like any other, and the decisions stayed with the team.

**Yağız (project manager; M1, M2, M6):** I used Claude, an AI assistant, for most of my work: to review the teammates' pull requests, to prepare my own changes as patches, and to check the documents against the code. I read every patch, applied and tested it on my own computer, and wrote the commit and the pull request myself. The reviews went further than reading the diff: the AI ran the tests, broke the code on purpose to see whether a test notices it (mutation testing), and opened the pages in a real browser, in light and dark mode and at phone width. This found real problems. For example, a test for the cached AI summary passed even when the cache was turned off, because the mock text and the shown time stay the same; the test was changed to check the `cached` field in the API's answer.

The AI also made mistakes, and checking its work by hand mattered. It suggested forcing `tar` 8 to close the Dependabot alerts in `tar`; this broke the install of `sqlite3`, which requires `tar` 7, so we did not use it and dismissed the alerts with a reason instead. A count of our Jira tasks was wrong because the export left out two tasks without an epic, and the translation of the code comments into English missed seven comments in YAML and SVG files, which a later search of the whole repository found.

**Zeynep (M3, M5, M8):** I used Claude, an AI assistant, to plan my tasks, to write code and tests, and to review the teammates' pull requests. I ran every test on my own computer and made the commits and pull requests myself. It was most useful where a problem was hard to see: an end-to-end test of the summary failed only sometimes in CI, and it found that the test read the summary before the new week had loaded; the test now waits for the week heading to change.

Its suggestions still had to be checked. In one review it reported that a form draft could appear on another child's page; when we read the code again, this could not happen, because the page removes the forms while it loads the new child, so the comment was withdrawn and a sentence in the PMP that had used it was corrected. When the Gemini API was too slow for the demo, it suggested a lower "thinking level" for the model; I measured it, it did not help, so it was not used, and the measurements led to the lighter model instead (section 3.3).

**Kerem (M4, M7):** I used Claude, an AI assistant, to prepare my pull requests (code, tests and the description), to explain my own code so that I can answer questions about it, to review my teammates' pull requests, and to check the SRS and the SDD against the code. I copied every change into my own branch, ran the client tests, the lint and the end-to-end tests on my computer, and wrote the commit and the pull request myself. This mattered more than once. The AI could not reproduce a failing end-to-end test that only failed in the full run on my computer; I ran the tests in different combinations until I found which test file caused it, and the fix was then confirmed by a full run. It also wrote requirement numbers from memory in the first version of one pull request, and they were wrong. After that we read the SRS before writing a number, and in the final check of the SRS and SDD every claim was compared with the code. One suggestion we did not keep was the borderless "quiet" style for the week buttons of the statistics page; the reviewer asked for ordinary buttons like on the other pages, and we changed it.

## 8. Final Evaluation and Demo

<!-- After 21 Dec. What was shown in the lab, the feedback, and the link to the demo video. -->

## 9. Lessons Learned and Future Work

### Lessons learned

- **Yağız:** Designing access control once, in the backend, paid off. Because every endpoint about a child goes through the same database check, each new module was protected from its first line, and a specialist loses access the moment they are unlinked. Checking the same rule in the end-to-end tests by calling the API directly, and not only through the pages, found a test that only checked the interface.
- **Yağız:** Reviews are worth the time when they run the code. Most problems the reviews found were not visible in the diff, only when the tests were broken on purpose or the page was opened in a browser.

- **Zeynep:** Test with the real AI early, and under the conditions of the demo. The mock mode made the tests fast and stable, but it hid both problems that the real API showed: a prompt that made the model leave out the tasks, and models that were too slow for our timeout on the free tier. A direct call to the API, outside the app, showed in a few minutes that the key and the network worked and that the delay was on the provider's side.
- **Zeynep:** End-to-end tests that share one seeded database must wait for what the user would see, not only for a click to finish. A test that read the page too early passed on our computers and failed only sometimes in CI.

- **Kerem:** Poor planning and communication make more work. When two pull requests changed the same file, for example the same comment in the end-to-end test configuration, the second one had a conflict that had to be solved by hand before it could be merged. Telling each other early which files we change would have avoided this. Working with other people also means that you are not alone with a problem: when a test failed only on my computer, a teammate fixed it, and every review found something that I had not seen myself.

### Future work

- The five Could requirements: the monthly view (FR-M3-06), the "Overdue" label (FR-M4-09), sharing an entry with chosen specialists (FR-M5-07), the edit history of an entry (FR-M5-08) and AI task suggestions (FR-M8-10).
- Writing the AI summaries in the background: on the free tier of the Gemini API, the larger models (`gemini-3.6-flash` to `gemini-3.8-flash`) often needed more than our 15-second timeout, so we use `gemini-3.5-flash-lite`; summaries written in the background and shown when ready would let a larger model be used.
- A longer session without logging in again: the token expires after 2 hours and there is no refresh token.
- Running the platform on a server for real users, with a server database, HTTPS and backups, instead of the local SQLite file.

## 10. Team Contributions

<!-- Everyone writes their own row: modules, documents and other work (reviews, tests, CI, releases). -->

| Member | Contributions |
|---|---|
| Yağız Yalçınöz | Project manager: sprint planning and the Jira board, the PMP, the releases v0.0 to v1.0. Modules M1, M2 and M6. CI (lint, tests, coverage, end-to-end job). Review of the teammates' pull requests, dependency updates and Dependabot alerts. The final checks of M1, M2 and M6 in the SDD, the screenshots in the SDD, and sections 1, 3.1, 3.2, 5 and 6 of this report. |
| Zeynep Dila Tetik | Modules M3, M5 and M8, including the AI module (the prompts, the mock mode and the stored summaries) and the choice of the Gemini model for the demo. End-to-end tests for the schedule, the specialist entries and the summary feedback, and the UI polish of the M3, M5 and M8 pages. The M3, M5, M8 and AI module parts of the SDD and their final check. Reviews of the teammates' pull requests. Section 3.3 and the M3, M5 and M8 parts of section 4 of this report. |
| Kerem Alp Ustaoğlu | M4 (tasks) and M7 (weekly statistics): the tasks and statistics pages and their tests; the M4 and M7 parts of the SRS and the SDD; end-to-end tests for the tasks and statistics modules (HLX-124, HLX-126); the role check on the tasks list (HLX-125); UI polish of the tasks, "My tasks" and statistics pages (HLX-127); the final check of the SRS and of the M4 and M7 sections of the SDD (HLX-136, HLX-137); reviews of teammates' pull requests. |
