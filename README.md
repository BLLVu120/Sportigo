# Sportigo

A web platform for managing sports center memberships, classes and payments.

Sportigo serves four roles in one app: members book classes and pay online, coaches run sessions and track attendance, receptionists handle check-in and the front desk, and managers run operations, staff and finance.

## Features

| Role | What they can do |
| --- | --- |
| **Member** | Browse group classes and membership plans, book classes or join the waitlist, book 1-on-1 coaching sessions, follow workout plans, top up a wallet and pay with wallet or VNPay |
| **Coach** | Teaching schedule and attendance, students, 1-on-1 courses, workout plans and progress assessments, availability, leave requests |
| **Receptionist** | Member check-in, member registration, cashier, shifts and payslips |
| **Manager** | Dashboard and reports, sports, rooms, classes, courses and plans, staff and coach schedules, substitutions, payroll, finance, website content, complaints |

Shared: sign-in with email or phone, email OTP verification, password reset, notifications.

## Tech stack

- **Front-end:** React 19, TypeScript, Vite 6, React Router 7, TanStack Query 5
- **Back-end:** Node.js, Express 5, TypeScript, Prisma 6, PostgreSQL, Zod, JWT (access and refresh tokens)
- **Integrations:** VNPay (online payments), Cloudinary (image upload), email OTP
- **Testing:** Vitest, Supertest, Testing Library, Playwright
- **Tooling:** ESLint, Prettier, Docker Compose, GitHub Actions, Swagger UI

## Project structure

```
BE/    REST API: Express + Prisma, split into feature modules (bookings, payroll, finance, ...)
FE/    Web app: React + Vite, pages grouped by role (member, coach, staff, manager)
```

See [BE/README.md](BE/README.md) and [FE/README.md](FE/README.md) for details.

## Getting started

Requirements: Node.js 22, Docker Desktop.

### 1. Back-end

```bash
cd BE
cp .env.example .env          # then fill in the values
docker compose up -d          # PostgreSQL on :5432
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev                   # http://localhost:3000
```

API docs (Swagger UI): http://localhost:3000/api-docs

### 2. Front-end

```bash
cd FE
cp .env.example .env          # VITE_API_URL=http://localhost:3000/api
npm install
npm run dev                   # http://localhost:5173
```

### Demo accounts (local seed only)

| Role | Email |
| --- | --- |
| Member | `member1@gmail.com` |
| Coach | `coach1@gmail.com` |
| Receptionist | `letan1@gmail.com` |
| Manager | `centermanager1@gmail.com` |

Password for all accounts: `12345678`.

## Testing

```bash
cd BE && npm test             # unit and API tests (Vitest + Supertest)
cd FE && npm test             # component tests (Vitest + Testing Library)
cd FE && npm run test:e2e     # end-to-end tests (Playwright)
```

GitHub Actions runs type checking, tests and a production build for both apps (plus linting for the back-end) on every push and pull request to `main`.
