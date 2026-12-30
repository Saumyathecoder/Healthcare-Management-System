# How CareBridge works

Use this guide to follow a visit from the first click to the stored record, then make a change and verify it. The fastest way to understand the project is to explore one booking in the [interactive demo](https://saumyathecoder.github.io/Healthcare-Management-System/) and follow the same steps in the connected apps.

## 1. Two portals, one workflow

The doctor and patient folders are separate Next.js applications. Each sets its preferred landing role and serves a same-origin API. They import the same React screens and server modules from `shared/`. A change to a booking rule applies to both apps and to the static demo.

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Web apps | Next.js App Router, React, JavaScript | Serve the first page, register API routes and render the portal |
| Design | CSS, locally bundled Inter and Lucide icons | Shared layout, calendar, cards, dialogs, mobile navigation and print styles |
| Authentication | bcryptjs, jsonwebtoken, Node.js crypto | Password hashes, session signatures, identifiers and rate-limit keys |
| Persistence | MongoDB Node.js driver | Store records, build indexes and perform scoped reads and conditional writes |
| Demo | esbuild and browser storage | Bundle the same screens and rules with fictional records |
| Optional assistant | Python, FastAPI, Pydantic, HTTPX, Uvicorn | Answer navigation questions through a configured provider |
| Verification | Node test runner, Python unittest, GitHub Actions | Test rules, independent role sessions, real database writes and the assistant boundary |

### Connected request path

```mermaid
flowchart TD
  Patient["Patient portal"] --> Client["Shared React screens"]
  Doctor["Doctor portal"] --> Client
  Client --> API["Same-origin /api/portal"]
  API --> Identity["Check session and role"]
  Identity --> Scope["Load permitted records"]
  Scope --> Rules["Validate requested action"]
  Rules --> Store["Apply conditional write"]
  Store --> DB[("MongoDB")]
  DB --> Scope
  Identity --> Help["Patient help"]
  Help --> Local["Local answers"]
  Help --> Service["Optional FastAPI service"]
```

The demo has a separate entry point. It supplies the portal with a browser adapter, skips login and replaces database reads and writes with fictional state. A content security policy blocks network connections from the demo application. No MongoDB connection, JWT key, administrator credentials or AI key are needed to build it.

## 2. Where to read the code

| Start in | What to look for |
| --- | --- |
| `doctor-portal/app/` and `patient-portal/app/` | Each layout imports the shared styles. The optional catch-all page passes the path and primary role to React. The API route exports the same GET and POST handlers. |
| `shared/ui/Portal.jsx` | Route resolution, session loading, navigation history, polling, form submissions, role-specific menus and feedback |
| `shared/ui/common.jsx` | Login, signup, profile fields, avatars, search inputs and native dialogs |
| `shared/ui/Visits.jsx` | Dashboard counts, date picker, appointment filters, doctor search, review dialogs and booking forms |
| `shared/ui/Records.jsx` | Availability editor, profile history, admin review, prescription forms, file sharing and visit messages |
| `shared/ui/style.css` | Design variables, sidebar, grid breakpoints, focus indicators and print rules |
| `shared/domain.mjs` | Date validation, permitted transitions, scheduling, file checks and local help responses |
| `shared/server/api.mjs` | Parse requests, authenticate, authorize, limit requests and handle responses |
| `shared/server/store.mjs` | Reuse the database connection, create indexes, select permitted records and apply mutations |
| `demo/main.jsx` and `demo/store.mjs` | Mount the demo, seed sample data, switch identities and reset browser state |
| `scripts/` | Launch both apps and build a separate static bundle |
| `patient-portal/assistant/` | Optional Python service and its dependencies |
| `tests/` and `.github/workflows/checks.yml` | Repeatable tests and the continuous integration job |

## 3. Start with a clean database

Use Node 22 or later. The automated job uses Node 24 and MongoDB 7. From the repository root, run `npm ci` and copy `.env.example` to `.env`. On Windows PowerShell use `Copy-Item .env.example .env`. Generate a random session secret with the command in the [README](README.md).

| Variable | Where it belongs | Meaning |
| --- | --- | --- |
| `MONGODB_URI` | Both Next servers | Include a database name, for example `mongodb://127.0.0.1:27017/carebridge`. The account needs read, write and index creation privileges. |
| `JWT_SECRET` | Both Next servers | Same high-entropy value of at least 32 characters. Changing it invalidates existing sessions. |
| `ADMIN_EMAIL` | Both Next servers | Administrator sign-in identity. There is no public admin signup. |
| `ADMIN_PASSWORD` | Both Next servers | Separate strong password, at least 12 characters and at most 72 UTF-8 bytes. |
| `ASSISTANT_URL` | Both Next servers, optional | Base URL of the private Python service |
| `ASSISTANT_SECRET` | Next and Python, optional | Random shared service credential, independent of the JWT secret |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Python only, optional | Provider key and model selection for the optional guide |

Keep secrets in server environment variables. Never prefix them with `NEXT_PUBLIC_`. Restart the servers after changing settings. The root launcher reads `.env` and passes the environment to both apps. If you run a workspace directly, provide its environment separately.

**Database compatibility.** This version unifies the older, inconsistent role-specific schemas. It does not migrate existing accounts, local files or appointments on startup. Choose a fresh database name. Back up any older database separately and plan a reviewed import before reusing legacy records.

### First run

1. Start MongoDB and run `npm run dev`. The doctor app listens on port 5000 and the patient app on 8000.
2. Open `/doctor/signup`. Enter fictional details. A new doctor remains pending until an administrator approves them.
3. Open `/admin/login` with the configured administrator account. Review the doctor in **Doctor approvals**. A rejection can be reconsidered. Removal archives the account, and an active visit prevents removal.
4. Sign in under `/doctor/login`. Check **Availability**, choose a weekday and toggle time slots. **Copy to weekdays** applies that day's selection to Monday through Friday. Save changes.
5. Register at `/patient/signup` and sign in. Search for the approved doctor, request a time and follow the request in **Appointments**.
6. Use **Refresh records** to fetch changes immediately. The connected app also refreshes visible screens every 45 seconds, or every five seconds in Messages.

## 4. Trace a booking through the code

In `Visits.jsx`, the directory filters approved doctors by name, specialty and address. The dialog finds an available date and uses `openSlots` to remove elapsed or occupied times. All booking dates and times use India Standard Time, UTC+05:30. The browser sends an action like this to `POST /api/portal`.

```json
{
  "action": "book",
  "doctor": "doctor-id-from-the-directory",
  "date": "YYYY-MM-DD",
  "time": "09:30",
  "reason": "Sample follow-up"
}
```

The header `X-Portal-Role: patient` selects which cookie to verify. The server derives the patient identifier from the verified session. The body cannot select another patient for a booking. The server reloads the schedule and checks the requested date and time again.

```mermaid
stateDiagram-v2
    [*] --> Pending: Patient requests a slot
    Pending --> Confirmed: Doctor approves
    Pending --> Cancelled: Patient cancels or doctor declines
    Confirmed --> Confirmed: Doctor changes time or link
    Confirmed --> Completed: Doctor saves notes
    Confirmed --> Cancelled: Either party cancels
    Completed --> [*]
    Cancelled --> [*]
```

- A request reserves one 30-minute slot up to 180 days ahead. Both pending and confirmed visits occupy time.
- A new doctor's default hours include weekday morning and afternoon slots. The doctor can add weekends or clear a day. Changes to the weekly template leave booked visits in place.
- The domain function `decide` validates the actor, requested action and record state. It returns an insertion or a patch with the record revision. The storage layer performs the write.
- Unique partial indexes protect both the doctor and the patient from overlapping active bookings. If two requests race for one time, the second write receives HTTP 409. A conditional update also detects changes between the server read and write.
- Cancellation and completion release the reservation and preserve history. A patient can message the doctor to arrange a new time or cancel and request a different slot.
- Doctors may attach an HTTPS meeting URL when approving or rescheduling. The connected app opens that URL in another tab. The demo displays a simulated consultation and never requests a camera or microphone.

## 5. Records and permissions

| Collection | Key fields and use |
| --- | --- |
| `accounts` | UUID, role, normalized email, password hash, profile, approval status, schedule and revision. Email is unique within a role. |
| `visits` | Doctor and patient IDs, IST date and time, reason, status, active flag, optional meeting link, notes and revision |
| `messages` | Visit ID, both participant IDs, sender, text and creation time |
| `prescriptions` | Visit, author, patient, diagnosis, medication list, instructions and notes |
| `reports` | Owner, chosen recipients, uploader, date, type, filename, notes and encoded file |
| `limits` | Hashed request counters for ten-minute windows. A TTL index clears expired counters. |

Ordinary accounts use bcrypt with cost 12. Login issues a role-specific HttpOnly, SameSite=Lax cookie. The signed JWT expires after eight hours. HTTPS requests use the Secure flag. Every protected request verifies the signature, issuer and role. Ordinary accounts must still be approved. Signing out clears the corresponding browser cookie.

Patients see their own records, doctor directory entries and occupied times without the other patients' identities. Doctors see their appointments, related patient details, their own prescriptions and reports addressed to them. The administrator receives doctor registrations and limited active visit information for the removal check. The admin screen cannot download reports.

### Consultation records

- **Messages** belong to one confirmed or completed appointment. Select the conversation by person, date and time. The sender ID comes from the server session.
- **Prescriptions** require a matching confirmed or completed visit. Add up to 20 medicines with name, dose, frequency, duration and optional instructions. The detail dialog supports printing and the browser's Save as PDF option.
- **Medical history** derives recent completed visits and recorded diagnoses from the patient's actual records. The medication list records what was prescribed. It does not infer whether a treatment is still active.
- **Reports** accept PDF, PNG or JPEG up to 2.5 MB. A patient can select up to ten approved doctors with a confirmed or completed visit. A doctor can send a report to a related patient. The dashboard response excludes file bytes. Each download checks the requesting identity again. Files are stored inside MongoDB for this project, outside the public web directory.

## 6. API reference

Use `GET /api/portal` for the signed-in dashboard snapshot and `POST /api/portal` for JSON actions. Both use `X-Portal-Role` with `patient`, `doctor` or `admin`. The browser sends the same-origin cookie automatically.

| Action | Submitted fields | Who can use it |
| --- | --- | --- |
| `signup` | Name, email, phone, password and role-specific profile fields | Patient or doctor |
| `login`, `logout` | Email and password for login | All roles |
| `profile` | Name, phone and profile fields | Patient or doctor |
| `review` | Doctor ID and new status | Admin |
| `hours` | Weekday names mapped to arrays of `HH:mm` times | Doctor |
| `book` | Doctor ID, date, time and reason | Patient |
| `confirm`, `reschedule` | Visit ID, date, time and optional link | Assigned doctor |
| `cancel` | Visit ID | Either participant |
| `complete` | Visit ID and optional notes | Assigned doctor |
| `prescribe` | Visit ID, diagnosis, medications and notes | Assigned doctor |
| `message` | Visit ID and text | Visit participants |
| `upload` | Report name, type, date, data URL, notes and recipients | Related patient or doctor |
| `download` | Report ID | Patient owner or designated doctor |
| `help` | Question in `text` | Patient |

Most successful writes return `{"ok":true}`. Signup returns 201 and a pending flag. The UI fetches a fresh snapshot after a write. Errors use an `error` message. Common codes include 400 for invalid input, 401 for missing or expired sessions, 403 for denied actions, 404 for unavailable reports, 409 for conflicts, 413 for oversized requests, 429 for rate limits and 503 for unavailable configuration or storage.

## 7. Optional assistant

The built-in guide answers questions about booking, reports, meetings, prescriptions and cancellation. All demo responses and the default connected experience work locally. No provider account is required.

To enable the optional service, create a Python 3.12 virtual environment, install the requirements and supply the Python variables from section 3 in that environment. Set `ASSISTANT_URL` to `http://127.0.0.1:8100` in the Next environment when running on one machine. Configure the same `ASSISTANT_SECRET` on both sides.

```sh
python -m pip install -r patient-portal/assistant/requirements.txt
python -m uvicorn chatbot:app --app-dir patient-portal/assistant --host 127.0.0.1 --port 8100
```

Next forwards the typed question to the private service with a bearer secret. The service sends the question and a portal instruction prompt to the model provider. Patient records and session cookies are excluded. Keep personal and medical details out of prompts. The assistant offers navigation help only. If the service is unavailable, Next returns the local guide's answer.

## 8. Tests and deployment

Run from the root after `npm ci`. Use a local MongoDB process for integration testing.

```sh
npm test
npm run demo
npm run build
npm run test:integration
python tests/test_assistant.py
```

The last test needs the optional Python dependencies. It mocks the provider and makes no paid calls. The integration script starts both built apps on loopback ports 15301 and 15302. It generates test credentials and uses a randomly named test database on `127.0.0.1:27017`. Override only the port with `TEST_MONGO_PORT`. The script ignores the application's MongoDB URI and drops its own generated database during cleanup.

The test suite exercises date boundaries, duplicate accounts, approval, login, profile updates, slot conflicts, rescheduling, cancellation, unauthorized reads, messages, report sharing, completion, prescribing, removal and logout. GitHub Actions repeats these checks with a MongoDB service.

### Publish the demo on GitHub Pages

GitHub Pages publishes the root of the `gh-pages` branch. The application source stays on `main`. Each release uses only the contents of a clean `dist/` build, including `.nojekyll`, the site icon and the font license. Relative asset paths and hash routes work under the repository subdirectory.

To publish a new version, run `npm ci`, `npm test` and `npm run demo` in a clean checkout of `main`. In a separate checkout of `gh-pages`, replace the previous generated site files with the new build output. Review the diff, commit and push to `gh-pages`. Verify the **pages build and deployment** run in GitHub Actions. Pushing application changes to `main` alone leaves the live demo unchanged.

Changes persist in this browser's storage under `carebridge-sample-v1`. Reset restores sample data relative to today's date. The site has no shared database and edits in one visitor's browser never reach other visitors. Changing the host starts a fresh demo in the browser.

### Run the connected version

After `npm run build`, use `npm start` to launch both apps. For separate hosts, retain the repository root as build context so both apps have access to shared code and the root lockfile. Run `npm run build -w doctor-portal` or `npm run build -w patient-portal` for individual builds. Supply the same server secrets and database name in both deployments. Use HTTPS and forward the original protocol correctly through your reverse proxy.

### Troubleshooting

| Symptom | Check |
| --- | --- |
| Database unavailable | Verify the URI, database name, cluster status, network allowlist, credentials and index privileges. |
| Doctor missing from search | Approve the registration and refresh the patient directory. Check the specialty filter. |
| Empty time picker | Check the weekday, IST clock, 180-day window and both participants' reservations. |
| Report upload disabled | Confirm a visit first. Check the selected recipients, type, size and available browser storage in demo mode. |
| Sign-in loop | Confirm the same JWT secret is present on both servers and the browser permits cookies. Check HTTPS forwarding. |
| Assistant returns canned help | Verify service URL, shared secret and provider settings. Local fallback is intentional. |

## 9. Engineering boundaries

CareBridge is intended for portfolio demonstrations and development with synthetic records. It does not establish clinical or regulatory compliance. Before handling real health information, evaluate access audits, consent, data retention, backup restoration, malware scanning, encryption and key management, account recovery, monitoring and incident response. File signature checks alone cannot establish that a document is safe.

The current read model loads a role-scoped snapshot for a small clinic. At higher volume, paginate visit history, query occupied slots by doctor and date, and move large documents to private object storage. Keep the participant checks on every read and write when extending the API.

To add a feature, start with a failing scenario in `tests/workflows.test.mjs`, implement the rule in `shared/domain.mjs`, update the server and demo adapters where necessary, then connect the React screen. Test both the intended user and an unrelated account.
