# Project Management Plan (PMP)

**Team name:** Team Helix

| Section | Content | Required by |
|---|---|---|
| PMP-1 | Project, Jira setup, team and roles | Week 5 |
| PMP-2 | Work packages (epics) and sprint plan | Week 6 |
| PMP-3 | Progress review: mid-term (v0.1) | Week 7 |
| PMP-4 | Progress review: v0.2 | Week 8 |
| PMP-5 | Progress review: final (v1.0) | Week 10 |
| PMP-6 | Retrospective | Week 11 |

---

## PMP-1. Project and Team

### Project and Jira Setup

**Project in one sentence:** A web-based decision support platform that brings parents, specialists and children together around a shared weekly schedule, task list and observation record, with role-based AI summaries that support (but never make) decisions.  
**Jira project key:** HLX  
**Jira board link:** https://teamhelix.atlassian.net/jira/software/projects/HLX/boards/1  

The Jira space uses the Scrum template with the board columns To Do → In Progress → In Review → Done. A task is moved to Done only when its pull request is merged into `main`; a Jira automation rule does this automatically. The space has 16 epics: PMP-1 … PMP-6, M1 … M8, and SRS and DESIGN for the requirements and design documents. It is connected to the GitHub repository through the GitHub for Atlassian app, so commits, branches and pull requests that start with a Jira key (e.g. `HLX-12`) appear under the related work item.

### Team and Roles

| Name | Jira / GitHub username | Role |
|---|---|---|
| Yağız Yalçınöz | YYalcinoz | Project Manager, Developer, Tester |
| Zeynep Dila Tetik | zeynepdila76 | Developer, Tester |
| Kerem Alp Ustaoğlu | Iroveal | Developer, Tester |

---

## PMP-2. Plan

### Work Packages (Epics)

| Epic | Owner | Number of tasks | Planned sprint(s) |
|---|---|---|---|
| PMP-1 | Yağız Yalçınöz | 5 | Sprint 1 |
| PMP-2 | Yağız Yalçınöz | 1 | Sprint 2 |
| PMP-3 | Yağız Yalçınöz | 2 | Sprints 3–4 |
| PMP-4 | Yağız Yalçınöz | 1 | Sprint 5 |
| PMP-5 | Yağız Yalçınöz | 1 | Sprint 7 |
| PMP-6 | Yağız Yalçınöz | 1 | Sprint 8 |
| M1 | Yağız Yalçınöz | 31 | Sprint 2 (walking skeleton), Sprints 3–4 |
| M2 | Yağız Yalçınöz | 7 | Sprints 3–5 |
| M3 | Zeynep Dila Tetik | 8 | Sprints 3–5 |
| M4 | Kerem Alp Ustaoğlu | 7 | Sprints 4–5 |
| M5 | Zeynep Dila Tetik | 3 | Sprints 5–6 |
| M6 | Yağız Yalçınöz | 3 | Sprints 5–6 |
| M7 | Kerem Alp Ustaoğlu | 3 | Sprints 6–7 |
| M8 | Zeynep Dila Tetik | 9 | Sprints 5–7 |
| SRS | Kerem Alp Ustaoğlu | 8 | Sprint 2 (first version), Sprint 3 (remaining sections), Sprint 7 (final) |
| DESIGN | Kerem Alp Ustaoğlu | 19 | Sprint 2 (first version), Sprint 3 (remaining sections), Sprint 7 (final) |

Walking skeleton tasks are tracked under M1, as the skeleton is the foundation of the first module. Each module owner is responsible for the module and creates its tasks at the start of the sprints in which it is planned; individual tasks may be assigned to other team members. The task counts above are final, at the release of v1.0: 114 tasks in nine sprints, 109 of them in the 16 epics. Five tasks belong to no epic: the npm install check, the test environment, the dependency updates, the code comments in English and the final report.

### Sprint Plan

We use one-week sprints (Monday–Sunday) that follow the weekly course schedule.

