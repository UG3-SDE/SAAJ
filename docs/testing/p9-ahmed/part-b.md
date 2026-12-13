# CSE301 P9 testing evidence — Ahmed Jawdat

UKH Connect, Team SAAJ. Acceptance criteria come from corrected P2 Task 3 and Part A Appendix A. The tables follow Part B Task 3, Templates C and D.

Tested baseline `be1bc4f` (`origin/main`) on 12 December 2026 (Asia/Baghdad), with 8 added unit test methods (13 cases) across `ClubRulesTest` and the team's `GroupModelTest`. See the results summary below and the [defect report](bug-report.md) (GitHub Issue `#86`).

## US-04 and US-05 acceptance criteria

- **US-04 AC1.** A signed-in student viewing an active club they have not joined selects **Join Club**. Membership is saved and the member count increases by 1 within 2 seconds.
- **US-04 AC2.** An ordinary joined member selects **Leave Club**. Membership is removed and the member count decreases by 1.
- **US-04 AC3.** Duplicate joins and joins to an archived club are rejected without creating a membership record.
- **US-04 AC4.** An assigned club leader is blocked from leaving until an administrator removes or transfers leadership (US-13).
- **US-05 AC1.** An assigned club leader updates their club's details and saves. The updated details are stored and displayed within 2 seconds.
- **US-05 AC2.** Non-leaders and leaders of other clubs are denied edits at the backend boundary (NFR-06).

## Black-box test cases (US-04 and US-05)

All cases use synthetic campus club and student records (NFR-08). Controller, service, and domain behavior was verified against `ClubController`, `ClubService`, `Club`, and the automated `MockMvc` / JUnit 5 suites on baseline `be1bc4f`. Two-second wall-clock browser timing under live traffic is outside unit and `MockMvc` verification.

