<div align="center">

# UKH Connect

**A centralized campus collaboration platform for the University of Kurdistan Hewlêr (UKH).**

*Discover university clubs, follow club announcements, and organize course study groups — built by Team SAAJ.*

[![Java 21](https://img.shields.io/badge/Java-21-0b1a36?style=flat-square&logo=openjdk&logoColor=white)](https://adoptium.net/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-Layered%20MVC-1b376b?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16%20%2B%20Flyway-2563eb?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![React & TypeScript](https://img.shields.io/badge/UI-React%20%2B%20TypeScript-005f0f?style=flat-square&logo=react&logoColor=white)](https://react.dev/)

</div>

---

## ✨ Platform Features

- **Student Profiles & Access Control** — Student registration, profiles with ordered courses and interests, and role-based access for Students, Club Leaders, and Administrators.
- **Club Directory & Membership** — Browse active UKH student clubs, join or leave clubs once per student, and manage club leadership backed by membership constraints.
- **Club Announcements** — Member-scoped club updates published by club leaders with persistent storage and moderation oversight.
- **Study Groups with Capacity Protection** — Create, join, and manage course study groups with database-level locking to guarantee accurate seat allocation.
- **Role-Based Dashboards & Moderation** — Dedicated views for students, club leaders, and administrators, with transactional moderation audit records.

---

## 🏗️ Architecture & Project Structure

UKH Connect follows a clean layered MVC architecture under `src/main/java/edu/ukh/connect/`:

| Location | Responsibility |
| --- | --- |
| `model/` | Domain entities and validation (`User`, `Student`, `Club`, `Group`, `Announcement`, `ModerationRecord`) |
| `repository/` | Spring Data JPA storage, locking, and lookup operations |
| `service/` | Business rules, transactions, and authorization checks |
| `controller/` | HTTP routes and Thymeleaf view models |
| `config/` | Spring transaction and application configuration |
| `src/main/resources/templates/` | Thymeleaf pages and shared UI fragments |
| `src/main/resources/static/` | Stylesheets and static browser assets |
| `src/main/resources/db/migration/` | Versioned Flyway SQL schema migrations |
| `src/test/java/edu/ukh/connect/` | Unit, persistence, and integration tests mirroring production packages |

### Database Schema (`PostgreSQL 16 + Flyway + Hibernate`)

| Tables | Relationship & Owner |
| --- | --- |
| `accounts`, `students`, `student_courses`, `student_interests` | Shared account ID with ordered course and interest lists (`UserRepository`). |
| `clubs`, `club_memberships`, `club_leaders` | One membership per student per club; leadership references membership (`ClubRepository`). |
| `announcements` | Belongs to one club with member-scoped visibility (`AnnouncementRepository`). |
| `study_groups`, `group_participants` | Organizer occupies the first seat; `GroupService` locks rows before seat changes (`GroupRepository`, `ParticipantRepository`). |
| `administrators`, `moderation_records` | Transactional administrator audit trail for moderated announcements and groups (`ModerationRepository`). |

---

## 🚀 Run Locally

### Prerequisites
- **JDK 21** & **Maven 3.6.3+** (`mvn -version`)
- **Node.js 24+** & **npm** (`node -v`, `npm -v`)
- **PostgreSQL 16** with `createuser`, `createdb`, and `psql`

### 1. Create Local Databases & Roles
```sh
createuser -h localhost -U postgres --pwprompt ukh_app
createdb -h localhost -U postgres --owner=ukh_app ukh_dev
createuser -h localhost -U postgres --pwprompt ukh_test_runner
createdb -h localhost -U postgres ukh_test
psql -h localhost -U postgres -d ukh_test -c "GRANT CONNECT, CREATE ON DATABASE ukh_test TO ukh_test_runner"
psql -h localhost -U postgres -d ukh_test -c "COMMENT ON DATABASE ukh_test IS 'UKH Connect disposable test database'"
```

### 2. Configure Environment & Start (PowerShell / Bash)

**PowerShell 7:**
```powershell
$env:UKH_DB_URL = 'jdbc:postgresql://localhost:5432/ukh_dev'
$env:UKH_DB_USER = 'ukh_app'
$env:UKH_DB_PASSWORD = Read-Host 'Local PostgreSQL password' -MaskInput
$env:UKH_TEST_DB_URL = 'jdbc:postgresql://localhost:5432/ukh_test'
$env:UKH_TEST_DB_APPROVED_ENDPOINT = 'localhost:5432'
$env:UKH_TEST_DB_USER = 'ukh_test_runner'
$env:UKH_TEST_DB_PASSWORD = Read-Host 'Test role password' -MaskInput

npm --prefix frontend ci --no-audit --no-fund
npm --prefix frontend run build
mvn clean verify
mvn spring-boot:run "-Dspring-boot.run.profiles=dev"
```

> **UI Mode:** The app serves the React SPA by default (`ukh.ui.mode=spa`). To serve the legacy Thymeleaf views, run with `-Dukh.ui.mode=thymeleaf`.

Open **[http://localhost:8080](http://localhost:8080)** (or run the packaged JAR with `java -jar target/ukh-connect-0.1.0-SNAPSHOT.jar --spring.profiles.active=dev`).

> **Migrations & Fixtures:** Flyway applies schema migrations automatically and Hibernate validates mappings. The `dev` and `test` profiles also seed synthetic campus fixtures (`db/demo/`) once per schema in `Asia/Baghdad`. Integration tests create and clean up isolated schemas in `ukh_test` automatically; remote connections require `sslmode=verify-full`.

### Password recovery email

Set `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, and `SPRING_MAIL_PASSWORD` for your SMTP provider. Keep provider credentials in the deployment environment. Set `UKH_RECOVERY_FROM` to the provider's verified sender address and `UKH_RECOVERY_PUBLIC_BASE_URL` to the public app origin, such as `https://ukh.example.org`.

SMTP defaults to authenticated STARTTLS. For a provider that uses implicit TLS on port 465, set `UKH_SMTP_SSL=true` and `UKH_SMTP_STARTTLS=false`. A local SMTP catcher can use `UKH_SMTP_AUTH=false` and `UKH_SMTP_STARTTLS=false` with `http://localhost:8080` as the app origin. Leaving the recovery settings unset lets local development start without SMTP.

**Forgot password?** sends a single-use link to the account's registered address. Links expire after 20 minutes and a successful reset ends existing sign-in sessions.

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

All team members contribute to the development of UKH Connect.