| Sprint | Weeks | Sprint goal | Ends with |
|---|---|---|---|
| Sprint 1 | Week 4 (19–25 Oct) | Repository, CI, Jira setup and PMP-1 | PMP-1 |
| Sprint 2 | Week 5 (26 Oct–1 Nov) | Walking skeleton (v0.0), SRS and SDD first version, PMP-2 | Walking skeleton (v0.0), Week 6 class |
| Sprint 3 | Week 6 (2–8 Nov) | M1 login and roles, shared access middleware, remaining SRS and SDD sections | M1 in progress |
| Sprint 4 | Week 7 (9–15 Nov) | M1 complete; M2, M3, M4 in progress; PMP-3 | M1 complete |
| Sprint 5 | Week 8 (16–22 Nov) | M2, M3, M4 complete; first end-to-end test in CI; PMP-4 | Release v0.1 |
| Sprint 6 | Week 9 (23–29 Nov) | Mid-term demo; M5, M6 complete; M8 mock mode | Mid-term evaluation (Week 9) |
| Sprint 7 | Week 10 (30 Nov–6 Dec) | M7, M8 complete; e2e tests for 3 critical flows; SRS and SDD final; PMP-5 | Release v0.2 |
| Sprint 8 | Week 11 (7–13 Dec) | An e2e test for each module, fixes from the code review, UI polish; PMP-6 | All v1.0 features merged |
| Sprint 9 | Week 12 (14–20 Dec) | Code comments in English, final checks of the documents, demo rehearsal | Release v1.0 (20 Dec) |
| After Sprint 9 | Weeks 13–14 (21 Dec–3 Jan) | Final evaluation in the lab (21 Dec); final report and demo video | Submission (3 Jan) |

---

## PMP-3. Progress Review: Mid-term (v0.1)

**Jira board screenshots:**  

![Jira board at the end of Sprint 3](img/sprint3-board.png)

*Board at the end of Sprint 3 (8 Nov 2026): all 19 tasks done.*

![Jira board at the end of Sprint 4](img/sprint4-board.png)

*Board at the end of Sprint 4 (15 Nov 2026): 12 of 13 tasks done; only this PMP section was still open when the screenshot was taken.*

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| PMP-2 | Work packages and sprint plan | Done |
| SRS | First version | Done |
| DESIGN | First version | Done |
| M1 | Login and roles complete | Done |
| M2 | Shared access middleware; module in progress | In progress: the middleware and every Must requirement (FR-M2-01 … FR-M2-08) are done; rate limiting and the Flow 1 end-to-end test are planned for Sprint 5 |
| M3 | In progress | Done for v0.1: the calendar events API, the weekly schedule page and the child's schedule page cover all Must requirements; the monthly view (FR-M3-06, Could) is not started |
| M4 | In progress | Done for v0.1: the tasks API, the tasks page and the child's "My tasks" page cover all Must requirements (FR-M4-01 … FR-M4-08); the overdue label (FR-M4-09, Could) is not started |

**Quality at this point:** 325 server tests, 272 client tests and 5 end-to-end tests run in CI on every pull request. Branch coverage is 95.2% on the server and 91.5% on the client, above the 60% that NFR-05 requires for v1.0.

**Changes to the plan (if any):**

- **Delivery dates:** The course documents give different dates for the PMP sections and for the SRS and SDD. We follow the weekly plan, which has the earliest dates for the PMP sections, and the Week 6 and Week 10 dates in the SRS and SDD templates.
- **Test team:** The SENG 440 test team was cancelled, so the team tests its own work. There is no separate test task: every code pull request includes its tests, and another team member reviews it.
- **Access middleware:** `requireChildAccess` moved from M2's planned sprints to Sprint 3, because M3 and M4 depend on it.
- **Task ownership:** Module owners stay responsible for their modules, but individual tasks can be assigned to other team members.
- **Unplanned tasks from code review:** Reviews in Sprint 3 found two problems that were fixed in their own tasks: the server kept running when the database could not be opened (HLX-54), and the seed script printed a long error on Windows when the database file was in use (HLX-52). Both are tracked under M1.
- **Mid-term evaluation:** Our team is in Section 2, so the mid-term demo is in the Week 9 class. We keep v0.1 at the end of Week 8 (Sprint 5) as planned and use Week 9 only as a buffer.
- **Midterm exams in Sprint 5:** Sprint 5 falls in the midterm exam week. Since M3 and M4 were finished in Sprint 4, its scope is limited to the remaining M2 work (rate limiting and the Flow 1 end-to-end test) and the v0.1 release; Could requirements (monthly view, overdue label) are left for later sprints.
- **End-to-end test and coverage moved earlier:** The first end-to-end test in CI was planned for v0.1 (Sprint 5). It was added in Sprint 4 (HLX-63) together with coverage reports and a 60% branch coverage threshold in CI (HLX-64).
- **M3 and M4 ahead of plan:** M3 and M4 were planned to finish in Sprint 5, but all their v0.1 tasks were finished in Sprint 4: the three M3 tasks of that sprint, and the tasks API with both M4 pages.
- **Tasks table:** The `tasks` table, planned as a separate database task, was added together with the tasks API in HLX-71, since the API and its tests depend on it.
- **Jira plan and automation:** The Jira Standard trial ended, and the site was moved to the Free plan before the deadline. The "pull request merged → Done" automation still works on the Free plan.
- **Security tooling:** We enabled CodeQL code scanning and Dependabot alerts. CodeQL reported missing rate limiting on the API, which we already knew about; adding it is planned for Sprint 5. Dependabot found two issues in development-only dependencies of Jest that never run on the server; we accepted them with a written reason, since the only fix would downgrade Jest.

