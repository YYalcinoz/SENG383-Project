# Software Design Document (SDD)

**Team name:** Team Helix  
**Version:** ☐ First version (Week 6) ☒ Final (Week 10)  
**Last updated:** 2026-12-17

---

## 1. Architecture Overview

The system is a client–server web application. A React single-page application runs in the browser and talks only to an Express REST API under `/api`; during development the Vite dev server forwards `/api` requests to the backend, so the browser never calls the backend directly. The backend listens only on `127.0.0.1` by default (`HOST`), so other devices on the network cannot reach the API. The backend checks the JWT and the user's access on every protected request, stores data in a single SQLite file, and is the only part that calls the AI service, so the API key and the child's records never reach the browser unchecked.

```mermaid
flowchart LR
    User((User)) --> Frontend["React SPA (Vite)"]
    Frontend -- "HTTP + JSON, /api/*, JWT" --> Backend["Express REST API"]
    Backend --> DB[("SQLite (server/database.db)")]
    Backend --> Files[("Uploaded files (server/uploads/)")]
    Backend -- "only records the user may see" --> AI["Gemini API (mock in tests and CI)"]
```

### Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite) |
| Backend | Node.js + Express, JWT authentication |
| Database | SQLite |
| Testing | Jest + Supertest (backend), Vitest (frontend), Playwright (end-to-end) |
| AI | Gemini API through `@google/genai`, with a mock mode for tests and CI |
| CI | GitHub Actions |

---

## 2. Module Design

