# CareBridge · Healthcare Management System

A patient requests a visit, a doctor confirms a time, and both can follow the same appointment through consultation, messages, reports and prescriptions. Two Next.js portals share the interface, booking rules and database. A clinic administrator reviews doctor registrations.

**[Explore the live demo](https://saumyathecoder.github.io/Healthcare-Management-System/)** · [Read the project guide](PROJECT_GUIDE.md)

> **Demo only.** Use fictional details and sample documents. GitHub Pages serves the demo. It runs in your browser with sample accounts. Video calls are simulated. Use **Reset demo** to clear your edits. The connected apps require sign-in, signed JWT sessions and your own MongoDB database.

## Try a complete visit

1. Choose **Patient → Book appointment**. Pick Dr. Aarav Mehta, select a time and send a request.
2. Switch to **Doctor → Manage visits**. Find your request by its reason, select **Review → Approve request** and save. For a different clinician, select their name on the doctor overview first.
3. Return to **Patient → Appointments → Confirmed**. Open the visit to try the simulated call or send a message.
4. As the doctor, open the same visit, issue a sample prescription and complete the visit with notes. The patient can review both under **My profile → Medical history**.
5. In **Admin**, approve the waiting doctor. Check **Patient → Find a doctor** to see the directory update.

## What's included

| Patient portal | Doctor portal |
| --- | --- |
| Search by name, address or specialty | Set weekly availability in 30-minute slots |
| Request or cancel a visit and track its status | Confirm, decline, reschedule or complete visits |
| Read visit notes and print prescriptions | Review consultation history and issue prescriptions |
| Share reports with selected doctors | Download shared files and add reports for patients |
| Send visit messages and open meeting links | Reply to patients and attach HTTPS meeting links |
| Edit personal details and use the portal guide | Update qualifications, specialty and clinic details |

## Run the connected apps

Use Node.js 22 or newer, npm and a **fresh database** on MongoDB 7 or a compatible Atlas cluster. Run commands from the repository root. Both portals use the same configuration.

```sh
npm ci
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Set `JWT_SECRET` to the generated value. Set `MONGODB_URI` with a database name, `ADMIN_EMAIL` to the administrator's address and `ADMIN_PASSWORD` to a separate strong password of at least 12 characters. Keep these values private. The optional assistant settings can stay empty.

```sh
npm run dev
```

| Start here | Local address |
| --- | --- |
| Register a doctor | `localhost:5000/doctor/signup` |
| Review the registration | `localhost:5000/admin/login` |
| Sign in as the approved doctor | `localhost:5000/doctor/login` |
| Register a patient | `localhost:8000/patient/signup` |
| Sign in and book a visit | `localhost:8000/patient/login` |

## Build and verify

| Command | What it does |
| --- | --- |
| `npm test` | Runs the workflow and demo tests without a database |
| `npm run demo` | Builds the isolated static site in `dist/` |
| `npm run build` | Creates both Next.js production builds |
| `npm start` | Starts both production builds |
| `npm run test:integration` | Starts both built servers and tests them against a disposable database on local MongoDB |

The [project guide](PROJECT_GUIDE.md) walks through the architecture, storage, permissions, API actions, optional FastAPI service, deployment, test cases and troubleshooting.

Built with **Next.js, React, Node.js, MongoDB, bcrypt, JWT, Lucide and CSS**. This is a portfolio project for learning and evaluation. Use synthetic data until the system has undergone the privacy, security and operational reviews appropriate for a clinical deployment.

Maintained by **Saumya Joshi**.