---

## PMP-4. Progress Review: v0.2

The course schedule names this review v0.2; in our plan v0.2 is released in Sprint 7, so this review covers the state at the v0.1 release.

**Jira board screenshot:**  

![Jira board at the end of Sprint 5](img/sprint5-board.png)

*Board at the end of Sprint 5 (22 Nov 2026): 7 of 8 tasks done; only this PMP section was still open when the screenshot was taken.*

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 | Release v0.1 | Done: v0.1 was released on 22 Nov 2026 as a tagged GitHub Release (HLX-80), with the README updated for it (HLX-84) |
| M2 | Complete | Done: rate limiting (HLX-78) and the Flow 1 end-to-end test (HLX-79) completed the module |
| M3 | Complete | Done: all Must requirements were done in Sprint 4 (see PMP-3). Sprint 5 added the "This week" button and the highlighted current day (HLX-77) and demo data in the seed (HLX-82); the monthly view (FR-M3-06, Could) is not started |
| M4 | Complete | Done: all Must requirements were done in Sprint 4 (see PMP-3). Sprint 5 added database checks that keep a task's status and completion time consistent (HLX-83); the overdue label (FR-M4-09, Could) is not started |
| M5 | In progress | Not started: moved to Sprint 6 (see below) |
| M6 | In progress | Not started: moved to Sprint 6 (see below) |
| M8 | In progress | Not started: moved to Sprint 6 (see below); the design of the AI module is already in the SDD |

**Quality at this point:** 362 server tests, 294 client tests and 6 end-to-end tests run in CI on every pull request. Branch coverage is 95.2% on the server and 92.7% on the client. Before the release, the whole code base was reviewed for security, including requests that try to reach another user's data; no serious problem was found, and two minor findings are planned for Sprint 6 (HLX-86). CodeQL and Dependabot report no open alerts.

**Changes to the plan (if any):**

- **M5, M6 and M8 start in Sprint 6:** These modules were planned to start in Sprint 5. Because Sprint 5 fell in the midterm exam week, its scope was limited to completing M1–M4 and releasing v0.1 (see PMP-3), so all three start in Sprint 6. The Sprint 6 goal stays the same (M5 and M6 complete, M8 mock mode); if it is not reached, the remaining work moves to Sprint 7.
- **Release before the demo:** v0.1 was released on 22 Nov 2026, at the end of Sprint 5 as planned. The Week 9 buffer before our mid-term demo (Section 2) was not needed.
- **Unplanned task from code review:** The review of the child's "My tasks" page showed that the database did not check that a task's status and completion time match. This was added as its own task (HLX-83).
- **Demo data as its own task:** Demo data was not in the plan. It was added in HLX-82, with dates counted from the day the seed runs, so the pages are filled on any demo day. The accounts used by the end-to-end tests were left unchanged.
- **Flaky tests:** Two client tests sometimes failed in CI because they checked a request before the page had sent it. They were fixed in Sprint 5. The fix was tracked under the release task (HLX-80), and the Jira automation moved that task to Done when the fix was merged, before the release; we moved it back by hand. Small fixes like this now get a task of their own.
- **Security tooling:** Rate limiting closed all CodeQL alerts that were open at the end of Sprint 4.

---

## PMP-5. Progress Review: Final (v1.0)

The course schedule names this review final (v1.0); in our plan v1.0 is released at the end of Sprint 9 (see the sprint plan), so this review covers Sprints 6 and 7 and the state at the v0.2 release.

**Jira board screenshots:**  

![Jira board at the end of Sprint 6](img/sprint6-board.png)

*Board at the end of Sprint 6 (29 Nov 2026): all 9 tasks done.*

![Jira board at the end of Sprint 7](img/sprint7-board.png)

