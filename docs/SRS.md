# Software Requirements Specification (SRS)

**Team name:** Team Helix  
**Version:** ☐ First version (Week 6) ☒ Final (Week 10)  
**Last updated:** 2026-12-17

---

## 1. Introduction

**Purpose of the system:**
The platform is a web-based decision support platform that brings together the people who follow a child's development (parents, specialists and the child) around one shared schedule, task list and record of observations. An AI component summarizes the week's records for each reader according to their role. The AI only supports decisions: every summary is shown as a suggestion with the records it is based on, and a human decides.

**Users of the system:**

| User type | Description |
|---|---|
| Parent | Owns the child's data, sees all records, links and unlinks specialists, and adds schedule events and tasks. |
| Specialist | A teacher, psychologist, doctor, special education teacher or coach who works only with the children linked to them; adds events, tasks and dated observations. |
| Child | Sees only their own tasks and schedule and marks tasks as done. |

**System accounts:** Accounts are created by the seed script; self-registration and an admin panel are out of scope.

---

## 2. Functional Requirements

### M1 – Login and roles

| ID | Requirement | Priority |
|---|---|---|
| FR-M1-01 | The system shall let a registered user log in with email and password. | Must |
| FR-M1-02 | The system shall show an error and not log the user in when the email or password is wrong. | Must |
| FR-M1-03 | The system shall issue a JWT on successful login and require a valid JWT on every protected API request. | Must |
| FR-M1-04 | The system shall take the user's role (parent, specialist or child) from the account; the user shall not choose a role at login. | Must |
| FR-M1-05 | The system shall show each role only its own screens. | Must |
| FR-M1-06 | The system shall reject API requests outside the user's role permissions. | Must |
| FR-M1-07 | The system shall let a child see only their own tasks and schedule. | Must |
| FR-M1-08 | The system shall let a logged-in user log out. | Should |

### M2 – Linking specialists

| ID | Requirement | Priority |
|---|---|---|
| FR-M2-01 | The system shall let a parent link a registered specialist to their child by entering the specialist's email and type (teacher, psychologist, doctor, special education teacher or coach). | Must |
| FR-M2-02 | The system shall show an error when the entered email does not belong to a registered specialist. | Must |
| FR-M2-03 | The system shall list the specialists linked to the child, with their name and type. | Must |
| FR-M2-04 | The system shall let a parent unlink a specialist after a confirmation step. | Must |
| FR-M2-05 | The system shall allow only the child's parent to link or unlink specialists. | Must |
| FR-M2-06 | The system shall show a specialist the list of children they are linked to. | Must |
| FR-M2-07 | The system shall give a linked specialist access to all of the child's records. | Must |
| FR-M2-08 | The system shall reject in the API every request about a child from a specialist who is not linked to that child, including a specialist who has been unlinked but still holds a valid JWT. | Must |

### M3 – Weekly schedule

| ID | Requirement | Priority |
|---|---|---|
| FR-M3-01 | The system shall let a parent or a linked specialist add a calendar event for the child by entering a title, a date, a time and an event type (must be one of: school, support, health, sports, other). | Must |
| FR-M3-02 | The system shall reject a new calendar event and show an error when the title, date, or time is missing. | Must |
| FR-M3-03 | The system shall show the parent and every linked specialist all of the child's calendar events in a weekly view, displaying the time and title. | Must |
| FR-M3-04 | The system shall let the child see their own weekly schedule and upcoming calendar events with date, time and title. | Must |
| FR-M3-05 | The system shall allow only the child's parent or linked specialists to create calendar events, and shall reject requests from unlinked or unauthorized users in the API. | Must |
| FR-M3-06 | The system shall let users view the child's calendar events in a monthly view. | Could |

### M4 – Tasks

| ID | Requirement | Priority |
|---|---|---|
| FR-M4-01 | The system shall let a parent or a linked specialist assign a task to the child by entering a title, an optional description, a development area (motor, language, cognitive, social-emotional or self-care) and a due date. | Must |
| FR-M4-02 | The system shall reject a new task and show an error when the title, development area or due date is missing, or when the development area is not one of the listed values. | Must |
| FR-M4-03 | The system shall give every new task the status "To do". | Must |
| FR-M4-04 | The system shall let the child see their own tasks with title, description, development area, due date and status. | Must |
| FR-M4-05 | The system shall let the child mark one of their own tasks as done. | Must |
| FR-M4-06 | The system shall allow only the child to mark a task as done; the API shall reject this request from a parent or a specialist. | Must |
| FR-M4-07 | The system shall show the parent and every linked specialist all of the child's tasks, each with its title, development area, due date, status and the name of the person who assigned it. | Must |
| FR-M4-08 | The system shall not let a child assign tasks, and shall reject API requests about the tasks of another child. | Must |
| FR-M4-09 | The system shall mark a task that is not done and is past its due date as "Overdue". | Could |