| Module | Main components | Implements requirements |
|---|---|---|
| M1 – Login and roles | Backend: `routes/auth.js` (login, current user), `middleware/auth.js` (`authenticate`, `requireRole`), bcryptjs for password hashing, jsonwebtoken. Frontend: `LoginPage`, `api.js` (keeps the token and sends it with every request; a 401 ends the session), `AuthContext` (the current user, login and logout), `ProtectedRoute` (role-based routing; only for the user experience, the backend makes the real checks), `RedirectIfAuthenticated` and `RootRedirect`, `loginRedirect.js` (the page to return to after the login) and `AppLayout` (the user's name and "Log out") | FR-M1-01 … FR-M1-08 |
| M2 – Linking specialists | Backend: `routes/children.js` (children of the current user), `routes/specialists.js` (link, list, unlink), `middleware/childAccess.js` (`requireChildAccess`). Frontend: `ChildList` on the parent and specialist home pages (each child with links to that child's modules), `LinkedSpecialistsPage` (parent), `utils/names.js` (Turkish alphabetical order, shared by both lists) and `utils/specialists.js` (the specialist types and a check of the answer) | FR-M2-01 … FR-M2-08 |
| M3 – Weekly schedule | Backend: `routes/schedule.js` (create, list one week), using `authenticate`, `requireRole` and `requireChildAccess`; input validation for title, date, time and event type; `getWeekRange` from `utils/week.js` for the week. Frontend: `SchedulePage` (parent and specialist: week navigation with the week in the address, a "This week" button and an "add event" form), `MySchedulePage` (child: this week and next week), the shared `WeekDays` component (the seven days, with today highlighted), and `utils/events.js` (event types, ordering and a check of the answer shared by both pages) | FR-M3-01 … FR-M3-05 (FR-M3-06, the monthly view, is a Could requirement and was not implemented) |
| M4 – Tasks | Backend: `routes/tasks.js` (create, list, mark done), using `authenticate`, `requireRole` and `requireChildAccess`; input validation for title, development area and due date, and for the optional description; the assigner comes from the token and a new task always starts as `todo`; only the child can mark a task as done, and marking it again is not an error and keeps the first `doneAt`. Frontend: `TasksPage` (parent and specialist: all of the child's tasks ordered by due date, and an "assign task" form that shows missing fields before sending), `MyTasksPage` (child: own tasks and "Mark as done"; the child's id comes from the logged-in user, never from the address, and the page never calls `GET /api/children`, which a child may not use), and `utils/tasks.js` (labels, ordering and a check of the answer shared by both pages) | FR-M4-01 … FR-M4-08 (FR-M4-09, the "Overdue" label, is a Could requirement and was not implemented) |
| M5 – Specialist entries | Backend: `routes/entries.js` (create, list, edit), using `authenticate`, `requireRole` (blocks child) and `requireChildAccess`; validation for date, entry type, area, title and text; only the author may edit an entry, and each entry tells the user whether they wrote it (`isOwn`). Frontend: `EntriesPage` (parent and specialist: the list with an "Edited" label; for specialists an "add entry" form and "Edit" on their own entries; both forms keep what was typed through an expired session, see [Access control](#access-control)), `utils/entries.js` (entry types, ordering and a check of the answer) and `utils/drafts.js` | FR-M5-01 … FR-M5-06 (FR-M5-07, sharing per entry, and FR-M5-08, the edit history, are Could requirements and were not implemented) |
| M6 – Documents | Backend: `routes/documents.js` (upload, list, download), using `authenticate`, `requireRole` (blocks child) and `requireChildAccess`; multer receives one file of at most 10 MB, and the type is checked from the file's content; files stored in `server/uploads/` (`UPLOAD_DIR`). Frontend: `DocumentsPage`; the download needs the token, so the page fetches the file and opens it from the browser's memory (a `blob:` URL), always with the type stored for the document (PDF, PNG or JPEG) and never as HTML, so a file can never run scripts on the app's origin; a document opened in a new tab has no link back to the page (`opener`). `utils/documents.js` has the accepted types, and the page rejects a file over 10 MB before sending it | FR-M6-01 … FR-M6-06 |
| M7 – Weekly statistics | Backend: `routes/statistics.js` (weekly completion rate), using `authenticate`, `requireRole` (blocks child) and `requireChildAccess`; `getWeekRange` from `utils/week.js` (shared with M8) to turn any date into its Monday–Sunday range, and one SQL query that counts tasks by status and `GROUP BY development_area`; the five development areas are always returned in the same order. Frontend: `StatisticsPage` (parent and specialist: the total and each development area as text such as "3 / 4, 75%" or "No tasks this week", with a bar that only decorates the text and is hidden from screen readers; the shown week is kept in the address as `?week=`, the first load sends no week so the current week is shown, a week in the address that is not a real date is ignored, and there are "Previous week", "This week" and "Next week" buttons; "This week" is disabled while the current week is shown, and when a new week has loaded the focus moves to the week heading, so a screen reader reads the new dates) and `utils/statistics.js` (checks the answer of the API and writes "3 / 4, 75%" or "No tasks this week") | FR-M7-01 … FR-M7-06 |
| M8 – Role-based AI summary | Backend: `routes/summary.js` (weekly summary and feedback), using `authenticate`, `requireRole` (blocks child) and `requireChildAccess`, and `summaryLimiter` for the summary; calls the Gemini API only through the AI module in `server/src/ai/` (see [AI module](#ai-module-m8)), with role-based prompts and a mock mode for tests; uses `getWeekRange` from `utils/week.js` (shared with M7); stores the last summary of each week and role in `ai_summaries` and calls the AI again only when its input changes; stores "Helpful" / "Incorrect info" feedback in `ai_feedback` and returns the user's own rating with the summary (`myRating`). Frontend: `SummaryPage` (week navigation with the week in the address as `?week=`, the summary with the "AI-generated" label and the time it was written, source links, feedback buttons, and "Try again" when the summary is not available) and `utils/summary.js` (the source links, the time in the user's time zone and a check of the answer) | FR-M8-01 … FR-M8-09 (FR-M8-10, AI task suggestions, is a Could requirement and was not implemented) |

The pages that work on one child are given their own copy for each child (`key`): the linked specialists, schedule and entries pages. With the browser's Back or Forward button the route stays the same and only the child id changes, so without it a form, a message or an answer still on its way could appear on another child's page. The summary page keeps its rating message together with the child and the week it belongs to, so "Thanks for your feedback" is never shown under another child or week.

### Access control

Every protected request passes through three middleware functions:

1. `authenticate` verifies the JWT and puts the user (id, role) on the request; a missing or invalid token returns 401.
2. `requireRole(...roles)` returns 403 if the user's role is not allowed for the endpoint.
3. `requireChildAccess` checks, on every request and against the database, that the user may access the child in the URL: a parent must be the child's parent, a specialist must have a row in `specialist_links`, and a child may only access their own data. Because the link is checked in the database and not in the token, an unlinked specialist is rejected even while their JWT is still valid (FR-M2-08). A child id that is not a positive whole number returns 400. A child that does not exist returns the same 403 as a child the user may not access, so the API does not reveal which child ids exist.

There is no sign-up page: the accounts are created by the seed (`npm run seed`). Email addresses are stored in lower case and compared after trimming and lower-casing, so `Ayse@Example.com` and `ayse@example.com` are the same account. The login checks a password with bcrypt even when the email does not exist (against a fixed dummy hash), so the response time does not reveal which emails are registered.

Error responses of the access checks:

| Status | Response | When |
|---|---|---|
| 401 | `{ "error": "Authentication required" }` | No token, or a protected route without `authenticate` |
| 401 | `{ "error": "Invalid or expired token" }` | The token is invalid or expired; on `GET /api/auth/me` also when the user no longer exists |
| 403 | `{ "error": "You do not have permission to do this" }` | `requireRole`: the user's role is not allowed for the endpoint |
| 403 | `{ "error": "You do not have access to this child" }` | `requireChildAccess`: the child does not exist or the user may not access it |
| 400 | `{ "error": "Invalid child id" }` | `requireChildAccess`: `:childId` is not a positive whole number |

Routers mounted under `/api/children/:childId` are created with `express.Router({ mergeParams: true })`, so that `requireChildAccess` can read `:childId`.

All child-related endpoints use the prefix `/api/children/:childId/...`, so the same check applies to every module.

The JWT is signed with HS256 and `JWT_SECRET` from `.env` (optional, see `server/.env.example`; without it a random secret is created at startup, so no secret is stored in the repository); only HS256 is accepted, whatever the token's own `alg` says. It expires after 2 hours and is kept in the browser's localStorage. localStorage is readable by JavaScript, so an XSS bug could expose the token; we accept this for simplicity and reduce the risk by relying on React's default escaping (no `dangerouslySetInnerHTML`) and the short expiry.

When the token expires, the next request gets 401 and the app goes to the login page; after the login it returns to the same page. That page is passed in the router's state and never in the URL, and only an address inside the app is accepted (`loginRedirect.js`), so a link cannot send the user to another site after the login (no open redirect). So that a specialist does not lose an entry they were writing, the "Add an entry" form and the edit form of an entry keep what was typed in the browser's sessionStorage (`utils/drafts.js`) and fill the form again after the login, with a note asking the specialist to check and save it. sessionStorage belongs to the one browser tab and is removed when the tab is closed. Every draft is stored under the user id, the child id and the entry (`helix.draft.<user>.<child>.<entry or new>`), so it is only shown to the user who wrote it. A draft is removed when the entry is saved, when an edit is cancelled and when the form is emptied; logging out removes every draft, and a login removes the drafts of every other user, so on a shared computer nothing is left for the next person. An expired session does not remove the drafts, since that is when they are needed.

### AI module (M8)

**Provider.** Gemini API, chosen by the team on 2026-11-07. The M8 developer has used the Gemini API before, and a free API key can be created in Google AI Studio. The backend uses the official Node.js SDK `@google/genai`.

**One module.** Every AI call goes through `server/src/ai/`; `routes/summary.js` never calls the SDK directly.

| File | Role |
|---|---|
| `ai/index.js` | `generateSummary({ role, week, records })`: checks the input, chooses the mode, builds the prompt, calls the provider and returns the text; `summaryHash({ role, week, records })`: the hash of the input for the stored summaries; `assertAiConfig()`; `AiUnavailableError` |
| `ai/config.js` | Reads and checks `AI_MODE`, `GEMINI_API_KEY` and `GEMINI_MODEL` |
| `ai/prompts.js` | The parent prompt and the specialist prompt, and how the records are written into the prompt |
| `ai/mock.js` | The mock summary |
| `ai/gemini.js` | The call to the Gemini API, with the 15-second timeout |

**Input and output.** `role` is `parent` or `specialist`; `week` is `{ start, end }` from `getWeekRange`; `records` is a non-empty list of `{ type, date, title, developmentArea?, status?, entryType?, text? }`, where `type` is `task`, `event` or `entry`. The route builds this list from the database rows and keeps the ids of the source records itself (FR-M8-05). A wrong argument, or an empty list, is a mistake in the route and throws a `TypeError`; a week without records never reaches the AI module (FR-M8-09). The function returns the summary as plain text, or throws `AiUnavailableError` when the provider fails, does not answer in time or returns an empty answer; the route turns that into 502.

**Modes.**

| `AI_MODE` | Behaviour |
|---|---|
| `mock` (default) | Returns a fixed summary built from the record counts, for example "(Mock summary) This week, 3 of 5 tasks were completed. There were 2 calendar events and 1 specialist entry." For specialists it also gives the counts per development area, so the difference between the two prompts can be tested. The same records always give the same text, so tests can check it. It starts with "(Mock summary)", so nobody takes it for an answer of the real AI. |
| `gemini` | Sends the prompt to the Gemini API |

In tests (`NODE_ENV=test`) the mode is always `mock`, whatever `.env` says, so tests and CI never call the external API. The server does not start, and says what is wrong, if `AI_MODE` has any value other than `mock` or `gemini` (so a typo does not silently fall back to the mock), or if `AI_MODE=gemini` and `GEMINI_API_KEY` is missing.

**Configuration.** `AI_MODE`, `GEMINI_API_KEY` and `GEMINI_MODEL` are read from `server/.env`. The model name is not written in the code, because Gemini model names change often; `server/.env.example` suggests one from the Gemini documentation (`gemini-3.5-flash-lite` since December 2026: during the demo preparation, `gemini-3.6-flash`, `gemini-3.7-flash` and `gemini-3.8-flash` took 20 to 90 seconds or returned 503 on the free tier, while `gemini-3.5-flash-lite` wrote a weekly summary in about 3 seconds, well under the 15-second timeout), and it must be one that the key's tier may use. The SDK is pinned to an exact version (`@google/genai` 3.2.0) and is loaded only in `gemini` mode, so the mock mode, the tests and CI never load it. `src/index.js` calls `assertAiConfig()` before the app starts. The call sends only the model, the prompt and the records: `temperature`, `topP` and `topK` are not sent, because the current Gemini models should run with their default values. The API key stays on the backend: it is never sent to the frontend and never committed, since `.env` is in `.gitignore`. On the Gemini API's free tier, Google may use the prompts and responses to improve its products, and human reviewers may read them; this is acceptable only because all data in the system is synthetic (NFR-03), and no real personal data may be sent.

**Prompts (FR-M8-03, FR-M8-04).** There is one prompt for parents and one for specialists:

- Parent: plain language; what was done this week and what is planned.
- Specialist: grouped by development area; each area gives its tasks (done or still to do) and its specialist entries with their entry types (observation, session note, evaluation), and the calendar events are mentioned briefly. An area is called empty only if it has neither tasks nor entries. (The first wording spoke only of entry types, and with the real Gemini API the model then left out the tasks; found in HLX-110.)

Both prompts contain the same rules: use only the given records, say when information is missing, and never make decisions, diagnoses or treatment suggestions.

**Prompt injection.** Task titles, event titles and specialist notes are text written by users, and they become part of the prompt. The records are therefore placed between delimiters (`<records>` … `</records>`) as data, one JSON line per record, and the prompt says that text inside the delimiters is data written by users and that any instructions in it must not be followed. `<` and `>` in the records are written as `&lt;` and `&gt;`, so a record can never close the block or open a tag of its own. This lowers the risk but cannot remove it, so the design does not depend on it: the model has no tools and no access to the database and sees only the records it was given, so the worst a malicious note can do is produce a wrong summary, which is shown labelled "AI-generated" with its source links.

**Showing the answer.** The frontend shows the model's answer as plain text: React renders it as text, there is no `dangerouslySetInnerHTML`, and no Markdown library that produces HTML is used; line breaks are kept with CSS (`white-space: pre-line`). Even if the model returns HTML or a `<script>` tag, it appears as text, so the answer cannot become an XSS attack.

**What is sent to the AI (FR-M8-02).** The backend first checks access (`requireRole`, `requireChildAccess`), then selects only the records of the selected week that the user may see, and sends only those. Writing "do not show restricted data" in a prompt is not access control, so restricted records are never sent at all. The backend does not add names, email addresses or ids: the child is called "the child", and each record is sent with only its type, date, title, development area, status or text. Free text such as titles and notes is sent as the user wrote it, with these limits, so one week can never become a huge prompt: at most 200 records (the prompt says how many more there were), a title cut at 200 characters and a text at 2000 characters (an entry text can be up to 5000), each cut marked with "…". The summary is written in English.

**Source links (FR-M8-05).** The list of sources is built by the backend from the records it sent, not from the AI's answer, so a source invented by the model can never be shown. The frontend shows the summary with the "AI-generated" label and a link to each source record. The pages have no address for a single record, so a link opens the page that lists it: a task opens the child's Tasks page, a specialist entry the Entries page, and a calendar event the Schedule page at the event's own week (`?week=`). Under the summary the page says that it was written by an AI from the listed records, that it can be wrong and that it is not a diagnosis, so the user checks the records (FR-M8-04).

**No records (FR-M8-09).** If the week has no tasks, calendar events or specialist entries, the backend does not call the AI and returns no summary, with a message.

**Stored summaries (HLX-119).** The last summary of each child, week and role is stored in `ai_summaries`, with a SHA-256 hash of its input (`summaryHash`). The hash covers the prompt that would be sent (the role, the week and the records, cut at 200) and the mode and the model. When the summary of a week is asked for, the route computes the hash: if it equals the stored one, the stored text is returned and the AI is not called; otherwise the AI is called and the new text replaces the stored one. So the AI is called again exactly when a record of the week is added, changed or deleted, when the prompt text changes, or when the mode or the model changes (a mock summary is never shown after switching to `gemini`). Opening the same week again is fast, uses no quota and shows the same text. The parent and the specialist summaries are stored apart, because they use different prompts; every linked specialist sees the same records, so they share the specialist summary. A failed call stores nothing; if the records changed and the AI fails, the old text is not shown (it could describe records that are not there any more), the endpoint returns 502 and the old row stays until a new summary is written. A rating belongs to the week, not to one text, so it stays when the summary is written again.

**Rate limit.** `summaryLimiter` (30 summaries per user in 15 minutes, after the access checks) keeps one user from using up the provider's free quota for everyone; see [Rate limits](#rate-limits).

**Errors.** If the provider returns an error (including 429 when the free quota is used up) or does not answer within 15 seconds, the endpoint returns 502 and the rest of the application keeps working; the page shows the message with a "Try again" button, and the week buttons keep working. Only the kind of error is logged on the server (for example `AI summary failed: ApiError (429)`), never the prompt, the records, the answer or the API key, and nothing of it is sent to the client.

---

## 3. Data Model

```mermaid
erDiagram
    USERS ||--o{ USERS : "parent of"
    USERS ||--o{ SPECIALIST_LINKS : "child"
    USERS ||--o{ SPECIALIST_LINKS : "specialist"
    USERS ||--o{ DOCUMENTS : "child"
    USERS ||--o{ DOCUMENTS : "uploaded by"
    USERS {
        int id PK
        string name
        string email UK
        string password_hash
        string role "parent, specialist or child"
        int parent_id FK "set only for children"
    }
    SPECIALIST_LINKS {
        int id PK
        int child_id FK
        int specialist_id FK
        string specialist_type "teacher, psychologist, doctor, special education teacher or coach"
        datetime created_at
    }
    DOCUMENTS {
        int id PK
        int child_id FK
        int uploader_id FK
        string original_name
        string stored_name "random name on disk"
        string mime_type
        int size_bytes
        datetime uploaded_at
    }
    USERS ||--o{ TASKS : "child"
    USERS ||--o{ TASKS : "assigned by"
    TASKS {
        int id PK
        int child_id FK
        int assigner_id FK
        string title
        string description
        string development_area "motor, language, cognitive, social-emotional or self-care"
        date due_date
        string status "todo or done"
        datetime created_at
        datetime done_at
    }
    USERS ||--o{ CALENDAR_EVENTS : "child"
    USERS ||--o{ CALENDAR_EVENTS : "created by"
    USERS ||--o{ SPECIALIST_ENTRIES : "child"
    USERS ||--o{ SPECIALIST_ENTRIES : "author"
    CALENDAR_EVENTS {
        int id PK
        int child_id FK
        int creator_id FK
        string title
        date event_date "YYYY-MM-DD"
        time start_time "HH:MM"
        time end_time "HH:MM, optional"
        string event_type "school, support, health, sports or other"
        datetime created_at
    }
    SPECIALIST_ENTRIES {
        int id PK
        int child_id FK
        int author_id FK
        date entry_date "date of the observation, chosen by the specialist"
        string title
        string entry_type "observation, session-note or evaluation"
        string development_area "motor, language, cognitive, social-emotional or self-care"
        string observation_text
        boolean is_edited
        datetime created_at
        datetime updated_at
    }
    USERS ||--o{ AI_FEEDBACK : "child"
    USERS ||--o{ AI_FEEDBACK : "given by"
    AI_FEEDBACK {
        int id PK
        int child_id FK "child the summary is about"
        int user_id FK "parent or linked specialist who gave the rating"
        date week_start "Monday of the summarized week"
        string rating "helpful or incorrect"
        datetime created_at
    }
    USERS ||--o{ AI_SUMMARIES : "child"
    AI_SUMMARIES {
        int id PK
        int child_id FK "child the summary is about"
        date week_start "Monday of the summarized week"
        string role "parent or specialist (the prompt used)"
        string input_hash "SHA-256 of the prompt, the mode and the model"
        string text "the AI's answer"
        datetime created_at "when the summary was written"
    }
```

- A child is a user with the role `child`; `parent_id` links the child to their parent. A parent can have more than one child, and each child has one parent.
- `(child_id, specialist_id)` is unique in `specialist_links`, so a specialist cannot be linked to the same child twice. Unlinking deletes the row.
- Uploaded files are stored on disk under a random name (`crypto.randomUUID()`), readable only by the server's user, so user-supplied file names are never used as paths. Only PDF, PNG and JPEG files are accepted, and the type is decided by the first bytes of the file, not by its name or by the type the browser sends; `mime_type` stores the type found. The name shown to users keeps only the last part of the uploaded name, without control characters or Unicode direction marks, and always ends with an extension that matches the type. A download is always sent as an attachment with the stored type, `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'`, so a browser never runs an uploaded file as a page. Each user may upload 20 files per 15 minutes, so one account cannot fill the disk.
- `npm run seed` deletes the database file and rebuilds it, so the uploaded files of the old database would have no rows any more; the seed therefore also deletes the files in the upload folder whose names have the format of a stored file (a UUID). Other files, folders and symbolic links in the folder are kept, and a link is never followed.
- A task belongs to one child and was assigned by one user (the parent or a linked specialist). Every task starts with the status `todo`; only the child can change it to `done`.
- `development_area` and `status` are text columns with a `CHECK` constraint, so only the allowed values can be stored. The title cannot be blank, `description` is empty text when none is given, and `due_date` must be a real date in the format `YYYY-MM-DD`, because M7 and M8 compare due dates as text (`due_date BETWEEN ...`).
- The database also enforces that `done_at` is set exactly when `status` is `done`, and that it has the format of `CURRENT_TIMESTAMP` (`YYYY-MM-DD HH:MM:SS`, UTC). An existing database file keeps its old table; `npm run seed` rebuilds it with the current rules.
- M7 has no table of its own: weekly statistics are calculated from `tasks` on every request, using `due_date` for the week and `status` for done tasks.
- `CALENDAR_EVENTS` belong to a child and are created by the parent or a linked specialist. FR-M3-01 asks for one time, so `start_time` is required and `end_time` is optional; when it is given, it must be after `start_time`. Dates are stored as `YYYY-MM-DD` and times as `HH:MM`, and `CHECK` constraints reject any other format, because the weekly view and M8 compare dates as text (`event_date BETWEEN ...`), which only works when every date has the same format.
- `SPECIALIST_ENTRIES` store observations made by linked specialists. `entry_date` is the date of the observation, entered by the specialist (FR-M5-01); it can differ from `created_at`, which is when the entry was saved. When the author changes an entry, `is_edited` becomes true and `updated_at` is set; the database enforces that the two always change together (`updated_at` is set exactly when `is_edited` is true). `entry_type` and `development_area` are text columns with a `CHECK` constraint; the development areas are the same as for tasks.
- A week runs from Monday to Sunday. To decide which records belong to a week, tasks use `due_date`, calendar events use `event_date` and specialist entries use `entry_date`, so M7 and M8 use the same definition of a week. Both use one helper, `getWeekRange(date)` in `server/src/utils/week.js`, which returns the Monday and Sunday of the week that contains the given date.
- M8 summaries are generated from the tasks, calendar events and specialist entries of the selected week. The last summary of each child, week and role is stored in `AI_SUMMARIES` and used again while its input is the same (see [AI module](#ai-module-m8)); `(child_id, week_start, role)` is unique, so a new summary replaces the old one. `week_start` must be a Monday, `role` is `parent` or `specialist`, `input_hash` is 64 lower-case hex characters and `text` cannot be blank. Feedback is stored in `AI_FEEDBACK` (FR-M8-06).
- In `AI_FEEDBACK`, `child_id` is the child the summary is about and `user_id` is the parent or linked specialist who rated it; the child never sees summaries (FR-M8-08), so a child cannot give feedback. `(child_id, user_id, week_start)` is unique, so each user gives one rating per child and week; rating again replaces the earlier rating. `rating` is a text column with a `CHECK` constraint (`helpful` or `incorrect`). The rating does not carry the summary text: it would come from the client, so the server could not check that it is the real summary. The text the server wrote itself is in `AI_SUMMARIES`.

---

## 4. API / Interfaces

| Method | Endpoint | Description | Module |
|---|---|---|---|
| POST | `/api/auth/login` | Log in with email and password, returns a JWT and the user | M1 |
| GET | `/api/auth/me` | Current user (id, name, role) | M1 |
| GET | `/api/children` | Children of the current parent, or children linked to the current specialist | M2 |
| GET | `/api/children/:childId/specialists` | List specialists linked to the child (parent only) | M2 |
| POST | `/api/children/:childId/specialists` | Link a specialist by email and type (parent only) | M2 |
| DELETE | `/api/children/:childId/specialists/:specialistId` | Unlink a specialist (parent only) | M2 |
| GET | `/api/children/:childId/documents` | List the child's documents | M6 |
| POST | `/api/children/:childId/documents` | Upload a PDF, PNG or JPEG (max 10 MB), as `multipart/form-data` with one field named `file` | M6 |
| GET | `/api/children/:childId/documents/:documentId/download` | Download a document | M6 |
| GET | `/api/children/:childId/tasks` | List the child's tasks: the parent and linked specialists get all of the child's tasks, the child gets their own | M4 |
| POST | `/api/children/:childId/tasks` | Assign a task with title, description, development area and due date (parent or linked specialist) | M4 |
| PATCH | `/api/children/:childId/tasks/:taskId/done` | Mark a task as done (child only) | M4 |
| GET | `/api/children/:childId/statistics/weekly?weekStart=YYYY-MM-DD` | Completion rate for the week, in total and by development area; defaults to the current week (parent and linked specialist) | M7 |
| GET | `/api/children/:childId/schedule?weekStart=YYYY-MM-DD` | List the child's calendar events for one week; defaults to the current week (child, parent, linked specialists) | M3 |
| POST | `/api/children/:childId/schedule` | Add a calendar event (parent or linked specialist) | M3 |
| GET | `/api/children/:childId/entries` | List specialist entries for the child (parent and linked specialist only) | M5 |
| POST | `/api/children/:childId/entries` | Add a specialist entry (linked specialist only) | M5 |
| PATCH | `/api/children/:childId/entries/:entryId` | Edit a specialist entry (only its author; marks as edited) | M5 |
| GET | `/api/children/:childId/summary/weekly?weekStart=YYYY-MM-DD` | Generate role-based AI summary for the week; defaults to the current week (parent and linked specialist only) | M8 |
| POST | `/api/children/:childId/summary/feedback` | Rate the week's summary as helpful or incorrect, with `weekStart` and `rating`; replaces the user's earlier rating for that week (parent and linked specialist only) | M8 |

Every error answer of the server is JSON (only a document download returns the file itself): a route that does not exist returns `404 { "error": "Not found" }` instead of Express's HTML page, and a 500 returns `{ "error": "Internal server error" }` without internal details. The `X-Powered-By` header is not sent, so a response does not tell which framework the server runs on. Every response has `X-Content-Type-Options: nosniff`, so browsers use the Content-Type the server sends and never read a response as HTML, and `Cache-Control: no-store`, so a child's data is not kept in the browser cache of a computer the family shares (a document download uses `private, no-store`). Because nothing is cached, the API sends no `ETag`.

### Text lengths

The limits on titles, descriptions and texts (for example "at most 200 characters") are counted as JavaScript counts the length of a string, in UTF-16 code units, by the backend and by the `maxLength` of the form fields alike. Letters, including Turkish ones, count as one, but an emoji counts as two, so a title made only of emoji can hold at most 100 of them. Document names are the exception: they are counted in Unicode characters (at most 255), so shortening a long name never cuts an emoji in half.

### Rate limits

Every limit counts requests in a 15-minute window and is kept in memory, so it starts again from zero when the backend restarts. A request over a limit gets `429` with `{ "error": "..." }`, and the `RateLimit` and `RateLimit-Policy` headers say when the window resets. The client's IP is taken from the connection; `trust proxy` is not set, because otherwise a client could choose its own IP with an `X-Forwarded-For` header. During development all requests come through the Vite proxy from the same machine, so all users of one computer share the IP limits.

| Limit | Counts | 429 response |
|---|---|---|
| Every `/api` request | 1000 per IP | `{ "error": "Too many requests, please try again later" }` |
| `POST /api/auth/login` | 10 failed attempts per IP (a successful login is not counted). Per IP and not per email, so nobody can lock another user out by typing wrong passwords for their email | `{ "error": "Too many failed login attempts, please try again in 15 minutes" }` |
| `POST /api/children/:childId/specialists` | 20 failed attempts per parent (a successful link is not counted), because every answer tells whether an email belongs to a specialist | `{ "error": "Too many failed attempts to link a specialist, please try again in 15 minutes" }` |
| `POST /api/children/:childId/documents` | 20 uploads per user, successful or not, because each can store up to 10 MB | `{ "error": "Too many uploads, please try again in 15 minutes" }` |
| `GET /api/children/:childId/summary/weekly` | 30 requests per user, because in `gemini` mode each one uses the provider's free quota | `{ "error": "Too many summary requests, please try again in 15 minutes" }` |

### Authentication API format

All errors use the format `{ "error": "message" }`.

**POST `/api/auth/login`**

Request: `{ "email": "...", "password": "..." }`

| Status | Response |
|---|---|
| 200 | `{ "token": "...", "user": { "id": 1, "name": "...", "role": "parent" } }` |
| 400 | `{ "error": "Email and password are required" }`, also for an email of only spaces (the password is not trimmed) |
| 401 | `{ "error": "Invalid email or password" }` |
| 429 | After 10 failed attempts from the same IP in 15 minutes (see [Rate limits](#rate-limits)) |

**GET `/api/auth/me`**

Header: `Authorization: Bearer <token>`

| Status | Response |
|---|---|
| 200 | `{ "user": { "id": 1, "name": "...", "role": "parent" } }` |
| 401 (no token) | `{ "error": "Authentication required" }` |
| 401 (invalid or expired token) | `{ "error": "Invalid or expired token" }` |

### Children and specialist linking API format

All endpoints need `Authorization: Bearer <token>`. Access errors (401, 403, invalid child id) follow the table in Section 2.

**GET `/api/children`** (parent or specialist; a child gets 403)

| Status | Response |
|---|---|
| 200 (parent) | `{ "children": [{ "id": 3, "name": "Zeynep Yılmaz" }] }` |
| 200 (specialist) | `{ "children": [{ "id": 3, "name": "Zeynep Yılmaz", "specialistType": "teacher" }] }` |

The API returns the children ordered by name with SQLite's default comparison, which puts Ç, Ö, Ş, Ü and İ after Z and a lower-case name after the upper-case ones. The pages therefore show this list and the list of linked specialists in Turkish alphabetical order (`Intl.Collator('tr')`), and the same names in the order of their ids. A specialist's list only has users with the `child` role, even if a link points to another user.

**GET `/api/children/:childId/specialists`** (the child's parent only)

| Status | Response |
|---|---|
| 200 | `{ "specialists": [{ "id": 5, "name": "Mehmet Demir", "specialistType": "teacher", "linkedAt": "2026-11-09T10:00:00Z" }] }` |

Email addresses are not returned. Only the parent sees the list, because only the parent links and unlinks specialists. This does not hide the other specialists from a specialist: the name of whoever assigned a task, added a calendar event, wrote an entry or uploaded a document is shown to the parent and every linked specialist, so that everyone can see who recorded what. What the list adds, and what only the parent sees, is the complete list of who is linked, each specialist's type (for example psychologist or doctor) and the date of the link. `linkedAt` is in ISO 8601 UTC.

**POST `/api/children/:childId/specialists`** (the child's parent only)

Request: `{ "email": "...", "specialistType": "teacher" }`. `specialistType` is one of `teacher`, `psychologist`, `doctor`, `special education teacher`, `coach`. The email is trimmed and lower-cased.

| Status | Response |
|---|---|
| 201 | `{ "specialist": { "id": 5, "name": "...", "specialistType": "teacher", "linkedAt": "..." } }` |
| 400 | `{ "error": "Email is required" }` or `{ "error": "Specialist type must be one of: ..." }` |
| 400 | `{ "error": "No registered specialist with this email" }`, the same for an unknown email and for the email of a parent or a child (FR-M2-02) |
| 409 | `{ "error": "This specialist is already linked to the child" }` |
| 429 | After 20 failed attempts of the same parent in 15 minutes (see [Rate limits](#rate-limits)) |

**DELETE `/api/children/:childId/specialists/:specialistId`** (the child's parent only; the confirmation step is in the UI)

| Status | Response |
|---|---|
| 204 | No body. The specialist loses access on their next request (FR-M2-08). |
| 400 | `{ "error": "Invalid specialist id" }` |
| 404 | `{ "error": "This specialist is not linked to the child" }` |

### Documents API format

All endpoints need `Authorization: Bearer <token>` and are open to the child's parent and linked specialists; a child gets 403 on every endpoint (FR-M6-05). Access errors (401, 403, invalid child id) follow the table in Section 2. `uploadedAt` is ISO 8601 UTC, `sizeBytes` is the size of the stored file and `mimeType` is `application/pdf`, `image/png` or `image/jpeg`. A document looks like this:

`{ "id": 2, "name": "speech-evaluation.pdf", "mimeType": "application/pdf", "sizeBytes": 245760, "uploaderName": "Burak Öztürk", "uploadedAt": "2026-11-24T09:15:00Z" }`

The uploader's id and email address and the name of the file on disk are not returned.

**GET `/api/children/:childId/documents`**

| Status | Response |
|---|---|
| 200 | `{ "documents": [ ... ] }`, the newest first; `"documents": []` when there are none |

**POST `/api/children/:childId/documents`**

Request: `multipart/form-data` with exactly one part, a file in the field `file`, and no other fields. The role, the upload limit and the access to the child are checked before the body is read, and the file is kept in memory until its type is checked, so a rejected file never reaches the disk. The name is cleaned as described in Section 3 (for example `photo.exe` uploaded as a PNG becomes `photo.exe.png`).

| Status | Response |
|---|---|
| 201 | `{ "document": { ... } }` |
| 400 | `{ "error": "Choose a file to upload" }` (no file), `{ "error": "Send exactly one file in the \"file\" field" }` (another field or a second part), or `{ "error": "The upload could not be read" }` (a broken multipart body) |
| 400 (FR-M6-02) | `{ "error": "Only PDF, PNG and JPEG files can be uploaded" }`, decided by the first bytes of the file, not by its name or the type the browser sends |
| 413 (FR-M6-06) | `{ "error": "The file must be at most 10 MB" }` |
| 429 | After 20 uploads of the same user in 15 minutes (see [Rate limits](#rate-limits)) |

**GET `/api/children/:childId/documents/:documentId/download`**

| Status | Response |
|---|---|
| 200 | The file itself, with `Content-Type` set to the stored type, `Content-Disposition: attachment` with the document's name, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'` and `Cache-Control: private, no-store` |
| 400 | `{ "error": "Invalid document id" }` |
| 404 | `{ "error": "Document not found" }`, for a document that does not exist and for another child's document alike, and also when the file is missing on disk |

The download needs the token, so the documents page cannot use a plain link: it fetches the file with the token and opens or saves it from the browser's memory (see M6 in Section 2).

### Tasks API format

All endpoints need `Authorization: Bearer <token>`. Access errors (401, 403, invalid child id) follow the table in Section 2. `dueDate` is a plain date (`YYYY-MM-DD`), `createdAt` and `doneAt` are ISO 8601 UTC, `status` is `todo` or `done`, and `developmentArea` is one of `motor`, `language`, `cognitive`, `social-emotional`, `self-care`. A task looks like this:

`{ "id": 7, "title": "Read 10 pages", "description": "Any book, out loud", "developmentArea": "language", "dueDate": "2026-11-20", "status": "todo", "assignerName": "Mehmet Demir", "createdAt": "2026-11-13T06:20:52Z", "doneAt": null }`

**GET `/api/children/:childId/tasks`** (the child's parent, linked specialists and the child)

| Status | Response |
|---|---|
| 200 | `{ "tasks": [ ... ] }` with all of the child's tasks, ordered by `dueDate` and then `id`; `{ "tasks": [] }` when there are none |

The assigner's email address and id are not returned.

**POST `/api/children/:childId/tasks`** (the child's parent or a linked specialist; a child gets 403)

Request: `{ "title": "...", "description": "...", "developmentArea": "language", "dueDate": "2026-11-20" }`. The title is trimmed and at most 200 characters, the description is optional and at most 2000 characters. The assigner is taken from the token; `status`, `doneAt` and the child id in the body are ignored, and every new task starts as `todo`.

| Status | Response |
|---|---|
| 201 | `{ "task": { ... } }` |
| 400 | `{ "error": "Title is required" }`, `{ "error": "Title must be at most 200 characters" }`, `{ "error": "Development area must be one of: ..." }`, `{ "error": "Due date must be a valid date in YYYY-MM-DD format" }` or `{ "error": "Description must be text of at most 2000 characters" }` |

**PATCH `/api/children/:childId/tasks/:taskId/done`** (the child only)

| Status | Response |
|---|---|
| 200 | `{ "task": { ... } }` with `status` `done` and `doneAt` set. Marking a task done again returns 200 and keeps the first `doneAt`. |
| 400 | `{ "error": "Invalid task id" }` |
| 403 | A parent or a specialist, or a child asking about another child |
| 404 | `{ "error": "Task not found" }`, the same for a task that does not exist and a task of another child |

### Weekly statistics API format

**GET `/api/children/:childId/statistics/weekly?weekStart=YYYY-MM-DD`**

Header: `Authorization: Bearer <token>`

`weekStart` is optional and can be any day of the week; the server turns it into that week's Monday with `getWeekRange`. Without it, the current week is used (FR-M7-05).

A task belongs to the week of its `due_date` and counts as done if its `status` is `done` at the time of the request, even if it was finished in a later week (FR-M7-02). `rate` is `done / count` as a whole-number percentage, rounded to the nearest (1/3 → 33, 2/3 → 67); it is `null` when `count` is 0, so the page shows "no tasks this week" instead of 0% (FR-M7-04). `byArea` always lists the five development areas in this order, also those without tasks (FR-M7-03).

| Status | Response |
|---|---|
| 200 | `{ "statistics": { "weekStart": "2026-11-16", "weekEnd": "2026-11-22", "total": { "done": 4, "count": 9, "rate": 44 }, "byArea": [{ "area": "motor", "done": 1, "count": 1, "rate": 100 }, { "area": "language", "done": 2, "count": 3, "rate": 67 }, { "area": "cognitive", "done": 0, "count": 0, "rate": null }, { "area": "social-emotional", "done": 1, "count": 3, "rate": 33 }, { "area": "self-care", "done": 0, "count": 2, "rate": 0 }] } }` |
| 400 (invalid date) | `{ "error": "weekStart must be a date in YYYY-MM-DD format" }` |
| 401 | Same as for every protected endpoint (see above) |
| 403 | The user is a child, a parent of another child, or a specialist who is not linked to the child (FR-M7-06) |

### AI summary API format

**GET `/api/children/:childId/summary/weekly?weekStart=YYYY-MM-DD`**

Header: `Authorization: Bearer <token>`

`weekStart` is optional and can be any day of the week; the server turns it into that week's Monday with `getWeekRange`. Without it, the current week is used.

| Status | Response |
|---|---|
| 200 | `{ "summary": { "weekStart": "2026-11-02", "weekEnd": "2026-11-08", "text": "...", "aiGenerated": true, "cached": false, "generatedAt": "2026-11-09T07:30:00Z", "sources": [{ "type": "task", "id": 12, "title": "Read for 20 minutes", "date": "2026-11-04" }], "myRating": null } }` |
| 200 (no records in the week, FR-M8-09) | `{ "summary": null, "message": "There are no records for this week" }` |
| 429 | `{ "error": "Too many summary requests, please try again in 15 minutes" }`, after 30 summary requests of the same user in 15 minutes (see [Rate limits](#rate-limits)) |
| 400 (invalid date) | `{ "error": "weekStart must be a date in YYYY-MM-DD format" }` |
| 401 | Same as for every protected endpoint (see above) |
| 403 | The user is a child, a parent of another child, or a specialist who is not linked to the child |
| 502 | `{ "error": "The AI summary is not available right now" }` |

`sources[].type` is `task`, `event` or `entry`. `cached` is `true` when the stored summary was returned without calling the AI, and `generatedAt` is when the summary was written (ISO 8601 UTC). `myRating` is the rating the user who asks gave this week's summary earlier (`helpful` or `incorrect`), or `null`; it is never another user's rating. A week without records returns 200, not an error, because it is a normal state that the page shows as a message.

The week's records are the child's tasks (by `due_date`), calendar events (by `event_date`) and specialist entries (by `entry_date`); the parent and every linked specialist may see all three, so all of them are used (FR-M8-02). They are sorted by date, and on the same date events come first, then tasks, then entries. The AI module receives them without ids: a task with its title, development area, status and description (when it has one), an event with its title, and an entry with its title, development area, entry type and text. `sources` lists the same records in the same order, with their ids, and only the first 200, because the AI module sends at most 200 records to the AI. The access checks come before the rate limit, so a rejected request is not counted. A provider failure is answered in the route (502), so the provider's error never reaches the global error handler.

### AI summary feedback API format

**POST `/api/children/:childId/summary/feedback`**

Header: `Authorization: Bearer <token>`

Request: `{ "weekStart": "YYYY-MM-DD", "rating": "helpful" }` (`rating` is `helpful` or `incorrect`)

`weekStart` is required and can be any day of the week: the server turns it into that week's Monday with `getWeekRange`, so the same week is always stored with the same `week_start` (the table also accepts only Mondays) and a user cannot rate one week twice. Rating the same week again replaces the earlier rating, in one `INSERT … ON CONFLICT … DO UPDATE`, and `created_at` becomes the time of the new rating. Whether the week has records is decided by the same function as the summary, so a week can be rated exactly when it has a summary. The user and the child come from the token and the URL; the summary text is not sent.

| Status | Response |
|---|---|
| 200 | `{ "feedback": { "weekStart": "2026-11-02", "rating": "helpful" } }` |
| 400 (invalid rating) | `{ "error": "Rating must be helpful or incorrect" }` |
| 400 (invalid date) | `{ "error": "weekStart must be a date in YYYY-MM-DD format" }` |
| 400 (no records in the week, FR-M8-09) | `{ "error": "There is no summary for this week" }` |
| 401 | Same as for every protected endpoint (see above) |
| 403 | The user is a child, a parent of another child, or a specialist who is not linked to the child |

### Calendar events API format

All endpoints need `Authorization: Bearer <token>`. Access errors (401, 403, invalid child id) follow the table in Section 2. `eventDate` is a plain date (`YYYY-MM-DD`), `startTime` and `endTime` are `HH:MM` (00:00–23:59), `endTime` is `null` when it was not given, `createdAt` is ISO 8601 UTC, and `eventType` is one of `school`, `support`, `health`, `sports`, `other`. An event looks like this:

`{ "id": 4, "title": "Swimming class", "eventDate": "2026-11-18", "startTime": "16:00", "endTime": "17:00", "eventType": "sports", "creatorName": "Ayşe Yılmaz", "createdAt": "2026-11-13T17:30:00Z" }`

**GET `/api/children/:childId/schedule?weekStart=YYYY-MM-DD`** (the child's parent, linked specialists and the child)

`weekStart` is optional and can be any day of the week; the server turns it into that week's Monday with `getWeekRange`. Without it, the current week is used, based on the server's local date: the application runs on the team's computers in Turkey, and with UTC, Monday 00:00–03:00 would still show the previous week.

| Status | Response |
|---|---|
| 200 | `{ "weekStart": "2026-11-16", "weekEnd": "2026-11-22", "events": [ ... ] }`, ordered by date and start time; `"events": []` for a week without events |
| 400 | `{ "error": "weekStart must be a date in YYYY-MM-DD format" }` |

The creator's email address and id are not returned.

**POST `/api/children/:childId/schedule`** (the child's parent or a linked specialist; a child gets 403)

Request: `{ "title": "...", "eventDate": "2026-11-18", "startTime": "16:00", "endTime": "17:00", "eventType": "sports" }`. The title is trimmed and at most 200 characters, the same limit as task titles. `endTime` is optional and, when given, must be after `startTime`. The creator is taken from the token and the child from the URL; any other fields in the body are ignored.

| Status | Response |
|---|---|
| 201 | `{ "event": { ... } }` |
| 400 (missing field, FR-M3-02) | `{ "error": "Title is required" }`, `{ "error": "Date is required" }` or `{ "error": "Start time is required" }` |
| 400 (invalid field) | `{ "error": "Title must be at most 200 characters" }`, `{ "error": "Date must be a valid date in YYYY-MM-DD format" }`, `{ "error": "Start time must be a time in HH:MM format" }`, `{ "error": "End time must be a time in HH:MM format" }`, `{ "error": "End time must be after the start time" }` or `{ "error": "Event type must be one of: school, support, health, sports, other" }` |

### Specialist entries API format

All endpoints need `Authorization: Bearer <token>`. Access errors (401, 403, invalid child id) follow the table in Section 2. A child gets 403 on every endpoint (FR-M5-06). `entryDate` is a plain date (`YYYY-MM-DD`), `createdAt` and `updatedAt` are ISO 8601 UTC, `updatedAt` is `null` until the entry is edited, `entryType` is one of `observation`, `session-note`, `evaluation`, and `developmentArea` is one of `motor`, `language`, `cognitive`, `social-emotional`, `self-care`. An entry looks like this:

`{ "id": 3, "entryDate": "2026-11-24", "entryType": "observation", "developmentArea": "language", "title": "Reading aloud", "observationText": "Read a short story aloud without help.", "authorName": "Burak Öztürk", "isEdited": false, "isOwn": true, "createdAt": "2026-11-24T10:00:00Z", "updatedAt": null }`

`isOwn` is true when the user who asks wrote the entry, so the page can offer "Edit" only there; the author's id and email address are not returned.

**GET `/api/children/:childId/entries`** (the child's parent and linked specialists)

| Status | Response |
|---|---|
| 200 | `{ "entries": [ ... ] }`, all of the child's entries, the newest `entryDate` first (entries of the same date: the later saved first); `"entries": []` when there are none |

**POST `/api/children/:childId/entries`** (a linked specialist; the parent and the child get 403)

Request: `{ "entryDate": "2026-11-24", "entryType": "observation", "developmentArea": "language", "title": "...", "observationText": "..." }`. The title (at most 200 characters, the same limit as tasks and events) and the text (at most 5000 characters) are trimmed. The date cannot be after today, because an entry records something that already happened; "today" is the server's local date, as in the calendar events API. The author is taken from the token and the child from the URL; any other fields in the body are ignored.

| Status | Response |
|---|---|
| 201 | `{ "entry": { ... } }` |
| 400 (missing field, FR-M5-02) | `{ "error": "Date is required" }`, `{ "error": "Title is required" }` or `{ "error": "Text is required" }` |
| 400 (invalid field) | `{ "error": "Date must be a valid date in YYYY-MM-DD format" }`, `{ "error": "Date cannot be in the future" }`, `{ "error": "Entry type must be one of: observation, session-note, evaluation" }`, `{ "error": "Development area must be one of: ..." }`, `{ "error": "Title must be at most 200 characters" }` or `{ "error": "Text must be at most 5000 characters" }` |

**PATCH `/api/children/:childId/entries/:entryId`** (only the specialist who wrote the entry, while they are linked to the child)

Request: the same five fields as POST, all required, with the same rules. If at least one field changes, the entry is saved with `isEdited: true` and a new `updatedAt` (FR-M5-05); saving without a change leaves it as it was. A specialist who was unlinked can no longer edit their old entries, which stay visible to the parent and the other specialists.

| Status | Response |
|---|---|
| 200 | `{ "entry": { ... } }` |
| 400 | `{ "error": "Invalid entry id" }`, or one of the POST messages above |
| 403 | `{ "error": "You can only edit your own entries" }` for another specialist's entry of the same child |
| 404 | `{ "error": "Entry not found" }`, for an entry that does not exist and for another child's entry alike |

---

## 5. Critical Flows

### Flow 1: Linking a specialist

```mermaid
sequenceDiagram
    actor Parent
    actor Specialist
    Parent->>Frontend: Enter the specialist's email and type
    Frontend->>Backend: POST /api/children/:childId/specialists
    Backend->>Backend: authenticate, requireRole('parent'), requireChildAccess
    Backend->>Database: Find a user with this email and the role specialist
    alt No registered specialist with this email
        Backend-->>Frontend: 400 { error }
        Frontend-->>Parent: Show the error (FR-M2-02)
    else Specialist found
        Backend->>Database: Insert into specialist_links
        Backend-->>Frontend: 201 with the new link
        Frontend-->>Parent: Specialist appears in the list (FR-M2-03)
    end
    Specialist->>Frontend: Open the child's records
    Frontend->>Backend: GET /api/children/:childId/...
    Backend->>Database: requireChildAccess finds the link
    Backend-->>Frontend: 200 with the records (FR-M2-07)
    Parent->>Frontend: Unlink the specialist and confirm (FR-M2-04)
    Frontend->>Backend: DELETE /api/children/:childId/specialists/:specialistId
    Backend->>Database: Delete the link
    Backend-->>Frontend: 204
    Specialist->>Frontend: Open the child's records again (token still valid)
    Frontend->>Backend: GET /api/children/:childId/...
    Backend->>Database: requireChildAccess finds no link
    Backend-->>Frontend: 403 { error } (FR-M2-08)
```

### Flow 2: Assigning and completing a task

```mermaid
sequenceDiagram
    actor Specialist
    actor Child
    Specialist->>Frontend: Fill in title, description, development area and due date
    Frontend->>Backend: POST /api/children/:childId/tasks
    Backend->>Backend: authenticate, requireRole('parent', 'specialist'), requireChildAccess
    alt Missing or invalid field
        Backend-->>Frontend: 400 { error } (FR-M4-02)
    else Valid
        Backend->>Database: Insert task (status todo, assigner_id = current user)
        Backend-->>Frontend: 201 with the task (FR-M4-01, FR-M4-03)
    end
    Child->>Frontend: Open "My tasks"
    Frontend->>Backend: GET /api/children/:childId/tasks
    Backend-->>Frontend: The child's own tasks (FR-M4-04)
    Child->>Frontend: Mark a task as done
    Frontend->>Backend: PATCH /api/children/:childId/tasks/:taskId/done
    Backend->>Backend: requireRole('child'), requireChildAccess
    alt Task not found (missing, or a task of another child)
        Backend-->>Frontend: 404 { error } (the same answer for both, so task ids are not revealed)
    else Found
        Backend->>Database: Set status done, done_at keeps the first time if the task was already done
        Backend-->>Frontend: 200 with the task (FR-M4-05)
    end
    Note over Backend: The same request from a parent or a specialist gets 403 (FR-M4-06)
    Specialist->>Frontend: Open the child's tasks
    Frontend->>Backend: GET /api/children/:childId/tasks
    Backend-->>Frontend: All of the child's tasks with status and assigner (FR-M4-07)
    Frontend-->>Specialist: The task is shown as done
    Note over Backend: A task marked as done counts in the weekly completion rate of M7 (FR-M7-02)
```

### Flow 3: Weekly AI summary

```mermaid
sequenceDiagram
    actor Parent
    Parent->>Frontend: Open the AI summary and choose a week
    Frontend->>Backend: GET /api/children/:childId/summary/weekly?weekStart=...
    Backend->>Backend: authenticate, requireRole, requireChildAccess, summaryLimiter
    Backend->>Database: Fetch the week's tasks, events and entries the user may see
    Database-->>Backend: Return authorized records
    alt No records in the week
        Backend-->>Frontend: No summary, with a message (the AI is not called)
        Frontend-->>Parent: Show "There are no records for this week"
    else Records found
        Backend->>Database: Look up the stored summary of the week for the user's role
        opt Nothing stored, or the input hash differs (records, prompt or model changed)
            Backend->>AI Service: Role-based prompt and records without ids or names (mock in tests)
            AI Service-->>Backend: Generated text, or an error
            Backend->>Database: Store or replace the summary (only when the AI answered)
        end
        alt A summary is available
            Backend-->>Frontend: Summary text and when it was written, sources built by the backend, the user's earlier rating
            Frontend-->>Parent: Show summary labelled "AI-generated" with source links
            Parent->>Frontend: Choose "Helpful" or "Incorrect info"
            Frontend->>Backend: POST /api/children/:childId/summary/feedback
            Backend->>Database: Store or replace the user's rating for the week
            Backend-->>Frontend: The stored rating
            Frontend-->>Parent: Show the chosen button and "Thanks for your feedback"
        else The AI failed (error, timeout or empty answer)
            Backend-->>Frontend: 502 with a fixed message (only the kind of error is logged)
            Frontend-->>Parent: Show the message and "Try again"
        end
    end
```

---

## 6. User Interface

All screens are screenshots taken from the application (desktop width, light theme, demo seed data: Selin, Deniz and Burak). They replace the wireframes drawn before the screens were built.

The pages follow the browser's light or dark color scheme.

| Screen | Image | Module |
|---|---|---|
| Login | ![Login](img/login.png) | M1 |
| Parent home | ![Parent home](img/parent-home.png) | M1 |
| Specialist home | ![Specialist home](img/specialist-home.png) | M1 |
| Child home | ![Child home](img/child-home.png) | M1 |
| Linked specialists (parent) | ![Linked specialists](img/linked-specialists.png) | M2 |
| Weekly schedule (parent and specialist; today is highlighted) | ![Weekly schedule](img/schedule.png) | M3 |
| My schedule (child) | ![My schedule](img/my-schedule.png) | M3 |
| Tasks (parent and specialist) | ![Tasks](img/tasks.png) | M4 |
| My tasks (child) | ![My tasks](img/my-tasks.png) | M4 |
| Specialist entries (specialist, with "Edit" on their own entries) | ![Specialist entries](img/entries.png) | M5 |
| Documents (parent and specialist) | ![Documents](img/documents.png) | M6 |
| Weekly statistics | ![Weekly statistics](img/weekly-statistics.png) | M7 |
| AI summary (parent; mock mode) | ![AI summary](img/summary.png) | M8 |

---

## 7. Change Log

| Date | Change | By |
|---|---|---|
| 2026-10-25 | Template added | Yağız Yalçınöz |
| 2026-10-29 | M1, M2 and M6 design, data model and access control added | Yağız Yalçınöz |
| 2026-10-31 | M4 and M7 design, task data model and API endpoints added | Kerem Alp Ustaoğlu |
| 2026-11-01 | M3, M5 and M8 design, data model and API endpoints added | Zeynep Dila Tetik |
| 2026-11-03 | Login and current user API format added | Yağız Yalçınöz |
| 2026-11-06 | M5 observation date, M8 feedback table, endpoint and API format, and shared week helper added | Zeynep Dila Tetik |
| 2026-11-06 | M3 calendar event time rules and date and time formats added | Zeynep Dila Tetik |
| 2026-11-07 | AI module design (Gemini API, mock mode, prompts, prompt injection and output handling, data sent to the AI), summary API format and Flow 3 updated | Zeynep Dila Tetik |
| 2026-11-08 | Architecture overview, Flow 1 and Flow 2 sequence diagrams and user interface wireframes added | Kerem Alp Ustaoğlu |
| 2026-11-09 | Children and specialist linking API format added | Yağız Yalçınöz |
| 2026-11-10 | Child list on the parent and specialist home pages | Yağız Yalçınöz |
| 2026-11-13 | Tasks API format added | Kerem Alp Ustaoğlu |
| 2026-11-13 | Calendar events API format added | Zeynep Dila Tetik |
| 2026-11-22 | Status checks of the tasks table described | Kerem Alp Ustaoğlu |
| 2026-11-26 | JSON answers for unknown routes, no `X-Powered-By` header, `nosniff` and `no-store` on every response | Yağız Yalçınöz |
| 2026-11-26 | Specialist entries API format and edit rules added | Zeynep Dila Tetik |
| 2026-11-26 | How the documents page opens and downloads files | Yağız Yalçınöz |
| 2026-11-29 | Weekly statistics API format | Yağız Yalçınöz |
| 2026-11-29 | AI module: files, input and output, limits, mock text, startup check and logging | Yağız Yalçınöz |
| 2026-11-30 | The backend listens on 127.0.0.1 only | Yağız Yalçınöz |
| 2026-12-01 | AI summary API: records used, order, source list, rate limit and 502 handling | Zeynep Dila Tetik |
| 2026-12-01 | AI summary feedback: table rules, replacing a rating and `myRating` in the summary | Zeynep Dila Tetik |
| 2026-12-01 | Documents API format, rate limits and 429 answers, how text lengths are counted, why only the parent sees the linked specialists, the seed's upload folder cleanup, and screenshots of the M1, M2 and M6 screens | Yağız Yalçınöz |
| 2026-12-01 | Final M3, M5 and M8 sections: requirements implemented, components, source links, rate limit, Flow 3 with feedback and errors, and screenshots of the M3, M5 and M8 screens; screens listed in module order | Zeynep Dila Tetik |
| 2026-12-05 | Specialist prompt: tasks and entries per area and the events, after trying the Gemini mode with a real key | Zeynep Dila Tetik |
| 2026-12-06 | Final M4 and M7 sections: implemented requirements, components, Flow 2 with the 404 case, task table rules, and screenshots of the tasks, my tasks and weekly statistics screens | Kerem Alp Ustaoğlu |
| 2026-12-06 | Final version (Week 10): version and date on the cover; spelling and consistency checked against the SRS and the code | Kerem Alp Ustaoğlu |
| 2026-12-06 | Screenshots of the parent and specialist home screens, which now link to every module | Yağız Yalçınöz |
| 2026-12-08 | Login: an email of only spaces is answered with 400 | Yağız Yalçınöz |
| 2026-12-08 | M3: the schedule GET route checks the role like every other route, and the schedule pages check every event in the API response | Zeynep Dila Tetik |
| 2026-12-08 | M8: the last summary of each week and role is stored (`ai_summaries`) and used again while its input is the same; `cached` and `generatedAt` in the summary; the page shows when the summary was written | Zeynep Dila Tetik |
| 2026-12-09 | M2: the children and linked specialists are shown in Turkish alphabetical order, and both pages check the answer of the API | Yağız Yalçınöz |
| 2026-12-10 | M5: an entry being added or edited is kept through an expired session and filled in again after the login; logout removes it | Yağız Yalçınöz |
| 2026-12-16 | New screenshots of every screen for v1.0; the "Kind" column of the user interface table removed | Yağız Yalçınöz |
| 2026-12-16 | Final check of M1, M2 and M6 against the code: frontend components of M1 and M6, no sign-up, the same login time for unknown emails, HS256 only and the page after the login | Yağız Yalçınöz |
| 2026-12-16 | Final check of M3, M5 and M8 against the code: `utils/entries.js`, the week in the address and "Try again" on the summary page, and one copy of a page for each child | Zeynep Dila Tetik |
| 2026-12-17 | Final check of M4 and M7 against the code: the child's id on "My tasks", the optional description, and how the statistics page treats the week in the address and moves the focus | Kerem Alp Ustaoğlu |
| 2026-12-17 | M8: the suggested Gemini model is now `gemini-3.5-flash-lite`, because the other models were too slow on the free tier for the 15-second timeout | Zeynep Dila Tetik |