*Board at the end of Sprint 7 (6 Dec 2026): 15 of 17 tasks done; the release task (HLX-101) was in review and this PMP section was still open when the screenshot was taken.*

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M1 | Release v0.2 | Done: the README and the SDD screenshots were updated for the release (HLX-101), and v0.2 was released on 6 Dec 2026 as a tagged GitHub Release |
| M2 | Complete; Flow 1 end-to-end test | Done (see PMP-4) |
| M3 | Complete | Done (see PMP-4); the monthly view (FR-M3-06, Could) is not implemented |
| M4 | Complete; Flow 2 end-to-end test | Done: the Flow 2 end-to-end test (HLX-98) was added in Sprint 7; the overdue label (FR-M4-09, Could) is not implemented |
| M5 | Complete | Done in Sprint 6: the entries API (HLX-90) and the entries page (HLX-91); sharing per entry and the edit history (FR-M5-07, FR-M5-08, Could) are not implemented |
| M6 | Complete | Done in Sprint 6: the documents API (HLX-88) and the documents page (HLX-89); an end-to-end test for documents followed in Sprint 7 (HLX-92) |
| M7 | Complete | Done: the statistics API in Sprint 6 (HLX-94) and the statistics page in Sprint 7 (HLX-102) |
| M8 | Complete; Flow 3 end-to-end test | Done: the AI module with the mock and Gemini modes in Sprint 6 (HLX-95); the weekly summary API (HLX-106), feedback (HLX-107), the summary page (HLX-108), a test with the real Gemini API (HLX-110) and the Flow 3 end-to-end test (HLX-100) in Sprint 7; AI task suggestions (FR-M8-10, Could) are not implemented |
| SRS | Final | Done: final version with a list of the requirements not implemented in v0.2 (HLX-105) |
| DESIGN | Final | Done: each module owner finished the sections of their modules (HLX-96, HLX-109, HLX-103), and the document was marked final (HLX-104) |
| PMP-5 | Progress review | Done (HLX-97) |

All eight modules are complete. Every Must and Should requirement is implemented; the five Could requirements above are not, and are listed in the SRS.

**Quality at this point:** 739 server tests, 490 client tests and 9 end-to-end tests (the three critical flows, documents and login) run in CI on every pull request. Branch coverage is 95.5% on the server and 93.8% on the client, above the 60% that NFR-05 requires for v1.0. Dependabot reports 11 alerts: ten in `tar`, which sqlite3 uses only while it is installed and has to be built from source, and one in a development-only dependency of Jest. None of them is reached by the running application. No version of sqlite3 accepts a fixed `tar` yet, so they are tracked in a Sprint 8 task (HLX-117). CodeQL reports no open alerts.

**Changes to the plan (if any):**

- **Tasks taken over in Sprint 6:** The statistics API (HLX-94) and the AI module (HLX-95) were not started by the last day of Sprint 6. To keep the sprint goal, the project manager took them over with a comment in Jira, and both were merged on 29 Nov, so Sprint 6 ended with all 9 tasks done.
- **Late delivery in Sprint 7:** The statistics page (HLX-102) was planned as a draft pull request by Wednesday 2 Dec; it was opened and merged on 6 Dec, the last day of the sprint, together with the final SRS and SDD tasks (HLX-103, HLX-104, HLX-105). Everything was still done in time for v0.2, but a late task leaves no time to fix what a review finds. From Sprint 8 on, every task has a draft pull request by the middle of the sprint, a delay is reported by Wednesday, and tasks get a priority in Jira, so that lower-priority work is moved first.
- **Code review of the whole code base:** At the end of Sprint 6 the whole code base was reviewed for quality and security. No serious problem was found; the 16 findings are Low or Medium. Sprint 7 fixed the ones that affect v0.2: the backend now listens only on 127.0.0.1 by default (HLX-99), the end-to-end tests use their own upload folder and the seed clears old uploads (HLX-92), and the SDD was corrected and completed (HLX-96). The rest are planned as small tasks in Sprint 8.
- **Unplanned task for npm 12:** npm 12 skips install scripts that `package.json` does not allow, so sqlite3 was installed without its native part and the server did not start. The allowed scripts were added, with a test that checks them against the lockfile (HLX-93).
- **Test with the real Gemini API:** The AI summary was tried with a real key (HLX-110). The specialist summary left out the tasks and called areas with done tasks "no records"; the prompt was fixed in the same task. The mock mode used in the tests could not have shown this. The model stays `gemini-3.6-flash`, the one the prompt was tested with, until the demo; newer models (3.7, 3.8) are tried the same way during the demo preparation in Sprint 9 before switching.
- **Jira automation:** A pull request description that mentioned another task's key moved that task (HLX-104) to Done when the pull request was merged; it was moved back by hand. A pull request now names only its own key.
- **Course schedule:** The course schedule sets v1.0 for Week 12 (20 Dec), the final evaluation in the lab for Monday 21 Dec, and the final report and demo video for 3 Jan. The sprint plan was updated: Sprint 8 finishes the features and tests, Sprint 9 only prepares the release and the demo, so that no risky change is made in the last week.

