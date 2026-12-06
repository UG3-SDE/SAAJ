# UKH Connect

A web-based platform for university clubs and study groups at the University of Kurdistan Hewlêr (UKH).

## About the Project

UKH Connect aims to improve student collaboration by providing a centralized platform where students can discover campus clubs, receive announcements, and organize study groups.

## Run locally

Install a JDK 21, Maven 3.6.3 or later, and PostgreSQL 16 with its command-line tools. Check Java with `mvn -version`. The first build downloads dependencies from Maven Central.

As a local PostgreSQL administrator, create a password-protected application role and two databases. Enter a new local password at the prompt.

```sh
createuser -h localhost -U postgres --pwprompt ukh_app
createdb -h localhost -U postgres --owner=ukh_app ukh_dev
createuser -h localhost -U postgres --pwprompt ukh_test_runner
createdb -h localhost -U postgres ukh_test
psql -h localhost -U postgres -d ukh_test -c "GRANT CONNECT, CREATE ON DATABASE ukh_test TO ukh_test_runner"
psql -h localhost -U postgres -d ukh_test -c "COMMENT ON DATABASE ukh_test IS 'UKH Connect disposable test database'"
```

Set the following variables in the terminal that will run Maven. This example uses PowerShell 7. On other shells, export the same names and values and enter the password privately.

```powershell
$env:UKH_DB_URL = 'jdbc:postgresql://localhost:5432/ukh_dev'
$env:UKH_DB_USER = 'ukh_app'
$env:UKH_DB_PASSWORD = Read-Host 'Local PostgreSQL password' -MaskInput
$env:UKH_TEST_DB_URL = 'jdbc:postgresql://localhost:5432/ukh_test'
$env:UKH_TEST_DB_APPROVED_ENDPOINT = 'localhost:5432'
$env:UKH_TEST_DB_USER = 'ukh_test_runner'
$env:UKH_TEST_DB_PASSWORD = Read-Host 'Test role password' -MaskInput
mvn clean verify
mvn spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Open [the homepage](http://localhost:8080/). Stop the application with Ctrl+C. The packaged alternative is `java -jar target/ukh-connect-0.1.0-SNAPSHOT.jar --spring.profiles.active=dev`. Restart against the same database to retain data.

### Schema and migrations

PostgreSQL 16, Spring Data JPA, Hibernate and Flyway are the Phase 2 choices proposed for team approval. Flyway creates the schema on startup. Hibernate validates mappings. Add a new versioned SQL script in `src/main/resources/db/migration/` for each schema change. Keep applied scripts intact.

The default profile uses schema migrations only. The `dev` and `test` profiles also apply the versioned fixture in `db/demo/` once per schema. Use a dedicated development database for that fixture. It creates synthetic profiles, four clubs and two upcoming groups. Meeting times are local to Asia/Baghdad. The examples retain their dates on restart and eventually become past sessions. The test profile uses separate connection variables and creates isolated schemas in the test database for each context or restart test. Cleanup removes only the schema created for that lifecycle. Configure the approved host:port independently of the JDBC URL. Remote connections require sslmode=verify-full and a trusted server certificate.

| Tables | Relationship and code owner |
|---|---|
| `accounts`, `students`, `student_courses`, `student_interests` | A student shares an account ID and owns ordered course and interest lists. `UserRepository` stores both account types. Credential columns are reserved for the authentication phase. |
| `clubs`, `club_memberships`, `club_leaders` | A student can join each club once. Leadership references an existing membership. `ClubRepository` manages this aggregate for both club services. |
| `announcements` | Each announcement belongs to one club. `AnnouncementRepository` provides persistence and a member-scoped visible list. |
| `study_groups`, `group_participants` | Each group has an organizer and an optional club. `GroupService` uses `GroupRepository` to lock a group before counting or changing seats through `ParticipantRepository`. The organizer occupies the first seat. |
| `administrators`, `moderation_records` | Administrator assignments reference accounts. Each audit row identifies the acting account and one announcement or group. `ModerationRepository` stores the action in the same transaction as the moderation decision. |

## Where to place code

Application code starts in `src/main/java/edu/ukh/connect/`. Keep `UkhConnectApplication` at that root so Spring discovers components in its subpackages.

| Location | Responsibility |
|---|---|
| `model/` | Domain classes and their validation, including User, Student, Club and Group |
| `repository/` | Storage and lookup operations |
| `service/` | Business operations and authorization checks |
| `controller/` | HTTP routes and the model passed to views |
| `config/` | Spring transaction configuration |
| `src/main/resources/templates/` | Thymeleaf pages and shared fragments |
| `src/main/resources/static/` | Stylesheets and other public browser assets |
| `src/test/java/edu/ukh/connect/` | Tests organized to mirror the production packages |

## Planned platform features

- Student registration and login
- Student profiles and role-based access
- Club directory and membership management
- Club announcements
- Study group creation and joining with capacity limits
- Student, club leader, and administrator dashboards

## Technologies

- **Programming Language:** Java
- **Backend Framework:** Spring Boot
- **Frontend:** HTML, CSS, JavaScript, Thymeleaf
- **Architecture:** Layered MVC
- **Version Control:** Git & GitHub
- **Development Methodology:** Scrum

## Team Members

| Name | Role |
|---|---|
| Sina Ahmed | ScrumMaster |
| Ahmed Jawdat | Product Owner |
| Jenyar Saman | Technical Lead |
| Aland Seerwan | Developer |
| Arman Ashti | Developer |

Developed by **Team SAAJ** for the CSE301 Software Engineering and Development course.

All team members contribute to the development of UKH Connect.