### M5 – Specialist entries

| ID | Requirement | Priority |
|---|---|---|
| FR-M5-01 | The system shall let a linked specialist add an entry for the child by entering a date, an entry type (must be one of: observation, session note, evaluation), a development area, a title and an observation text. | Must |
| FR-M5-02 | The system shall reject a new entry and show an error when the date, entry type, development area, title or observation text is missing, or when the date is in the future. | Must |
| FR-M5-03 | The system shall show the parent and every linked specialist all of the child's entries, each with its date, type, development area, title, text and the name of the specialist who wrote it. | Must |
| FR-M5-04 | The system shall let a specialist edit an entry they created. | Must |
| FR-M5-05 | The system shall mark an entry as "Edited" in the interface if it has been changed after its creation. | Must |
| FR-M5-06 | The system shall not show entries to the child, and shall reject in the API entry requests from a child or from a specialist who is not linked to the child. | Must |
| FR-M5-07 | The system shall let the specialist choose which specific other linked specialists can see the entry (per-entry sharing). | Could |
| FR-M5-08 | The system shall keep a full history of edits for each entry and let authorized users view the past versions. | Could |

### M6 – Documents

| ID | Requirement | Priority |
|---|---|---|
| FR-M6-01 | The system shall let the parent and linked specialists upload a document for the child. | Must |
| FR-M6-02 | The system shall accept only PDF, PNG and JPEG files and reject other file types. | Must |
| FR-M6-03 | The system shall list the child's documents with name, type, uploader and upload date. | Must |
| FR-M6-04 | The system shall let the parent and linked specialists view and download the child's documents. | Must |
| FR-M6-05 | The system shall not show documents to the child, in the interface or through the API. | Must |
| FR-M6-06 | The system shall reject uploads larger than 10 MB. | Should |

### M7 – Weekly statistics

| ID | Requirement | Priority |
|---|---|---|
| FR-M7-01 | The system shall let a parent or a linked specialist select a week (Monday to Sunday) and shall show the task completion rate for that week. | Must |
| FR-M7-02 | The system shall calculate the completion rate as the number of tasks marked done divided by the number of tasks whose due date falls in the selected week, as a whole-number percentage. | Must |
| FR-M7-03 | The system shall show the same completion rate, with the done and total task counts, for each development area. | Must |
| FR-M7-04 | The system shall show "no tasks this week" instead of a percentage when no task is due in the selected week. | Must |
| FR-M7-05 | The system shall show the current week when the statistics page is first opened. | Should |
| FR-M7-06 | The system shall not show statistics to the child, and shall reject in the API statistics requests from a child or from a specialist who is not linked to the child. | Must |

Example: if 4 tasks are due in the week and 3 are done, the completion rate is 75%.

### M8 – Role-based AI summary

| ID | Requirement | Priority |
|---|---|---|
| FR-M8-01 | The system shall let a parent or a linked specialist view an AI-generated summary of the child's records (tasks, schedule, observations) for a selected week. | Must |
| FR-M8-02 | The system shall send to the AI service only the records that the requesting user is authorized to see. | Must |
| FR-M8-03 | The system shall use separate AI prompts for parents and specialists to generate the summary. | Must |
| FR-M8-04 | The system shall instruct the AI in the prompt to never make decisions, diagnoses, or treatment suggestions. | Must |
| FR-M8-05 | The system shall display the generated summary with an "AI-generated" label and include direct links to the source records it is based on. | Must |
| FR-M8-06 | The system shall let the user submit "Helpful" or "Incorrect info" feedback on the AI summary. | Must |
| FR-M8-07 | The system shall use a mandatory mock mode that returns a controlled sample answer instead of calling the external AI API during automated tests and CI. | Must |
| FR-M8-08 | The system shall not show AI summaries to the child, and shall reject in the API summary requests from a child or from a specialist who is not linked to the child. | Must |
| FR-M8-09 | The system shall display an informative message and skip AI generation if there are no tasks, schedule events, or specialist entries recorded for the selected week. | Must |
| FR-M8-10 | The system shall generate AI task suggestions based on the weekly records and let the parent or specialist approve or reject them. | Could |

### Not implemented