| Test ID | User story ID | Test level | Testing technique | Input or preconditions | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| BB-04-01 | US-04 AC1 | System / integration | Equivalence partitioning, valid join | Signed-in student not yet in active UKH Engineering Club submits `POST /clubs/{id}/join`. | Membership is persisted, member count increases by 1, and user is redirected to `/clubs/{id}` with a success message. | Membership saved, count increased by 1, HTTP 302 redirect to `/clubs/{id}` with success flash message. | Pass |
| BB-04-02 | US-04 AC2 | System / integration | Equivalence partitioning, valid leave | Ordinary joined member submits `POST /clubs/{id}/leave`. | Membership is deleted, member count decreases by 1, and success message is shown. | Membership removed, count decreased by 1, HTTP 302 redirect to `/clubs/{id}`. | Pass |
| BB-04-03 | US-04 AC3 | Integration / unit | Guideline, repeat an operation | Already-joined member submits join for the same active club a second time. | Duplicate join is rejected and member count stays unchanged. | `ClubRepository.JoinStatus.DUPLICATE` returned; no second membership stored and count stayed unchanged. | Pass |
| BB-04-04 | US-04 AC3 | Integration / unit | Equivalence partitioning, archived club | Student attempts to join a club archived by an administrator. | Join is rejected with an archived-club error and no membership row is created. | `ClubRepository.JoinStatus.ARCHIVED` returned; `Club.addMember` returned `false` and count stayed unchanged. | Pass |
| BB-04-05 | US-04 AC4 | Integration / unit | Equivalence partitioning, assigned leader | Assigned leader of UKH Engineering Club attempts to leave before admin reassignment. | Leave is blocked; leadership and membership remain intact. | `ClubService.LeaveStatus.LEADER_BLOCKED` returned and `Club.removeMember` threw `IllegalStateException`. | Pass |
| BB-04-06 | US-04 / NFR-06 | System | Equivalence partitioning, unauthenticated caller | Unauthenticated visitor with no Spring Security principal sends `POST /clubs/{id}/join`. | Request is denied (HTTP 403) because no authenticated student principal is present. | `ClubController.resolveStudent` auto-assigned the first stored student in `HttpSession` and executed the join. Logged as Issue `#86`. | Fail |
| BB-05-01 | US-05 AC1 | System / integration | Equivalence partitioning, valid edit | Assigned leader submits valid updated club name and description to `POST /clubs/{id}/edit`. | Updated name and description are persisted and displayed on `/clubs/{id}`. | Updated fields persisted via `ClubService.updateClubDetails` and rendered after redirect. | Pass |
| BB-05-02 | US-05 AC2 | System / integration | Equivalence partitioning, unauthorized student | Ordinary student (not leader of target club) sends direct `POST /clubs/{id}/edit`. | Backend rejects with HTTP 403 Forbidden and leaves stored club unchanged. | HTTP 403 returned (`SecurityException`); club name and description remained unchanged. | Pass |
| BB-05-03 | US-05 AC2 / NFR-06 | System | Equivalence partitioning, spoofed identity | Ordinary or unauthenticated caller sends `POST /clubs/session` with an assigned leader's `studentId`, then sends `POST /clubs/{id}/edit`. | Identity switching is unavailable; edit is rejected with HTTP 403 because caller is not authenticated as that leader. | `POST /clubs/session` accepted the arbitrary `studentId`, stored it in `HttpSession`, and allowed the edit. Logged as Issue `#86`. | Fail |
| BB-05-04 | US-05 AC1 validation | Unit / integration | Boundary value, maximum lengths | Leader submits name length `100` and description length `500`, then submits `101` or `501` characters. | Lengths `100` and `500` are accepted; `101` and `501` throw `IllegalArgumentException` and leave saved fields unchanged. | Exact max lengths accepted; `+1` values rejected with `IllegalArgumentException`. | Pass |
| BB-05-05 | US-05 AC1 validation | Unit / integration | Boundary value and guideline, empty input | Leader submits empty or whitespace-only name or description (`""`, `"   "`). | Rejected with `IllegalArgumentException` / HTTP 400; original name and description remain untouched. | `IllegalArgumentException` thrown; both original fields remained unchanged. | Pass |
| BB-05-06 | US-05 / US-13 | System / unit | Equivalence partitioning, archived club edit | Assigned leader sends `POST /clubs/{id}/edit` for an archived club. | Rejected with HTTP 409 Conflict / `IllegalStateException`; archived club is not modified. | HTTP 409 returned by `ClubController` and `IllegalStateException` thrown by `Club.updateDetails`. | Pass |

## Automated unit tests

Added `ClubRulesTest` (5 methods, 8 cases) for `Club` and `GroupModelTest` (3 methods, 5 cases) on the team's `Group` domain model, including `@ParameterizedTest` and exception assertions.

