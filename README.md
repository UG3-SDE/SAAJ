# UKH Connect

A web-based platform for university clubs and study groups at the University of Kurdistan Hewlêr (UKH).

## About the Project

UKH Connect aims to improve student collaboration by providing a centralized platform where students can discover campus clubs, receive announcements, and organize study groups.

## Run locally

Install a JDK 21 and Apache Maven 3.6.3 or later. Run `mvn -version` to check that Maven uses Java 21. The first build needs access to Maven Central.

From the repository root, run:

```sh
mvn clean verify
mvn spring-boot:run
```

Open [the local homepage](http://localhost:8080/) to see the example clubs and upcoming group count. The homepage and About page use synthetic, in-memory data that resets on restart. Stop the server with Ctrl+C.

Alternatively, after the build, run `java -jar target/ukh-connect-0.1.0-SNAPSHOT.jar`. To use another port, append `--server.port=8081` to the JAR command.

## Where to place code

Application code starts in `src/main/java/edu/ukh/connect/`. Keep `UkhConnectApplication` at that root so Spring discovers components in its subpackages.

| Location | Responsibility |
|---|---|
| `model/` | Domain classes and their validation, including User, Student, Club and Group |
| `repository/` | Storage and lookup operations |
| `service/` | Business operations and authorization checks |
| `controller/` | HTTP routes and the model passed to views |
| `config/` | Spring bean wiring and synthetic demo setup |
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
