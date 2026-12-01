# UKH Connect coding standard

Team SAAJ uses this standard when writing and reviewing UKH Connect. The [README](README.md) describes the application and its technology stack. The [P2 requirements](docs/requirements/P2_UKH_Connect_Submission.pdf) define user-visible behaviour, and the [P3 plan](docs/requirements/P3_UKH_Connect_Submission.pdf) records implementation and verification work.

## Java names and layout

- Use `UpperCamelCase` nouns for classes, interfaces and enums, such as `ClubMembership`, `GroupService` and `JoinStatus`. Put each public top-level type in a file with exactly the same name and case, such as `Group.java`. Keep application Java sources under `src/main/java/`.
- Use `lowerCamelCase` for methods, parameters and fields. Give actions verb names such as `joinClub` and boolean queries names such as `isMember` or `hasAvailableSeat`. Write `clubId` and `getClubId()` consistently.
- Use `UPPER_SNAKE_CASE` for named constants and enum values, such as `MIN_CAPACITY` and `CANCELLED`. Give business limits a name where the rule is defined. Ordinary counters and obvious initial values can use literals.
- Use four spaces per indentation level in new Java code. Put opening braces on the declaration or control-statement line. Use guard clauses to keep nested conditions shallow. Keep formatting changes local to the code being edited.
- Write Javadoc for each public type and public operation. Describe its purpose and any rules a caller needs to know, such as who may call it, when it returns `false`, or which inputs cause an exception. Keep comments on implementation details for decisions whose reason is hard to see from the code.

## IDs, validation and state

- Use `Long` for internal entity IDs wherever they cross a model, service, repository or controller boundary. Fields, constructor parameters, getters and lookups for the same ID must agree. Use `int` for counts and capacities. External text identifiers such as an institutional login can have a separate `String` field.
- Require positive values for assigned IDs. Check a required `Long` for null before comparing it to zero. An optional association, such as a study group's club, may be null. Once an object is stored, its ID must remain stable.
- Validate all proposed values before changing an existing object. A failed edit must leave the original values intact. Keep common field rules in the model and reuse them on creation and update. Enforce rules that need other records, such as enrolled participant count, in the service or repository that owns those records.
- Use one operation for a change that must happen as a unit, such as taking the last available seat or joining a club once. With persistent storage, enforce the same guarantee at the database boundary. For scheduled study-group meetings, interpret and display the meeting time in `Asia/Baghdad` as required by NFR-04.

## Responsibilities across the application

| Part | Responsibility |
| --- | --- |
| Model | Represent an entity and protect its own state. Expose changes through methods that preserve its rules. |
| Service | Coordinate a use case, including role, ownership and membership checks. Receive shared dependencies through the constructor. |
| Repository | Own storage, lookup and changes that require a consistent view of shared records. Reuse the same membership operation from each caller. |
| Controller | Translate web requests into service calls. Obtain the acting user from the authenticated session or security context. Return a clear result to the UI. |
| Thymeleaf, HTML, CSS and JavaScript | Use templates for page structure, CSS for presentation and JavaScript for interaction. Use labelled form controls and explain validation failures to the user. Enforce permissions, privacy and business rules on the backend. |

## Git and review

1. Develop on a branch and submit a pull request to `main`. Use `feature/<short-name>` for new work. Push review fixes to the existing PR branch.
2. Keep commits small enough to explain in one sentence. Start the subject with an imperative verb and name the change, for example `Fix membership ID types`, `Add club search` or `Refactor group validation`.
3. In the PR, state what changed, reference the issue or user story when applicable, and record what you checked. Identify deferred work when a PR implements only part of a story.
4. Before merging, have a teammate review the final changes. For Java changes, compile the sources together against current `main` and exercise the affected behaviour. Check a successful case and a relevant failure case. For shared capacity or duplicate handling, include competing requests. For UI changes, exercise the affected page and its backend action.
5. Merge through the reviewed PR. Propose changes to this standard through the same process.

For the current plain Java source layout, run this from the repository root on Linux or macOS using a JDK. The command writes class files to a temporary directory. When the project adopts a build wrapper, document its test command here.

```sh
build_dir=$(mktemp -d)
javac -Xlint:all -d "$build_dir" src/main/java/*.java
```