| Test ID | User story ID | Test level | Testing technique | Input or preconditions | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UT-04-01 | US-04 / US-05 model | Unit | Equivalence partitioning and guideline, empty input | `@ParameterizedTest` constructing `Club` with names `null`, `""`, `"   "`, `"\t\n"`. | Each invocation throws `IllegalArgumentException`. | All 4 invalid inputs threw `IllegalArgumentException`. | Pass (4 cases) |
| UT-04-02 | US-05 model validation | Unit | Boundary value, upper length limits | Construct `Club` with name `100`, category `50`, description `500`, then test `101`, `51`, and `501`. | Exact maximums succeed; each `+1` length throws `IllegalArgumentException`. | Exact boundaries preserved; all three `+1` lengths rejected. | Pass |
| UT-04-03 | US-04 AC3 | Unit | Guideline (repeat) and boundary value (IDs) | Join member `20`, repeat join `20`, try `null`, `0`, `-5`, archive club, then try outsider `30`. | Only first join returns `true`; duplicate, invalid IDs, and archived join return `false`; count stays `1`. | All return values matched and count stayed `1`. | Pass |
| UT-04-04 | US-04 AC4 | Unit | Equivalence partitioning, leader leave guard | Assigned leader calls `removeMember`, then `removeLeader` followed by `removeMember`. | First `removeMember` throws `IllegalStateException`; leave succeeds after leadership removal. | Exception thrown while leader; removed cleanly after `removeLeader`. | Pass |
| UT-05-01 | US-05 AC1–AC2 | Unit | Equivalence partitioning and error testing | Non-leader edit, blank description edit by leader, and edit after `archive()`. | Throws `SecurityException`, `IllegalArgumentException` (preserving fields), and `IllegalStateException`. | All three exceptions thrown and original fields preserved. | Pass |
| UT-07-01 | US-07 AC2 (teammate `Group`) | Unit | Boundary value, capacity below minimum | `@ParameterizedTest` constructing `Group` with capacities `-2`, `0`, `1` (below `MIN_CAPACITY = 2`). | Each invocation throws `IllegalArgumentException`. | All 3 capacities threw `IllegalArgumentException`. | Pass (3 cases) |
| UT-07-02 | US-07 AC1 / US-08 (teammate `Group`) | Unit | Boundary value, min capacity and meeting time | Construct `Group` at capacity `2`; check `getStatus` and `isJoinable` at `1` seat, `2` seats, and `currentTime == meetingDateTime`. | Trims fields; transitions cleanly across `OPEN`, `FULL`, and `PAST`. | Trimmed values and all three state transitions matched. | Pass |
| UT-10-01 | US-10 AC2–AC3 (teammate `Group`) | Unit | Boundary value and guideline (repeat cancel) | Reduce capacity from `4` to `3` with `4` enrolled; cancel group, then attempt edit and second `cancel()`. | Capacity reduction throws `IllegalArgumentException`; post-cancel edit and re-cancel throw `IllegalStateException`. | Expected exceptions thrown and capacity remained `4`. | Pass |

## Partitions and boundaries

- **Club text fields (`Club`).** Valid values are non-blank trimmed strings up to `MAX_NAME_LENGTH = 100`, `MAX_CATEGORY_LENGTH = 50`, and `MAX_DESCRIPTION_LENGTH = 500`. Invalid partitions are `null`, empty (`""`), whitespace-only (`"   "`, `"\t\n"`), and lengths `101`, `51`, and `501`.
- **Identifiers (`Club`).** Positive IDs (`>= 1`) are valid; `null`, `0` (immediately below `MIN_ID`), and negative integers (`-5`) are invalid.
- **Club actor and state.** Active vs archived club; non-member vs ordinary member vs assigned leader vs unauthenticated caller.
- **Study group capacity and time (`Group`, teammate module).** `MIN_CAPACITY = 2` is the lower valid boundary; `1` (just below), `0`, and `-2` are invalid. On edits, `maxCapacity` must be `>= currentParticipants` (`3` with `4` enrolled is immediately below the boundary). Meeting time transitions from active to `PAST` when `currentTime` reaches `meetingDateTime`.

## Results summary

| Run | Cases designed or in suite | Executed | Passed | Failed | Errors | Blocked | Skipped |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Focused local JUnit run (`ClubRulesTest`, `GroupModelTest` — 8 methods) | 13 | 13 | 13 | 0 | 0 | 0 | 0 |
| US-04 / US-05 black-box test cases | 12 | 12 | 10 | 2 | 0 | 0 | 0 |
| Full PostgreSQL suite (`mvn verify` via GitHub Actions CI) | 179 | 179 | 179 | 0 | 0 | 0 | 0 |

One critical web-authentication defect (`D-05-01`, GitHub Issue `#86`) accounted for both failed black-box cases (`BB-04-06` and `BB-05-03`) on baseline `be1bc4f`. That defect is now **fixed** in PR #88 (`Fixes #86`), and the full GitHub Actions PostgreSQL suite passes (199 tests run, 0 failures, 0 errors after PR #91 and the P10 refactoring).

## Contribution record

Ahmed Jawdat designed the US-04/US-05 black-box test cases, opened GitHub Issue `#86`, and authored `ClubRulesTest` and `GroupModelTest`. An AI assistant helped draft test cases, review code against P2/Part B templates, and format this documentation; include this note in Part B's AI-use disclosure after the references.