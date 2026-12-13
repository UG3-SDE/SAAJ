# D-05-01 — ClubController allows browser-supplied student ID spoofing via /clubs/session

| Field | Value |
| --- | --- |
| GitHub Issue | `#86` |
| Found by | BB-04-06 and BB-05-03, system-level authorization testing |
| Related requirement | US-05 AC2 (deny cross-club edits by non-leaders), US-04 (authenticated club actions), NFR-06 (server-side authorization) |
| Version | `be1bc4f` (`origin/main`) |
| Environment | Java 21, Spring Boot 3.4.5, PostgreSQL 16 |
| Severity | Critical |
| Priority | High |
| Status | Fixed in PR #88 (closed GitHub Issue `#86` via `Fixes #86`; verified by GitHub Actions Maven suite) |

## Steps to reproduce

1. Start the application on commit `be1bc4f` with seeded synthetic clubs where Student A is an assigned leader of UKH Engineering Club and Student B is an ordinary student.
2. Open `/clubs` without signing in (or as Student B). `ClubController.resolveStudent` auto-assigns the first stored student in `HttpSession` and permits `POST /clubs/{id}/join`.
3. Send `POST /clubs/session` with `studentId` set to Student A's ID, then submit `POST /clubs/{id}/edit` for UKH Engineering Club.

## Expected result

`ClubController` resolves the caller strictly from a server-trusted Spring Security `Authentication` through `AuthenticatedAccountResolver` (matching `AdminController` after PR #85), exposes no client-controlled `/clubs/session` endpoint, and returns HTTP 403 for unauthenticated or unauthorized write requests.

## Actual result

`ClubController` auto-assigns the first stored student record to any anonymous `HttpSession` and accepts arbitrary `studentId` parameters on `POST /clubs/session`, letting a browser caller act as another student or assigned club leader and edit club details. This reproduces consistently on `be1bc4f`.

## Supporting evidence

- `AdminController` was migrated to `AuthenticatedAccountResolver` in PR #85 (`6959c05`), while `ClubController` retained `SESSION_STUDENT_ID`, `resolveStudent(HttpSession, List<Student>)`, and `@PostMapping("/session")`.
- Logged in GitHub Issue `#86` and traced to `BB-04-06` and `BB-05-03` in [part-b.md](part-b.md#black-box-test-cases-us-04-and-us-05).