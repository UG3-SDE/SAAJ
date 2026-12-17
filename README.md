<div align="center">

# UKH Connect

**A campus club and study-circle platform for the University of Kurdistan Hewlêr (UKH).**

Discover university clubs, follow announcements from clubs you join, and organize course study groups. UKH Connect also brings lecture timetables and study groups into a personal calendar.

**[Open the hosted app on Railway](https://saaj-production.up.railway.app/)**

[![Java 21](https://img.shields.io/badge/Java-21-0b1a36?style=flat-square&logo=openjdk&logoColor=white)](https://adoptium.net/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.4.5-1b376b?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16%20%2B%20Flyway-2563eb?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![React & TypeScript](https://img.shields.io/badge/UI-React%2019%20%2B%20TypeScript-005f0f?style=flat-square&logo=react&logoColor=white)](https://react.dev/)

</div>

---

## ✨ Platform Features

- **Student Profiles & Access Control** — Student registration, PBKDF2-salted credentials, session-backed CSRF protection, single-use password recovery, profiles with ordered courses and interests, and server-enforced roles for Students, Club Leaders, and Administrators.
- **Club Directory & Membership** — Browse active clubs, join or leave, and see club details. Assigned leaders can update their own clubs.
- **Club Announcements** — Assigned leaders can publish, edit, and delete announcements. Members can read their clubs’ posts on the club page and dashboard.
- **Study Groups with Capacity Protection** — Create, join, edit, and manage course study groups with database-level row locking to guarantee accurate seat allocation, plus a Smart Study Group Planner for free timetable windows.
- **University-Wide Lecture Timetable & Free Rooms (`/schedules`)** — Browse all 10 UKH departments (868 AY26–27 Semester I lecture sessions), save your primary section or pin individual courses under **My Courses**, and find empty classrooms by day, time, and building.
- **My Day & Unified Academic Calendar (`/dashboard`, `/calendar`)** — Personalized daily timeline in `Asia/Baghdad` and Day/Week/Month/Agenda calendar combining personal lectures and joined/organized study groups, with conflict detection, official UKH semester dates/holidays, and `.ics` export.
- **Quick Search (`Ctrl+K`), Notifications & PWA** — Bounded server-side search across lectures, clubs, and study groups, activity notifications bell, responsive frosted-glass UI (320px–1920px), and installable PWA manifest with a strictly network-only service worker.
- **Role-Based Dashboards & Moderation** — Dedicated workflows for students, club leaders, and administrators, with transactional moderation audit records.

The assessed Part B Must-have scope is US-01 through US-08. The current code also contains a club-proposal workflow. US-11 remains deferred in the handoff and is outside the assessed scope documented here.

---

## 🏗️ Architecture & Project Structure

UKH Connect combines Team SAAJ's authoritative Spring Boot backend (`src/main/java/edu/ukh/connect/`) with the migrated React/TypeScript SPA (`frontend/`):

| Location | Responsibility |
| --- | --- |
| `model/` | Authoritative domain entities, read models, and validation (`User`, `Student`, `Club`, `Group`, `Announcement`, `ClubDetails`, `DashboardDetails`, `GroupDetails`) |
| `repository/` | Spring Data JPA & JDBC storage, row-level locking, and lookup operations |
| `service/` | Authoritative business rules, transactions, PBKDF2 password hashing, password recovery, and authorization checks |
| `security/` | Spring Security session & CSRF configuration (`AccountSecurityConfiguration`, `ApiSecurityConfiguration`, `AuthenticatedAccountResolver`, `AccountSessionFilter`) |
| `api/` | JSON REST adapters (`/api/**`) delegating to authoritative services, plus timetable (`ScheduleReads`, `SchedulePreferenceService`) and club proposal (`ClubRequestService`) endpoints |
| `controller/` | `SpaController` (default React SPA routing via `ukh.ui.mode=spa`) and gated legacy Thymeleaf controllers (`ukh.ui.mode=thymeleaf`) |
| `config/` | Spring transaction and application configuration |
| `frontend/` | React 19, TypeScript, Vite, Tailwind CSS frosted-glass SPA, Vitest suite, and PWA assets (packaged into `BOOT-INF/classes/static/` by Maven) |
| `src/main/resources/db/migration/` | Versioned Flyway SQL schema migrations (`V1`–`V10`) |
| `src/test/java/edu/ukh/connect/` | Unit, persistence, security, concurrency, and REST/SPA integration tests |

### Database Schema (`PostgreSQL 16 + Flyway V1–V10 + Hibernate`)

| Tables | Relationship & Owner |
| --- | --- |
| `accounts`, `students`, `student_courses`, `student_interests`, `password_recovery`, `email_verifications` | Shared account ID with PBKDF2 credentials, credential versioning, email verification, expiring reset tokens, and ordered course/interest lists. |
| `clubs`, `club_memberships`, `club_leaders`, `club_creation_requests` | One membership per student per club; leadership references membership; row-locked student club creation proposals (`ClubRepository`, `ClubRequestService`). |
| `announcements` | Belongs to one club with member-scoped visibility and optional author/update metadata (`AnnouncementRepository`). |
| `study_groups`, `group_participants` | Organizer occupies the first seat; `GroupService` locks rows before seat changes (`GroupRepository`, `ParticipantRepository`). |
| `administrators`, `moderation_records` | Transactional administrator audit trail retaining history for moderated announcements and groups (`ModerationRepository`). |
| `lecture_sessions`, `academic_terms`, `student_timetable_preferences`, `student_timetable_pinned_sessions` | University-wide UKH AY26–27 Semester I timetable (868 sessions) and account-scoped personal cohort/section pins (`ScheduleReads`, `SchedulePreferenceService`). |

---

## 🚀 Run Locally

### Prerequisites
- **JDK 21** & **Maven 3.9+** (`mvn -version`)
- **Node.js 24+** & **npm** (`node -v`, `npm -v`)
- **PostgreSQL 16** with `createuser`, `createdb`, and `psql`

### 1. Create the Development Database

Create a development database for running the app.

```sh
createuser -h localhost -U postgres --pwprompt ukh_app
createdb -h localhost -U postgres --owner=ukh_app ukh_dev
```

### 2. Build and Start

Run these commands from the repository root.

**Linux / macOS (Bash):**
```bash
export UKH_DB_URL='jdbc:postgresql://localhost:5432/ukh_dev'
export UKH_DB_USER='ukh_app'
read -rsp 'Local PostgreSQL password: ' UKH_DB_PASSWORD && echo
export UKH_DB_PASSWORD

npm --prefix frontend ci --no-audit --no-fund
npm --prefix frontend run build

mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

**Windows (PowerShell 7):**
```powershell
$env:UKH_DB_URL = 'jdbc:postgresql://localhost:5432/ukh_dev'
$env:UKH_DB_USER = 'ukh_app'
$env:UKH_DB_PASSWORD = Read-Host 'Local PostgreSQL password' -MaskInput
npm --prefix frontend ci --no-audit --no-fund
npm --prefix frontend run build
mvn spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Open [UKH Connect locally](http://localhost:8080). For frontend development, keep Spring Boot running and use `npm --prefix frontend run dev` in a second terminal. Vite serves [the development UI](http://127.0.0.1:5173) and proxies `/api` to Spring Boot.

To smoke-test the packaged app locally, run `mvn package -DskipTests` after building the frontend, then run `java -jar target/ukh-connect-0.1.0-SNAPSHOT.jar --spring.profiles.active=dev` with the development database variables still set.

> **First-Time Sign-In (`ukh_dev`):** The seeded demo accounts in `db/demo/V1_1__synthetic_campus.sql` intentionally have no passwords. Configure a local SMTP catcher and register a synthetic `@ukh.edu.krd` address at `http://localhost:8080/register`. Enter the code from the catcher, then finish creating the account. To test `/admin` locally, grant admin privileges to your registered account:
> ```sql
> INSERT INTO administrators (user_id)
> SELECT user_id FROM accounts WHERE lower(email) = lower('your-email@ukh.edu.krd')
> ON CONFLICT DO NOTHING;
> ```
>
> **UI mode.** The app serves React by default. Set the environment variable `UKH_UI_MODE=thymeleaf` to use the legacy Thymeleaf views.
>
> **Migrations & Fixtures:** Flyway applies `V1`–`V10` automatically and Hibernate validates mappings. The `dev` and `test` profiles also seed synthetic campus fixtures (`db/demo/`) once per schema in `Asia/Baghdad`. Integration tests create and clean up isolated schemas in `ukh_test` automatically. Remote test connections require `sslmode=verify-full`.

### Account email
> **Migrations and fixtures.** Flyway applies the versioned schema migrations and Hibernate validates mappings. The `dev` profile adds synthetic campus fixtures from `db/demo/`.

## Run the Tests

Create a separate disposable PostgreSQL database and use its restricted role for Java tests.

```sh
createuser -h localhost -U postgres --pwprompt ukh_test_runner
createdb -h localhost -U postgres ukh_test
psql -h localhost -U postgres -d ukh_test -c "GRANT CONNECT, CREATE ON DATABASE ukh_test TO ukh_test_runner"
psql -h localhost -U postgres -d ukh_test -c "COMMENT ON DATABASE ukh_test IS 'UKH Connect disposable test database'"
```

Set these variables in your shell. Use `export NAME=value` in Bash or `$env:NAME = 'value'` in PowerShell.

| Variable | Local value |
| --- | --- |
| `UKH_TEST_DB_URL` | `jdbc:postgresql://localhost:5432/ukh_test` |
| `UKH_TEST_DB_APPROVED_ENDPOINT` | `localhost:5432` |
| `UKH_TEST_DB_USER` | `ukh_test_runner` |
| `UKH_TEST_DB_PASSWORD` | Password for the disposable test role |

From the repository root, install frontend dependencies and run the same frontend checks and Maven verification used by CI.

```sh
npm --prefix frontend ci --no-audit --no-fund
npm --prefix frontend run typecheck
npm --prefix frontend test
npm --prefix frontend run build
mvn clean verify
```

The Java test guard checks the approved endpoint, database marker, and restricted role before creating disposable schemas. Run these tests only against the isolated test database. For an approved remote test endpoint, the JDBC URL also requires `sslmode=verify-full`.

## Railway Deployment

The application is hosted on [Railway](https://saaj-production.up.railway.app/). For a Docker deployment, the root [Dockerfile](Dockerfile) builds the React assets, packages them into the Spring Boot JAR, and starts one Java service. The image listens on port `10000` by default. Match the public domain’s target port to the app’s `SERVER_PORT`.

For a deployment, supply a PostgreSQL JDBC URL and credentials through `UKH_DB_URL`, `UKH_DB_USER`, and `UKH_DB_PASSWORD`. Leave the `dev` profile for local use so synthetic campus fixtures stay out of the hosted database. For HTTPS, set `SERVER_SERVLET_SESSION_COOKIE_SECURE=true`.

### Password Recovery Email

Set `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, and `SPRING_MAIL_PASSWORD` for your SMTP provider. Keep provider credentials in the deployment environment. Set `UKH_RECOVERY_FROM` to the provider's verified sender address and `UKH_RECOVERY_PUBLIC_BASE_URL` to the public app origin, such as `https://saaj-production.up.railway.app`.

Verification uses the same SMTP server and defaults to the recovery sender. Set `UKH_VERIFICATION_FROM` to use a different verified sender. A missing sender or mail server prevents registration from issuing a usable code. Use a separate sender configuration and database on staging.

SMTP defaults to authenticated STARTTLS. For a provider that uses implicit TLS on port 465, set `UKH_SMTP_SSL=true` and `UKH_SMTP_STARTTLS=false`. A local SMTP catcher can use `UKH_SMTP_AUTH=false` and `UKH_SMTP_STARTTLS=false` with `http://localhost:8080` as the app origin. Leaving the recovery settings unset lets local development start without SMTP.

With SMTP configured, **Forgot password?** sends a single-use link (`/update-password#token=...`) to the account's registered address. Links expire after 20 minutes and a successful reset invalidates existing sign-in sessions.

---

## 👥 Team SAAJ

Developed by **Team SAAJ** for the **CSE301 Software Engineering and Development** course at the University of Kurdistan Hewlêr (UKH).

| Name | Role |
| --- | --- |
| **Sina Ahmed** | ScrumMaster |
| **Ahmed Jawdat** | Product Owner |
| **Jenyar Saman** | Technical Lead |
| **Aland Seerwan** | Developer |
| **Arman Ashti** | Developer |

See the [coding standard](CODING_STANDARD.md) for team conventions and the pull request workflow.
