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

<!-- Yağız. Half a page. The problem (parents, specialists and the child share no common place for the child's
development), the goal of the platform, the three roles (parent, specialist, child) and the eight modules
in one short list (M1 … M8 with one line each, as in the README). -->

## 2. Requirements

<!-- Kerem. Half a page. How the requirements are organized (one table per module, Must / Should / Could),
the non-functional requirements in one or two sentences, and the three critical flows. List the five
Could requirements that are not implemented (SRS, section 2) with one line each on why they were left out
(time; every Must and Should requirement is implemented). Link to the SRS. -->

## 3. Architecture and Design

### 3.1 Overview

<!-- Yağız. The stack (React/Vite, Express, SQLite, JWT) and how the parts talk to each other, in a few
sentences. Link to the SDD architecture section. -->

### 3.2 Access control

<!-- Yağız. The chain authenticate → requireRole → requireChildAccess, why the backend is the real check and
the frontend only hides what a role cannot use, and the protections of the login (rate limits, same
response time for unknown emails). Link to the SDD. -->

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

### M2 – Linking specialists

### M3 – Weekly schedule

### M4 – Tasks

### M5 – Specialist entries

### M6 – Documents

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
