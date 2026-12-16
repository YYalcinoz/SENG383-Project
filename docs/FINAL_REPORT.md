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

<!-- Kerem. Half a page. How the requirements are organized (one table per module, Must / Should / Could),
the non-functional requirements in one or two sentences, and the three critical flows. List the five
Could requirements that are not implemented (SRS, section 2) with one line each on why they were left out
(time; every Must and Should requirement is implemented). Link to the SRS. -->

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

<!-- Zeynep. The single AI module, the mock mode for tests and CI, the role-based prompts, what is sent to
the AI and what is not (no names, ids or emails), the safety rules (no diagnosis), the source links and
the feedback, the stored summary and the result of the test with the real Gemini API. Link to
the SDD AI module section. -->

## 4. Modules

<!-- One short paragraph per module (what the user can do, anything special in the design) and one
screenshot from docs/img. Each module owner writes their own:
- M1 Login and roles, M2 Linking specialists, M6 Documents: Yağız
- M3 Weekly schedule, M5 Specialist entries, M8 AI summary: Zeynep
- M4 Tasks, M7 Weekly statistics: Kerem -->

### M1 – Login and roles

A user logs in with their email and password and lands on the home page of their role: a parent sees their children, a specialist the children linked to them, and a child their own modules. A page of another role cannot be opened, and "Log out" ends the session. When the token expires during work, the app goes to the login page and returns to the same page after the login; an entry being written is kept and filled in again (M5).

![Parent home page](img/parent-home.png)

### M2 – Linking specialists

A parent links a registered specialist to their child by typing the specialist's email, and unlinks them after a confirmation step. The specialist then sees the child in their list and can work with the child's records in every module. Since each answer tells whether an email belongs to a specialist, failed attempts are limited to 20 per parent in 15 minutes. Only the parent sees the list of linked specialists, because only the parent links and unlinks them. Names are shown in Turkish alphabetical order.

![Linked specialists page](img/linked-specialists.png)

### M3 – Weekly schedule

### M4 – Tasks

### M5 – Specialist entries

### M6 – Documents

Parents and linked specialists upload PDF, PNG and JPEG files of at most 10 MB for a child, see who uploaded each file and when, and open or download it. A child does not see documents. Uploaded files are the riskiest input of the platform, so the design is careful with them: the type is checked from the file's content and not from its name, the file is stored under a random name, and it is always opened with its stored type, never as HTML, so an uploaded file cannot run scripts in the app.

![Documents page](img/documents.png)

### M7 – Weekly statistics

### M8 – Role-based AI summary

## 5. Testing and Quality

<!-- Yağız. The kinds of tests (server unit and API tests, client component tests, end-to-end tests with
Playwright including the three critical flows), how many tests there are at v1.0, coverage against
NFR-05, what runs in CI on every pull request (build, lint, tests, E2E, CodeQL), how the reviews checked
the tests (breaking the code on purpose to see that a test fails), and the Dependabot decisions. -->

## 6. Project Management

<!-- Yağız. One-week sprints that follow the course weeks, Jira (epics as work packages, one task = one
branch = one pull request), the releases (v0.0, v0.1, v0.2, v1.0), the main changes to the plan, and a
short summary of the retrospective. Link to the PMP. -->

## 7. Use of AI in Development

<!-- Everyone adds one concrete example, Yağız puts them together. How AI tools were used during the
project (for example reviews, finding problems, writing tests), what was checked by hand, a suggestion
that was tried and NOT used (for example tar 8, which broke the sqlite3 install), and that the decisions
stayed with the team. Honest and concrete: neither "the AI wrote everything" nor "we did not use AI". -->

## 8. Final Evaluation and Demo

<!-- After 21 Dec. What was shown in the lab, the feedback, and the link to the demo video. -->

## 9. Lessons Learned and Future Work

<!-- Everyone adds at least one point. What we learned and what we would do differently (technical and
teamwork), and the future work: the five Could requirements and anything else that came up. -->

## 10. Team Contributions

<!-- Everyone writes their own row: modules, documents and other work (reviews, tests, CI, releases). -->

| Member | Contributions |
|---|---|
| Yağız Yalçınöz | |
| Zeynep Dila Tetik | |
| Kerem Alp Ustaoğlu | |