The requirements below stay in the tables above, because requirement IDs are never deleted, but they are not implemented in the final version (v1.0). All of them are "Could" requirements; every "Must" and "Should" requirement is implemented.

| ID | Module | Requirement | Priority |
|---|---|---|---|
| FR-M3-06 | M3 – Weekly schedule | Monthly view of the child's calendar events | Could |
| FR-M4-09 | M4 – Tasks | "Overdue" label for a task that is not done and is past its due date | Could |
| FR-M5-07 | M5 – Specialist entries | Per-entry sharing with chosen linked specialists | Could |
| FR-M5-08 | M5 – Specialist entries | Full edit history of an entry | Could |
| FR-M8-10 | M8 – Role-based AI summary | AI task suggestions that the parent or specialist approves or rejects | Could |

---

## 3. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | Passwords are stored only as bcrypt hashes; plain-text passwords are never stored or logged. |
| NFR-02 | Security | Every API request about a child is authorized on the server: requests without a valid JWT return 401, and requests outside the user's permissions return 403. |
| NFR-03 | Privacy | The system uses only synthetic data created by the seed script, and the AI module receives only data the requesting user is allowed to see. |
| NFR-04 | Installability | The application can be installed and run locally from a clean clone by following the README, using only `npm install`, `npm run seed` and `npm start`. |
| NFR-05 | Maintainability | All tests run in CI on every pull request; branch coverage is at least 40% at v0.2 and 60% at v1.0. |

---

## 4. Critical Flows and Acceptance Criteria

| Flow | Related requirements | Acceptance criteria |
|---|---|---|
| Flow 1: Linking a specialist | FR-M1-01, FR-M2-01, FR-M2-03, FR-M2-04, FR-M2-08 | **Given** a logged-in parent and a registered specialist **When** the parent links the specialist by email and type **Then** the specialist appears in the child's specialist list and can open the child's records; after the parent unlinks the specialist, the specialist's requests about the child return an error. |
| Flow 2: Assigning and completing a task | FR-M2-07, FR-M4-01, FR-M4-05, FR-M4-06, FR-M4-07 | **Given** a specialist linked to a child **When** the specialist assigns a task and the child marks it as done **Then** the specialist sees the task as done. |
| Flow 3: Weekly AI summary | FR-M5-01, FR-M8-01, FR-M8-05 | **Given** specialist entries for the selected week **When** the parent opens the weekly summary **Then** a summary labelled "AI-generated" is shown with links to its source records. |

---

## 5. Use Case Diagram (optional)

```mermaid
flowchart LR
    Parent([Parent])
    Child([Child])
    Specialist([Specialist])

    subgraph Platform["Team Helix platform"]
        UC1(Log in)
        UC2(Link or unlink a specialist)
        UC3(Add events and assign tasks)
        UC4(View the child's schedule and tasks)
        UC5(View own schedule and tasks)
        UC6(Mark own task as done)
        UC7(Add and edit specialist entries)
        UC8(View specialist entries)
        UC9(Upload and view documents)
        UC10(View weekly statistics)
        UC11(View the AI-generated weekly summary)
    end

    Parent --- UC1 & UC2 & UC3 & UC4 & UC8 & UC9 & UC10 & UC11
    Child --- UC1 & UC5 & UC6
    UC1 & UC3 & UC4 & UC7 & UC8 & UC9 & UC10 & UC11 --- Specialist
```

---

## 6. Change Log

| Date | Change | By |
|---|---|---|
| 2026-10-25 | Template added | Yağız Yalçınöz |
| 2026-10-28 | M1, M2 and M6 requirements added | Yağız Yalçınöz |
| 2026-10-30 | Non-functional requirements and critical flows added | Yağız Yalçınöz |
| 2026-10-31 | M4 and M7 requirements added | Kerem Alp Ustaoğlu |
| 2026-11-01 | M3, M5, and M8 requirements added | Zeynep Dila Tetik |
| 2026-11-08 | Introduction, system accounts note, Flow 2 requirement links and use case diagram added | Kerem Alp Ustaoğlu |
| 2026-12-06 | Final version (Week 10): version and date on the cover, and the list "Not implemented in v0.2" added to Section 2 | Kerem Alp Ustaoğlu |
| 2026-12-17 | Final check against the code: the description of a task is optional (FR-M4-01), an entry date in the future is rejected (FR-M5-02), the accepted file types are PDF, PNG and JPEG (FR-M6-02), and the list of requirements that are not implemented is for the final version, not for v0.2 | Kerem Alp Ustaoğlu |