---

## PMP-6. Retrospective

We reviewed how the team used Jira over eight one-week sprints using the board, the Jira export and the pull requests. Of the 103 tasks in Sprints 1–8, 100 belonged to epics and three had no epic.

**Jira board screenshot:**

![Jira board at the end of Sprint 8](img/sprint8-board.png)

*Board at the end of Sprint 8 (13 Dec 2026): 16 of 17 tasks done. Only this PMP section (HLX-111) was still in progress when the screenshot was taken.*

**After the retrospective (Sprint 9):** In the last sprint we applied two of the points below. 9 of the 11 tasks had a description when they were created, and the two most important tasks had the priority High: the code comments in English and the release.

![Jira board at the end of Sprint 9](img/sprint9-board.png)

*Board at the end of Sprint 9 (19 Dec 2026): 10 of 11 tasks done. Only the release of v1.0 (HLX-132) was in review when the screenshot was taken.*

**What worked well in using Jira:**

- **One task, one branch, one pull request.** Every branch and pull request starts with its task's key (for example `HLX-114-turkish-order`), so Jira's Development panel shows the pull request and its checks on the task, and the "In Review" column matched the open pull requests.
- **Epics as work packages.** Each module and each document is an epic with one owner. It was always clear who answers for a module, and we could count the tasks for the PMP-2 table directly in Jira.
- **One-week sprints that follow the course weeks.** Every sprint had a goal and ended with a deliverable of the course (a PMP section, a release or an evaluation), and we included board screenshots in the progress reviews.
- **Review findings became tasks.** The code review at the end of Sprint 6 produced small, separate tasks in Sprints 7 and 8 (for example HLX-112 … HLX-117), each with its own pull request, so every finding can be followed from the review to the fix.
- **Reacting to delays.** In Sprint 6 the project manager took over HLX-94 and HLX-95 and recorded the change in Jira. After the late delivery in Sprint 7, we agreed to set priorities, open draft pull requests by midweek and report delays by Wednesday. By the last day of Sprint 8, we had completed every task except this retrospective.
- **Reviews before merging.** Every pull request was reviewed by a teammate before it was merged. In Sprint 8 the reviews found several problems before they reached `main`: a test that did not check the backend, a test that could not see whether a stored summary was used, and a message that appeared on another child's page.

**What we would do differently:**

- **Write the description when the task is created.** 62 of the 100 tasks in the epics have no description. What a task had to do was then often only in the chat or in the pull request. The tasks that did have acceptance criteria (most of the M3, M5 and M8 tasks, for example) were easier to review, because the review could check each point. A description with the expected result ("done when …") on every task would have helped the reviews and the PMP.
- **Use "In Progress" every time.** The column was used only sometimes; many tasks went from "To Do" straight to "In Review" when the pull request was opened, so the board did not always show what was being worked on. Moving every task when the work starts would show this, and would keep two people from working on the same thing: in Sprint 8 the same flaky test was fixed in two pull requests at the same time.
- **Record a problem in Jira before fixing it.** A problem found during other work (like that flaky test) should first get a task or a comment, so that the others see it.
- **Use priorities and estimates from the start.** 97 of the 100 tasks in the epics have the priority Medium, and no task has an estimate, so the board could not show which tasks mattered most or how big a sprint was. The boards in PMP-3 to PMP-5 showed 19 tasks in Sprint 3, eight in Sprint 5 and 17 in Sprint 7. Rough estimates (such as small, medium and large) would have shown earlier that a sprint was too full.
- **An epic for work across the whole project.** The test environment (HLX-115) and the dependency updates (HLX-117) belong to no module, so they have no epic. An epic for maintenance and quality from the start would have kept them together.
- **Be careful with keys in pull requests and commits.** In Sprint 7 a pull request mentioned HLX-104 in its description. When it was merged, Jira moved HLX-104 to Done even though the work was still open. A pull request and its commits now name only their own key.
